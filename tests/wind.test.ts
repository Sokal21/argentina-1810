import { expect, it } from 'vitest';
import { Vector3 } from 'three';
import { Wind } from '../src/three/wind';
import { LOOK, STAGE_FOUR } from '../src/three/look';

it('lets the grass spring back behind the walker while keeping the current spot down', () => {
  const wind = new Wind();
  wind.step(0.08, new Vector3(20, 4, 30));
  const past = wind.trail[1];
  expect(past.toArray()).toEqual([20, 30, 1]);
  const now = new Vector3(65, 12, 30);
  wind.step(0.55, now);
  expect(past.z).toBeCloseTo(0.5);
  wind.step(0.56, now);
  expect(past.z).toBe(0);
  expect(wind.trail[0].toArray()).toEqual([65, 30, 1]);
});

it('keeps the trail bounded and clears it when the character changes location abruptly', () => {
  const wind = new Wind();
  const slots = wind.trail.length;
  for (let i = 0; i < 100; i++) wind.step(0.08, new Vector3(i, 0, 0));
  expect(wind.trail.length).toBe(slots);
  wind.step(0.05, new Vector3(700, 0, 900));
  expect(wind.trail.every(p => !p.z || p.x === 700)).toBe(true);
});

it('can restore the previous movement without altering the terrain', () => {
  const wind = new Wind();
  wind.apply(LOOK, 2);
  expect(wind.uniforms.flatten.value).toBeGreaterThan(0);
  wind.apply({ ...LOOK, ...STAGE_FOUR }, 3);
  expect(wind.uniforms.flatten.value).toBe(0);
  expect(wind.uniforms.brush.value).toBe(0);
  expect(wind.uniforms.windPower.value).toBe(0);
  expect(STAGE_FOUR.soil).toBe(LOOK.soil);
});

it('keeps nearby feet on the ground plane and forgets departing actors', () => {
  const wind = new Wind();
  const actors = Array.from({ length: 24 }, (_, i) => ({ x: 24 - i, y: 5 }));
  const hero = { x: 0, y: 0 };
  wind.nearby(actors, hero);
  const { nearbyCount, nearbyXZ } = wind.uniforms;
  expect(nearbyCount.value).toBe(nearbyXZ.value.length);
  expect(nearbyXZ.value[0].toArray()).toEqual([1, 10]);
  wind.nearby([{ x: 3000, y: 5 }], hero);
  expect(nearbyCount.value).toBe(0);
});

it('bounds the grass calculation to active prints and resets on a jump', () => {
  const wind = new Wind();
  const bounds = wind.uniforms.trailBounds.value;
  wind.step(0.08, new Vector3(20, 0, 30));
  wind.step(0.08, new Vector3(65, 0, 15));
  expect(bounds.toArray()).toEqual([0, -5, 85, 50]);
  wind.step(1.2, new Vector3(65, 0, 15));
  expect(bounds.toArray()).toEqual([45, -5, 85, 35]);
  wind.step(0.02, new Vector3(500, 0, 10));
  expect(bounds.toArray()).toEqual([480, -10, 520, 30]);
});

it('bounds the 12 selected actors in world space including the full tree contact radius', () => {
  const wind = new Wind();
  const actors = Array.from({ length: 13 }, (_, i) => ({ x: -5 + i, y: 2 * i }));
  const hero = { x: 0, y: 0 };
  wind.nearby(actors, hero);
  const bounds = wind.uniforms.nearbyBounds!.value;
  expect(bounds.toArray()).toEqual([-48, -43, 49, 87]);
  wind.nearby([], hero);
  expect(bounds.toArray()).toEqual([0, 0, 0, 0]);
});
