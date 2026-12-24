import { expect, it } from 'vitest';
import { plantShape } from '../src/three/plantShapes';
import { vadoDeLasVizcachas as map } from '../src/world/maps/vado';
import { plantCountry } from '../src/world/plants';

/** The most triangles a plant may have: hundreds are seen at once, each drawn for its shadow too. */
const MOST: Record<string, number> = { tala: 1900, tuna: 1800, cardo: 800 };

it('has a shape with body for every plant of the vado but the ombú, which has a model', () => {
  for (const kind of new Set(plantCountry(map).map(p => p.kind))) {
    const shape = plantShape(kind);
    if (kind.startsWith('ombu')) { expect(shape).toBeUndefined(); continue; }
    shape!.computeBoundingBox();
    const { min, max } = shape!.boundingBox!;
    // Standing on the ground, and as deep as it is wide or nearly: seen from any side it is no card.
    expect(min.y, kind).toBeGreaterThan(-15);
    expect(max.y, kind).toBeGreaterThan(45);
    expect((max.z - min.z) / (max.x - min.x), kind).toBeGreaterThan(0.55);
    const corners = shape!.index!.count;
    expect(corners / 3, kind).toBeLessThan(MOST[kind] ?? 700);
    // Shared between faces, and the shadow made of fewer.
    expect(shape!.getAttribute('position').count, kind).toBeLessThan(corners * 0.7);
    expect(shape!.userData.shade, kind).toBeGreaterThan(corners * 0.4);
    expect(shape!.userData.shade, kind).toBeLessThanOrEqual(corners);
    for (const name of ['position', 'normal', 'color', 'tufted']) {
      expect(Array.from(shape!.getAttribute(name).array).every(Number.isFinite), kind + ' ' + name).toBe(true);
    }
  }
});

it('grows the same plant every time', () => {
  expect(plantShape('tala')!.getAttribute('position').array).toEqual(plantShape('tala')!.getAttribute('position').array);
});
