import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { DRAWINGS, SHEET } from '../src/three/plantAtlas';
import { drawnTall, PlantCards } from '../src/three/plantCards';
import { vadoDeLasVizcachas as map } from '../src/world/maps/vado';
import { plantCountry } from '../src/world/plants';
import { mobileFile } from '../tools/mobileAssets';

const FILE = 'campo/3d/plantas.png';

it('has every drawing whole on the sheet, clear of the others', () => {
  const png = readFileSync('assets/' + FILE);
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([SHEET.width, SHEET.height]);
  const all = Object.values(DRAWINGS).flatMap(({ drawings }) => drawings);
  for (const [x, y, w, h] of all) {
    expect(Math.min(x, y, w, h)).toBeGreaterThan(0);
    expect(x + w).toBeLessThan(SHEET.width);
    expect(y + h).toBeLessThan(SHEET.height);
    const over = all.filter(([a, b, c, d]) => a <= x + w && a + c >= x && b <= y + h && b + d >= y);
    expect(over).toHaveLength(1);
  }
});

it('draws every plant of the vado but the ombú, which has a model', () => {
  for (const kind of new Set(plantCountry(map).map(p => p.kind))) {
    expect(PlantCards.has(kind), kind).toBe(!kind.startsWith('ombu'));
    if (PlantCards.has(kind)) expect(drawnTall(kind)).toBeGreaterThan(50);
  }
});

it('ships the sheet with the app', () => expect(mobileFile(FILE)).toBe(true));
