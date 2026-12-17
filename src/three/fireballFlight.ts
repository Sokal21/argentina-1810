import { Vector3 } from 'three';

// Distances in Wekufe heights. The last half-second of the approach is straight.
export const RED_FIRE = { speed: 1.35, turns: 1.65, commit: .68, near: .2, lasts: 3.5 };

export class FireballFlight {
  private readonly wanted = new Vector3();
  private tracking = true;

  launch() { this.tracking = true; }

  advance(dt: number, tall: number, at: Vector3, way: Vector3, prey: Vector3) {
    if (this.tracking) {
      const wanted = this.wanted.subVectors(prey, at);
      // A missed shot must never turn back, even when the dash ends.
      if (wanted.length() <= RED_FIRE.commit * tall || way.dot(wanted) <= 0) {
        this.tracking = false;
      } else {
        const angle = way.angleTo(wanted.normalize());
        if (angle > 0) way.lerp(wanted, Math.min(1, RED_FIRE.turns * dt / angle)).normalize();
      }
    }
    at.addScaledVector(way, RED_FIRE.speed * tall * dt);
  }
}
