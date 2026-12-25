import * as THREE from 'three';
import { steer, wrap } from '../guemes/steering';
import type { Motion } from './motion';

const { clamp, degToRad } = THREE.MathUtils;
const forward = 'caminata_mixamo', backward = 'caminata_atras';
const spine = [['Waist', .3], ['Spine01', .35], ['Spine02', .35]] as const;
// The head and the blade each finish the turn on their own branch of the rig.
const aimChain = [['NeckTwist01', .65], ['Head', .35],
  ['R_Upperarm', .65], ['R_Forearm', .35]] as const;

/** Keep one stride clock through successive swings. The sampled hip carries
 * the feet, while the waist retains the original cut in character space. */
export class GuemesWalk {
  private readonly hip: THREE.Object3D;
  private readonly sample: THREE.Object3D;
  private readonly mixer: THREE.AnimationMixer;
  private readonly legs: [THREE.Object3D, THREE.Object3D][] = [];
  private readonly joints: [THREE.Object3D, number][];
  private readonly aimJoints: [THREE.Object3D, number][];
  private readonly freeArm: THREE.Object3D;
  private readonly freeElbow: THREE.Object3D;
  private readonly cycles = new Map<string, { action: THREE.AnimationAction; length: number }>();
  private readonly axis = new THREE.Vector3();
  private readonly turn = new THREE.Quaternion();
  private readonly original: { bone: THREE.Object3D; rotation: THREE.Quaternion; position: THREE.Vector3 }[];
  private previous?: THREE.AnimationAction;
  private modified = false;
  private phase = 0;
  private feet = 0;
  private weight = 0;
  private guard = 0;
  private gait = forward;

  constructor(private readonly body: THREE.Group, private readonly motion: Motion) {
    this.hip = body.getObjectByName('Hip')!;
    this.sample = this.hip.clone(false);
    this.sample.add(this.hip.getObjectByName('Pelvis')!.clone());
    this.sample.traverse(node => {
      if (!node.name.startsWith('Poncho')) this.legs.push([body.getObjectByName(node.name)!,node]);
    });
    this.joints = spine.map(([name, share]) => [body.getObjectByName(name)!,share]);
    this.aimJoints = aimChain.map(([name, share]) => [body.getObjectByName(name)!,share]);
    this.freeArm = body.getObjectByName('L_Upperarm')!;
    this.freeElbow = body.getObjectByName('L_Forearm')!;
    const bones = [...this.legs,...this.joints,...this.aimJoints].map(([bone]) => bone);
    this.original = [...bones,this.freeArm,this.freeElbow].map(bone =>
      ({ bone, rotation:bone.quaternion.clone(), position:bone.position.clone() }));
    this.mixer = new THREE.AnimationMixer(this.sample);
    for (const name of [forward,backward]) {
      const clip = THREE.AnimationClip.findByName(body.animations,name)!;
      const tracks = clip.tracks.filter(t => this.sample.getObjectByName(t.name.split('.')[0]));
      const action = this.mixer.clipAction(new THREE.AnimationClip(name,clip.duration,tracks));
      const length = motion.reach(name,'L_Foot')*body.scale.x*clip.duration;
      this.cycles.set(name,{action,length});
    }
  }

  // Three skips unchanged tracks. Restore the unmodified pose before
  // every mixer tick, including when switching away from locomotion.
  restore() {
    if (!this.modified) return;
    for (const {bone,rotation,position} of this.original) {
      bone.quaternion.copy(rotation);
      bone.position.copy(position);
    }
    this.modified = false;
  }

  reset(angle: number) {
    this.restore();
    if (this.previous) this.mixer.stopAllAction();
    this.previous = undefined;
    this.feet = angle;
    this.phase = this.weight = this.guard = 0;
    this.gait = forward;
  }

  update(dt: number, travel: number, distance: number, aim: number, cutting: boolean) {
    const moving = distance > .001;
    const step = moving ? steer(travel,aim,this.gait === backward,this.feet) : { feet:aim, backwards:false };
    const pivot = wrap(step.feet-this.feet);
    if (moving) {
      const next = step.backwards ? backward : forward;
      // The two captures pass through neutral at the same point but put
      // opposite boots forward. Match the planted foot when reversing.
      if (this.weight > 0 && next !== this.gait && Math.abs(pivot) < Math.PI/2) {
        this.phase = 1 - this.phase;
      }
      this.gait = next;
    }
    const {action,length} = this.cycles.get(this.gait)!;
    this.phase = (this.phase + distance/length) % 1;
    const maxTurn = degToRad(640)*dt;
    this.feet += clamp(pivot*(1-Math.exp(-16*dt)),-maxTurn,maxTurn);
    const twist = clamp(wrap(aim-this.feet),-degToRad(100),degToRad(100));
    this.body.rotation.y = this.feet;
    if (!cutting) {
      if (moving) this.motion.hold(this.gait,this.phase,{ blend:.12 });
      else this.motion.play('mando');
    }
    this.motion.update(dt);
    for (const {bone,rotation,position} of this.original) {
      rotation.copy(bone.quaternion);
      position.copy(bone.position);
    }
    this.modified = true;
    this.weight = clamp(this.weight + (moving ? 1 : -1)*dt*9,0,1);
    if (this.weight > 0) {
      if (this.previous !== action) {
        action.reset().setEffectiveTimeScale(0).play();
        if (this.previous) action.crossFadeFrom(this.previous,.12,false);
        this.previous = action;
      }
      action.time = action.getClip().duration*this.phase;
      this.mixer.update(dt);
      const waist = this.joints[0][0];
      this.turn.multiplyQuaternions(this.hip.quaternion,waist.quaternion);
      for (const [bone,pose] of this.legs) {
        bone.quaternion.slerp(pose.quaternion,this.weight);
        bone.position.lerp(pose.position,this.weight);
      }
      waist.quaternion.copy(this.hip.quaternion).invert().multiply(this.turn);
    }
    // Ease back to the authored wind-up before the blade makes contact.
    this.guard = clamp(this.guard + (moving && !cutting ? 7 : -9)*dt,0,1);
    // At a lateral step (82°), leave ~53° on the spine and 29° for aim.
    const lead = (twist - clamp(twist,-degToRad(40),degToRad(40)))*.7*this.guard;
    this.rotate(this.joints,twist-lead);
    if (lead) {
      this.rotate(this.aimJoints,lead);
      // Let the free elbow swing out clear of the thigh as the hips turn.
      const facing = this.feet + twist - lead;
      const open = Math.abs(lead)*.32;
      const sin = Math.sin(facing), cos = Math.cos(facing);
      this.rotateBone(this.freeArm,open,this.axis.set(sin,0,cos));
      this.rotateBone(this.freeElbow,-open,this.axis.set(cos,0,-sin));
    }
  }

  private rotate(joints: [THREE.Object3D, number][], angle: number) {
    for (const [bone,share] of joints) {
      this.rotateBone(bone,angle*share,this.axis.set(0,1,0));
    }
  }

  private rotateBone(bone: THREE.Object3D, angle: number, axis: THREE.Vector3) {
    axis.applyQuaternion(bone.parent!.getWorldQuaternion(this.turn).invert());
    bone.quaternion.premultiply(this.turn.setFromAxisAngle(axis,angle));
  }
}
