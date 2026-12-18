import Phaser from 'phaser';
import { HitFX } from '../fx/HitFX';
import type { Vec } from '../machi/controller';
import { ISO_Y } from '../machi/data';
import type { Footprint } from '../world/footprint';
import { AIM, DYING, GIRTH, LIFE, LOWER, RealistaBrain, SLASH_TIME, type Bounds, type Deed } from './brain';

// The sheets, each a single row of square frames with his feet on the
// bottom row. `ax` is where the middle of his body falls in a frame. All are
// drawn facing right: toward the viewer, or away for the ones from behind.
const SIZE = 90;
const SHEETS = {
  walk:       { src: 'realista/marcha_frente.png',   ax: 42 },
  walk_back:  { src: 'realista/marcha_espalda.png',  ax: 42 },
  walk_south: { src: 'realista/marcha_sur.png',      ax: 43 },
  walk_north: { src: 'realista/marcha_norte.png',    ax: 45 },
  shoot:      { src: 'realista/disparo_frente.png',  ax: 42 },
  shoot_back: { src: 'realista/disparo_espalda.png', ax: 42 },
  shoot_down: { src: 'realista/disparo_diagonal.png', ax: 42 },
  shoot_south: { src: 'realista/disparo_sur.png',    ax: 42 },
  shoot_north: { src: 'realista/disparo_norte.png',  ax: 42 },
  slash:      { src: 'realista/tajo_frente.png',     ax: 42 },
  slash_back: { src: 'realista/tajo_espalda.png',    ax: 42 },
  death:      { src: 'realista/muerte.png',          ax: 42 },
};
type SheetName = keyof typeof SHEETS;

// Each shooting sheet: the frames that bring the musket up, the one held
// while he aims, and those from the shot on; and the angle on screen its
// barrel is drawn at, in degrees below level.
const SHOTS = {
  shoot_north: { drawn: -90, raise: [0, 1, 2], aim: 3, fired: [6, 7, 7] },
  shoot_back:  { drawn: -20, raise: [0, 1, 2], aim: 3, fired: [4, 5, 7] },
  shoot:       { drawn: 0,   raise: [0, 1, 2], aim: 3, fired: [5, 6, 7] },
  shoot_down:  { drawn: 42,  raise: [0, 1, 2], aim: 3, fired: [5, 6, 7] },
  shoot_south: { drawn: 90,  raise: [1, 2, 3], aim: 4, fired: [5, 6, 7] },
};
type ShotName = keyof typeof SHOTS;

// The marching sheets likewise, by the angle on screen he is drawn heading at.
const WALKS = { walk_north: -90, walk_back: -25, walk: 15, walk_south: 90 };
type WalkName = keyof typeof WALKS;

const SCALE = 1.1;       // he is drawn a little smaller than the heroes
const WALK_FPS = 8;
const RAISE = 0.3;       // seconds of the aim spent bringing the musket up
const FADE = 0.8;        // seconds his body takes to fade
const FLASH = 0.22;      // seconds the red takes to fade
const TORSO = { up: 40, hw: 9, hh: 30 }; // the part of him a spell has to be seen to touch
const BAR_W = 16;        // life bar, in pixels
const BAR_UP = 92;       // how far above his feet the bar sits

/** A royalist soldier on screen: draws what his brain is doing and takes the hits. */
export class Realista {
  /** Invisible box over his body, which the physics engine tests against. */
  readonly zone: Phaser.GameObjects.Zone;

  private brain: RealistaBrain;
  private sprite: Phaser.GameObjects.Sprite;
  private shadow: Phaser.GameObjects.Ellipse;
  private barBack: Phaser.GameObjects.Rectangle;
  private bar: Phaser.GameObjects.Rectangle;
  private fx?: HitFX;
  private flash = 0;
  private shown = LIFE;
  /** Runs his step, offset so several do not march in time. */
  private clock = Math.random();

  constructor(scene: Phaser.Scene, x: number, y: number, bounds?: Bounds) {
    this.brain = new RealistaBrain(x, y, bounds);
    this.shadow = scene.add.ellipse(x, y, 22, 8, 0x000000, 0.28);
    this.sprite = scene.add.sprite(x, y, SHEETS.walk.src, 0).setScale(SCALE);
    this.zone = scene.add.zone(x, y, TORSO.hw * 2, TORSO.hh * 2);
    scene.physics.add.existing(this.zone);
    this.zone.setData('enemy', this);
    this.barBack = scene.add.rectangle(x, y, BAR_W + 2, 4, 0x14110f, 0.85).setDepth(1e6);
    this.bar = scene.add.rectangle(x, y, BAR_W, 2, 0xd23c2a).setOrigin(0, 0.5).setDepth(1e6);

    this.fx = HitFX.on(this.sprite);
    this.draw();
  }

  destroy(): void {
    this.zone.destroy();
    this.sprite.destroy();
    this.shadow.destroy();
    this.bar.destroy();
    this.barBack.destroy();
  }

  static preload(scene: Phaser.Scene): void {
    for (const { src } of Object.values(SHEETS)) {
      scene.load.spritesheet(src, src, { frameWidth: SIZE, frameHeight: SIZE });
    }
  }

  get alive(): boolean {
    return this.brain.alive;
  }

  /** What his brain is doing, for whoever draws him otherwise (the 3D game). */
  get mind(): Readonly<RealistaBrain> {
    return this.brain;
  }

  /** How red he is flashing, struck: 0 to 1. */
  get hurt(): number {
    return this.flash;
  }

  /** Whether a sergeant's shout has quickened him just now. */
  get hasted(): boolean {
    return this.brain.quick > 0;
  }

  /** How strongly he smoulders, from 0 to 1, while he is on fire. */
  set burning(amount: number) {
    if (this.fx) this.fx.burn = amount;
  }

  /** The spot on the ground he stands on, and how far his body reaches from there. */
  get ground(): Vec {
    return { x: this.brain.x, y: this.brain.y };
  }
  readonly girth = GIRTH;

  /** His body as it appears on screen. */
  get body(): Footprint {
    return { x: this.brain.x, y: this.brain.y - TORSO.up, hw: TORSO.hw, hh: TORSO.hh };
  }

  /** Struck by something travelling along (dx, dy) on screen. */
  hit(dx: number, dy: number, amount = 1): void {
    if (!this.alive) return;
    this.brain.hit(dx, dy, amount);
    this.flash = 1;
  }

  /** Makes him hold a post: he walks only on the ground he is given, and once fallen is back only when called. */
  hold(ground: (x: number, y: number) => boolean): this {
    this.brain.returns = false;
    this.brain.ground = ground;
    this.brain.patrols = true;
    return this;
  }

  /** Makes him one of a wave: he comes on from wherever he is, and is not back once down. */
  sent(ground: (x: number, y: number) => boolean): this {
    this.hold(ground);
    this.brain.relentless = true;
    return this;
  }

  /** Makes him one who commands: he takes that much to bring down, and stands a little taller than his men. */
  commands(life: number): this {
    this.brain.max = this.brain.life = life;
    this.shown = life;
    this.sprite.setScale(SCALE * 1.18);
    return this;
  }

  /** Quickens him for a while, as a sergeant's shout does. */
  /** Struck, or one of his own nearby: he comes after the hero wherever they are, for a while. */
  provoke(seconds: number): void { this.brain.provoke(seconds); }

  /** How he finds his way round what is in the way; see the brain. */
  set route(route: RealistaBrain['route']) { this.brain.route = route; }
  /** The ground alight about him, which he keeps out of. */
  set fires(fires: RealistaBrain['fires']) { this.brain.fires = fires; }

  /** Which way round the hero he comes at; see the brain. */
  set flank(side: { x: number; y: number }) { this.brain.flank = side; }

  /** Eases him aside along the ground. */
  shove(dx: number, dy: number): void { this.brain.shove(dx, dy); }

  hurry(seconds: number): void {
    this.brain.quick = Math.max(this.brain.quick, seconds);
  }

  /** Takes him off the field at once, for good. */
  dismiss(): void {
    this.brain.vanish();
    this.draw();
  }

  /** Puts him back at his post, whole, if he has fallen. */
  revive(): void {
    this.brain.revive();
    this.shown = this.brain.life;
  }

  /** Leaves him out of the drawing while nobody is near enough to see him; his next step shows him again. */
  sleep(): void {
    if (!this.sprite.visible && !this.shadow.visible) return;
    for (const part of [this.sprite, this.shadow, this.barBack, this.bar]) part.setVisible(false);
  }

  /** Advances him. `her` is where she stands, if she can be attacked. Returns what he did this step. */
  update(dt: number, her: Vec | null): Deed {
    const deed = this.brain.update(dt, her);
    this.clock += dt;
    this.flash = Math.max(0, this.flash - dt / FLASH);
    this.shown += (this.brain.life - this.shown) * Math.min(1, dt * 14);
    this.draw();
    return deed;
  }

  // The shooting sheet whose barrel is drawn nearest the way he aims. On
  // screen the vertical part of his aim is foreshortened; the sheets point
  // right, and are mirrored to point left.
  private shot(): ShotName {
    const angle = this.heading();
    let best: ShotName = 'shoot';
    for (const name of Object.keys(SHOTS) as ShotName[]) {
      if (Math.abs(SHOTS[name].drawn - angle) < Math.abs(SHOTS[best].drawn - angle)) best = name;
    }
    return best;
  }

  // And the marching sheet nearest the way he faces.
  private walk(): WalkName {
    const angle = this.heading();
    let best: WalkName = 'walk';
    for (const name of Object.keys(WALKS) as WalkName[]) {
      if (Math.abs(WALKS[name] - angle) < Math.abs(WALKS[best] - angle)) best = name;
    }
    return best;
  }

  // The angle on screen he faces at, in degrees below level, left and right alike.
  private heading(): number {
    const { x, y } = this.brain.dir;
    return Phaser.Math.RadToDeg(Math.atan2(y * ISO_Y, Math.abs(x)));
  }

  private draw(): void {
    const b = this.brain;
    let name: SheetName = this.walk();
    let frame = 0, alpha = 1;

    switch (b.mode) {
      case 'walk':
        frame = Math.floor(this.clock * WALK_FPS) % 8;
        break;
      case 'aim': {
        // Up to his shoulder, then held dead still until the shot.
        const shot = this.shot();
        name = shot;
        frame = b.t < RAISE ? SHOTS[shot].raise[Math.floor(b.t / RAISE * 3)] : SHOTS[shot].aim;
        if (b.t > AIM - 0.06) frame = SHOTS[shot].fired[0];
        break;
      }
      case 'lower': {
        const shot = this.shot();
        name = shot;
        frame = SHOTS[shot].fired[Math.min(2, Math.floor(b.t / LOWER * 3))];
        break;
      }
      case 'slash':
        name = b.back ? 'slash_back' : 'slash';
        frame = Math.min(7, Math.floor(b.t / SLASH_TIME * 8));
        break;
      case 'dying':
        name = 'death';
        frame = Math.min(11, Math.floor(b.t / DYING * 12));
        break;
      case 'gone':
        name = 'death';
        frame = 11;
        alpha = Math.max(0, 1 - b.t / FADE);
        break;
    }

    const sheet = SHEETS[name];
    const flip = b.faceX < 0;
    const x = Math.round(b.x), y = Math.round(b.y);
    this.sprite
      .setTexture(sheet.src, frame)
      .setFlipX(flip)
      .setDisplayOrigin(flip ? SIZE - sheet.ax : sheet.ax, SIZE)
      .setPosition(x, y)
      .setDepth(y)
      .setAlpha(alpha)
      .setVisible(alpha > 0);
    const alive = b.alive;
    this.shadow.setPosition(x, y).setDepth(y - 0.5).setVisible(alive);

    this.zone.setPosition(x, y - TORSO.up);
    (this.zone.body as Phaser.Physics.Arcade.Body).enable = alive;
    const hurt = alive && b.life < b.max;
    this.barBack.setPosition(x, y - BAR_UP).setVisible(hurt);
    this.bar.setPosition(x - BAR_W / 2, y - BAR_UP).setVisible(hurt)
      .setSize(Math.max(0, BAR_W * this.shown / b.max), 2);

    if (this.fx) this.fx.amount = this.flash;
    else if (this.flash > 0) this.sprite.setTintFill(0xff2a1f);
    else this.sprite.clearTint();
  }
}
