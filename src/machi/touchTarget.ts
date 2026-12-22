import { ground } from './abilities';
import type { Vec } from './controller';
import { BOLT_RANGE } from './data';

// Compare bearings as seen on the phone. A wider release cone absorbs thumb jitter.
const acquire = Math.cos(15 * Math.PI / 180);
const retain = Math.cos(30 * Math.PI / 180);

export function touchTarget<T extends { ground: Vec }>(
  at: Vec, foes: readonly T[], exposed: (foe: T) => boolean, previous?: T, drag?: Vec,
): T | undefined {
  const push = drag ? Math.hypot(drag.x, drag.y) : 0;
  let best: T | undefined, bestScore = Infinity;
  for (const foe of foes) {
    if (!exposed(foe)) continue;
    const point = foe.ground;
    const distance = ground(at, point);
    if (distance > BOLT_RANGE) continue;
    const dx = point.x - at.x, dy = point.y - at.y;
    const alignment = drag && push && distance
      ? (dx * drag.x + dy * drag.y) / (push * Math.hypot(dx, dy)) : 1;
    if (foe === previous && alignment >= retain) return foe;
    if (alignment < acquire) continue;
    const score = (1 - alignment) + 0.01 * distance / BOLT_RANGE;
    if (score < bestScore) { bestScore = score; best = foe; }
  }
  return best;
}
