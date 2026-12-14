import { expect, it } from 'vitest';
import { AMBIENCES, LOOK, STAGE_FOUR, STAGE_THREE } from '../src/three/look';

it('compares the two terrain styles without changing the light or animation', () => {
  expect(LOOK.soil).toBe(1);
  expect(STAGE_THREE.soil).toBe(0);
  expect({ ...STAGE_FOUR, ...STAGE_THREE }).toEqual({ ...STAGE_FOUR, soil: 0 });
  for (const preset of Object.values(AMBIENCES)) {
    const custom = { ...LOOK, paths: 0.65, pebbles: 0.2, cover: 0.5, ...preset };
    expect(custom).toMatchObject({ soil: 1, paths: 0.65, pebbles: 0.2, cover: 0.5 });
  }
});
