import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { createPhysics } from './physics.js';
import { buildHeightMap } from './contacts.js';
import { createFunnel } from '../grounds/funnel.js';
import { buildKreaTvGeometry } from '../objects/kreatv.js';

const ring = { spheres: Array.from({ length: 48 }, (_, i) => ({ x: 2 * Math.cos(i * 0.1309), y: 0, z: 2 * Math.sin(i * 0.1309), r: 0.35 })) };
const object = (x, y, z) => { const m = new THREE.Object3D(); m.position.set(x, y, z); return m; };
const run = (p, seconds, fps = 60) => { for (let i = 0; i < seconds * fps; i++) p.step(1 / fps); };

describe('physics', () => {
  it('falls at the same speed at any frame rate', () => {
    const heights = [60, 20, 10, 5].map(fps => {
      const p = createPhysics(0), m = object(0, 10, 0);
      p.addBody(m, ring); run(p, 0.6, fps);
      return m.position.y;
    });
    heights.forEach(y => expect(y).toBeCloseTo(heights[0], 1));
    expect(heights[0]).toBeLessThan(5.2); // no slow motion: about 5 units in 0.6 s
  });
  it('comes to rest on the ground', () => {
    const p = createPhysics(0), m = object(0, 4, 0);
    p.addBody(m, ring); run(p, 4);
    expect(m.position.y).toBeCloseTo(0.35, 1);
    expect(p.links[0].body.velocity.length()).toBeLessThan(0.05);
  });
  it('stacks objects instead of letting them pass through each other', () => {
    const p = createPhysics(0), a = object(0, 1, 0), b = object(0, 4, 0);
    p.addBody(a, ring); p.addBody(b, ring); run(p, 4);
    expect(b.position.y - a.position.y).toBeGreaterThan(0.5);
  });
  it('keeps objects on the funnel, also after a long fall', () => {
    const p = createPhysics(0), f = createFunnel(0), m = object(6, 40, 3);
    p.setTerrain(f.collider.vertices, f.collider.indices);
    p.addBody(m, ring); run(p, 8);
    expect(m.position.y).toBeLessThan(0);
    expect(m.position.y).toBeGreaterThan(-9);
  });
  it('lets KREATV (boxes and spheres) rest on flat and curved ground', () => {
    const spec = buildKreaTvGeometry({}).userData.collider;
    for (const funnel of [false, true]){
      const p = createPhysics(0), m = object(0, 6, 0);
      if (funnel){ const f = createFunnel(0); p.setTerrain(f.collider.vertices, f.collider.indices); }
      p.addBody(m, spec); run(p, 5);
      expect(m.position.y).toBeGreaterThan(funnel ? -9 : 0);
      expect(m.position.y).toBeLessThan(5);
    }
  });
  it('sinks slowly in water', () => {
    const speed = (water) => { const p = createPhysics(-50), m = object(0, -2, 0); p.setWater(water); p.addBody(m, ring); run(p, 1); return -p.links[0].body.velocity.y; };
    expect(speed(0)).toBeGreaterThan(0.5);
    expect(speed(0)).toBeLessThan(speed(null) / 3);
  });
});

describe('buildHeightMap', () => {
  it('reads heights and slopes, and nothing outside', () => {
    const map = buildHeightMap([0, 0, 0, 10, 5, 0, 0, 0, 10, 10, 5, 10], [0, 1, 2, 1, 3, 2], 20), out = [];
    expect(map.sample(4, 7, out)).toBe(true);
    expect(out[0]).toBeCloseTo(2, 4); expect(out[1]).toBeCloseTo(0.5, 4); expect(out[2]).toBeCloseTo(0, 4);
    expect(map.sample(11, 5, out)).toBe(false);
  });
});
