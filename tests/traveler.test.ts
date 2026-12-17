import { expect, it } from 'vitest';
import { Traveler } from '../src/story/traveler';

it('keeps ten distinct farewells for each path without repeating during a journey', () => {
  const all = new Set<string>();
  for (const boss of ['roca', 'wekufe'] as const) {
    const traveler = new Traveler();
    for (let i = 0; i < 10; i++) {
      const line = traveler.farewell(boss, 'life', () => 0);
      expect(line.lunar).toBe(false);
      all.add(line.text);
    }
  }
  expect(all.size).toBe(20);
});

it.each(['roca', 'wekufe'] as const)('reserves the bow and special line for the lunar blessing on %s', path => {
  const traveler = new Traveler();
  const lunar = traveler.farewell(path, 'lunar');
  expect(lunar.lunar).toBe(true);
  expect(lunar.text).toBe('«Ah… Así que la Luna también te eligió a vos.»');
  expect(traveler.farewell(path, 'moon', () => 0)).toEqual(new Traveler().farewell(path, 'life', () => 0));
});
