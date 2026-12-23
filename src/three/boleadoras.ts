import * as THREE from 'three';
import { HUNT } from '../tropa/baqueano';
import type { Vec } from '../machi/controller';
import { ground } from './space';
import { flat } from './paint';

// Goalkeeper Overhand Throw, sampled at 30 fps. Skip the run-up, keep
// the plant, overhead release and follow-through, then blend back to idle.
const THROW_KEYS = [[0, 25], [.20, 29], [.37, 32], [HUNT.release, 35.5], [.69, 39], [.86, 43], [HUNT.throwTime, 49]];
export function throwPose(time: number) {
  for (let i = 1; i < THROW_KEYS.length; i++) {
    const [end, frame] = THROW_KEYS[i], [start, prev] = THROW_KEYS[i-1];
    if (time <= end) return THREE.MathUtils.lerp(prev, frame, (time-start)/(end-start)) / 68;
  }
  return 49 / 68;
}

// Local ground offsets measured at L_Foot on the 96-pixel rig.
// Plant the pivot foot through release and recover without moving the hitbox.
const SUPPORT = [[0,0,0], [.2,8,-19], [.37,3,-14], [.49,-2,-5], [.55,-4,1],
  [.69,-5,13], [.86,-7,19], [HUNT.throwTime,0,0]];
export function plantThrow(body: THREE.Group, t: number) {
  for (let i = 1; i < SUPPORT.length; i++) {
    const [end,x,z] = SUPPORT[i], [start,px,pz] = SUPPORT[i-1];
    if (t > end) continue;
    const k = (t-start)/(end-start);
    body.translateX(THREE.MathUtils.lerp(px,x,k));
    body.translateZ(THREE.MathUtils.lerp(pz,z,k));
    break;
  }
}

const UP = new THREE.Vector3(0, 1, 0);
const { smoothstep, lerp } = THREE.MathUtils;

export class Boleadoras {
  readonly group = new THREE.Group();
  private readonly origin = new THREE.Vector3();
  private readonly hub = new THREE.Vector3();
  private readonly delta = new THREE.Vector3();
  private released = false;
  private heading = 0;
  private readonly arms = [0, 1, -1].map(side => {
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(.86, .86, 1, 5), flat(0xeaaf68));
    const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(side ? 4.8 : 4), flat(0x95562b));
    const strap = new THREE.Mesh(new THREE.CylinderGeometry(4.65, 4.65, 2.2, 8), flat(0xffcf82));
    if (!side) strap.scale.setScalar(.86);
    stone.add(strap);
    stone.castShadow = true;
    this.group.add(rope, stone);
    return { side, rope, stone };
  });

  readonly stones = this.arms.map(arm => arm.stone);

  /** Three folded cords hanging from a belt, in the same units as the throw. */
  hang() {
    this.group.visible = true;
    for (const { side, rope, stone } of this.arms) {
      stone.position.set(side * 8, side ? -17 : -25, side ? 3 : 5);
      stone.rotation.z = side * 0.4;
      rope.position.copy(stone.position).multiplyScalar(0.5);
      rope.scale.y = stone.position.length();
      rope.quaternion.setFromUnitVectors(UP, this.delta.copy(stone.position).normalize());
    }
  }

  hide() {
    this.group.visible = false;
    this.released = false;
  }

  /** Güemes grips one weight. Unfold the cords above his head, then open
   * all three around the moving knot as they leave his hand. */
  spin(at: THREE.Vector3, heading: number, phase: number, lift: number, open: number) {
    this.group.visible = true;
    this.group.position.copy(at);
    const length = lerp(8, 24, lift);
    const angle = phase;
    const direction = (a: number) => this.delta.set(Math.cos(a),
      lerp(-1, .13 * Math.cos(a), lift), Math.sin(a))
      .applyAxisAngle(UP, heading).normalize();
    this.hub.copy(direction(angle)).multiplyScalar(length * (1-open));
    for (const { side, stone, rope } of this.arms) {
      const dir = direction(angle + side * lerp(.23, Math.PI/3, open));
      if (!side) dir.negate();
      stone.position.copy(this.hub).addScaledVector(dir, length);
      stone.rotation.set(phase, heading, side);
      rope.position.copy(this.hub).lerp(stone.position, .5);
      rope.quaternion.setFromUnitVectors(UP, dir);
      rope.scale.y = length;
    }
  }

  // The first stone stays in the palm while the other two swing together.
  // At release preserve the knot's world position and fan the three tethers out.
  update(hand: THREE.Vector3, heading: number, time: number, flight?: { to: Vec; progress: number }) {
    this.group.visible = true;
    const t = flight ? HUNT.release : time;
    const k = flight?.progress ?? 0;
    // The cords lag behind the hand as the arm winds up. Swing over
    // the shoulder, then flatten the spinning plane on the way down.
    const lift = smoothstep(t, .04, HUNT.release);
    const angle = lerp(1.46, .36, lift) - k*10.8;
    const spread = lerp(.24, Math.PI/3, smoothstep(k, 0, .31));
    const tilt = lerp(.58, .35, smoothstep(k, 0, .5)) * (1-smoothstep(k,.77,1));
    const length = lerp(12, 22, lift);
    if (!this.released) {
      this.heading = heading;
      this.origin.copy(hand).add(this.radial(angle, lift, tilt).multiplyScalar(length));
      this.released = !!flight;
    }
    this.hub.copy(this.origin);
    if (flight) {
      this.hub.lerp(ground(flight.to.x, flight.to.y, 5), k);
      this.hub.y += 4 * 31 * k * (1-k);
    }
    for (const {side, rope, stone} of this.arms) {
      const dir = this.radial(angle + side*spread, lift, tilt);
      if (!side) dir.negate();
      stone.position.copy(this.hub).addScaledVector(dir, length);
      stone.rotation.set(angle, this.heading, side*spread);
      rope.position.copy(this.hub).lerp(stone.position, .5);
      rope.scale.y = length;
      rope.quaternion.setFromUnitVectors(UP, dir);
    }
  }

  private radial(a: number, lift: number, tilt: number) {
    const rise = lerp(-1.32, Math.cos(a)*tilt, lift);
    return this.delta.set(-Math.cos(a)*Math.cos(rise), Math.sin(rise), -Math.sin(a)*Math.cos(rise))
      .applyAxisAngle(UP, this.heading);
  }
}
