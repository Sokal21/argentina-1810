import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { plantShape } from '../src/three/plantShapes';
import { vadoDeLasVizcachas as map } from '../src/world/maps/vado';
import { plantCountry } from '../src/world/plants';

/** The most triangles a plant may have: hundreds are seen at once, each drawn for its shadow too. */
const MOST: Record<string, number> = { tala: 2400, tuna: 1800, cardo: 1200 };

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
    const corners = shape!.index!.count, whole = shape!.userData.whole as number;
    expect(whole / 3, kind).toBeLessThan(MOST[kind] ?? 1100);
    // The light one, for shadows and slow phones, is lighter; corners are shared.
    expect((corners - whole) / whole, kind).toBeLessThan(0.85);
    expect(shape!.getAttribute('position').count, kind).toBeLessThan(corners * 0.75);
    for (const name of ['position', 'normal', 'color', 'tufted']) {
      expect(Array.from(shape!.getAttribute(name).array).every(Number.isFinite), kind + ' ' + name).toBe(true);
    }
  }
});

it('is closed all round: every face has its front outward, or another to its back', () => {
  for (const kind of ['cortadera', 'cardo', 'tuna', 'maiz', 'tala', 'junco']) {
    const shape = plantShape(kind)!, at = shape.getAttribute('position'), facing = shape.getAttribute('normal'), index = shape.index!;
    const corner = (i: number) => new Vector3().fromBufferAttribute(at, index.getX(i));
    const faces = new Set<string>();
    for (let i = 0; i < index.count; i += 3) faces.add([0, 1, 2].map(k => index.getX(i + k)).join());
    let inward = 0;
    for (let i = 0; i < index.count; i += 3) {
      const [a, b, c] = [0, 1, 2].map(k => index.getX(i + k));
      if ([[a, c, b], [c, b, a], [b, a, c]].some(back => faces.has(back.join()))) continue;
      const out = corner(i + 1).sub(corner(i)).cross(corner(i + 2).sub(corner(i)));
      const lit = [a, b, c].reduce((n, k) => n.add(new Vector3().fromBufferAttribute(facing, k)), new Vector3());
      if (out.length() > 1e-4 && out.dot(lit) < 0) inward++;
    }
    expect(inward, kind).toBe(0);
  }
});

it('grows the same plant every time', () => {
  expect(plantShape('tala')!.getAttribute('position').array).toEqual(plantShape('tala')!.getAttribute('position').array);
});
