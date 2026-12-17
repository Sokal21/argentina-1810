import { expect, it } from 'vitest';
import { reachesOrb } from '../src/machi/ultimate';

const orb = { x: 100, y: 100 };

it('collects at the shadow and across the full vertical bob of the 3D glow', () => {
  for (const y of [77, 81, 84, 100, 114]) expect(reachesOrb(orb, { x: 100, y })).toBe(true);
  expect(reachesOrb(orb, { x: 100, y: 115 })).toBe(false);
});

it('widens the pickup radius a little and keeps the Küyen multiplier', () => {
  expect(reachesOrb(orb, { x: 128, y: 100 })).toBe(true);
  expect(reachesOrb(orb, { x: 129, y: 100 })).toBe(false);
  expect(reachesOrb(orb, { x: 156, y: 100 }, 2)).toBe(true);
  expect(reachesOrb(orb, { x: 157, y: 100 }, 2)).toBe(false);
});
