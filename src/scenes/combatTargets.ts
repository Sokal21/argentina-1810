import { overlaps, type Footprint } from '../world/footprint';

// One synchronous sweep. Only a hit can change the roster (e.g. killing the
// chief removes both escorts). Recheck exposure and hitboxes on every sample.
export function musketSweep<T extends { body: Footprint }>(
  roster: () => readonly T[], exposed: (foe: T) => boolean, girth: number, hit: (foe: T) => void,
): (x: number, y: number) => boolean {
  let candidates: readonly T[] | undefined;
  let ball: Footprint | undefined;
  return (x, y) => {
    ball ??= { x, y, hw: girth, hh: girth };
    ball.x = x;
    ball.y = y;
    candidates ??= roster();
    for (const foe of candidates) {
      if (!exposed(foe) || !overlaps(ball, foe.body)) continue;
      candidates = undefined;
      hit(foe);
      return true;
    }
    return false;
  };
}
