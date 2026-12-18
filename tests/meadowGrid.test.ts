import { expect, it } from 'vitest';
import { Vector2 } from 'three';
import { trimRing } from '../src/three/meadowGrid';

it('preserves world cells and draw order as the meadow wraps in either direction', () => {
  const gap = new Vector2();
  for (const size of [13, 136, 173]) {
    const slots = Array.from({length: size}, (_, i) => i);
    for (let origin = -size; origin <= size; origin++) {
      const cell = (slot: number) => origin + ((slot - origin) % size + size) % size;
      for (const [low, high] of [[0, 0], [8, 0], [1, 7], [3, 3]]) {
        const kept = trimRing(gap, size, origin, low, high);
        const compact = slots.slice(0, kept).map(i => cell(i >= gap.x ? i + gap.y : i));
        expect(compact).toEqual(slots.map(cell).filter(x => x >= origin + low && x < origin + size - high));
      }
    }
  }
});
