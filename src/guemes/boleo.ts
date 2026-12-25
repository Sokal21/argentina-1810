// Horizontal distances in world units. +Z is forward, matching the character rig.
export interface Blanco { x: number; z: number; radius: number }
export const BOLEO = { draw: 12/24, period: 12/24, release: 3/24, recovery: 18/24,
  speed: 735, range: 260, radius: 8 } as const;
// Let the weights make half a turn above the head before the throwing arm
// accelerates through the other half. A longer hold already covers this.
const MIN_WINDUP = BOLEO.draw + BOLEO.period / 2;

/** Sweep the entire distance covered this frame, including small or moving targets
 * at their current positions. Stop at the nearest entry, regardless of list order. */
export function intercept<T extends Blanco>(targets: readonly T[], x: number, z: number,
    angle: number, from: number, to: number) {
  const dx = Math.sin(angle), dz = Math.cos(angle);
  let hit: { target: T; distance: number } | undefined;
  for (const target of targets) {
    const rx = target.x-x, rz = target.z-z;
    const along = rx*dx + rz*dz, side = rx*dz - rz*dx;
    const chord = (target.radius+BOLEO.radius)**2 - side*side;
    if (chord < 0) continue;
    const half = Math.sqrt(chord);
    if (along+half < from || along-half > to) continue;
    const distance = Math.max(from, along-half);
    if (!hit || distance < hit.distance) hit = { target, distance };
  }
  return hit;
}

export class Boleo {
  phase: 'ready' | 'spin' | 'throw' = 'ready';
  angle = Math.PI/2;
  winding = 0;
  throwing = 0;
  distance = 0;
  stopped = false;

  constructor(private readonly onLanding?: (hit: boolean) => void) {}

  get charged() {
    return this.phase === 'spin' && this.winding + 1e-9 >= MIN_WINDUP;
  }

  press(angle: number) {
    if (this.phase !== 'ready') return;
    this.phase = 'spin';
    this.angle = angle;
    this.winding = this.throwing = this.distance = 0;
    this.stopped = false;
  }

  aim(angle: number) {
    if (this.phase === 'spin') this.angle = angle;
  }

  release() {
    if (!this.charged) {
      this.cancel();
      return false;
    }
    this.phase = 'throw';
    return true;
  }

  cancel() {
    if (this.phase !== 'spin') return;
    this.phase = 'ready';
    this.winding = 0;
  }

  update<T extends Blanco>(dt: number, x: number, z: number, targets: readonly T[]) {
    if (this.phase === 'spin') {
      this.winding += dt;
      return;
    }
    if (this.phase !== 'throw') return;
    this.throwing += dt;
    if (this.throwing >= BOLEO.release && !this.stopped) {
      const end = Math.min(BOLEO.range, (this.throwing-BOLEO.release)*BOLEO.speed);
      const hit = intercept(targets, x, z, this.angle, this.distance, end);
      this.distance = hit?.distance ?? end;
      this.stopped = !!hit || end >= BOLEO.range;
      if (this.stopped) this.onLanding?.(!!hit);
      if (hit) return hit.target;
    }
    if (this.throwing >= BOLEO.recovery && this.stopped) this.phase = 'ready';
  }
}
