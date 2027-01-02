import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { groupModelFiles, flattenModel, registerModel } from './models.js';
import { buildShapeGeometry, getShapeParams } from './shapes.js';

const file = (name) => ({ name });

describe('groupModelFiles', () => {
  it('gives each model its material and texture files', () => {
    const { models, unsupported } = groupModelFiles(['a.OBJ', 'a.mtl', 'wood.JPG', 'b.stl', 'notes.txt'].map(file));
    expect(models.map(m => m.files.map(f => f.name))).toEqual([['a.OBJ', 'a.mtl', 'wood.JPG'], ['b.stl']]);
    expect(unsupported.map(f => f.name)).toEqual(['notes.txt']);
  });
  it('reports a picture dropped without a model', () => {
    expect(groupModelFiles([file('photo.png')]).unsupported).toHaveLength(1);
  });
});

describe('flattenModel', () => {
  const red = new THREE.MeshPhongMaterial({ color: 0xff0000 }), blue = new THREE.MeshStandardMaterial({ color: 0x0000ff });
  function scene(){
    const root = new THREE.Group();
    const a = new THREE.Mesh(new THREE.BoxGeometry(100, 100, 100), red); a.position.x = 500;
    const b = new THREE.Mesh(new THREE.BoxGeometry(100, 100, 100).toNonIndexed(), blue); b.scale.x = -1; // mirrored
    const c = new THREE.Mesh(new THREE.SphereGeometry(20), red);
    const hidden = new THREE.Mesh(new THREE.BoxGeometry(9999, 1, 1), red); hidden.visible = false;
    root.add(a, b, c, hidden);
    return root;
  }
  it('merges the parts by material, centred and at a common size', () => {
    const { geometry, materials, triangles } = flattenModel(scene());
    expect(materials).toHaveLength(2);
    expect(geometry.groups).toHaveLength(2);
    expect(materials.every(m => m.isMeshStandardMaterial)).toBe(true);
    expect(triangles).toBe(geometry.index.count / 3);
    const size = geometry.boundingBox.getSize(new THREE.Vector3());
    expect(size.x).toBeCloseTo(4, 4);
    expect(geometry.boundingBox.getCenter(new THREE.Vector3()).length()).toBeLessThan(1e-4);
  });
  it('keeps every face pointing outwards, also on mirrored parts', () => {
    const root = new THREE.Group(), m = new THREE.Mesh(new THREE.BoxGeometry(1, 2, 3), blue);
    m.scale.set(-1, 1, 1); root.add(m);
    const { geometry: g } = flattenModel(root);
    const [A, B, C, N] = [0, 1, 2, 3].map(() => new THREE.Vector3());
    for (let i = 0; i < g.index.count; i += 3){
      [A, B, C].forEach((v, k) => v.fromBufferAttribute(g.attributes.position, g.index.getX(i + k)));
      N.crossVectors(B.clone().sub(A), C.clone().sub(A));
      expect(N.dot(A.clone().add(B).add(C))).toBeGreaterThan(0);
    }
  });
  it('rejects files without a surface', () => {
    expect(() => flattenModel(new THREE.Group())).toThrow('no surface');
  });
  it('shares the geometry between copies and clones it only when resized', () => {
    const model = registerModel('t1', { ...flattenModel(scene()), original: true });
    const base = { objectType: 'Model', modelId: 't1', a: 2, b: 1, p: 2, q: 3 };
    expect(buildShapeGeometry(base).geometry).toBe(model.geometry);
    const big = buildShapeGeometry({ ...base, a: 4, scaleY: 2 }).geometry;
    expect(big).not.toBe(model.geometry);
    big.computeBoundingBox();
    expect(big.boundingBox.max.x).toBeCloseTo(4, 4);
    model.geometry.computeBoundingBox();
    expect(model.geometry.boundingBox.max.x).toBeCloseTo(2, 4);
    expect(getShapeParams('Model').has('scaleX')).toBe(true);
  });
});
