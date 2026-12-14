import { expect, it } from 'vitest';
import { CELL, heightPicture, waterSurface, type Terrain } from '../src/three/terrain';

function strip(values: number[]): Terrain {
  return { cols: values.length / 2 - 1, rows: 1, heights: new Float32Array(values), at: () => 0 };
}

it('preserves wet corners on both rows and skips the dry gap', () => {
  const terrain = strip([0, -2, 0, 0, 0, 0, 0, 0, 0, -3]);
  const mesh = waterSurface(terrain, -2);
  expect(mesh.index?.count).toBe(12);
  const { position, normal } = mesh.attributes;
  expect([0, 1, 4, 5].map(i => position.getX(i))).toEqual([0, 2 * CELL, 3 * CELL, 4 * CELL]);
  expect(normal.getY(0)).toBe(1);
  expect(waterSurface(terrain, -4).index?.count).toBe(0);
});

it('shares one height texture per terrain between water and grass', () => {
  const terrain = strip([0, 1, 2, 3]);
  const picture = heightPicture(terrain);
  expect(heightPicture(terrain).lie).toBe(picture.lie);
  expect(heightPicture(strip([1, 1, 1, 1])).lie).not.toBe(picture.lie);
});
