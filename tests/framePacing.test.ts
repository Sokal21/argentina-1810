import { afterEach, expect, it, vi } from 'vitest';
import { createRequire } from 'node:module';
import type Phaser from 'phaser';
import { paceLimitedFrames } from '../src/framePacing';

const TimeStep: typeof Phaser.Core.TimeStep = createRequire(import.meta.url)('phaser/src/core/TimeStep');
afterEach(() => vi.unstubAllGlobals());

function clock(limit: number) {
  vi.stubGlobal('window', { performance: { now: () => 0 } });
  const loop = new TimeStep({} as Phaser.Game, { limit });
  let tick: (time: number) => void;
  loop.raf.start = callback => { tick = callback; };
  loop.raf.stop = () => {};
  paceLimitedFrames(loop);
  const frames: number[] = [];
  loop.start(time => frames.push(time));
  return { loop, frames, advance: (time: number) => tick(time) };
}

it.each([50, 59.94, 60, 60.1, 90, 120, 144])('delivers 30 updates/s at %d Hz', hz => {
  const { frames, advance } = clock(30);
  for (let i = 1; i <= Math.round(60 * hz); i++) advance(Math.round(10000 * i / hz) / 10);
  expect(Math.abs(frames.length - 1800)).toBeLessThanOrEqual(1);
  expect(Math.max(...frames.slice(1).map((t,i) => t - frames[i]))).toBeLessThan(1000 / 30 + 1000 / hz + 1);
});

it('drops debt after a long stall and does not interfere with uncapped playback', () => {
  const { frames, advance, loop } = clock(30);
  for (const t of [16.7, 33.3, 5000, 5016.7, 5033.3]) advance(t);
  expect(frames).toEqual([33.3, 5000, 5033.3]);
  const cb = loop.callback;
  loop.stop();
  loop.hasFpsLimit = false;
  loop.fpsLimit = 0;
  loop.start(cb);
  for (const t of [16.7, 33.3, 50]) advance(t);
  expect(frames.slice(3)).toEqual([16.7, 33.3, 50]);
});
