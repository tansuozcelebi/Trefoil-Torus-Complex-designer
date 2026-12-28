import { describe, it, expect } from 'vitest';
import { shutterFraction } from './cinematic.js';

describe('shutterFraction', () => {
  it('covers most of a 60 fps frame and never more than one frame', () => {
    expect(shutterFraction(1 / 60)).toBeCloseTo(0.8);
    expect(shutterFraction(1 / 240)).toBeCloseTo(0.8);
  });
  it('keeps the exposure time constant at low frame rates', () => {
    expect(shutterFraction(1 / 15)).toBeCloseTo(0.2);
    expect(shutterFraction(0)).toBe(0);
  });
});
