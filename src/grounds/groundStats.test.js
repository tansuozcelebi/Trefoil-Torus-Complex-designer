import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { getGroundStats } from './groundStats.js';
import { createFunnel } from './funnel.js';
import { createRoom } from './room.js';

describe('getGroundStats', () => {
  it('counts a single plane', () => {
    expect(getGroundStats(new THREE.Mesh(new THREE.PlaneGeometry(1, 1)))).toEqual({ vertices: 4, faces: 2 });
  });
  it('adds up the meshes of a group', () => {
    expect(getGroundStats(createRoom(0).mesh)).toEqual({ vertices: 28, faces: 14 });
  });
  it('ignores the funnel guide lines', () => {
    const { mesh } = createFunnel(0);
    expect(getGroundStats(mesh).vertices).toBe(mesh.geometry.attributes.position.count);
  });
  it('returns null without a ground', () => {
    expect(getGroundStats(undefined)).toBeNull();
  });
});
