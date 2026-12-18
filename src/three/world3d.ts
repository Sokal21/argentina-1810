import { boundActor } from './skinBounds';
import { Motion } from './motion';
import { model } from './figure';
import { Footprints } from './footprints';
import { ActorTracks } from './actorTracks';
import * as THREE from 'three';
import type { Footprint } from '../world/footprint';
import { SHOT } from '../bolts';
import { ISO_Y } from '../machi/data';
import type { MachiController, Vec } from '../machi/controller';
import type { Besides, Posed } from '../vs/puppet';
import { middle, type WorldMap } from '../world/zones';
import { AimMarks, LockRing } from './aim';
import { CabralFigure, THROWN, type Doing } from './cabral';
import { GrenadeMarks, Grenades } from './grenade';
import { Impacts } from './impact';
import { Fury } from './fury';
import { darkenRooms, roomLight, shadeRooms, type House } from './house';
import { Mendings } from './mend';
import { mountPanel } from './panel';
import { People } from './people';
import { Royalists, type Royalist } from './realista';
import { WekufeFigure } from './wekufeFigure';
import { PoseidoFigure, type Possessed3D } from './poseidoFigure';
import type { WekufeMind } from '../tropa/wekufe';
import { Shots, type Strikes } from './shot';
import { Battery3D } from './battery';
import type { Blast, Mark } from '../tropa/battery';
import { ground, heading, heightAt, onTheGround, UPRIGHT } from './space';
import { Cart } from './cart';
import { Yards } from './yards';
import { placeRukas } from './ruka';
import { Arrayan } from './arrayan';
import { Forest3D } from './forest';
import { IntiFigure } from './inti';
import { NahuelFigure } from './nahuel';
import { foeBar } from './foeBar';
import { ChonchonFigure } from './chonchon';
import type { ChonchonBrain } from '../chonchon/brain';
import { Orbs, type Flying, type Soul } from './orbs';
import { Lightning3D } from './lightning';
import { Healing3D } from './healing';
import { Calling3D } from './calling';
import type { NahuelBrain } from '../nahuel/brain';
import { Errands } from './errands';
import { seenThrough } from './xray';
import { Hud3D, type HudLook, type HudReading } from './hud3d';
import { Strewn } from './strewn';
import { View } from './view';
import { raiseCountry } from './world';

// The game's world, drawn wholly in 3D: the map's country and buildings, those standing about it,
// Cabral and the royalists, the shots and the blows landing. GameScene goes on as it always has
// (the controller, the soldiers' brains, the fury and the experience) and draws none of the world
// itself; it tells this where everything is. Phaser's canvas, over it, draws only the HUD.
// One for each map, kept between games: a WebGL canvas is not to be made afresh every time.

const made = new Map<WorldMap, World3D>();
/** A sergeant's roar felt: how long the camera shakes, and how far (a blow landing is ~2). */
const ROAR = { seconds: 0.45, pixels: 1 };
/** How far under someone's question mark the sign of what F does stands (it was 100 high over everyone, 7 under a standing keeper's). */
const SIGN_UNDER = 7;

/**
 * The two carts left behind the chapel: how far apart across the screen, how far right of their spot
 * (on it, one stood in the belfry), how far down it, which way they look (toward the camera). One
 * behind the other, they hid each other.
 */
const PARKED = { apart: 48, right: 80, down: 24, facing: 0.25 };
/** The life bar over what is brought along: how wide and tall, in world units. */
const LIFE = { wide: 40, tall: 4 };
/** How fast an ox cart turns toward where it heads, a share of the way a second. */
const CART_TURN = 2.5;

/** A chonchón, as the 3D world draws it: what it is doing, how red it flashes from a hit, how it smoulders. */
type Chonchon = { readonly lifeShare: number; readonly mind: ChonchonBrain; readonly struck: number; readonly burning: number };

export class World3D {
  readonly forest: Forest3D;
  private readonly yards?: Yards;
  private readonly arrayan?: Arrayan;
  readonly view: View;
  private readonly prints: Footprints;
  private readonly tracks: ActorTracks;
  private wekufeFigure: WekufeFigure | null = null;
  private readonly possessed = new Map<Possessed3D, PoseidoFigure>();
  /** Whoever plays this map: Cabral, or Inti. */
  readonly hero: CabralFigure | IntiFigure;
  /** Her nahuel, where it is she who plays. */
  private readonly nahuel: NahuelFigure | null;
  /** The chonchones' figures, by the chonchón each draws. */
  private readonly flying = new Map<Chonchon, ChonchonFigure>();
  /** Her orbs, in flight and on the ground, and their light. */
  private readonly orbs: Orbs | null;
  /** Her lightning, and its light. */
  private readonly lightning: Lightning3D | null;
  /** Her healing, and its light. */
  private readonly healing: Healing3D | null;
  /** Her calling up of her nahuel, and its light. */
  private readonly calling: Calling3D | null;
  readonly royalists = new Royalists();
  private readonly shots: Shots;
  /** The royalists' balls: they stop on whoever they reach, and burst on nothing. */
  /** Roca's battery's shells, seen. */
  private readonly battery = new Battery3D();
  private readonly volleys: Shots;
  /** Roca's balls, tracers (the user, 28/10/2026). */
  private readonly tracers: Shots;
  private readonly marks = new AimMarks();
  /** The ring under whom he is locked onto with the gamepad. */
  private readonly lockRing = new LockRing();
  private readonly throwing = new GrenadeMarks();
  private readonly grenades: Grenades;
  private readonly impacts: Impacts;
  /** Life or mana coming back to him. */
  private readonly mendings = new Mendings();
  /** His rage, about him. */
  private readonly fury = new Fury();
  /** The houses gone into without a cut. */
  private readonly houses: House[];
  /** The ground its plants take up, as they stand in 3D: walked round. */
  readonly plants: Footprint[];
  /** Those standing about the map, outdoors. */
  private readonly people: People;
  private readonly traveler = new THREE.Group();

  private travelerWalk?: { motion: Motion; stride: number; bow: (time: number) => void };

  visit(at: Vec | null, time = 0, dt = 0, bowTime = 0) {
    const actor = this.traveler, walk = this.travelerWalk;
    const elapsed = time - .65;
    // Already waiting behind the trees when the camera starts panning.
    actor.visible = !!at;
    if (!at || !actor.visible || !walk) return;

    walk.bow(0);
    // Five steps from beyond the clearing. Slow the pose and the distance together as the last foot plants.
    const duration = 3.08, braking = .34, steps = 2.5;
    const t = THREE.MathUtils.clamp(elapsed, 0, duration);
    const decel = Math.max(0, t - (duration - braking));
    const cycles = steps * (t - decel * decel / (2 * braking)) / (duration - braking / 2);
    const remaining = (steps - cycles) * walk.stride;
    const angle = -.21;
    actor.position.copy(ground(at.x - Math.sin(angle) * remaining, at.y - Math.cos(angle) * remaining * ISO_Y));
    actor.rotation.y = angle;
    if (elapsed >= 0 && elapsed < duration) {
      walk.motion.hold('paso', cycles % 1, { blend: .17 });
      walk.motion.update(dt);
    } else {
      walk.motion.play('espera', { blend: .32 });
      walk.motion.update(dt);
      if (bowTime > 0 && bowTime < 1.25) walk.bow(bowTime);
    }
  }

  /** What lies about on it. */
  private readonly strewn: Strewn;
  /** What the story has one do about the map: its rings, its bonfires. */
  private readonly errands: Errands;
  /** The sign over whoever can be talked to, and what it says and over whom. */
  private readonly sign = document.createElement('div');
  private said: { text: string; at: Vec } | null = null;
  /** Where it was last shown, kept while it fades out; how high over the ground. */
  private signAt: { at: Vec; over: number; traveler: boolean } | null = null;
  /** What his ball is tested against: set by whoever plays on this map. */
  strikes: Strikes = () => null;
  private readonly caster = new THREE.Raycaster();

  /** The 3D world of a map, made the first time it is asked for. */
  static of(map: WorldMap, parent: HTMLElement, hero: 'cabral' | 'inti' = 'cabral'): World3D {
    let world = made.get(map);
    if (!world) made.set(map, world = new World3D(map, parent, hero));
    return world;
  }

  private constructor(map: WorldMap, private readonly parent: HTMLElement, hero: 'cabral' | 'inti') {
    this.hero = hero === 'inti' ? new IntiFigure() : new CabralFigure();
    this.nahuel = hero === 'inti' ? new NahuelFigure() : null;
    this.orbs = hero === 'inti' ? new Orbs() : null;
    this.lightning = hero === 'inti' ? new Lightning3D() : null;
    this.healing = hero === 'inti' ? new Healing3D() : null;
    this.calling = hero === 'inti' ? new Calling3D() : null;
    // Each beat of her kultrún a tremor, growing toward the nahuel's coming.
    if (this.calling) this.calling.felt = beat => this.view.jolt(0.12, beat);
    // Cabral's low-end preset keeps the sun and its 1024px map even at 30 fps.
    this.view = new View(parent, hero === 'cabral');
    // The look's panel, while developing: L, since P shows the game's collision boxes.
    if (import.meta.env.DEV) mountPanel(this.view, { key: 'KeyL', hidden: true });
    const country = raiseCountry(map);
    if (map.arrayan) {
      this.arrayan = new Arrayan(map.arrayan, country.wind);
      this.view.scene.add(this.arrayan.group);
    }
    this.houses = country.houses;
    if (this.hero instanceof CabralFigure) this.prints = this.hero.leaveTracks(country.soil, this.houses);
    else {
      this.prints = new Footprints(country.soil, this.houses);
      country.soil.reflections.excluded.add(this.prints.mesh);
    }
    this.tracks = new ActorTracks(this.prints);
    country.soil.reflections.excluded.add(this.tracks.shadows);
    this.plants = country.plants;
    if (map.chief) this.plants.push({ ...map.chief, hw: 16, hh: 9 });
    if (map.mother) this.plants.push({ ...map.mother, hw: 22, hh: 12 });
    if (map.hearth) this.plants.push({ ...map.hearth, hw: 39, hh: 20 });
    if (map.rukas?.length) {
      this.yards = new Yards(map.rukas);
      this.view.scene.add(this.yards.group);
      this.plants.push(...placeRukas(this.view.scene, map.rukas), ...this.yards.obstacles);
    }
    this.people = new People(map, country.wind);
    if (map.arrayan) {
      this.traveler.visible = false;
      this.people.group.add(this.traveler);
      void model('gente/3d/viajero/viajero.glb', 87).then(body => {
        boundActor(body);
        body.name = 'El viajero';
        // Keep his face and poncho readable under the canopy at the northern edge.
        body.traverse(part => {
          if (part instanceof THREE.Mesh && part.material.map) {
            part.material.emissiveMap = part.material.map;
            part.material.emissive.setRGB(.42, .35, .29);
          }
        });
        const motion = new Motion(body);
        const stride = motion.reach('paso', 'L_Foot') * body.scale.x * motion.seconds('paso');
        // Layer the bow over the idle pose, restoring it before the next mixer tick.
        const joints = ['Waist', 'Spine02', 'Head'].map(name => body.getObjectByName(name)!);
        const rest = joints.map(joint => joint.quaternion.clone());
        const axis = new THREE.Vector3(), rotation = new THREE.Quaternion();
        let bent = false;
        const bow = (time: number) => {
          if (!time) {
            if (bent) joints.forEach((joint, i) => joint.quaternion.copy(rest[i]));
            bent = false;
            return;
          }
          bent = true;
          joints.forEach((joint, i) => {
            rest[i].copy(joint.quaternion);
            const t = time - i * .045;
            const weight = THREE.MathUtils.smootherstep(t, 0, .44) * (1 - THREE.MathUtils.smootherstep(t, .63, 1.16));
            joint.getWorldQuaternion(rotation);
            axis.set(1, 0, 0).applyQuaternion(this.traveler.quaternion).applyQuaternion(rotation.invert());
            joint.rotateOnAxis(axis, weight * [.22, .14, .21][i]);
          });
        };
        this.travelerWalk = { motion, stride, bow };
        this.traveler.add(body);
      });
    }
    this.people.stampFelt = () => this.view.jolt(0.11, 2, true);
    this.strewn = new Strewn(map);
    this.view.wind = country.wind;
    this.view.soil = country.soil;
    this.view.lamps = country.lamps;
    this.errands = new Errands(map, country.lamps);
    // Behind the chapel, the friars' two carts left standing, unyoked, side by side (the hostages' way
    // out): there only once there is reason for them to be (`parked`).
    const parked = map.spots?.find(s => s.id === 'carretas');
    if (parked) {
      const { x, y } = middle(parked.plot);
      for (const side of [-1, 1]) {
        const cart = new Cart(false, false);
        cart.group.visible = false;
        this.parkedCarts.push(cart);
        this.view.scene.add(cart.group);
        void cart.loaded.then(() => cart.update(0, ground(x + PARKED.right + side * PARKED.apart, y + PARKED.down), PARKED.facing));
      }
    }
    this.sign.style.cssText = "opacity:0;transition:opacity 0.25s;position:fixed;left:0;top:0;z-index:12;pointer-events:none;width:max-content;max-width:300px;text-align:center;font:16px/1.25 'Silkscreen',ui-monospace,monospace;color:#f0e3c4;text-shadow:0 2px 0 #14110f,0 0 6px #14110f;transform:translate(-50%,-100%)";
    document.body.appendChild(this.sign);
    const forest = this.forest = new Forest3D(map, country.soil, country.wind, this.view.sunCasters);
    // The sun's shadows are reckoned only as high as the tallest thing on this map (a man, at least).
    this.view.tallest = Math.max(120, country.tallest, forest.tallest);
    this.view.scene.add(country.group, forest.group, ...(this.nahuel ? [this.nahuel.group] : []), ...(this.orbs ? [this.orbs.group] : []), ...(this.lightning ? [this.lightning.group] : []), ...(this.healing ? [this.healing.group] : []), ...(this.calling ? [this.calling.group] : []), this.people.group, this.strewn.group, this.errands.group, this.hero.group, ...(this.hero instanceof IntiFigure ? [this.hero.around] : []), this.royalists.group, this.marks.group, this.lockRing.group);
    // A sergeant's roar is felt: a faint shake of the camera, its rings leaving his feet.
    this.royalists.shoutFelt = () => this.view.jolt(ROAR.seconds, ROAR.pixels);
    for (const ask of this.houses.flatMap(house => house.asks)) this.view.over.add(ask);
    for (const { sign } of this.people.signs.values()) this.view.over.add(sign);
    this.view.scene.add(roomLight());
    // The blast itself is the 2D game's, which hurts; this only shows the ball and what it raises.
    this.shots = new Shots(this.view.camera, (from, to) => this.strikes(from, to), () => {});
    // Theirs is stopped by the 2D game's word that it struck him (`wounded`), not by a test of its own:
    // drawn from the muzzle on his shoulder, its line ran beside the 2D ball's and passed through him.
    this.volleys = new Shots(this.view.camera, () => null, () => {}, false, SHOT);
    this.tracers = new Shots(this.view.camera, () => null, () => {}, false, SHOT, true);
    this.impacts = new Impacts(this.view.camera, () => this.view.look);
    this.view.scene.add(this.shots.group, this.volleys.group, this.tracers.group, this.impacts.group, this.mendings.group, this.fury.group, this.battery.group);
    // What its blast hurts, and the shake, are the 2D game's; here it is seen.
    this.grenades = new Grenades(this.view.camera);
    this.view.scene.add(this.grenades.group, this.throwing.group);
    this.warm(!!map.round?.letters);
  }

  /**
   * Every effect once, far out of sight, and everything compiled: the first shot, blast, blow or
   * draught in play would otherwise have its materials compiled then, and freeze it.
   */
  private warm(cuts: boolean): void {
    const away = { x: -20000, y: -20000 };
    this.grenades.warm(away);
    this.shots.warm(away);
    this.volleys.warm(away);
    this.tracers.warm(away);
    this.impacts.spawn(ground(away.x, away.y, 40), ground(away.x + 10, away.y, 40));
    // About him wherever he is, so ended as soon as it is compiled.
    this.mendings.begin(0xffffff);
    // Compile the first framed bar on the overlay, which renders directly to
    // the screen. Leave it hidden until an enemy actually takes damage.
    if (this.orbs) this.enemyLife('inti-foe0', null, 0, null);
    this.view.warm(() => {
      const sample = this.royalists.warmup() ?? new THREE.Group();
      if (cuts) this.forest.warmCut(sample);
      return sample;
    });
    this.mendings.stop();
  }

  /**
   * The other player, in a versus (vs/): their figure, posed from what their game sends; their own
   * shots, stopped on whoever plays here (`rivalStrikes`); and, if it is Inti, her lights.
   */
  private rival: {
    figure: CabralFigure | IntiFigure; shots: Shots; grenades: Grenades;
    orbs: Orbs | null; lightning: Lightning3D | null; healing: Healing3D | null; calling: Calling3D | null; nahuel: NahuelFigure | null; from: Vec;
  } | null = null;
  /** What the other player's ball is tested against: whoever plays here. */
  rivalStrikes: Strikes = () => null;

  /** The other player comes onto this map, playing `hero`. Once: a second call changes nothing. */
  versus(hero: 'cabral' | 'inti'): void {
    if (this.rival) return;
    const inti = hero === 'inti';
    const figure = inti ? new IntiFigure() : new CabralFigure();
    this.rival = {
      figure,
      shots: new Shots(this.view.camera, (from, to) => this.rivalStrikes(from, to), () => {}),
      grenades: new Grenades(this.view.camera),
      orbs: inti ? new Orbs() : null, lightning: inti ? new Lightning3D() : null,
      healing: inti ? new Healing3D() : null, calling: inti ? new Calling3D() : null, nahuel: inti ? new NahuelFigure() : null,
      from: { x: 0, y: 0 },
    };
    const { shots, grenades, orbs, lightning, healing, calling, nahuel } = this.rival;
    this.view.scene.add(figure.group, shots.group, grenades.group, ...(figure instanceof IntiFigure ? [figure.around] : []),
      ...[orbs, lightning, healing, calling, nahuel].flatMap(one => one ? [one.group] : []));
  }

  /** The other player as they stand this step: from their puppet, and what else their game sent. */
  rivalUpdate(dt: number, c: Posed, b: Besides): void {
    const rival = this.rival;
    if (!rival) return;
    const { figure } = rival;
    if (figure instanceof IntiFigure) { figure.aim = b.castWay; figure.locked = b.locked; }
    figure.update(dt, c as MachiController, {
      from: rival.from, aimed: b.aimed, fallen: b.fallen, dashTime: b.dashTime, trail: true,
      hurt: b.hurt, rage: b.rage, sick: b.sick, scorched: b.scorched,
    });
    rival.from = { x: c.x, y: c.y };
    rival.orbs?.update(dt, b.flying, [], figure.position, figure instanceof IntiFigure ? figure.forming() : null);
    rival.lightning?.update(dt, b.waiting);
    rival.healing?.update(dt, figure.position, b.healing);
    rival.calling?.update(dt, figure.position, b.calling);
    rival.nahuel?.update(dt, (b.nahuel ?? { x: c.x, y: c.y, mode: 'gone', t: 0, faceX: 1, back: false, present: false }) as unknown as NahuelBrain);
    rival.shots.update(dt);
    rival.grenades.update(dt);
    // Their life over their head, once they have lost any.
    this.life('rival', b.fallen ? null : c, 110, b.life);
  }

  /** The other player's musket goes off, from its muzzle as it is drawn here. */
  rivalFire(): void {
    const figure = this.rival?.figure;
    const barrel = figure instanceof CabralFigure ? figure.barrel() : null;
    if (barrel) this.rival!.shots.fire(barrel.tip, barrel.way);
  }

  /** The other player throws a grenade. */
  rivalLob(from: Vec, to: Vec, throwing: number): void {
    const figure = this.rival?.figure;
    this.rival?.grenades.lob(from, to, throwing * THROWN, () => figure instanceof CabralFigure ? figure.grenade() : null);
  }

  /** The other player calls her lightning down on a patch, and it falls. */
  rivalStrike(c: Vec, at: Vec): void {
    const figure = this.rival?.figure;
    if (figure instanceof IntiFigure) figure.strike(c, at);
  }

  rivalBolt(x: number, y: number, radius: number): void {
    this.rival?.lightning?.strike(x, y, radius, this.view.camera);
  }

  /** Where the other player is drawn, if they are. */
  get rivalAt(): THREE.Vector3 | null {
    return this.rival?.figure.position ?? null;
  }

  /** Inti's HUD in 3D (hud3d.ts), on a canvas of its own, once the game first asks for it. */
  private hud3d: Hud3D | null = null;

  /** Shows the HUD in the world, made the first time in the look given, with what the game reads now. */
  prepareHud(look: HudLook): Hud3D {
    return this.hud3d ??= new Hud3D(look, this.view.renderer.domElement);
  }

  hud(look: HudLook, reading: HudReading, dt: number): void {
    this.prepareHud(look).read(reading, dt, this.view.look);
  }

  /** The ring under whom he is locked onto with the gamepad (R3), on the 2D ground; or none. */
  lockedOn(at: Vec | null, dt: number): void {
    this.lockRing.show(at, dt);
  }

  /** Cabral, if it is he who plays this map. */
  get cabral(): CabralFigure | null {
    return this.hero instanceof CabralFigure ? this.hero : null;
  }

  /** The spot of the 2D ground in the middle of the screen, as last drawn (shaken or not). */
  get centre(): Vec {
    const hit = new THREE.Vector3(), way = this.view.camera.getWorldDirection(new THREE.Vector3());
    new THREE.Ray(this.view.camera.position, way).intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit);
    return { x: hit.x, y: hit.z * ISO_Y };
  }

  /** Her nahuel, as its brain has it this step. */
  beast(dt: number, brain: NahuelBrain): void {
    this.nahuel?.update(dt, brain);
  }

  /** The chonchones there are, each drawn as it is this step; one gone from the list is taken away. */
  private birdBars = 0;
  chonchones(dt: number, list: readonly Chonchon[]): void {
    let used = 0;
    for (const one of list) {
      let figure = this.flying.get(one);
      if (!figure) {
        figure = new ChonchonFigure();
        this.flying.set(one, figure);
        this.view.scene.add(figure.group);
      }
      figure.update(dt, one.mind, one.struck, one.burning);
      if (one.mind.alive && one.lifeShare < 1) {
        const height = (figure.group.position.y - heightAt(one.mind.x, one.mind.y)) / UPRIGHT;
        this.enemyLife('bird'+used++, one.mind, height + 46, one.lifeShare);
      }
    }
    for (let i=used; i<this.birdBars; i++) this.enemyLife('bird'+i,null,0,null);
    this.birdBars = used;
    for (const [one, figure] of this.flying) {
      if (list.includes(one)) continue;
      this.view.scene.remove(figure.group);
      this.flying.delete(one);
    }
  }

  /** The way along the ground Inti casts this step, if she does. */
  castWay(way: Vec | null, locked = false): void {
    if (this.hero instanceof IntiFigure) { this.hero.aim = way; this.hero.locked = locked; }
  }

  /** Where the tip of Inti's branch is, as drawn. */
  tip(): THREE.Vector3 | null {
    return this.hero instanceof IntiFigure ? this.hero.tip() : null;
  }

  /** Inti's orbs as the 2D game has them this step: in flight, and lying on the ground. */
  lights(dt: number, flying: readonly Flying[], souls: readonly Soul[], waiting: readonly { x: number; y: number; share: number }[] = [], healing: number | null = null, calling: number | null = null): void {
    this.orbs?.update(dt, flying, souls, this.hero.position, this.hero instanceof IntiFigure ? this.hero.forming() : null);
    this.lightning?.update(dt, waiting);
    this.healing?.update(dt, this.hero.position, healing);
    this.calling?.update(dt, this.hero.position, calling);
  }

  /** Inti's nahuel comes out at a spot of the 2D ground, called from her. */
  summoned(at: Vec): void {
    this.calling?.comes(this.hero.position.clone().setY(this.hero.position.y + 55), ground(at.x, at.y));
  }

  /** A salvo of Roca's battery: its marks on the ground and its blasts, as planned (tropa/battery.ts). The harm and the shaking are the 2D game's. */
  salvo(planned: { marks: Mark[]; blasts: Blast[] }): void {
    this.battery.salvo(planned);
  }

  /** Inti's healing is done. */
  healed(): void {
    this.healing?.healed(this.hero.position);
  }

  /** Inti's lightning falls on a patch of the 2D ground. */
  bolt(x: number, y: number, radius: number): void {
    this.lightning?.strike(x, y, radius, this.view.camera);
  }

  /** Inti calls the lightning down on a patch. */
  strike(c: Vec, at: Vec): void {
    if (this.hero instanceof IntiFigure) this.hero.strike(c, at);
  }

  /** Shown, or hidden (out of the game); and its sign with it. */
  set shown(on: boolean) {
    this.parent.hidden = !on;
    if (!on) this.hint(null, null);
  }

  /** Cabral, as his controller has him this step, and every royalist as his brain has him. */
  update(dt: number, c: MachiController, doing: Doing, royalists: readonly Royalist[]): void {
    if (this.hero instanceof IntiFigure) this.prints.advance(dt);
    doing.combatFX = this.view.look.combatFX;
    this.hero.update(dt, c, doing);
    this.view.wind?.step(dt, this.hero.position);
    // Only those near enough the camera to be seen, or to throw a shadow into its view.
    const across = this.view.camera.right + 260, down = this.view.camera.top + 260;
    this.royalists.update(dt, royalists, (x, y) => Math.abs(x - c.x) < across && Math.abs(y - c.y) < down);
    // The line of the shot and the ring of its blast, as the 2D game draws them while the musket is up:
    // only once it is at his shoulder, not while he takes it from his back.
    const aiming = doing.aimed && c.arming?.kind === 'musket' && c.arming.phase === 'aim';
    this.marks.show(aiming && this.cabral ? this.cabral.aimFrom(c) : null, aiming ? doing.aimed : null);
    // How far he can throw and the patch it would land on, as the 2D game draws them while a grenade is drawn back.
    const drawing = doing.aimed && c.arming?.kind === 'grenade' && c.arming.phase !== 'fire';
    this.throwing.show(drawing ? c : null, drawing ? doing.aimed : null);
    this.grenades.update(dt);
    this.battery.update(dt);
    this.shots.update(dt);
    this.volleys.update(dt);
    this.tracers.update(dt);
    this.impacts.update(dt);
    this.mendings.update(dt, c);
    // A house he is within has its roof lifted off.
    darkenRooms();
    for (const house of this.houses) house.update(dt, c);
    this.people.update(dt, c, this.said?.at);
    this.errands.update(dt);
    shadeRooms();
    // His rage, about him and over the whole picture: eased in, and out as it ends.
    const rage = doing.rage ?? 0;
    this.fury.update(dt, c, rage);
    this.view.fury += (rage - this.view.fury) * Math.min(1, dt * 6);
  }

  /** Whether this thing is drawn lying on the map, to be picked up. */
  lies(what: string): boolean {
    return this.strewn.lies(what);
  }

  /** It has been picked up: it is gone from the ground. */
  taken(what: string): void {
    this.strewn.taken(what);
  }

  /** Whether something lying on the map is there just now (what waits on the story is not, until it has happened). */
  there(what: string, on: boolean): void {
    this.strewn.there(what, on);
  }

  /** Whether the ring of a place where something can be done is shown: while it can be. */
  open(spot: string, on: boolean): void {
    this.errands.open(spot, on);
  }

  /** The ox carts, by the charge each is: drawn where the 2D game has them, turned the way they go. */
  private readonly carts = new Map<string, { cart: Cart; facing: number }>();

  /**
   * An ox cart, this step (the bell's, `campana`, with the bell in its bed): where it is on the 2D ground and which way it heads there (along the
   * ground), or not shown. It turns toward where it heads by degrees, as a cart does.
   */
  carted(id: string, dt: number, at: Vec | null, toward: Vec): void {
    let one = this.carts.get(id);
    if (!one && at) {
      const cart = new Cart(id === 'campana');
      // Seen through whatever hides it, in red.
      void cart.loaded.then(() => seenThrough(cart.group));
      one = { cart, facing: heading(toward.x, toward.y) };
      this.carts.set(id, one);
      this.view.scene.add(one.cart.group);
    }
    if (!one) return;
    one.cart.group.visible = !!at;
    if (!at) return;
    const want = heading(toward.x, toward.y), turn = Math.atan2(Math.sin(want - one.facing), Math.cos(want - one.facing));
    one.facing += turn * Math.min(1, dt * CART_TURN);
    one.cart.update(dt, ground(at.x, at.y), one.facing);
  }

  /** The friars' carts behind the chapel. */
  private readonly parkedCarts: Cart[] = [];

  /** Whether the friars' carts stand behind the chapel: once whoever asks about them has asked. */
  parked(on: boolean): void {
    for (const cart of this.parkedCarts) cart.group.visible = on;
  }

  /** The life left of what is brought along, by its charge: a bar over it, drawn over everything. */
  private readonly bars = new Map<string, { back: THREE.Sprite; fill: THREE.Sprite }>();

  /**
   * What is brought along, this step: where it is on the 2D ground, how high over it the bar stands (as drawn heights are),
   * and the share of its life it has (the bar shown while it has lost any; null: not shown).
   */
  enemyLife(id: string, at: Vec | null, over: number, share: number | null): void {
    this.life(id, at, over, share, true);
  }

  life(id: string, at: Vec | null, over: number, share: number | null, framed = false): void {
    let bar = this.bars.get(id);
    if (!bar) {
      const make = (colour: string, order: number, map: THREE.Texture | null = null) => {
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: colour, depthTest: false, depthWrite: false }));
        s.center.set(0, 0.5);
        s.renderOrder = order;
        this.view.over.add(s);
        return s;
      };
      const art = framed ? foeBar() : null;
      bar = art ? { back: make('#fff', 30, art.frame), fill: make('#fff', 31, art.blood) }
        : { back: make('#1c1410', 30), fill: make('#d23c2a', 31) };
      this.bars.set(id, bar);
    }
    const shown = !!at && share !== null && share < 1;
    bar.back.visible = bar.fill.visible = shown;
    if (!shown) return;
    // Over a cart's hide, where it is drawn; over anyone else's head.
    const cart = this.carts.get(id)?.cart;
    const p = cart?.ready ? cart.top() : ground(at.x, at.y, over * UPRIGHT), w = LIFE.wide;
    const width = framed ? 58 : w + 2;
    bar.back.position.copy(p);
    bar.back.position.x -= width / 2;
    bar.back.scale.set(width, framed ? 14 : LIFE.tall + 2, 1);
    bar.fill.position.copy(p);
    bar.fill.position.x -= w / 2;
    bar.fill.scale.set(Math.max(0.01, w * share), LIFE.tall, 1);
  }

  /** One led along by the hero: where they are on the 2D ground. */
  lead(who: string, at: Vec): void {
    this.people.lead(who, at);
  }

  /** Whether this one, standing about the map, may be talked to just now: a sign over them says so. */
  asking(who: string, on: boolean): void {
    this.people.asking(who, on);
  }

  /** Whether this one stands about the map as a model of their own, to be led along. */
  leads(who: string): boolean {
    return this.people.has(who);
  }

  /** A bonfire built at a place: it stands there from now on. */
  build(spot: string): void {
    this.errands.build(spot);
  }

  /** A bonfire lit at a place. */
  light(spot: string): void {
    this.errands.light(spot);
  }

  /** Whoever lies abed in a house, where they lie, on the 2D ground. */
  get abed(): { who: string; x: number; y: number; over: number }[] {
    return this.houses.flatMap(house => house.abed);
  }

  /** Whoever is in a house, where they stand in it, on the 2D ground. */
  get keepers(): { who: string; x: number; y: number; over: number }[] {
    return this.houses.flatMap(house => house.keeps);
  }

  /** What can be done with someone near, said over them (null: nothing), as the 2D game's sign over them. */
  hint(text: string | null, at: Vec | null, traveler = false): void {
    // Whoever stands about and is newly come near says their thing with what they do now and then.
    const was = this.said?.at;
    this.said = text && at ? { text, at } : null;
    if (at && text && (!was || Math.hypot(was.x - at.x, was.y - at.y) >= 1)) this.people.heard(at);
    // It fades in and out, keeping what it said and where while it fades.
    if (this.said) {
      if (this.sign.textContent !== this.said.text) {
        this.sign.textContent = this.said.text;
        this.sign.style.maxWidth = traveler ? 'min(360px, 90vw)' : '300px';
      }
      // Just under the question mark of whoever is in a house (lower over one who sits); over the head of
      // whoever stands about (lower over one who lies); else as high as a man.
      const { x, y } = this.said.at, near = [...this.keepers, ...this.abed].find(k => Math.hypot(k.x - x, k.y - y) < 1);
      this.signAt = { at: this.said.at, traveler, over: traveler ? 95 * UPRIGHT : near ? near.over - SIGN_UNDER : this.people.over(this.said.at) ?? this.strewn.over(this.said.at) ?? 100 * UPRIGHT };
    }
    this.sign.style.opacity = this.said ? '1' : '0';
  }

  /** Keeps a step out of the houses' walls: in and out only by their doors. */
  hold(from: Vec, to: Vec): Vec {
    return this.houses.reduce((at, house) => house.hold(from, at), to);
  }

  /** Whether a spot is within a house's walls, where nobody else goes yet. */
  housed(at: Vec): boolean {
    return this.houses.some(house => house.within(at));
  }

  /** Life or mana comes back to him, in its colour. */
  mend(colour: number): void {
    this.mendings.begin(colour);
  }

  /** His musket goes off: from its muzzle, along its barrel. */
  fire(): void {
    const barrel = this.cabral?.barrel() ?? null;
    if (barrel) this.shots.fire(barrel.tip, barrel.way);
  }

  /** His grenade is thrown, as the 2D game lobs it: it leaves his hand as the throw does. */
  lob(from: Vec, to: Vec, throwing: number): void {
    this.grenades.lob(from, to, throwing * THROWN, () => this.cabral?.grenade() ?? null);
  }

  /** A royalist's goes off. */
  volley(who: Royalist, way: { x: number; y: number } = who.mind.dir): void {
    // From his muzzle, along the 2D game's ball (the one that hurts): level, the way he faces (or the way given: a burst's).
    const muzzle = this.royalists.muzzle(who);
    if (muzzle) (who.look3d === 'roca' ? this.tracers : this.volleys).fire(muzzle.tip, new THREE.Vector3(way.x, 0, way.y).normalize());
  }

  /** Whether a spot of the 2D game's ground is in sight, as the camera now stands (`past`: the share of the view beyond its edges counted in). */
  sees(at: Vec, past = 0): boolean {
    const p = ground(at.x, at.y).project(this.view.camera);
    return Math.abs(p.x) <= 1 + past && Math.abs(p.y) <= 1 + past;
  }

  /** A fallen royalist is taken off the field where he lies, he and his blood. */
  bury(who: Royalist): void {
    this.royalists.bury(who);
  }

  /** The possessed apestados of the Wekufe's fight, each as he is this step; `next`, where the Wekufe goes as one of them dies. */
  poseidos(dt: number, list: readonly Possessed3D[], next: (who: Possessed3D) => Vec | null): void {
    for (const who of list) {
      let figure = this.possessed.get(who);
      if (!figure) {
        figure = new PoseidoFigure();
        this.possessed.set(who, figure);
        this.view.scene.add(figure.group);
      }
      figure.update(dt, who, next(who));
    }
    for (const [who, figure] of this.possessed) {
      if (list.includes(who)) continue;
      figure.remove();
      this.possessed.delete(who);
    }
  }

  /** The Wekufe, as he is this step, once there is one on the field; whether his red fire has reached her. */
  wekufe(dt: number, mind: WekufeMind, her: Vec, dodging: boolean, hurt: number): boolean {
    if (!this.wekufeFigure) {
      this.wekufeFigure = new WekufeFigure();
      this.view.scene.add(this.wekufeFigure.group);
    }
    return this.wekufeFigure.update(dt, mind, her, dodging, hurt);
  }

  /** A royalist's ball strikes Cabral, where he stands: the ball stops on him and he bleeds. */
  wounded(at: Vec): void {
    this.volleys.stop(ground(at.x, at.y, 44 * UPRIGHT));
    this.tracers.stop(ground(at.x, at.y, 44 * UPRIGHT));
  }

    /** A blow lands on a royalist, struck from where Cabral stands. */
  blow(who: Royalist, from: Vec): void {
    this.impacts.spawn(this.royalists.chest(who, from), ground(from.x, from.y, 50));
  }

  /** The camera shakes, as the 2D game's does when a blow is felt. */
  jolt(seconds: number, pixels: number, fading = false): void {
    this.view.jolt(seconds, pixels, fading);
  }

  /** The spot of the 2D game's ground under a point of the screen (in the page's pixels). */
  underPointer(x: number, y: number): Vec | null {
    this.caster.setFromCamera(this.view.pointAt(x, y), this.view.camera);
    return onTheGround(this.caster.ray);
  }

  get treeReady() { return !this.arrayan || this.arrayan.ready; }

  /** Draws the world with a spot of the 2D ground in the middle of the screen. */
  draw(centre: Vec, dt: number, rebirth = 1): void {
    this.arrayan?.update(dt, centre, rebirth);
    if (this.arrayan) this.hero.group.visible = rebirth >= .31;
    this.yards?.update(dt, centre);
    this.forest.update(dt);
    this.view.follow(ground(centre.x, centre.y), dt);
    // The trees between the camera and whoever plays are opened about them.
    Forest3D.seeThrough(this.hero.position.clone().setY(this.hero.position.y + 40), this.view.camera, this.view.sunward);
    // The sign over whoever it is for, above their head.
    if (this.signAt) {
      this.view.camera.updateMatrixWorld();
      const p = ground(this.signAt.at.x, this.signAt.at.y, this.signAt.over).project(this.view.camera);
      const box = this.view.renderer.domElement.getBoundingClientRect();
      let x = box.left + (p.x + 1) / 2 * box.width;
      let y = box.top + (1 - p.y) / 2 * box.height;
      if (this.signAt.traveler) {
        // Keep the farewell readable as the camera pulls back to Inti.
        const inset = this.sign.offsetWidth / 2 + 8;
        x = THREE.MathUtils.clamp(x, inset, window.innerWidth - inset);
        y = THREE.MathUtils.clamp(y, this.sign.offsetHeight + 50, window.innerHeight - 12);
      }
      this.sign.style.left = `${Math.round(x)}px`;
      this.sign.style.top = `${Math.round(y)}px`;
    }
    const tracks = this.tracks;
    tracks.begin(dt, centre, this.view.camera, this.view.look.bootShade);
    if (this.hero instanceof IntiFigure) tracks.group(this.hero.group);
    tracks.group(this.nahuel?.group);
    tracks.group(this.rival?.figure.group);
    tracks.group(this.rival?.nahuel?.group);
    tracks.group(this.royalists.group);
    tracks.group(this.people.group);
    for (const house of this.houses) house.contacts(tracks);
    tracks.group(this.wekufeFigure?.group);
    for (const actor of this.possessed.values()) tracks.group(actor.group);
    for (const actor of this.flying.values()) tracks.airborne(actor.group);
    this.view.draw();
  }
}
