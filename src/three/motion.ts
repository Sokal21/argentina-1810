import * as THREE from 'three';

// A model's clips, played one at a time and blended from one to the next.

/** Seconds one clip takes to blend into the next. */
const BLEND = 0.15;
/** Points a clip is looked at in, to measure its stride. */
const SAMPLES = 48;/**
 * The bones of the legs (Tripo's rig), which a clip of walking or running can be laid over another with;
 * how far over it they are laid (the mixer averages by weight: this many to one); how fast they come and go.
 */
const LEGS = /^(Pelvis|[LR]_(Thigh|Calf|Foot|ToeBase)\w*)$/, LEG_WEIGHT = 20, LEG_EASE = 10;

export interface Play {
  /** Played once and held on its last frame, rather than looped. */
  once?: boolean;
  /** Played through in this many seconds, whatever its own length: to last as long as what it shows. */
  lasts?: number;
  /** Played this many times its own speed. */
  pace?: number;
  /** Started again from the beginning even if it is the one playing: a new blow, a new dive. */
  afresh?: boolean;
  /** Seconds to blend into it from what was playing: short for a blow, whose start is its point. */
  blend?: number;
}

export class Motion {
  static poseFps = 0;
  private elapsed = 0;
  private phase = 0;
  private fresh = true;
  private readonly mixer: THREE.AnimationMixer;
  private readonly clips = new Map<string, THREE.AnimationClip>();
  private playing: THREE.AnimationAction | null = null;
  private name = '';
  /** A clip's legs laid over what is playing, and how far over it they are now and are to be. */
  private feet: { action: THREE.AnimationAction; weight: number; want: number } | null = null;

  constructor(private readonly body: THREE.Object3D) {
    this.mixer = new THREE.AnimationMixer(body);
    for (const clip of body.animations) this.clips.set(clip.name, clip);
  }

  /**
   * How far a clip of walking or running carries its body in a second played at its own speed,
   * in the body's own units, though it is played in place: twice how far one foot goes from its
   * furthest forward to its furthest back along the way the body faces (+Z), for each step of a
   * stride. Its pace can then be set to match how fast the body really goes.
   */
  reach(name: string, foot: string): number {
    const clip = this.clips.get(name), bone = this.body.getObjectByName(foot);
    if (!clip || !bone) return 0;
    const sampler = new THREE.AnimationMixer(this.body), action = sampler.clipAction(clip).play();
    const at = new THREE.Vector3();
    let near = Infinity, far = -Infinity;
    for (let i = 0; i <= SAMPLES; i++) {
      sampler.setTime((clip.duration * i) / SAMPLES);
      this.body.updateMatrixWorld(true);
      this.body.worldToLocal(bone.getWorldPosition(at));
      near = Math.min(near, at.z);
      far = Math.max(far, at.z);
    }
    action.stop();
    sampler.uncacheRoot(this.body);
    return (2 * (far - near)) / clip.duration;
  }

  /**
   * Which way a clip made in place really goes, as a turn about the upright from the body's front (+Z),
   * and how far it goes a second: from a foot while it bears, which slides back the way the body goes.
   * (Some clips walk at a slant: Inti's walk forward goes 27° to her left.)
   */
  stride(name: string, foot: string): { way: number; reach: number } {
    const clip = this.clips.get(name), bone = this.body.getObjectByName(foot);
    if (!clip || !bone) return { way: 0, reach: 0 };
    const sampler = new THREE.AnimationMixer(this.body), action = sampler.clipAction(clip).play();
    const points: THREE.Vector3[] = [];
    for (let i = 0; i <= SAMPLES; i++) {
      sampler.setTime((clip.duration * i) / SAMPLES);
      this.body.updateMatrixWorld(true);
      points.push(this.body.worldToLocal(bone.getWorldPosition(new THREE.Vector3())));
    }
    action.stop();
    sampler.uncacheRoot(this.body);
    // While it bears: the lower half of where it goes.
    const low = [...points].map(p => p.y).sort((a, b) => a - b)[Math.floor(points.length / 2)];
    const slid = new THREE.Vector3();
    let along = 0;
    for (let i = 1; i < points.length; i++) {
      if (points[i].y > low || points[i - 1].y > low) continue;
      const d = points[i].clone().sub(points[i - 1]).setY(0);
      slid.add(d);
      along += d.length();
    }
    return { way: Math.atan2(-slid.x, -slid.z), reach: (2 * along) / clip.duration };
  }

  /** How long a clip lasts at its own pace, in seconds. */
  seconds(name: string): number {
    return this.clips.get(name)?.duration ?? 0;
  }

  has(name: string): boolean {
    return this.clips.has(name);
  }

  play(name: string, how: Play = {}): void {
    const clip = this.clips.get(name);
    if (!clip) return;
    const action = this.mixer.clipAction(clip);
    action.timeScale = how.lasts ? clip.duration / how.lasts : how.pace ?? 1;
    if (name === this.name && !how.afresh) return;
    // Time held back from the old action must not advance the new one.
    if (this.elapsed) this.mixer.update(this.elapsed);
    this.elapsed = 0;
    this.fresh = true;
    action.reset();
    action.setLoop(how.once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
    action.clampWhenFinished = !!how.once;
    action.play();
    if (this.playing && this.playing !== action) action.crossFadeFrom(this.playing, how.blend ?? BLEND, false);
    this.playing = action;
    this.name = name;
  }

  /**
   * Shows a clip at a share of the way through it (0 to 1), held there rather than played on:
   * for a clip whose moment follows something else than time, as a roll follows how far he has
   * come.
   */
  hold(name: string, share: number, how: Play = {}): void {
    this.play(name, { ...how, once: true, pace: 0 });
    const clip = this.clips.get(name);
    if (this.name === name && this.playing && clip) this.playing.time = Math.max(0, Math.min(1, share)) * clip.duration;
  }

  /**
   * Lays the legs of a clip of walking or running over whatever is playing, at a pace (a blow struck
   * while he keeps after her: the blow above, his feet running under it), or takes them off (null).
   */
  legs(name: string | null, pace = 1): void {
    if (!name) { if (this.feet) this.feet.want = 0; return; }
    const clip = this.clips.get(name);
    if (!clip) return;
    const legs = `${name}:piernas`;
    if (!this.clips.has(legs)) this.clips.set(legs, new THREE.AnimationClip(legs, clip.duration, clip.tracks.filter(t => LEGS.test(t.name.split('.')[0]))));
    const action = this.mixer.clipAction(this.clips.get(legs)!);
    if (this.feet?.action !== action) {
      this.feet?.action.stop();
      action.reset().setEffectiveWeight(0).play();
      this.feet = { action, weight: 0, want: LEG_WEIGHT };
    }
    this.feet.want = LEG_WEIGHT;
    action.timeScale = pace;
  }

  /** A fall takes over the whole skeleton immediately, without the usual gait fade. */
  stopLegs(): void {
    this.feet?.action.stop();
    this.feet = null;
  }

  /** Moves the clip playing on by so many seconds: two of one kind side by side, not in step. */
  shift(seconds: number): void {
    if (this.playing) this.playing.time = (this.playing.time + seconds) % this.playing.getClip().duration;
  }

  update(dt: number): void {
    // Keep the full elapsed time, including fractional frames. A new action or an
    // explicit update(0) must be visible immediately (e.g. a body already down).
    this.elapsed += dt;
    this.phase += dt * Motion.poseFps;
    if (Motion.poseFps && dt > 0 && !this.fresh && this.phase < 1 - 1e-8) return;
    this.phase = this.fresh || !Motion.poseFps ? 0 : Math.max(0, this.phase - Math.floor(this.phase + 1e-8));
    this.fresh = false;
    dt = this.elapsed;
    this.elapsed = 0;
    const feet = this.feet;
    if (feet) {
      feet.weight += (feet.want - feet.weight) * Math.min(1, dt * LEG_EASE);
      if (feet.want === 0 && feet.weight < 0.05) { feet.action.stop(); this.feet = null; }
      else feet.action.setEffectiveWeight(feet.weight);
    }
    this.mixer.update(dt);
  }
}
