import { prepareFirstPose } from './firstPose';
import { boundActor } from './skinBounds';
import * as THREE from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { AIM, MUZZLE, SLASH_TIME, type Mode as RealistaMode } from '../realista/brain';
import { APESTADO_DRAWN, KINDS, type Mode as TroopMode } from '../tropa/brain';
import { RISE, Rising } from './rising';
import { Stench } from './stench';
import { Vomit } from './vomit';
import { Blood } from './blood';
import { Dust } from './dust';
import { HalberdSweep } from './halberd';
import { Shouts } from './shout';
import { barrelOf } from './cabral';
import { flashes, model } from './figure';
import { Fling } from './fling';
import { seenThrough } from './xray';
import { Motion } from './motion';
import { oneSkin } from './oneSkin';
import { ISO_Y } from '../machi/data';
import { along, ground, heading, heightAt, UPRIGHT } from './space';

// The royalist fusilier in 3D, shown doing whatever his brain is doing (realista/brain.ts): standing,
// marching, drawing the musket and aiming, the shot, the sabre, falling. His model is Cabral's
// clips put on the royalist's body (assets/realista/3d); it is loaded once and copied for each.
// Fallen, he lies where he fell, in his blood, until he is up again or taken off the field.

type Mode = RealistaMode | TroopMode;

/** How red one quickened by a sergeant's shout throbs, at its faintest and its strongest (a blow is 1), and how fast (radians a second). */
const HASTE = { low: 0.08, high: 0.38, beat: 9 };

/** How tall he is drawn, beside Cabral's 82: a little smaller, as in the 2D game. */
export const DRAWN = 78;
/**
 * The other kinds drawn in 3D, by their kind: their model and how tall it is drawn; for one who
 * strikes, the clip of his blow and how far into it (a share) the blow lands, so it is played at
 * the pace that lands it when his brain does.
 */
export const LOOKS: Record<string, { url: string; drawn: number; blow?: { clip: string; lands: number; hit: number }; rally?: { clip: string; time: number; reach: number }; run?: string; kneels?: { clip: string; shot: number; aim: number; stand: string }; pistol?: { clip: string; shot: number; aim: number; after: number }; lunge?: { clip: string; wind: number; lands: number; point: number; charge: number; hit: number; dash: number; time: number }; call?: { clip: string; time: number }; walk?: string; idle?: string; retch?: { clip: string; time: number }; rises?: { clip: string; up: number }; stench?: boolean; charge?: { roar: string; run: string; blow: string; lands: number; swing: number }; signals?: { clip: string; time: number }; flags?: string[]; burst?: { clip: string; first: number; aim: number }; drops?: { clip: string; high: number; down: number }; revolver?: boolean }> = {
  // Lean and quick, a little under the fusiliers (Tripo from turnaround A, 23 October 2026).
  // His two cuts at the pace that lands the first when his brain does (frame 18 of 52); his run.
  sableador: { url: 'tropa/sableador3d/sableador_animado.glb', drawn: 76, blow: { clip: 'tajo', lands: 18 / 52, hit: KINDS.sableador.blow.hit }, run: 'carrera' },
  // A rifleman (Tripo from turnaround B, 23 October 2026); in 3D without the basket of earth of his 2D drawing.
  // His musket always in both hands (fusil_en_manos.py): standing with it held low until he has
  // anyone in his shot, walking up with it at the ready; once he has aimed, down on one knee until he
  // walks again. His shot (tiro_arrodillado.py) goes off at frame 27 of 50, played so it does when
  // his brain shoots.
  tirador: { url: 'tropa/tirador3d/tirador_animado.glb', drawn: 78, run: 'caminata_fusil', kneels: { clip: 'tiro', shot: 27 / 50, aim: KINDS.tirador.shot.aim, stand: 'reposo_fusil' } },
  // A head over his men. The sweep is keyed to the full attack in barrido_sargento.py.
  sargento: { url: 'tropa/sargento3d/sargento_animado.glb', drawn: 90, blow: { clip: 'barrido', lands: KINDS.sargento.blow.hit / KINDS.sargento.blow.time, hit: KINDS.sargento.blow.hit },
    // His shout, played over as long as it takes him (grito_sargento.py, Mixamo's battlecry).
    rally: { clip: 'grito', time: KINDS.sargento.rally.time, reach: KINDS.sargento.rally.reach } },
  // Whoever commands the column, his long cape behind him (Tripo from turnaround C, 23 October 2026);
  // his plume over the sergeant's head. His sabre in his right hand, his pistol in his left. Each
  // pointing straight before him where it counts (al_frente.py): his thrust (Mixamo's Stabbing) lands
  // at frame 9 of 41, his shot (Mixamo's Handgun, mirrored for his left hand) goes off at frame 14 of
  // 49, each played so it does when his brain has it. His lunge is the thrust held drawn back (frame
  // 4) while he gathers himself, his point put out (frame 9) in the last `point` seconds of it, so he
  // slides in with it already straight before him. His shout is
  // Mixamo's battlecry as it comes, his pistol and sabre flung up with his arms; so is his calling up
  // of his men, without the shout's rings (until a clip of its own is found).
  capitan: { url: 'tropa/capitan3d/capitan_animado.glb', drawn: 96, blow: { clip: 'estocada', lands: 9 / 41, hit: KINDS.capitan.blow.hit },
    pistol: { clip: 'tiro', shot: 14 / 49, aim: KINDS.capitan.shot.aim, after: KINDS.capitan.shot.after! },
    lunge: { clip: 'estocada', wind: 4 / 41, lands: 9 / 41, point: 0.15, ...KINDS.capitan.lunge },
    rally: { clip: 'grito', time: KINDS.capitan.rally.time, reach: KINDS.capitan.rally.reach },
    call: { clip: 'grito', time: KINDS.capitan.call.time } },
  // The frontier soldier of 1879 (Tripo from turnaround A, 27 October 2026), as tall as the fusiliers:
  // the fusilier's musket clips, and his bayonet thrust landing at frame 22 of 62 (Mixamo's Bayonet Stab).
  // Walk during the approach, run through the charge and plant the feet for the last step.
  frontera: { url: 'frontera/3d/soldado_animado.glb', drawn: 78, blow: { clip: 'bayoneta', lands: 22 / 62, hit: KINDS.frontera.blow.hit }, run: 'carrera',
    lunge: { clip: 'bayoneta', wind: 10 / 62, lands: 22 / 62, point: 0.2, ...KINDS.frontera.lunge } },
  // The plague-dead soldier (docs/personajes/apestado.md): Mixamo's zombie clips, his stench about him;
  // his swipe landing at frame 20 of 48; his retching on his scream; coming up out of the earth, his
  // getting up played over what is left of his rising once the ground has broken.
  apestado: { url: 'apestado/3d/apestado_animado.glb', drawn: APESTADO_DRAWN, walk: 'caminata', idle: 'reposo', stench: true,
    blow: { clip: 'golpe', lands: 20 / 48, hit: KINDS.apestado.blow.hit },
    retch: { clip: 'grito', time: KINDS.apestado.retch.time },
    rises: { clip: 'levantarse', up: KINDS.apestado.rises.time - RISE.warn },
    // His charge (his brain's lunge): roaring while he gathers himself, then Mixamo's zombie run, and his
    // swipe begun `swing` seconds before he reaches her so that it lands as he does.
    charge: { roar: 'grito', run: 'carrera', blow: 'golpe', lands: 20 / 48, swing: 0.5 } },
  // Roca's artillery spotter: his run, his idle, his signals played over as long as his brain stands
  // for them (his red flag points at frame 15 of 46, when his brain calls the salvo), and his two
  // flags let fly from his hands as he falls (props.signal_flag: 0.28 long).
  observador: { url: 'observador/3d/observador_animado.glb', drawn: 76, walk: 'carrera', idle: 'reposo_mixamo',
    signals: { clip: 'senas', time: KINDS.observador.signals.time }, flags: ['bandera_roja', 'bandera_blanca'] },
  // Julio Argentino Roca (assets/roca): his sabre in his right hand, his revolver in his left. His
  // slash (Mixamo's Sword And Shield Slash) lands at frame 16 of 32; his burst (`rafaga`) played so its
  // first ball goes off (frame 14 of 49) as his brain's aim ends, the rest as it sweeps; his lunge the
  // captain's, held drawn back with the red glint at his point; his signal to the battery; and he
  // comes in dropping from `high` over the clearing (his `aterrizaje`, Mixamo's Hard Landing), his
  // feet meeting the ground when his brain has him down (`down`), and its dust thrown up there.
  roca: { url: 'roca/3d/roca_animado.glb', drawn: 100, revolver: true,
    blow: { clip: 'sablazo', lands: 16 / 32, hit: KINDS.roca.blow.hit },
    burst: { clip: 'rafaga', first: 14 / 49, aim: KINDS.roca.shot.aim },
    lunge: { clip: 'estocada', wind: 4 / 41, lands: 9 / 41, point: 0.15, ...KINDS.roca.lunge },
    signals: { clip: 'senal', time: KINDS.roca.signals.time },
    drops: { clip: 'aterrizaje', high: 320, down: KINDS.roca.rises.under } },
};
/** How long a spotter's flag is from his fist to its far end, in its own units (props.signal_flag). */
const FLAG_LONG = 0.28;
/** Seconds of his aim spent drawing the musket from his back; the rest he holds it levelled. */
const DRAW = Math.min(0.45, AIM * 0.55);
/** How long the shot's clip lasts, from the kick until he has slung the musket again. */
const SHOT = 0.8;
/** The shares of the draw and of the shot at which the musket is in his hands (as Cabral's, cabral.ts). */
const DRAWN_AT = 0.67, SLUNG = 0.63;
/** How fast he turns, per second; how quickly how fast he is taken to go follows how fast he goes. */
const TURN = 10, SETTLE = 10;
/**
 * The warning at his muzzle, to dodge by: a faint red glow that grows a little while he aims, and
 * just before the shot a glint, a red star of four rays along the diagonals, that swells to its
 * height a little before the shot (after his aim stops following, 0.25 s before it: stepping
 * aside then makes him miss) and is gone as he fires. The glow's size in world units and opacity,
 * from the first of the aim to the glint; the glint's size and its halo's, the seconds before the
 * shot it begins and is at its height, and how far it turns (radians). Its rays must stay about a
 * pixel of the picture wide (1.8 units): thinner the pixels ate them, twice that was too thick.
 */
export const WARN = { colour: '#ff3424', from: 1.5, to: 3.5, faint: 0.12, full: 0.45, star: 30, halo: 38, begins: 0.4, height: 0.15, turn: 0.25 };

/** The glow's picture: a soft round light, white at the heart. */
let glowing: THREE.Texture | null = null;
export function glow(): THREE.Texture {
  if (glowing) return glowing;
  const size = 32, canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d')!, light = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  light.addColorStop(0, 'rgba(255,255,255,1)');
  light.addColorStop(0.25, 'rgba(255,255,255,0.85)');
  light.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = light;
  g.fillRect(0, 0, size, size);
  return glowing = new THREE.CanvasTexture(canvas);
}

/** The glint's picture: four thin rays along the diagonals, tapering from a white heart. */
let starred: THREE.Texture | null = null;
export function star(): THREE.Texture {
  if (starred) return starred;
  const size = 64, half = size / 2, canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d')!;
  g.translate(half, half);
  g.rotate(Math.PI / 4);
  for (let ray = 0; ray < 4; ray++) {
    g.rotate(Math.PI / 2);
    g.fillStyle = 'rgba(255,255,255,1)';
    g.beginPath();
    g.moveTo(0, -2.8);
    g.lineTo(half * 1.35, 0);
    g.lineTo(0, 2.8);
    g.fill();
  }
  const heart = g.createRadialGradient(0, 0, 0, 0, 0, 10);
  heart.addColorStop(0, 'rgba(255,255,255,1)');
  heart.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = heart;
  g.fillRect(-10, -10, 20, 20);
  return starred = new THREE.CanvasTexture(canvas);
}

/** What his figure needs to know of him: his brain's state, and how red he flashes. */
export interface Royalist {
  readonly mind: { readonly x: number; readonly y: number; readonly mode: Mode; readonly t: number; readonly dir: { x: number; y: number } };
  readonly hurt: number;
  /** Another kind than the fusilier, drawn as LOOKS has him. */
  readonly look3d?: string;
  /** Quickened by a sergeant's shout just now: he throbs red while it lasts. */
  readonly hasted?: boolean;
}

let loading: Promise<THREE.Group> | null = null;

// The capture returns to guard by frame 36. Keep the extended pose at the
// gameplay hit, with a moving anticipation instead of freezing it mid-run.
function frontierPose(t: number, hit: number, duration: number): number {
  const ease = THREE.MathUtils.smoothstep;
  const draw = hit - .24;
  if (t < draw) return 12 / 62 * ease(t, 0, draw);
  if (t < hit) return (12 + 10 * ease(t, draw, hit)) / 62;
  return (22 + 14 * ease(t, hit, duration)) / 62;
}

// Only clones of the same pristine template share a stride. Pose, mixer
// and playback speed remain per actor. Scale is applied after sampling.
const strides = new WeakMap<THREE.Group, Map<string, number>>();
function stride(shape: THREE.Group, motion: Motion, clip: string): number {
  let clips = strides.get(shape);
  if (!clips) strides.set(shape, clips = new Map());
  let distance = clips.get(clip);
  if (distance === undefined) {
    distance = motion.reach(clip, 'L_Foot');
    clips.set(clip, distance);
  }
  return distance * shape.scale.x;
}

// Build only the model and its private materials in advance. Gameplay state,
// clocks and effects start on the actual frame of appearance.
function prepareBody(shape: THREE.Group) {
  const body = clone(shape) as THREE.Group;
  if (import.meta.env.MODE === 'combat-profile') boundActor(body);
  body.animations = shape.animations;
  const motion = new Motion(body);
  const flash = flashes(body);
  prepareFirstPose(body);
  seenThrough(body);
  return { body, motion, flash };
}

class Figure {
  readonly body: THREE.Group;
  private readonly motion: Motion;
  private readonly sweep?: HalberdSweep;
  private readonly flash: (amount: number) => void;
  private readonly reach: number;
  /** How far a stride of his run carries him, played at its own pace: his run is paced by it, so his feet do not slide. */
  private readonly runReach: number;
  /** How far a stride of his charge carries him (one who charges: his look's `charge`). */
  private readonly chargeReach: number;
  /** The warning at his muzzle while he aims, glow and glint: seen through him too, aiming away, since it is there to be dodged by. */
  readonly warning = new THREE.Group();
  private readonly glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glow(), color: WARN.colour, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
  }));
  private readonly halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: star(), color: '#c80e04', transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
  }));
  private readonly star = new THREE.Sprite(new THREE.SpriteMaterial({
    map: star(), color: '#ff4a30', transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
  }));
  private facing = 0;
  private going = 0;
  private running = false;
  private was = { x: 0, y: 0 };
  /** How long since his last shot, while its clip still plays. */
  private fired: number | null = null;
  private modeWas: Mode | null = null;
  private resting = false;
  /** One who kneels to shoot (his look's `kneels`): down on his knee, from his first aim until he walks. */
  private down = false;
  /** How far into his lunge he was last frame: to see the moment he pushes off. */
  private lungedAt = Infinity;
  /** Seconds since his pistol went off, while its clip plays out (one with a pistol, his look's `pistol`). */
  private smoking: number | null = null;
  /** His musket flung from his hands as he falls, for one who holds it in both. */
  private readonly flung = new Fling(at => heightAt(at.x, at.z * ISO_Y));
  /** Seconds he has been drawn, for his throbbing while quickened. */
  private clock = Math.random() * 10;
  /** Taken off the field, fallen: not drawn, nor his blood, until he is up again. */
  private buried = false;
  /** Which he is, to his blood. */
  private static count = 0;
  private readonly id = Figure.count++;
  /** The plague-dead soldier's: his stench, the earth he comes up out of, his pools (two, one drying while he lays the next). */
  private readonly stench: Stench | null = null;
  private readonly rising: Rising | null = null;
  private readonly vomits: Vomit[] = [];
  private retched = 0;
  /** What of his is drawn apart from his body (the stench, the earth, the pools): put in the scene with him. */
  readonly around: THREE.Object3D[] = [];

  constructor(shape: THREE.Group, private readonly blood: Blood, private readonly look?: (typeof LOOKS)[string], private readonly shouts?: Shouts, private readonly dust?: Dust, prepared = prepareBody(shape)) {
    this.body = prepared.body;
    this.motion = prepared.motion;
    if (look === LOOKS.sargento) {
      this.sweep = new HalberdSweep(this.body);
      this.body.add(this.sweep.mesh);
    }
    this.flash = prepared.flash;
    this.reach = stride(shape, this.motion, look?.walk ?? 'caminata_mixamo');
    const tall = (look?.drawn ?? DRAWN) * UPRIGHT;
    if (look?.stench) { this.stench = new Stench(this.body, tall); this.around.push(this.stench.group); }
    if (look?.rises) { this.rising = new Rising(tall, look.rises.up); this.around.push(this.rising.group); }
    if (look?.retch) for (let i = 0; i < 2; i++) { const v = new Vomit(this.body, tall); this.vomits.push(v); this.around.push(v.group); }
    this.runReach = look?.run ? stride(shape, this.motion, look.run) : 0;
    this.chargeReach = look?.charge ? stride(shape, this.motion, look.charge.run) : 0;
    this.warning.add(this.glow, this.halo, this.star);
    this.warning.visible = false;
  }

  /**
   * Out of sight: not drawn, and taken up again where he is when he comes back into it. Up again
   * out of sight, at his post, his blood is gone from where he fell, which may well be in sight.
   */
  rest(who: Royalist): void {
    this.body.visible = this.warning.visible = false;
    for (const gun of this.flung.guns) gun.visible = false;
    this.resting = true;
    this.sweep?.clear();
    if (alive(who.mind.mode) && this.modeWas && !alive(this.modeWas)) {
      this.blood.clear(this.id);
      this.buried = false;
      this.modeWas = who.mind.mode;
    }
  }

  update(dt: number, who: Royalist): void {
    const { x, y, mode, t, dir } = who.mind;
    if (this.resting) { this.was = { x, y }; this.resting = false; }
    const moved = { x: x - this.was.x, y: y - this.was.y };
    this.was = { x, y };
    const over = along(moved.x, moved.y).length() / Math.max(dt, 1e-3);
    this.going += (Math.min(over, 200) - this.going) * Math.min(1, dt * SETTLE);
    // Marching he faces the way he goes; otherwise the way his brain faces him (at the hero, down his aim).
    const want = (mode === 'walk' || mode === 'escape') && Math.hypot(moved.x, moved.y) > 0.01 ? heading(moved.x, moved.y) : Math.atan2(dir.x, dir.y);
    if (mode !== 'dying' && mode !== 'gone') {
      const turn = Math.atan2(Math.sin(want - this.facing), Math.cos(want - this.facing));
      this.facing += turn * Math.min(1, dt * TURN);
    }
    // Coming up out of the earth, or retching, he is at once the way his brain has him: his pool lies the way it was aimed.
    if ((mode === 'rise' || mode === 'retch') && mode !== this.modeWas) this.facing = want;
    if (mode === 'rise' && mode !== this.modeWas) this.rising?.start(ground(x, y), this.facing);
    if (mode === 'retch' && mode !== this.modeWas && this.vomits.length) {
      this.body.position.copy(ground(x, y));
      this.body.rotation.y = this.facing;
      this.vomits[this.retched++ % this.vomits.length].start(this.facing);
    }
    const pistol = this.look?.pistol;
    if (pistol && this.modeWas === 'aim' && mode !== 'aim' && alive(mode)) this.smoking = 0;
    else if (this.smoking !== null) this.smoking += dt;
    if (pistol && this.smoking !== null && (this.smoking >= pistol.after || mode === 'aim' || mode === 'blow' || !alive(mode))) this.smoking = null;
    if (mode === 'lower' && this.modeWas === 'aim') this.fired = 0;
    else if (this.fired !== null) this.fired += dt;
    if (this.fired !== null && (this.fired >= SHOT || mode === 'slash' || mode === 'aim' || !alive(mode))) this.fired = null;
    const m = this.motion, afresh = mode !== this.modeWas;
    // Falling, his blood flung from his chest; down, pooling under him. Come upon already down
    // (first seen so, or seen again), he is lying there, his blood spread.
    if (mode === 'dying' && afresh) this.blood.splash(this.id, ground(x, y, DRAWN * 0.62 * UPRIGHT));
    if (mode === 'dying' && afresh && this.look?.kneels) this.flung.throw(this.body);
    // One with a bayonet has his rifle in his fists as he falls, and lets it fly as the rifleman does.
    if (mode === 'dying' && afresh && this.body.getObjectByName('fusil_bayoneta')) this.flung.throw(this.body, 'fusil_bayoneta');
    if (mode === 'dying' && afresh) for (const flag of this.look?.flags ?? []) this.flung.throw(this.body, flag, FLAG_LONG);
    if (alive(mode) || this.buried) this.flung.back();
    this.flung.update(dt);
    // One who got away is gone from the field, not lying on it.
    if (mode === 'gone' && afresh && this.modeWas === 'escape') this.bury();
    if (mode === 'gone' && afresh && this.modeWas !== 'dying') m.hold('muerte', 1);
    if (mode === 'gone' && afresh && !this.buried) {
      m.update(0);
      this.body.position.copy(ground(x, y));
      this.body.rotation.y = this.facing;
      this.blood.pool(this.id, this.hips(), this.modeWas === 'dying' ? 0 : 1);
    }
    if (alive(mode) && !alive(this.modeWas ?? 'stand')) { this.blood.clear(this.id); this.buried = false; }
    if (mode === 'aim') this.down = true;
    else if (mode === 'walk') this.down = false;
    const frontier = this.look === LOOKS.frontera;
    // Keep a full stride through the charge, then let the planted pose take over.
    const charging = mode === 'lunge' && this.look?.lunge &&
      t >= this.look.lunge.charge && t < this.look.lunge.hit - 0.12;
    // Keeping after her as he swings, his feet run under his blow rather than slide.
    if (frontier && charging && over > 20 && this.runReach) m.legs('carrera', Math.min(1.7, over / this.runReach));
    else if (!frontier && (mode === 'blow' || mode === 'lunge') && this.look?.run && this.going > 20) m.legs(this.look.run, this.runReach ? Math.max(0.35, this.going / this.runReach) : 1);
    else m.legs(null);
    if (mode === 'dying') m.play('muerte', { once: true, afresh, blend: 0.08 });
    else if (mode === 'gone') m.play('muerte', { once: true });
    else if (this.look?.burst && (mode === 'aim' || mode === 'burst')) {
      // His burst: played so its first ball goes off as his aim ends, then on at its own pace as it sweeps.
      const { clip, first, aim } = this.look.burst;
      if (mode === 'aim') m.play(clip, { once: true, pace: (first * m.seconds(clip)) / aim, afresh, blend: 0.15 });
      else m.play(clip, { once: true });
    }
    else if (this.look?.kneels && this.down) {
      // On one knee: aiming, his shot played so it goes off when his brain fires; else on guard,
      // the shot played out to its end (its last frame his guard).
      const { clip, shot, aim } = this.look.kneels;
      if (mode === 'aim') m.play(clip, { once: true, pace: (shot * m.seconds(clip)) / aim, afresh, blend: 0.15 });
      else m.play(clip, { once: true });
    } else if (this.look?.kneels && mode === 'stand') m.play(this.look.kneels.stand, { blend: 0.3 });
    else if (pistol && (mode === 'aim' || this.smoking !== null)) {
      // Raising his pistol, played so it goes off when his brain fires; after, played out (drawn up by
      // his face, lowered) over as long as his brain has him stand after the shot.
      const rest = (1 - pistol.shot) * m.seconds(pistol.clip);
      if (mode === 'aim') m.play(pistol.clip, { once: true, pace: (pistol.shot * m.seconds(pistol.clip)) / pistol.aim, afresh, blend: 0.15 });
      else m.play(pistol.clip, { once: true, pace: rest / pistol.after });
    } else if (this.fired !== null) m.play('mosquete_disparo', { once: true, lasts: SHOT, afresh: this.fired === 0, blend: 0.03 });
    else if (mode === 'aim') {
      if (t < DRAW) m.play('mosquete_sacar', { once: true, lasts: DRAW, afresh, blend: 0.06 });
      else m.play('mosquete_apuntar', { blend: 0.05 });
    } else if (mode === 'slash') m.play('tajo', { once: true, lasts: SLASH_TIME, afresh, blend: 0.05 });
    else if (mode === 'blow' && this.look?.blow) {
      // At the pace that lands his blow when his brain does.
      const { clip, lands, hit } = this.look.blow;
      // Eased in from his guard: the clip begins with the weapon already dropped back to be swung.
      if (this.sweep) m.hold(clip, t/KINDS.sargento.blow.time, { blend: .1, afresh });
      else if (frontier) m.hold(clip, frontierPose(t, hit, KINDS.frontera.blow.time), { blend: .16, afresh });
      else m.play(clip, { once: true, pace: (lands * m.seconds(clip)) / hit, afresh, blend: 0.2 });
    } else if (mode === 'lunge' && this.look?.charge && KINDS.apestado.lunge) {
      // Roaring, then running at her, then his swipe landing as he reaches her.
      const { roar, run, blow, lands, swing } = this.look.charge, { charge, hit } = KINDS.apestado.lunge;
      if (t < charge) m.play(roar, { once: true, afresh, blend: 0.15 });
      else if (t < hit - swing) m.play(run, { pace: this.chargeReach ? Math.max(0.6, this.going / this.chargeReach) : 1, blend: 0.12 });
      else {
        m.play(blow, { once: true, pace: (lands * m.seconds(blow)) / swing, blend: 0.1 });
        // Still running in as he swings: his feet run under it rather than slide.
        if (this.going > 20) m.legs(run, this.chargeReach ? Math.max(0.35, this.going / this.chargeReach) : 1);
      }
      if (t >= charge && this.lungedAt < charge) this.dust?.cloud(ground(x, y));
      this.lungedAt = t;
    } else if (mode === 'lunge' && this.look?.lunge) {
      // Held drawn back while he gathers himself, his point put out as he is about to go, held out as he
      // slides in, and the thrust played out from there once he has reached her.
      const { clip, wind, lands, point, charge, hit } = this.look.lunge;
      if (frontier) m.hold(clip, frontierPose(t, hit, this.look.lunge.time), { blend: .16, afresh });
      else if (t < hit) m.hold(clip, wind + (lands - wind) * Math.min(1, Math.max(0, (t - charge + point) / point)), { blend: 0.2 });
      else m.play(clip, { once: true });
      // A cloud as he pushes off; sliding in, each boot tears up the ground behind him; a last burst
      // from each as he stops to thrust.
      if (t >= charge && this.lungedAt < charge) this.dust?.cloud(ground(x, y));
      this.lungedAt = t;
      if (t >= charge && t < hit + 0.08 && this.going > 20) {
        const back = new THREE.Vector3(-Math.sin(this.facing), 0, -Math.cos(this.facing));
        for (const foot of this.feet()) this.dust?.kick(foot, back, t >= hit ? 1.2 : 0.6);
      }
    } else if (mode === 'call' && this.look?.call) m.play(this.look.call.clip, { once: true, lasts: this.look.call.time, afresh, blend: 0.2 });
    else if (mode === 'rally' && this.look?.rally) {
      const { clip, time, reach } = this.look.rally;
      m.play(clip, { once: true, lasts: time, afresh, blend: 0.2 });
      // Rings of red flung out over the ground as he roars, as far as his shout carries.
      if (afresh) this.shouts?.shout(ground(x, y), reach);
    }
    else if (mode === 'signal' && this.look?.signals) m.play(this.look.signals.clip, { once: true, lasts: this.look.signals.time, afresh, blend: 0.15 });
    else if (mode === 'retch' && this.look?.retch) m.play(this.look.retch.clip, { once: true, lasts: this.look.retch.time, afresh, blend: 0.2 });
    else if (mode === 'rise' && this.look?.drops) {
      // Held in the air as the clip begins until its own fall brings his feet down when his brain has him down.
      const { clip, down } = this.look.drops, from = down - (12 / 48) * m.seconds(clip);
      if (t < from) m.hold(clip, 0, { afresh });
      else m.play(clip, { once: true, afresh: t - dt < from, blend: 0.05 });
    }
    else if (mode === 'rise' && this.look?.rises) {
      // Lying under the earth until it breaks, then getting up out of it over the rest of his rising.
      const { clip, up } = this.look.rises;
      if (t < RISE.warn) m.hold(clip, 0, { afresh });
      else m.play(clip, { once: true, lasts: up, afresh: t - dt < RISE.warn, blend: 0 });
    }
    else if (frontier && (mode === 'walk' || mode === 'escape')) {
      // Hysteresis keeps small changes of speed from restarting the gait.
      this.running = this.going > (this.running ? 112 : 134);
      const speed = this.running ? this.runReach : this.reach;
      m.play(this.running ? 'carrera' : 'caminata_mixamo', {
        pace: speed ? Math.max(.32, this.going / speed) : 1, blend: .18,
      });
    }
    else if ((mode === 'walk' || mode === 'escape') && this.look?.run) m.play(this.look.run, { pace: this.runReach ? Math.max(0.35, this.going / this.runReach) : 1 });
    else if (mode === 'walk' || mode === 'escape') m.play(this.look?.walk ?? 'caminata_mixamo', { pace: this.reach ? Math.max(0.35, this.going / this.reach) : 1 });
    else m.play(this.look?.idle ?? 'reposo_mixamo');
    m.update(dt);
    this.modeWas = mode;
    // The musket on his back or in his hands, and the sabre put away while he has it up.
    const musket = mode === 'aim' || this.fired !== null || !!this.look?.kneels;
    // One who kneels to shoot never puts his musket away: he falls with it.
    const inHand = this.look?.kneels ? true : mode === 'aim' ? t >= DRAW * DRAWN_AT : this.fired !== null && this.fired < SHOT * SLUNG;
    const back = this.body.getObjectByName('mosquete'), hand = this.body.getObjectByName('mosquete_mano'), sabre = this.body.getObjectByName('sable');
    // One with a bayonet thrusts with his rifle in both fists, a rifle of its own.
    const fixed = this.body.getObjectByName('fusil_bayoneta'), stabbing = !!fixed && (mode === 'blow' || mode === 'lunge' || !alive(mode));
    if (back) back.visible = !inHand && !stabbing;
    if (hand) hand.visible = inHand;
    if (fixed) fixed.visible = stabbing;
    if (sabre) sabre.visible = !musket;
    // One with a pistol has it in his left hand and his sabre in his right, both always: the sabre
    // as it hangs, or as his thrust holds it (by the little finger's side), while he thrusts.
    const thrust = this.body.getObjectByName('sable_estocada'), thrusting = mode === 'blow' || mode === 'lunge';
    if (pistol && sabre) sabre.visible = !thrusting || !thrust;
    if (pistol && thrust) thrust.visible = thrusting;
    // Roca slashes with his sabre as it hangs, and lunges with it held to thrust.
    if (this.look?.revolver && sabre && thrust) { sabre.visible = mode !== 'lunge'; thrust.visible = mode === 'lunge'; }
    // Struck, he flashes red; quickened by a shout, he throbs a fainter red while it lasts.
    this.clock += dt;
    const throb = who.hasted && alive(mode) ? HASTE.low + (HASTE.high - HASTE.low) * (0.5 + 0.5 * Math.sin(this.clock * HASTE.beat)) : 0;
    this.flash(Math.max(who.hurt, throb));
    // Under the earth he is not seen until it breaks; then he comes up out of it, sunk at first.
    const unseen = mode === 'rise' && t < RISE.warn;
    this.body.visible = !this.buried && !unseen;
    for (const gun of this.flung.guns) gun.visible = true;
    this.body.position.copy(ground(x, y));
    if (mode === 'rise' && this.rising) this.body.position.y -= this.rising.sunk;
    const drops = this.look?.drops;
    if (mode === 'rise' && drops) {
      // Falling quicker and quicker until his feet meet the ground; there its dust is thrown up all round.
      if (t < drops.down) this.body.position.y += drops.high * (1 - (t / drops.down) ** 2);
      else if (t - dt < drops.down) {
        const at = ground(x, y);
        this.dust?.cloud(at);
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2, way = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
          this.dust?.kick(at.clone().addScaledVector(way, 14), way, 1.5);
        }
      }
    }
    this.body.rotation.y = this.facing;
    if (this.sweep) {
      if (mode === 'blow') this.sweep.update(t);
      else if (this.sweep.mesh.visible) this.sweep.clear();
    }
    this.rising?.update(dt);
    for (const v of this.vomits) v.update(dt);
    if (this.stench) { this.stench.power = alive(mode) ? 1 : 0; this.stench.update(dt); }
    this.warn(who, mode, t);
  }

  /** Taken off the field where he lies: he and his blood are gone, until he is up again. */
  bury(): void {
    this.buried = true;
    this.sweep?.clear();
    this.body.visible = false;
    this.blood.clear(this.id);
    this.flung.back();
  }

  /** Permanent removal only. A buried soldier can still stand up again. */
  dispose(): void {
    this.bury(); // Return any dropped weapons to the body before traversal.
    this.sweep?.mesh.geometry.dispose();
    const skeletons = new Set<THREE.Skeleton>();
    this.body.traverse(node => {
      // flashes owns each material, but the red twins and model geometry are shared.
      if (!(node instanceof THREE.Mesh) || node.userData.twin) return;
      if (node instanceof THREE.SkinnedMesh) skeletons.add(node.skeleton);
      node.material.dispose();
    });
    for (const skeleton of skeletons) skeleton.dispose();
    this.glow.material.dispose();
    this.halo.material.dispose();
    this.star.material.dispose();
    // Each effect builds its own meshes. Sprites share their quad and texture.
    const geometries = new Set<THREE.BufferGeometry>();
    for (const effect of this.around) effect.traverse(node => {
      if (node instanceof THREE.Mesh) geometries.add(node.geometry);
      if (node instanceof THREE.Mesh || node instanceof THREE.Sprite) node.material.dispose();
    });
    for (const geometry of geometries) geometry.dispose();
  }

  /** Where his boots are, on the ground under them. */
  private feet(): THREE.Vector3[] {
    this.body.updateMatrixWorld(true);
    return ['L_Foot', 'R_Foot'].flatMap(name => {
      const bone = this.body.getObjectByName(name);
      if (!bone) return [];
      const at = bone.getWorldPosition(new THREE.Vector3());
      return [at.setY(this.body.position.y)];
    });
  }

  /** Where his hips are, as he lies: his blood pools there, not at his feet. */
  private hips(): THREE.Vector3 {
    this.body.updateMatrixWorld(true);
    let found: THREE.Object3D | null = null;
    this.body.traverse(o => { if (!found && o instanceof THREE.Bone && /hip|pelvis/i.test(o.name)) found = o; });
    return found ? (found as THREE.Object3D).getWorldPosition(new THREE.Vector3()) : this.body.position.clone();
  }

  /** The glow at his muzzle while he aims, growing a little until his aim is fixed; then the glint, until the shot. */
  private warn(who: Royalist, mode: Mode, t: number): void {
    // Or, gathering himself to lunge, at his sabre's point until he throws himself on.
    const lunge = this.look?.lunge, lunging = mode === 'lunge' && !!lunge && t < lunge.charge;
    this.warning.visible = mode === 'aim' || lunging;
    if (!this.warning.visible) return;
    const aim = lunging && lunge ? lunge.charge : this.look?.kneels?.aim ?? this.look?.pistol?.aim ?? this.look?.burst?.aim ?? AIM;
    const k = Math.min(1, t / (aim - WARN.begins)), left = aim - t;
    this.glow.scale.setScalar(WARN.from + (WARN.to - WARN.from) * k);
    this.glow.material.opacity = WARN.faint + (WARN.full - WARN.faint) * k * k;
    // Swelling to its height a little before the shot, then gone by it.
    const out = left > WARN.begins ? 0 : left > WARN.height ? 1 - (left - WARN.height) / (WARN.begins - WARN.height) : left / WARN.height;
    const eased = out * out * (3 - 2 * out);
    for (const [ray, size] of [[this.halo, WARN.halo], [this.star, WARN.star]] as const) {
      ray.visible = out > 0;
      ray.scale.setScalar(size * (0.35 + 0.65 * eased));
      ray.material.opacity = eased;
      ray.material.rotation = (WARN.begins - left) * WARN.turn / WARN.begins;
    }
    this.warning.position.copy(lunging ? this.point() ?? this.muzzle(who).tip : this.muzzle(who).tip);
  }

  /** Where his sabre's point is, as he holds it to thrust (props.py: its blade 0.31 along it). */
  private point(): THREE.Vector3 | null {
    const blade = this.body.getObjectByName('sable_estocada');
    if (!blade) return null;
    blade.updateWorldMatrix(true, false);
    return new THREE.Vector3(0.31, 0, 0).applyMatrix4(blade.matrixWorld);
  }

  /** Where his shot leaves from and the way it goes: down his barrel, or from his shoulder the way he faces. */
  muzzle(who: Royalist): { tip: THREE.Vector3; way: THREE.Vector3 } {
    this.body.updateMatrixWorld(true);
    const barrel = barrelOf(this.body) ?? pistolOf(this.body, this.look?.revolver ? REVOLVER_MUZZLE : PISTOL_MUZZLE);
    if (barrel) return barrel;
    const { x, y, dir } = who.mind;
    return { tip: ground(x, y, MUZZLE * UPRIGHT), way: new THREE.Vector3(dir.x, 0, dir.y).normalize() };
  }
}

/** Where a pistol's muzzle is, in its own units (props.py's PISTOL_MUZZLE), and the way it points, levelled. */
const PISTOL_MUZZLE = new THREE.Vector3(0.13, 0, 0.032);
/** Roca's revolver's (props.py's REVOLVER_MUZZLE): named as the pistol is. */
const REVOLVER_MUZZLE = new THREE.Vector3(0.21, 0, 0.042);
function pistolOf(body: THREE.Object3D, muzzle: THREE.Vector3): { tip: THREE.Vector3; way: THREE.Vector3 } | null {
  const gun = body.getObjectByName('pistola');
  if (!gun?.visible) return null;
  gun.updateWorldMatrix(true, false);
  const along = new THREE.Vector3(1, 0, 0).transformDirection(gun.matrixWorld);
  return { tip: muzzle.clone().applyMatrix4(gun.matrixWorld), way: new THREE.Vector3(along.x, 0, along.z).normalize() };
}

function alive(mode: Mode): boolean {
  return mode !== 'dying' && mode !== 'gone';
}

/** Every royalist on the field in 3D, each made the first time he is seen. */
export class Royalists {
  readonly group = new THREE.Group();
  private shape: THREE.Group | null = null;
  private readonly ready: ReturnType<typeof prepareBody>[] = [];
  /** The other kinds' models, by their kind, once loaded. */
  private readonly shapes = new Map<string, THREE.Group>();
  private readonly figures = new Map<Royalist, Figure>();
  /** The blood of those fallen. */
  private readonly blood = new Blood();
  /** A sergeant's shout, on the ground; and felt, as it is loudest (the camera shaken). */
  private readonly shouts = new Shouts();
  /** Dust kicked up off the ground. */
  private readonly dust = new Dust();
  set shoutFelt(felt: (at: THREE.Vector3) => void) { this.shouts.felt = felt; }

  readonly loaded: Promise<void>;

  constructor(kinds = Object.keys(LOOKS)) {
    this.group.add(this.blood.group, this.shouts.group, this.dust.group);
    loading ??= model('realista/3d/realista_animado.glb', DRAWN).then(oneSkin);
    this.loaded = Promise.all([
      loading.then(shape => { this.shape = shape; }),
      ...kinds.map(async kind => {
        const look = LOOKS[kind];
        this.shapes.set(kind, oneSkin(await model(look.url, look.drawn)));
      }),
    ]).then(() => {});
  }

  /** Compile the loaded template without adding an enemy to the live scene. */
  warmup(): THREE.Group | null {
    if (!this.shape) return null;
    const sample = new THREE.Group();
    const body = clone(this.shape);
    stride(this.shape, new Motion(body), 'caminata_mixamo');
    sample.add(body, new THREE.Sprite(new THREE.SpriteMaterial({
      map: glow(), transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
    })));
    body.traverse(node => {
      if (!(node instanceof THREE.Mesh) || !node.castShadow) return;
      // Match the back faces and texture used by WebGLShadowMap.
      const map = node.material.map;
      const side = node.material.side === THREE.DoubleSide ? THREE.DoubleSide :
        node.material.side === THREE.FrontSide ? THREE.BackSide : THREE.FrontSide;
      for (const material of [new THREE.MeshDepthMaterial({ map, side }), new THREE.MeshDistanceMaterial({ map, side })]) {
        const caster = node.clone(false);
        caster.material = material;
        sample.add(caster);
      }
    });
    return sample;
  }

  /**
   * Shows each as he is this step; any no longer on the field is taken away. Those too far off to be
   * seen (`seen` says) are neither drawn nor moved: there were dozens over the map, every one drawn
   * and his clips played each frame, three times over (the shadows, the edges, the picture).
   */
  update(dt: number, everyone: readonly Royalist[], seen: (x: number, y: number) => boolean = () => true): void {
    this.blood.update(dt);
    this.shouts.update(dt);
    this.dust.update(dt);
    if (!this.shape) return;
    for (const [who, figure] of this.figures) {
      if (everyone.includes(who)) continue;
      figure.dispose();
      this.group.remove(figure.body, figure.warning, ...figure.around);
      this.figures.delete(who);
    }
    let created = false;
    for (const who of everyone) {
      let figure = this.figures.get(who);
      if (!figure) {
        const kind = who.look3d && LOOKS[who.look3d] ? who.look3d : null;
        const shape = kind ? this.shapes.get(kind) : this.shape;
        // Not loaded yet: drawn once it is.
        if (!shape) continue;
        created = true;
        figure = new Figure(shape, this.blood, kind ? LOOKS[kind] : undefined, this.shouts, this.dust,
          kind ? undefined : this.ready.shift());
        this.figures.set(who, figure);
        this.group.add(figure.body, figure.warning, ...figure.around);
      }
      if (seen(who.mind.x, who.mind.y)) figure.update(dt, who);
      else figure.rest(who);
    }
    // One fresh fusilier per spare frame, never a used pose or a delayed spawn.
    if (!created && this.ready.length < 12 && dt > 0 && dt < 0.025) {
      this.ready.push(prepareBody(this.shape));
    }
  }

  /** One fallen is taken off the field where he lies, he and his blood. */
  bury(who: Royalist): void {
    this.figures.get(who)?.bury();
  }

  /** Where one's shot leaves from, and the way it goes. */
  muzzle(who: Royalist): { tip: THREE.Vector3; way: THREE.Vector3 } | null {
    return this.figures.get(who)?.muzzle(who) ?? null;
  }

  /** Where to show a blow landing on one: his chest, on the side it came from. */
  chest(who: Royalist, from: { x: number; y: number }): THREE.Vector3 {
    const { x, y } = who.mind, at = ground(x, y, DRAWN * 0.6 * UPRIGHT), toward = along(from.x - x, from.y - y);
    toward.y = 0;
    return toward.lengthSq() > 0 ? at.addScaledVector(toward.normalize(), 8) : at;
  }
}
