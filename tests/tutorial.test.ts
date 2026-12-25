import { expect, it } from 'vitest';
import { Lessons, lesson } from '../src/lessons';

it('waits for movement and a dodge before the sparring partner arrives', () => {
  const guide = new Lessons('inti');
  guide.record('dash');
  guide.update(2, 30);
  expect(guide.step).toBe('move');
  guide.update(.1, 20);
  expect(guide.passed).toBe(true);
  guide.record('dash');
  guide.update(.5, 0);
  expect(guide.step).toBe('dash');
  expect(guide.fighting).toBe(false);
  guide.record('dash');
  guide.update(1, 0);
  expect(guide.fighting).toBe(true);
  expect(guide.step).toBe('attack');
});

it.each(['cabral','inti','guemes'] as const)('requires every action in order for %s and finishes only once', hero => {
  const guide = new Lessons(hero);
  for (const step of guide.steps) {
    expect(guide.step).toBe(step);
    guide.record(step === 'ultimate' ? 'dash' : 'ultimate');
    expect(guide.passed).toBe(false);
    if (step === 'charge') { guide.resources(1, 100); continue; }
    if (step === 'fury') guide.resources(0, 100);
    else guide.record(step);
    guide.update(.3, 0);
    guide.record(step);
    guide.update(step === 'ultimate' ? .3 : 2, 0);
  }
  expect(guide.step).toBe('ultimate');
  guide.update(2, 0);
  expect(guide.passed).toBe(true);
  guide.update(3, 0);
  expect(guide.step).toBeUndefined();
  guide.update(1, 100);
  expect(guide.index).toBe(guide.steps.length);
});

it('explains the actual skill for each hero and switches hints for touch and gamepad', () => {
  expect(lesson('guemes', 'first', false, false).instruction).toContain('Q');
  expect(lesson('guemes', 'first', true, false).instruction).toContain('boleadoras');
  expect(lesson('cabral', 'first', false, true).instruction).toContain('LT');
  expect(lesson('inti', 'second', false, false).title).toBe('Lawen');
  expect(lesson('guemes', 'ultimate', true, false).instruction).toContain('caballo');
});

it('waits for Inti to collect the orb before the next lesson, however long she takes', () => {
  const guide = new Lessons('inti');
  for (const action of ['move', 'dash', 'attack'] as const) {
    guide.record(action);
    guide.update(1, 0);
  }
  expect(guide.step).toBe('orb');
  guide.record('first');
  guide.update(600, 800);
  expect(guide.step).toBe('orb');
  guide.record('orb');
  guide.update(1.5, 0);
  expect(guide.step).toBe('first');
  expect(new Lessons('cabral').steps).not.toContain('orb');
  expect(new Lessons('guemes').steps).not.toContain('orb');
});

function spar(hero: 'cabral' | 'guemes') {
  const guide = new Lessons(hero);
  for (const step of ['move', 'dash', 'attack'] as const) {
    guide.record(step);
    guide.update(2, 0);
  }
  return guide;
}

it('distinguishes earning fury, spending it on weapons and charging Ira with a full flask', () => {
  const guide = spar('cabral');
  guide.resources(0, 36);
  guide.update(12, 0);
  expect(guide.step).toBe('fury');
  expect(guide.progress).toBe(36);
  guide.resources(0, 100);
  expect(guide.success).toContain('gastan furia');
  guide.update(2, 0);
  expect(guide.step).toBe('first');
  guide.record('first');
  guide.update(1, 0);
  guide.resources(0, 30);
  expect(guide.prompt(false, false)?.title).toBe('Furia');
  guide.resources(0, 70);
  expect(guide.prompt(true, false)?.title).toBe('Granada');
  guide.record('second');
  guide.update(1, 0);
  guide.resources(0, 30);
  expect(guide.progress).toBe(30);
  guide.resources(.5, 100);
  expect(guide.prompt(false, false)?.title).toBe('Ira');
  expect(guide.progress).toBe(50);
  guide.record('ultimate');
  expect(guide.passed).toBe(false);
  guide.resources(1, 100);
  expect(guide.step).toBe('ultimate');
});

it('asks for more Temple after a wound, but never after calling the Infernales', () => {
  const guide = spar('guemes');
  guide.record('first');
  guide.update(2, 0);
  guide.block(false);
  expect(guide.success).toContain('justo antes');
  guide.update(2, 0);
  guide.resources(.3);
  expect(guide.step).toBe('charge');
  expect(guide.progress).toBe(30);
  guide.resources(1);
  expect(guide.step).toBe('ultimate');
  guide.resources(.85);
  expect(guide.step).toBe('charge');
  guide.resources(1);
  guide.record('ultimate');
  guide.resources(0);
  guide.update(5, 0);
  expect(guide.step).toBeUndefined();
});
