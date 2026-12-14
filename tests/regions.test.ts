import { expect, it } from 'vitest';
import { vadoDeLasVizcachas as map } from '../src/world/maps/vado';
import { middle, zoneAt } from '../src/world/zones';
import { landing, regions, regionMaps } from '../src/three/regions';
import { LOOK, STAGE_FIVE, TINIEBLAS, STAGE_EIGHT, STAGE_NINE, STAGE_14A } from '../src/three/look';

it('has one valid arrival for every zone, even when the preferred spot is occupied', () => {
  expect(Object.keys(regions).sort()).toEqual(Object.keys(map.zones).sort());
  for (const [key, region] of Object.entries(regions)) {
    const at = middle(region.at);
    expect(landing(key, [], () => false)).toEqual(at);
    const alternate = landing(key, [{ ...at, hw: 28, hh: 14 }], () => false)!;
    expect(alternate).not.toEqual(at);
    expect(zoneAt(map, alternate.x, alternate.y)).toBe(map.zones[key]);
  }
  expect(landing('P', [], () => true)).toBeNull();
});

it('preserves village colours and restricts burn marks to the battlefield', () => {
  const { palette, detail } = regionMaps(map);
  const at = (key: string) => {
    const [x, y] = regions[key].at;
    return (Math.round(x) + Math.round(y) * map.plots[0].length) * 4;
  };
  expect(Array.from(palette.image.data!.slice(at('P'), at('P') + 4))).toEqual([128, 128, 128, 0]);
  for (const key of Object.keys(regions)) expect(detail.image.data![at(key)]).toBe(key === 'B' ? 255 : 0);
  expect(regionMaps({ ...map, name: 'Otro mapa' }).active).toBe(false);
});

it('keeps stage five controls when switching regional colour on', () => {
  expect(TINIEBLAS).toEqual({ ...STAGE_FIVE, regional: 1 });
});

it('changes only the character controls for stage eight', () => {
  expect(STAGE_EIGHT).toEqual({ ...TINIEBLAS, fabrics: 0.8, finishDetail: 0.85, bootShade: 0.75 });
  expect(STAGE_NINE).toEqual({ ...STAGE_EIGHT, combatFX: 0.9 });
  expect(STAGE_NINE).toMatchObject({ grade: 0, vignette: 0.7, ordered: 0.6 });
  expect(STAGE_14A).toMatchObject({ grade: 0.85, vignette: 0.08, ordered: 0.78 });
  expect(LOOK).toMatchObject({ ...STAGE_14A, rim: 0.15, poseFps: 0 });
});
