import { expect, it } from 'vitest';
import { Boleo } from '../src/guemes/boleo';
import { practiceGains } from '../src/lessons';
import { Temple } from '../src/guemes/temple';

it('only a last-moment block earns Temple, and a wound can cost a ready charge', () => {
  const temple = new Temple();
  expect(temple.block(.241)).toBe(false);
  expect(temple.share).toBe(0);
  for (let i=0; i<4; i++) expect(temple.block(.24)).toBe(true);
  expect(temple.ready).toBe(true);
  temple.block(.05);
  temple.hit();
  expect(temple.share).toBe(.85);
  expect(temple.ready).toBe(false);
  temple.boleo(true);
  expect(temple.ready).toBe(true);
  temple.reset();
  temple.hit();
  temple.boleo(false);
  expect(temple.share).toBe(0);
});

it('scores only once on impact or reaching max range, never during wind-up or recovery', () => {
  const temple = new Temple();
  const b = new Boleo(hit => temple.boleo(hit));
  const step = (hit: boolean) => {
    const targets = hit ? [{ x: 0, z: 100, radius: 16 }] : [];
    for (let i=0; i<100; ++i) b.update(.02,0,0,targets);
  };
  b.press(0);
  b.update(.8,0,0,[]);
  b.release();
  step(true);
  expect(temple.share).toBe(.15);
  b.press(0);
  b.update(.4,0,0,[]);
  b.release();
  step(false);
  expect(temple.share).toBe(.15);
  b.press(0);
  step(false);
  b.cancel();
  step(false);
  expect(temple.share).toBe(.15);
  b.press(0);
  b.update(.8,0,0,[]);
  b.release();
  step(false);
  expect(temple.share).toBe(.05);
});

it('practice speeds up only earned Temple without changing the parry window or losses', () => {
  const practice = new Temple(practiceGains.temple);
  expect(practice.share).toBe(0);
  expect(practice.block(.25)).toBe(false);
  practice.boleo(true);
  expect(practice.share).toBe(.3);
  expect(practice.block(.24)).toBe(true);
  expect(practice.share).toBe(.8);
  practice.hit();
  practice.boleo(false);
  expect(practice.share).toBe(.55);
  practice.block(.1);
  expect(practice.ready).toBe(true);
});
