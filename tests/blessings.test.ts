import { expect, it } from 'vitest';
import { RunGrowth, type Blessing } from '../src/machi/blessings';
import { STATS } from '../src/machi/growth';

it('awards one item per pair of rooms and never a bonus for an odd final room', () => {
  for (const rooms of [3, 4, 5, 6]) {
    for (const random of [0, .44, .9999]) {
      const run = new RunGrowth(rooms);
      for (let room = 1; room <= rooms; room++) {
        expect(run.clear(room, () => random)).toBe(room % 2 === 0);
        expect(run.clear(room)).toBe(false);
        if (room % 2) continue;
        const attributes: Blessing[] = STATS;
        expect(new Set(run.items).size).toBe(3);
        expect(run.items.some(key => attributes.includes(key))).toBe(true);
        expect(run.items.some(key => !attributes.includes(key))).toBe(true);
        expect(run.items.some(key => run.chosen.includes(key))).toBe(false);
        const [pick, other] = run.items;
        expect(run.choose(pick)).toBe(true);
        expect(run.choose(other)).toBe(false);
        expect(run.chosen).toHaveLength(room / 2);
      }
      expect(run.level).toBe(1 + Math.floor(rooms / 2));
      expect(run.share).toBe(1);
      expect(run.points).toBe(0);
    }
  }
});

it('each room fills half a bar, independent of the number of enemies', () => {
  const run = new RunGrowth(4);
  run.progress(1, 1, 2);
  expect(run.share).toBe(.25);
  run.clear(1);
  expect(run.share).toBe(.5);
  run.progress(2, 4, 8);
  expect(run.share).toBe(.75);
  run.clear(2);
  expect(run.share).toBe(1);
  run.choose(run.items[0]);
  expect(run.share).toBe(0);
});

it('applies gifts only to this run and counts orbs from the moment Savia is chosen', () => {
  const run = new RunGrowth(6);
  run.items = ['life'];
  run.choose('life');
  expect(run.gives('life')).toBe(1.2);
  run.items = ['spring'];
  run.choose('spring');
  expect(run.collect()).toEqual({ mana: 8, life: 0 });
  run.items = ['harvest'];
  run.choose('harvest');
  expect([run.collect().life, run.collect().life, run.collect().life]).toEqual([0,0,1]);
  const next = new RunGrowth(6);
  expect(next.level).toBe(1);
  expect(next.gives('life')).toBe(1);
  expect(next.collect()).toEqual({ mana: 0, life: 0 });
});

it('only offers fresh muday when there is room in the flask', () => {
  for (const left of [0, 1, 2, 3]) {
    const run = new RunGrowth(4);
    run.clear(1);
    run.clear(2, () => .4, left);
    expect(run.items.includes('refill')).toBe(left < 3);
  }
});

it('lets the wider strike stack with lightning damage for this journey', () => {
  const run = new RunGrowth(4);
  run.items = ['first', 'storm'];
  expect(run.choose('life')).toBe(false);
  expect(run.level).toBe(1);
  run.choose('storm');
  expect(run.radiusScale).toBe(1.3);
  expect(run.gives('first')).toBe(1);
  run.items = ['first'];
  run.choose('first');
  expect(run.gives('first')).toBe(1.25);
  expect(new RunGrowth(4).radiusScale).toBe(1);
});
