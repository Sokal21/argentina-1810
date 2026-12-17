import { Vitals } from '../src/world/vitals';
import { Plague } from '../src/tropa/vomit';
import { Abilities, MANA } from '../src/machi/abilities';
import { Charge, ULTIMATE } from '../src/machi/ultimate';
import { DIALS } from '../src/tuning';
import { expect, it } from 'vitest';
import { RunItems, type Blessing } from '../src/machi/blessings';
import { STATS } from '../src/machi/growth';

it('awards one item per pair of rooms and never a bonus for an odd final room', () => {
  for (const rooms of [3, 4, 5, 6]) {
    for (const random of [0, .44, .9999]) {
      const run = new RunItems(rooms);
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
      expect(run.chosen).toHaveLength(Math.floor(rooms / 2));
      expect(run.nextRoom).toBeUndefined();
    }
  }
});

it('only the chosen item grants its bonus, with no points to spend', () => {
  const run = new RunItems(4);
  run.clear(1);
  run.clear(2, () => 0);
  expect(run.nextRoom).toBe(2);
  expect(run.choose('basic')).toBe(true);
  expect(run.nextRoom).toBe(4);
  expect(run.gives('basic')).toBe(1.2);
  expect(run.gives('life')).toBe(1);
  expect(run).not.toHaveProperty('level');
  expect(run).not.toHaveProperty('xp');
  expect(run).not.toHaveProperty('points');
});

it('Savia heals on pickup and once per subsequent room, including the last', () => {
  const run = new RunItems(4);
  run.clear(1);
  expect(run.takeRoomHealing()).toBe(0);
  run.clear(2);
  run.items = ['harvest'];
  run.choose('harvest');
  for (const room of [2, 3, 4]) {
    if (room > 2) run.clear(room);
    expect(run.takeRoomHealing()).toBe(1);
    expect(run.takeRoomHealing()).toBe(0);
  }
  const next = new RunItems(4);
  next.clear(1);
  expect(next.takeRoomHealing()).toBe(0);
});

it('charges Nahuel with six orbs, or four with the fang', () => {
  const run = new RunItems(6);
  for (const count of [6, 4]) {
    if (count === 4) { run.items = ['fang']; run.choose('fang'); }
    const charge = new Charge();
    for (let i = 0; i < count; i++) {
      expect(charge.ready).toBe(false);
      charge.add(ULTIMATE * run.chargeScale / DIALS.orbs.value);
    }
    expect(charge.ready).toBe(true);
  }
});

it('limits life and mana upgrades to this journey', () => {
  const run = new RunItems(6);
  run.items = ['life'];
  run.choose('life');
  run.items = ['spring'];
  run.choose('spring');
  expect(run.gives('life')).toBe(1.2);
  expect(run.manaPerOrb).toBe(8);
  const next = new RunItems(6);
  expect(next.gives('life')).toBe(1);
  expect(next.manaPerOrb).toBe(0);
});

it('only offers fresh muday when there is room in the flask', () => {
  for (const left of [0, 1, 2, 3]) {
    const run = new RunItems(4);
    run.clear(1);
    run.clear(2, () => .4, left);
    expect(run.items.includes('refill')).toBe(left < 3);
  }
});

it('lets the wider strike stack with lightning damage for this journey', () => {
  const run = new RunItems(4);
  run.items = ['first', 'storm'];
  expect(run.choose('life')).toBe(false);
  expect(run.chosen).toHaveLength(0);
  run.choose('storm');
  expect(run.radiusScale).toBe(1.3);
  expect(run.gives('first')).toBe(1);
  run.items = ['first'];
  run.choose('first');
  expect(run.gives('first')).toBe(1.25);
  expect(new RunItems(4).radiusScale).toBe(1);
});

it('rolls the lunar blessing once per visit at one percent', () => {
  for (const roll of [0, .00999, .01, .999]) {
    const run = new RunItems(4);
    run.clear(1);
    run.clear(2, () => roll);
    expect(run.items.includes('lunar')).toBe(roll < .01);
  }
});

it.each(['hit', 'sap'])('revives once after lethal %s and never offers a spent blessing', cause => {
  const run = new RunItems(4);
  const body = new Vitals(7, .5, 10);
  const abilities = new Abilities();
  const plague = new Plague();
  run.clear(1);
  run.clear(2, () => 0);
  run.choose('lunar');
  const revive = () => run.tryRevive(body, abilities, plague);
  expect(revive()).toBe(false);
  abilities.mana = 0;
  plague.catch();
  if (cause === 'hit') body.hit(false, 8);
  else body.sap(7);
  expect(revive()).toBe(true);
  expect(body.life).toBe(7);
  expect(abilities.mana).toBe(MANA);
  expect(plague.on).toBe(false);
  expect(body.hit()).toBe(false);
  body.update(3);
  expect(body.hit(false, 7)).toBe(true);
  expect(revive()).toBe(false);
  run.clear(3);
  run.clear(4, () => 0);
  expect(run.items).not.toContain('lunar');
});
