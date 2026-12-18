import { expect, it } from 'vitest';
import { CAMP_EXIT, crossroads, destination, intiRun } from '../src/world/maps/intiRun';
import { middle, zoneAt } from '../src/world/zones';

it('connects both marked exits to the starting point', () => {
  const { map } = crossroads();
  const { x, y } = middle(map.start);
  expect(destination(0)).toBeUndefined();
  expect(map.rukas?.map(site => site.variant)).toEqual(['tripo', 'blender', 'tripo', 'blender', 'tripo', 'blender']);
  for (const site of map.rukas ?? []) {
    expect(zoneAt(map, site.x, site.y)?.name).toBe('La loma');
    expect(destination(site.x - x)).toBeUndefined();
  }
  for (const side of [-1, 1]) {
    for (let d = 0; d <= CAMP_EXIT; d += 8) expect(zoneAt(map, x + side * d, y)).toBeDefined();
    expect(destination(side * CAMP_EXIT)).toBe(side < 0 ? 'roca' : 'wekufe');
  }
});

it('keeps the chosen boss and draws distinct, walkable spawn points', () => {
  const { map, layouts } = crossroads();
  for (const boss of ['roca', 'wekufe'] as const) {
    for (const value of [0, 0.4, 0.7, 0.999]) {
      const run = intiRun(boss, layouts, () => value);
      expect(run.boss).toBe(boss);
      expect(run.rooms).toHaveLength(6);
      let cost = 0;
      for (const [i, room] of run.rooms.entries()) {
        expect(room.name).not.toEqual(run.rooms[i - 1]?.name);
        const entry = middle(room.entry);
        const spots = new Set([JSON.stringify(entry)]);
        for (const { x, y } of room.enemies) {
          expect(zoneAt(map, x, y)?.name).toBe(room.name);
          spots.add(JSON.stringify({ x, y }));
        }
        expect(spots.size).toBe(room.enemies.length + 1);
        expect(room.baqueano).toBe(boss === 'roca' && i === 3);
        expect(room.guardian).toBe(boss === 'wekufe' && i === 3);
        if (room.guardian) expect(room.name).toBe('La quebrada');
        if (room.baqueano || room.guardian) {
          expect(room.enemies).toHaveLength(0);
          continue;
        }
        const next = room.enemies.reduce((sum, e) => sum + (e.kind === 'apestado' ? 3 : 1), 0);
        expect(next).toBeGreaterThan(cost);
        cost = next;
      }
    }
  }
});

it('has trees on both sides of every exit and a walkable approach', async () => {
  const { plantTrees } = await import('../src/world/trees');
  const { map, layouts } = crossroads();
  const trees = plantTrees(map, 2);
  for (const { exit, name } of layouts) {
    const gate = trees.filter(t => t.kind === 1 && t.size >= 1 && Math.abs(t.x - exit.x) <= 128 && Math.abs(t.y - exit.y) <= 10);
    expect(gate.filter(t => t.x < exit.x)).toHaveLength(2);
    expect(gate.filter(t => t.x > exit.x)).toHaveLength(2);
    expect(zoneAt(map, exit.x, exit.y + 12)?.name).toBe(name);
  }
});

it('keeps the curved rooms clear of trunks and connects every entry to its exit', async () => {
  const { plantTrees } = await import('../src/world/trees');
  const { map, layouts } = crossroads();
  const inside = plantTrees(map, 2).filter(t => zoneAt(map, t.x, t.y)?.clearing);
  expect(inside).toHaveLength(0);
  for (const { name, entry, exit, spots } of layouts) {
    const start = middle(entry);
    for (let y = start.y; y > exit.y; y -= 8) {
      expect(zoneAt(map, start.x, y)?.name).toBe(name);
    }
    for (const spot of spots) {
      const { x, y } = middle(spot);
      expect(zoneAt(map, x, y)?.name).toBe(name);
    }
    expect(zoneAt(map, start.x + 256, exit.y + 4)).toBeUndefined();
  }
});

it('rounds the camp corners and mixes adult and young araucarias around the lawn', async () => {
  const { plantTrees } = await import('../src/world/trees');
  const { map } = crossroads();
  const { x, y } = middle(map.start);
  for (const side of [-1, 1]) {
    expect(zoneAt(map, x + side * 1100, y + 185)).toBeUndefined();
    expect(zoneAt(map, x + side * 1100, y)?.name).toBe('La loma');
  }
  const lawn = map.zones.F.clearing!;
  const north = lawn.y - lawn.radiusY;
  const edge = plantTrees(map, 2).filter(t => Math.abs(t.x - x) < 1100 && t.y > north - 30 && t.y < north + 150);
  expect(new Set(edge.map(t => t.kind))).toEqual(new Set([0, 1]));
  expect(Math.max(...edge.map(t => t.size)) - Math.min(...edge.map(t => t.size))).toBeGreaterThan(1);
});

it('keeps the hearth between the paths and the raised arrayán, clear of spawn', () => {
  const { map } = crossroads();
  const start = middle(map.start);
  const hearth = map.hearth!;
  expect(zoneAt(map, hearth.x, hearth.y)?.name).toBe('La loma');
  expect(hearth.y).toBeLessThan(start.y - 40);
  expect(hearth.y).toBeGreaterThan(map.arrayan!.y + 100);
  for (const house of map.rukas!) expect(house.y).toBeGreaterThan(map.arrayan!.y);
  expect(crossroads(true).map.hearth).toBeUndefined();
});

it('places the burned house on the army road and the sick family toward the Wekufe', () => {
  const { map } = crossroads();
  const start = middle(map.start);
  const sites = map.rukas!;
  expect(sites.filter(s => s.yard === 'burnt').map(s => s.x < start.x)).toEqual([true]);
  expect(sites.filter(s => s.yard === 'sick').map(s => s.x > start.x)).toEqual([true]);
  for (const site of sites.filter(s => s.yard === 'dry')) expect(site.x).toBeGreaterThan(start.x);
  expect(crossroads(true).map.rukas).toEqual([]);
});

it('seats the mother on the blanket inside the camp, away from the main path', () => {
  const { map } = crossroads();
  const family = map.rukas!.find(r => r.yard === 'sick')!;
  const mother = map.mother!;
  expect(mother).toEqual({ x: family.x - 38, y: family.y + 112 });
  expect(zoneAt(map, mother.x, mother.y)?.name).toBe('La loma');
  expect(mother.y).toBeLessThan(middle(map.start).y - 30);
  expect(crossroads(true).map.mother).toBeUndefined();
});

it('keeps the chief beside the smoking ruka within speaking distance of the west trail', () => {
  const { map } = crossroads();
  const ruins = map.rukas!.find(site => site.yard === 'burnt')!;
  const start = middle(map.start);
  const chief = map.chief!;
  expect(chief.x).toBeGreaterThan(ruins.x);
  expect(start.x - chief.x).toBe(map.mother!.x - start.x);
  expect(chief.y).toBe(map.mother!.y);
  expect(chief.y).toBeGreaterThan(ruins.y);
  expect(zoneAt(map, chief.x, chief.y)?.name).toBe('La loma');
  expect((start.y - chief.y) * 2).toBeLessThan(175);
  expect(destination(chief.x - start.x - 175)).toBeUndefined();
  expect(crossroads(true).map.chief).toBeUndefined();
});
