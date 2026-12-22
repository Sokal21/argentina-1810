import { expect, it } from 'vitest';
import { touchTarget } from '../src/machi/touchTarget';
import { BOLT_RANGE } from '../src/machi/data';

const at = { x: 0, y: 0 };
const foe = (x: number, y: number) => ({ ground: { x, y }, alive: true });
const exposed = (f: ReturnType<typeof foe>) => f.alive;
const right = { x: 1, y: 0 };

it('keeps the chosen enemy when another crosses closer, until a new press', () => {
  const a = foe(120, 0), b = foe(60, 0);
  expect(touchTarget(at, [b, a], exposed, a)).toBe(a);
  expect(touchTarget(at, [b, a], exposed)).toBe(b);
});

it('acquires along the drag, tolerates small changes and releases into free aim', () => {
  const a = foe(100, 10), b = foe(0, -60);
  expect(touchTarget(at, [a, b], exposed, undefined, right)).toBe(a);
  a.ground.y = 40;
  expect(touchTarget(at, [a, b], exposed, a, right)).toBe(a);
  expect(touchTarget(at, [a, b], exposed, a, {x: 0, y: -1})).toBe(b);
  expect(touchTarget(at, [a, b], exposed, a, {x: -1, y: 0})).toBeUndefined();
});

it('replaces dead, removed and out-of-range enemies', () => {
  const a = foe(60, 0), b = foe(100, 0);
  expect(touchTarget(at, [b], exposed, a)).toBe(b);
  a.alive = false;
  expect(touchTarget(at, [a, b], exposed, a)).toBe(b);
  a.alive = true;
  a.ground.x = BOLT_RANGE + 1;
  expect(touchTarget(at, [a, b], exposed, a)).toBe(b);
});
