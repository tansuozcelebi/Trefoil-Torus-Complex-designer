import * as CANNON from 'cannon-es';
import { buildHeightMap, useFastContacts } from './contacts.js';

// The shapes are about 6 units across. With 1 unit = 1 m they would fall like
// 6 m giants, which looks like slow motion; at about 1/3 m per unit they move
// like objects you could hold.
const GRAVITY = 30;
const FINE_STEP = 1 / 120, COARSE_STEP = 1 / 60;
const MAX_FRAME = 0.25; // longest pause (s) that is caught up with

// Lightweight rigid-body physics for the scene objects.
// Each object gets a sphere collider (from its bounding sphere) so objects
// fall under gravity, rest on the ground and collide with each other.
export function createPhysics(groundY){
  const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -GRAVITY, 0) });
  world.broadphase = new CANNON.SAPBroadphase(world);
  world.allowSleep = true;
  world.solver.iterations = 12;
  useFastContacts(world);

  const mat = new CANNON.Material('obj');
  const contact = new CANNON.ContactMaterial(mat, mat, { friction: 0.4, restitution: 0.35 });
  world.addContactMaterial(contact);
  world.defaultContactMaterial = contact;

  // Static ground plane facing up.
  const groundBody = new CANNON.Body({ type: CANNON.Body.STATIC, material: mat, shape: new CANNON.Plane() });
  groundBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
  groundBody.position.set(0, groundY, 0);
  world.addBody(groundBody);

  // Optional terrain (a non-flat surface, e.g. the mathematical surface) that
  // objects rest and roll on. When active the flat plane drops below it so it
  // only catches objects that slide off the terrain's edge.
  let terrainBody = null;
  let baseGroundY = groundY;

  // Notify when an object first touches the ground plane (used to spawn water
  // ripples). cb(mesh, impactSpeed, worldX, worldZ).
  let _groundContactCb = null;
  function onGroundContact(cb){ _groundContactCb = cb; }
  world.addEventListener('beginContact', (e) => {
    if (!_groundContactCb) return;
    let other = null;
    if (e.bodyA === groundBody) other = e.bodyB;
    else if (e.bodyB === groundBody) other = e.bodyA;
    else return;
    const link = links.find(l => l.body === other);
    if (!link) return;
    const p = other.position;
    _groundContactCb(link.mesh, Math.abs(other.velocity.y), p.x, p.z);
  });

  const links = []; // { mesh, body, mass }

  // Water level, if any: below it objects are slowed down and partly carried.
  let waterY = null;
  function setWater(y){ waterY = y ?? null; }

  // Bigger and thicker objects are heavier (kept within a range the solver
  // handles well).
  function massOf(boxes, spheres, radius){
    let v = 0;
    for (const b of boxes) v += 8 * b.hx * b.hy * b.hz;
    for (const s of spheres) v += 4.19 * s.r ** 3;
    if (!v) v = 4.19 * radius ** 3;
    return Math.min(6, Math.max(0.5, Math.cbrt(v)));
  }

  // spec: { spheres: [{x,y,z,r}, ...], boxes: [{x,y,z,hx,hy,hz}, ...] } for a
  // compound collider that hugs the shape, or { radius } for a single bounding
  // sphere (fallback).
  function addBody(mesh, spec){
    const body = new CANNON.Body({
      mass: 1, // set below
      material: mat,
      linearDamping: 0.02,
      angularDamping: 0.12,
      sleepSpeedLimit: 0.25,
      sleepTimeLimit: 0.6
    });
    const boxes = (spec && Array.isArray(spec.boxes)) ? spec.boxes : [];
    const spheres = (spec && Array.isArray(spec.spheres)) ? spec.spheres : [];
    if (boxes.length || spheres.length){
      for (const b of boxes){
        body.addShape(new CANNON.Box(new CANNON.Vec3(b.hx, b.hy, b.hz)), new CANNON.Vec3(b.x, b.y, b.z));
      }
      for (const s of spheres){
        body.addShape(new CANNON.Sphere(Math.max(0.08, s.r)), new CANNON.Vec3(s.x, s.y, s.z));
      }
    } else {
      body.addShape(new CANNON.Sphere(Math.max(0.25, (spec && spec.radius) || 1)));
    }
    const mass = massOf(boxes, spheres, Math.max(0.25, (spec && spec.radius) || 1));
    body.mass = mass;
    body.updateMassProperties(); // recompute inertia now that shapes are added
    body.position.set(mesh.position.x, mesh.position.y, mesh.position.z);
    const q = mesh.quaternion;
    body.quaternion.set(q.x, q.y, q.z, q.w);
    world.addBody(body);
    links.push({ mesh, body, mass });
    return body;
  }

  let _held = null;                       // currently grabbed link
  const _heldPrev = new CANNON.Vec3();    // previous grabbed position (for velocity)

  function setKinematic({ body, mass }, on){
    body.type = on ? CANNON.Body.KINEMATIC : CANNON.Body.DYNAMIC;
    body.mass = on ? 0 : mass;
    body.updateMassProperties();
    body.velocity.set(0, 0, 0);
    body.angularVelocity.set(0, 0, 0);
    if (!on) body.wakeUp();
  }

  function clear(){
    if (_held && _held.body) setKinematic(_held, false);
    _held = null;
    pending = 0;
    for (const l of links) world.removeBody(l.body);
    links.length = 0;
  }

  // Advance by real time in small fixed steps, so the speed is the same at any
  // frame rate. (World.step drops time when a frame runs late: slow motion.)
  let pending = 0, h = FINE_STEP, cost = 0; // cost: ms per step, averaged
  function advance(dt){
    pending += dt;
    // Too much for this device at the fine step? Halve the work, keep the pace.
    if (h === FINE_STEP && cost > FINE_STEP * 1000 * 0.5) h = COARSE_STEP;
    else if (h === COARSE_STEP && cost < FINE_STEP * 1000 * 0.25) h = FINE_STEP;
    const t0 = performance.now(), budget = Math.max(12, dt * 1000 * 0.7);
    let n = 0;
    while (pending >= h){
      if (waterY !== null) applyWater();
      world.step(h);
      pending -= h;
      n++;
      if (performance.now() - t0 > budget){ pending %= h; break; }
    }
    if (n) cost += ((performance.now() - t0) / n - cost) * 0.2;
  }

  const _force = new CANNON.Vec3();
  function applyWater(){
    for (const { body } of links){
      if (body.type !== CANNON.Body.DYNAMIC) continue;
      const { lowerBound: lo, upperBound: hi } = body.aabb;
      const depth = Math.min(1, Math.max(0, (waterY - lo.y) / Math.max(0.01, hi.y - lo.y))); // share under water
      body.linearDamping = 0.02 + 0.83 * depth;
      body.angularDamping = 0.12 + 0.68 * depth;
      if (depth > 0 && body.sleepState !== CANNON.Body.SLEEPING) body.applyForce(_force.set(0, body.mass * GRAVITY * 0.7 * depth, 0));
    }
  }

  function step(dt, heldMesh){
    const heldLink = heldMesh ? links.find(l => l.mesh === heldMesh) : null;

    // Enter/leave "grabbed" state. A grabbed body becomes KINEMATIC (infinite
    // mass) so it shoves the other bodies out of the way instead of passing
    // through them, and is released back to a normal falling body on drop.
    if (heldLink !== _held){
      if (_held && _held.body) setKinematic(_held, false);
      if (heldLink && heldLink.body){ setKinematic(heldLink, true); _heldPrev.copy(heldLink.body.position); }
      _held = heldLink;
    }

    const d = Math.min(MAX_FRAME, dt || 1 / 60);

    if (heldLink){
      // Drive the grabbed body from the mesh (moved by the gizmo). A velocity
      // derived from the frame's motion lets the solver push others correctly.
      const m = heldLink.mesh, b = heldLink.body;
      const inv = d > 0 ? 1 / d : 0;
      b.velocity.set((m.position.x - _heldPrev.x) * inv, (m.position.y - _heldPrev.y) * inv, (m.position.z - _heldPrev.z) * inv);
      b.position.set(m.position.x, m.position.y, m.position.z);
      const q = m.quaternion; b.quaternion.set(q.x, q.y, q.z, q.w);
      b.wakeUp();
      _heldPrev.set(m.position.x, m.position.y, m.position.z);
    }

    advance(d);
    const t = pending / h; // blend the last two steps so motion stays smooth

    for (const l of links){
      if (l === heldLink) continue; // the gizmo owns the grabbed mesh's transform
      const b = l.body, p = b.interpolatedPosition, q = b.interpolatedQuaternion;
      if (b.sleepState === CANNON.Body.SLEEPING){ p.copy(b.position); q.copy(b.quaternion); }
      else { b.previousPosition.lerp(b.position, t, p); b.previousQuaternion.slerp(b.quaternion, t, q); }
      l.mesh.position.set(p.x, p.y, p.z);
      l.mesh.quaternion.set(q.x, q.y, q.z, q.w);
    }
  }

  function setGroundY(y){
    baseGroundY = y;
    // Keep the flat plane at its low catch level while terrain is active.
    groundBody.position.set(0, terrainBody ? y - 12 : y, 0);
  }

  // Replace the flat ground with a triangle-mesh terrain built from world-space
  // vertices/indices. Objects then collide with the real surface shape.
  function setTerrain(vertices, indices){
    clearTerrain();
    if (!vertices || !indices || !vertices.length || !indices.length) return;
    const shape = new CANNON.Trimesh(vertices, indices);
    terrainBody = new CANNON.Body({ type: CANNON.Body.STATIC, material: mat });
    terrainBody.addShape(shape);
    terrainBody.heightMap = buildHeightMap(vertices, indices);
    world.addBody(terrainBody);
    // Drop the flat plane below the terrain so it only catches run-off.
    groundBody.position.set(0, baseGroundY - 12, 0);
  }

  function clearTerrain(){
    if (terrainBody){ world.removeBody(terrainBody); terrainBody = null; }
    groundBody.position.set(0, baseGroundY, 0);
  }

  return { world, addBody, clear, step, setGroundY, setWater, setTerrain, clearTerrain, onGroundContact, links };
}
