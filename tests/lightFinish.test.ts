import { expect, it } from 'vitest';
import { EyeAdaptation } from '../src/three/lightFinish';
import { LOOK, STAGE_14A, STAGE_14B } from '../src/three/look';

it('keeps preview effects optional and restores all four when switching back', () => {
  expect({ ...LOOK, ...STAGE_14B, ...STAGE_14A }).toEqual(LOOK);
  expect(LOOK).toMatchObject({ fireGlow: 0, spiritGlow: 0, roomTone: 0, adaptation: 0 });
});

it('adjusts to a doorway in both directions, without a flash on resume', () => {
  const eye = new EyeAdaptation();
  expect(eye.sample(0, 0, 0)).toBe(1);
  for (let i = 1; i < 18; i++) eye.sample(i/60, i/18, 0);
  expect(eye.sample(0.3, 1, 0)).toBeLessThan(0.92);
  expect(eye.sample(0.8, 1, 0)).toBeCloseTo(1, 1);
  expect(eye.sample(0.9, 0.5, 0)).toBeGreaterThan(1);
  expect(eye.sample(2, 0, 0)).toBe(1);
});

it('limits canopy compensation and suppresses it indoors', () => {
  const eye = new EyeAdaptation();
  expect(eye.sample(0, 0, 1)).toBeCloseTo(1.034);
  expect(eye.sample(1, 1, 1)).toBe(1);
});
