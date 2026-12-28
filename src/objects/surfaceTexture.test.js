import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { SURFACE_DEFAULTS, surfaceParamsFrom, uvMatrix, isSupportedImage, mappingUniforms, updateMapping, applyMapping, UV_MODES } from './surfaceTexture.js';

const at = (P, u, v) => { const r = new THREE.Vector3(u, v, 1).applyMatrix3(uvMatrix({ ...SURFACE_DEFAULTS, ...P })); return [r.x, r.y]; };

describe('object textures', () => {
  it('leaves the image alone by default', () => {
    const [u, v] = at({}, 0.2, 0.7);
    expect(u).toBeCloseTo(0.2); expect(v).toBeCloseTo(0.7);
  });
  it('repeats and rotates about the image centre', () => {
    expect(at({ uvRepeatU: 3, uvRotation: 40 }, 0.5, 0.5)[0]).toBeCloseTo(0.5);
    const [u, v] = at({ uvRotation: 90 }, 1, 0.5);
    expect(u).toBeCloseTo(0.5); expect(v).toBeCloseTo(0);
  });
  it('fills in missing settings of older presets', () => {
    expect(surfaceParamsFrom({ transmission: 0.5 })).toEqual({ ...SURFACE_DEFAULTS, transmission: 0.5 });
  });
  it('accepts JPG and PNG only', () => {
    expect(isSupportedImage({ type: 'image/png' })).toBe(true);
    expect(isSupportedImage({ type: 'image/jpeg' })).toBe(true);
    expect(isSupportedImage({ type: 'image/svg+xml' })).toBe(false);
  });
  it('falls back to box mapping on shapes without UVs', () => {
    const g = new THREE.BoxGeometry(2, 4, 2), u = mappingUniforms();
    updateMapping(u, { ...SURFACE_DEFAULTS, uvMode: 'UV' }, g);
    expect(u.tcMode.value).toBe(UV_MODES.indexOf('UV'));
    expect(u.tcSize.value.y).toBe(4);
    g.deleteAttribute('uv');
    updateMapping(u, { ...SURFACE_DEFAULTS, uvMode: 'UV' }, g);
    expect(u.tcMode.value).toBe(UV_MODES.indexOf('Box'));
  });
  it('still finds the shader chunks it replaces', () => {
    const { vertexShader, fragmentShader } = THREE.ShaderLib.physical;
    const s = { uniforms: {}, vertexShader, fragmentShader };
    applyMapping(s, mappingUniforms());
    expect(s.vertexShader).toContain('vTcPos = position');
    expect(s.fragmentShader).toContain('diffuseColor *= tcColor');
  });
});
