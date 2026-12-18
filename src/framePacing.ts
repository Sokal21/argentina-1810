import type Phaser from 'phaser';

// Phaser 3.90 resets its accumulated, smoothed delta to zero on each delivery.
// Two ticks at 60 Hz can fall just short of 1000/30, repeatedly waiting a third.
// Schedule against RAF time instead. Leave smoothing, delta accumulation and
// delivery to Phaser, gating only its internal delta >= _limitRate check.
export function paceLimitedFrames(loop: Phaser.Core.TimeStep) {
  const nativeStep = loop.stepLimitFPS.bind(loop);
  const limited = loop as Phaser.Core.TimeStep & { _limitRate: number };
  let previous = NaN, due = 0;
  loop.stepLimitFPS = (time) => {
    const interval = 1000 / loop.fpsLimit;
    // Re-anchor when Phaser resets its clock (start, resume, focus).
    if (previous !== loop.lastTime) due = loop.lastTime + interval;
    previous = time;
    const deliver = time + 0.5 >= due; // allow sub-millisecond RAF rounding
    if (deliver) {
      due += interval;
      if (due <= time + 0.5) due = time + interval; // discard missed frames after a stall
    }
    limited._limitRate = deliver ? 0 : Infinity;
    nativeStep(time);
  };
}
