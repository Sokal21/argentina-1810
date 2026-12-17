import { expect, test } from 'vitest';
import { DODGE, STAMINA, Stamina } from '../src/machi/stamina';

const run = (s: Stamina, seconds: number, wants = true, moving = true) => {
  let ran = 0;
  for (let t = 0; t < seconds; t += 0.05) if (s.update(0.05, wants, moving)) ran += 0.05;
  return ran;
};
// Runs until out of breath, and says for how long.
const untilWinded = (s: Stamina) => {
  let ran = 0;
  while (!s.winded && ran < 60) { s.update(0.05, true, true); ran += 0.05; }
  return ran;
};

test('running spends it, and it runs out after a few seconds', () => {
  const s = new Stamina();
  const ran = untilWinded(s);
  expect(ran).toBeGreaterThan(6);
  expect(ran).toBeLessThan(8);
  expect(s.winded).toBe(true);
});

test('standing still is not running, and costs nothing', () => {
  const s = new Stamina();
  expect(run(s, 3, true, false)).toBe(0);
  expect(s.value).toBe(STAMINA);
});

test('spent, it cannot run again until a fair part has come back', () => {
  const s = new Stamina();
  untilWinded(s);
  expect(run(s, 0.5)).toBe(0);
  run(s, 3, false);
  expect(s.winded).toBe(false);
  expect(run(s, 0.5)).toBeGreaterThan(0);
});

test('it comes back only after a moment of easing off', () => {
  const s = new Stamina();
  run(s, 2);
  const after = s.value;
  run(s, 0.5, false);
  expect(s.value).toBe(after);
  run(s, 2, false);
  expect(s.value).toBeGreaterThan(after);
});

test('four consecutive dodges leave too little for a fifth without draining the remainder', () => {
  const s = new Stamina();
  for (let i = 0; i < 4; i++) expect(s.dodge()).toBe(true);
  expect(s.canDodge).toBe(false);
  expect(s.dodge()).toBe(false);
  expect(s.value).toBe(STAMINA - 4 * DODGE);
  run(s, 1.5, false);
  expect(s.canDodge).toBe(false);
  run(s, .4, false);
  expect(s.dodge()).toBe(true);
});

test('a dodge requires its full cost, including after exhaustion', () => {
  const s = new Stamina();
  s.value = DODGE - .01;
  expect(s.dodge()).toBe(false);
  s.value = DODGE;
  expect(s.dodge()).toBe(true);
  expect(s.value).toBe(0);
  expect(s.winded).toBe(true);
  run(s, 1, false);
  expect(s.value).toBeGreaterThan(0);
  expect(s.canDodge).toBe(false);
});
