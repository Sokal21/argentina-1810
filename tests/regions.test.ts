import { expect, it } from 'vitest';
import { vadoDeLasVizcachas as map } from '../src/world/maps/vado';
import { middle, zoneAt } from '../src/world/zones';
import { landing, regions, regionMaps } from '../src/three/regions';
import { LOOK, STAGE_FIVE } from '../src/three/look';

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
  expect({ ...LOOK, ...STAGE_FIVE }).toEqual({ ...LOOK, regional: 0 });
});
