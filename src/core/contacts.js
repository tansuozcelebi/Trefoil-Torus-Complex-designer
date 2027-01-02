import * as CANNON from 'cannon-es';

// Faster contact finding for bodies made of many spheres. cannon-es tries every
// shape of one body against every shape of the other with a generic routine
// (and walks the triangles of a terrain); here the sphere positions are worked
// out once per step, spheres away from the other body are skipped, and terrain
// is read from a height map. Bodies with other shapes still use cannon-es.

const SPHERE = CANNON.Shape.types.SPHERE, PLANE = CANNON.Shape.types.PLANE, TRIMESH = CANNON.Shape.types.TRIMESH;

// Heights of a triangle mesh seen from above, on a regular grid.
export function buildHeightMap(vertices, indices, cells = 320){
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < vertices.length; i += 3){
    x0 = Math.min(x0, vertices[i]); x1 = Math.max(x1, vertices[i]);
    z0 = Math.min(z0, vertices[i + 2]); z1 = Math.max(z1, vertices[i + 2]);
  }
  const n = cells + 1, dx = (x1 - x0) / cells, dz = (z1 - z0) / cells;
  const h = new Float32Array(n * n).fill(NaN);
  for (let t = 0; t < indices.length; t += 3){
    const [a, b, c] = [indices[t] * 3, indices[t + 1] * 3, indices[t + 2] * 3];
    const ax = vertices[a], ay = vertices[a + 1], az = vertices[a + 2];
    const bx = vertices[b], by = vertices[b + 1], bz = vertices[b + 2];
    const cx = vertices[c], cy = vertices[c + 1], cz = vertices[c + 2];
    const det = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
    if (Math.abs(det) < 1e-12) continue;
    const i0 = Math.max(0, Math.ceil((Math.min(ax, bx, cx) - x0) / dx - 1e-6)), i1 = Math.min(cells, Math.floor((Math.max(ax, bx, cx) - x0) / dx + 1e-6));
    const j0 = Math.max(0, Math.ceil((Math.min(az, bz, cz) - z0) / dz - 1e-6)), j1 = Math.min(cells, Math.floor((Math.max(az, bz, cz) - z0) / dz + 1e-6));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++){
      const x = x0 + i * dx, z = z0 + j * dz;
      const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / det, v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / det;
      if (u < -1e-5 || v < -1e-5 || u + v > 1 + 1e-5) continue;
      const y = u * ay + v * by + (1 - u - v) * cy, k = j * n + i;
      if (!(h[k] >= y)) h[k] = y;
    }
  }
  // Writes [height, slope along x, slope along z]; false outside the terrain.
  function sample(x, z, out){
    const fx = (x - x0) / dx, fz = (z - z0) / dz;
    if (!(fx >= 0 && fz >= 0 && fx <= cells && fz <= cells)) return false;
    const i = Math.min(cells - 1, fx | 0), j = Math.min(cells - 1, fz | 0), u = fx - i, v = fz - j, k = j * n + i;
    const a = h[k], b = h[k + 1], c = h[k + n], d = h[k + n + 1];
    out[0] = (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
    out[1] = ((b - a) * (1 - v) + (d - c) * v) / dx;
    out[2] = ((c - a) * (1 - u) + (d - b) * u) / dz;
    return out[0] === out[0]; // not NaN
  }
  return { sample };
}

export function useFastContacts(world){
  const np = world.narrowphase, original = np.getContacts.bind(np);
  const cache = new WeakMap(); // body → its spheres in world space
  let stamp = 0;

  function spheresOf(body){
    let c = cache.get(body);
    if (!c || c.n !== body.shapes.length){
      c = { n: body.shapes.length, all: body.shapes.length > 0 && body.shapes.every(s => s.type === SPHERE), stamp: 0,
        p: new Float64Array(body.shapes.length * 4), lo: [0, 0, 0], hi: [0, 0, 0] };
      cache.set(body, c);
    }
    if (c.all && c.stamp !== stamp){
      c.stamp = stamp;
      const { x, y, z, w } = body.quaternion, b = body.position, { p, lo, hi } = c;
      const m = [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)];
      lo.fill(Infinity); hi.fill(-Infinity);
      for (let i = 0; i < c.n; i++){
        const o = body.shapeOffsets[i], r = body.shapes[i].radius, k = i * 4;
        p[k] = b.x + m[0] * o.x + m[1] * o.y + m[2] * o.z;
        p[k + 1] = b.y + m[3] * o.x + m[4] * o.y + m[5] * o.z;
        p[k + 2] = b.z + m[6] * o.x + m[7] * o.y + m[8] * o.z;
        p[k + 3] = r;
        for (let q = 0; q < 3; q++){ if (p[k + q] - r < lo[q]) lo[q] = p[k + q] - r; if (p[k + q] + r > hi[q]) hi[q] = p[k + q] + r; }
      }
    }
    return c;
  }

  // One contact: (nx,ny,nz) points from body a to body b; pa and pb are the
  // touching points on each.
  function contact(a, b, sa, sb, nx, ny, nz, ax, ay, az, bx, by, bz){
    const c = np.createContactEquation(a, b, sa, sb);
    c.ni.set(nx, ny, nz);
    c.ri.set(ax - a.position.x, ay - a.position.y, az - a.position.z);
    c.rj.set(bx - b.position.x, by - b.position.y, bz - b.position.z);
    np.result.push(c);
    np.createFrictionEquationsFromContact(c, np.frictionResult);
  }

  const near = [];
  function sphereSphere(a, b, A, B){
    const P = A.p, Q = B.p;
    near.length = 0;
    for (let j = 0; j < B.n; j++){
      const k = j * 4, r = Q[k + 3];
      if (Q[k] + r >= A.lo[0] && Q[k] - r <= A.hi[0] && Q[k + 1] + r >= A.lo[1] && Q[k + 1] - r <= A.hi[1] && Q[k + 2] + r >= A.lo[2] && Q[k + 2] - r <= A.hi[2]) near.push(k);
    }
    if (!near.length) return;
    for (let i = 0; i < A.n; i++){
      const e = i * 4, x = P[e], y = P[e + 1], z = P[e + 2], r = P[e + 3];
      for (let j = 0; j < near.length; j++){
        const k = near[j], dx = Q[k] - x, dy = Q[k + 1] - y, dz = Q[k + 2] - z, s = Q[k + 3], d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > (r + s) * (r + s)) continue;
        const d = Math.sqrt(d2), nx = d ? dx / d : 0, ny = d ? dy / d : 1, nz = d ? dz / d : 0;
        contact(a, b, a.shapes[i], b.shapes[k / 4], nx, ny, nz, x + nx * r, y + ny * r, z + nz * r, Q[k] - nx * s, Q[k + 1] - ny * s, Q[k + 2] - nz * s);
      }
    }
  }

  const up = new CANNON.Vec3(), Z = new CANNON.Vec3(0, 0, 1);
  function spherePlane(a, ground, A){
    ground.quaternion.vmult(Z, up);
    const g = ground.position;
    for (let i = 0; i < A.n; i++){
      const e = i * 4, x = A.p[e], y = A.p[e + 1], z = A.p[e + 2], r = A.p[e + 3];
      const d = (x - g.x) * up.x + (y - g.y) * up.y + (z - g.z) * up.z;
      if (d <= r) contact(a, ground, a.shapes[i], ground.shapes[0], -up.x, -up.y, -up.z, x - up.x * r, y - up.y * r, z - up.z * r, x - up.x * d, y - up.y * d, z - up.z * d);
    }
  }

  const at = [0, 0, 0];
  function sphereTerrain(a, terrain, shape, x, y, z, r){
    if (!terrain.heightMap.sample(x, z, at)) return;
    const len = Math.hypot(at[1], 1, at[2]), nx = -at[1] / len, ny = 1 / len, nz = -at[2] / len;
    const d = (y - at[0]) * ny; // distance to the surface's tangent plane
    if (d <= r) contact(a, terrain, shape, terrain.shapes[0], -nx, -ny, -nz, x - nx * r, y - ny * r, z - nz * r, x - nx * d, y - ny * d, z - nz * d);
  }

  const slow1 = [], slow2 = [], fast = [];
  np.getContacts = (p1, p2, w, result, oldContacts, frictionResult, frictionPool) => {
    stamp++;
    slow1.length = slow2.length = fast.length = 0;
    for (let k = 0; k < p1.length; k++){
      let a = p1[k], b = p2[k];
      if (!spheresOf(a).all) [a, b] = [b, a];
      const other = b.shapes.length === 1 ? b.shapes[0].type : 0;
      if (spheresOf(a).all && (spheresOf(b).all || other === PLANE || (other === TRIMESH && b.heightMap))){
        // Two bodies that can't be moved have nothing to resolve.
        if (a.type === CANNON.Body.DYNAMIC || b.type === CANNON.Body.DYNAMIC) fast.push(a, b);
      } else { slow1.push(p1[k]); slow2.push(p2[k]); }
    }
    original(slow1, slow2, w, result, oldContacts, frictionResult, frictionPool); // also sets up the pools
    np.currentContactMaterial = w.defaultContactMaterial;
    for (let k = 0; k < fast.length; k += 2){
      const a = fast[k], b = fast[k + 1], A = spheresOf(a), B = spheresOf(b);
      if (B.all) sphereSphere(a, b, A, B);
      else if (b.heightMap) for (let i = 0; i < A.n; i++) sphereTerrain(a, b, a.shapes[i], A.p[i * 4], A.p[i * 4 + 1], A.p[i * 4 + 2], A.p[i * 4 + 3]);
      else spherePlane(a, b, A);
    }
  };

  // Spheres of mixed bodies (KREATV) on terrain.
  const trimesh = np.sphereTrimesh;
  np.sphereTrimesh = function(si, sj, xi, xj, qi, qj, bi, bj, ...rest){
    if (!bj.heightMap) return trimesh.call(this, si, sj, xi, xj, qi, qj, bi, bj, ...rest);
    if (!rest[2]) sphereTerrain(bi, bj, si, xi.x, xi.y, xi.z, si.radius);
  };
}
