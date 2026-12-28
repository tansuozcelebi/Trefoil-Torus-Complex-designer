import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { VIEW_DIRS } from './surfaceReflection.js';

describe('surface reflection views', () => {
  it('has a view within 45 degrees of every ray that climbs from the ground', () => {
    for (let el = 0; el <= 90; el += 5) for (let az = 0; az < 360; az += 5){
      const e = el * Math.PI / 180, a = az * Math.PI / 180;
      const from = new THREE.Vector3(Math.cos(e) * Math.sin(a), -Math.sin(e), Math.cos(e) * Math.cos(a));
      const best = Math.min(...VIEW_DIRS.map(d => d.angleTo(from)));
      expect(best).toBeLessThan(Math.PI / 4);
    }
  });
});
