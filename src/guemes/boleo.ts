// Horizontal distances in world units. +Z is forward, matching the character rig.
export interface Blanco { x: number; z: number; radius: number }
export const BOLEO = { draw: 12/24, period: 12/24, release: 3/24, recovery: 18/24,
  speed: 735, range: 260, radius: 8 } as const;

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
  private released = false;

  constructor(private readonly onLanding?: (hit: boolean) => void) {}

  press(angle: number) {
    if (this.phase !== 'ready') return;
    this.phase = 'spin';
    this.angle = angle;
    this.winding = this.throwing = this.distance = 0;
    this.stopped = this.released = false;
  }

  aim(angle: number) {
    if (this.phase === 'spin' && !this.released) this.angle = angle;
  }

  release() {
    if (this.phase === 'spin') this.released = true;
  }

  cancel() {
    if (this.phase === 'spin' && !this.released) this.phase = 'ready';
  }

  update<T extends Blanco>(dt: number, x: number, z: number, targets: readonly T[]) {
    if (this.phase === 'spin') {
      this.winding += dt;
      // A quick tap still has to clear the belt before the hand can let go.
      if (!this.released || this.winding < BOLEO.draw) return;
      dt = Math.min(dt, this.winding-BOLEO.draw);
      this.winding -= dt;
      this.phase = 'throw';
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
