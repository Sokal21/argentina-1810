import { expect, it } from 'vitest';
import { Keys } from '../src/input';

it('recovers a direction held before the scene loaded without sprinting or stealing priority', () => {
  const target = new EventTarget();
  const keys = new Keys(target as unknown as Window);
  const send = (type: string, code: string, repeat = false) =>
    target.dispatchEvent(Object.assign(new Event(type), {code,repeat}));
  send('keydown','KeyD',true);
  send('keydown','KeyD',true);
  expect(keys.read().dx).toBe(1);
  expect(keys.running).toBe(false);
  send('keydown','KeyA');
  send('keydown','KeyD',true);
  expect(keys.read().dx).toBe(-1);
  send('keyup','KeyA');
  expect(keys.read().dx).toBe(1);
  send('keyup','KeyD');
  expect(keys.read().dx).toBe(0);
});
