import { media } from '../media';
import Phaser from 'phaser';
import { touch } from '../touch';
import { playMusic } from '../music';
import { launch, playMode, type Playable } from '../playMode';
import { openLobby } from '../vs/lobby';
import { beginLoading, loading, waitingForScene } from '../loading';
import { load, saveWarning } from '../save';

// The screen is laid out on a canvas of this size, shown as large as fits.
const H = 420;
const CARD_Y = 206;     // centre of the cards
const APART = 208;
const FADE = 350;       // milliseconds to fade in and out
const DIM = 0x4a4654;   // tint of the card that is not chosen
const SMALL = 0.93;     // and its size beside the chosen one
const TURN = 0.16;       // seconds a card takes to come forward or fall back
const FPS = 8;            // of a card's animation, which only the chosen one plays
const ICON = 18;        // display size, independent of the HUD image resolution

interface Card {
  hero: Playable;
  name: string;
  calling: string;
  accent: number;
  icons: string[];
  /** Size of one frame of its animated picture. */
  w: number;
  h: number;
  /** Not to be played yet, and what is said over it instead. */
  soon?: string;
}

const CARDS: Card[] = [
  { hero: 'inti', name: 'Inti', calling: 'Machi · maná', accent: 0x46e6fa, w: 183, h: 320,
    icons: ['hud/iconos/rayo.png', 'hud/iconos/lawen.png'] },
  { hero: 'cabral', name: 'Cabral', calling: 'Granadero · furia', accent: 0xff7a00, w: 178, h: 314,
    icons: ['hud/iconos/mosquete.png', 'hud/iconos/granada.png'] },
  { hero: 'guemes', name: 'Güemes', calling: 'Gaucho · temple', accent: 0xff6549, w: 180, h: 320,
    icons: ['hud/iconos/boleadoras_guemes.png', 'hud/iconos/contraataque_guemes.png'] },
];
const CARDS_W = (CARDS.length - 1) * APART + 192;
const W = CARDS_W + 60;

// The river at nightfall behind it all, and the stretch of shore with the
// camp, which is animated and laid back over the same spot.
const BACK = { src: 'seleccion/fondo.png', w: 480, h: 270 };
const CAMP = { src: 'seleccion/campamento.png', x: 176, y: 58, w: 300, h: 150, fps: 8 };

// The game's pixel blackletter. It lands on its grid only at 21px, so the
// small lines are that size drawn at half scale.
const GOTHIC = "'Jacquard 12', Georgia, serif";
const BIG = '21px', HALF = 0.5;
const hex = (colour: number) => `#${colour.toString(16).padStart(6, '0')}`;

interface Shown {
  card: Card;
  picture: Phaser.GameObjects.Sprite;
  border: Phaser.GameObjects.Rectangle;
  name: Phaser.GameObjects.Text;
  calling: Phaser.GameObjects.Text;
  progress: Phaser.GameObjects.Text;
  icons: Phaser.GameObjects.Image[];
  /** How far forward it is: 1 chosen, 0 in shadow. */
  lit: number;
}

/** Who to play: one card each, side by side; the chosen one lit, the other in shadow. */
export class SelectScene extends Phaser.Scene {
  private shown: Shown[] = [];
  private texts: Phaser.GameObjects.Text[] = [];
  private back!: Phaser.GameObjects.Container;
  private chosen = Math.max(0, CARDS.findIndex(card => !card.soon));
  private leaving = false;

  constructor() {
    super('select');
  }

  preload(): void {
    // Switching heroes skips the title, including its loading screen.
    if (!document.getElementById('loading')!.hidden) beginLoading(this);
    this.load.image(BACK.src, media(BACK.src));
    this.load.spritesheet(CAMP.src, media(CAMP.src), { frameWidth: CAMP.w, frameHeight: CAMP.h });
    for (const { hero, icons, w, h } of CARDS) {
      this.load.spritesheet(`select-${hero}`, media(`seleccion/${hero}.png`), { frameWidth: w, frameHeight: h });
      for (const icon of icons) this.load.image(icon, media(icon));
    }
  }

  create(): void {
    this.shown = [];
    this.texts = [];
    this.leaving = false;
    this.cameras.main.setBackgroundColor(0x0d0b12);
    // The music from the title goes on here, or begins if this was come to directly.
    playMusic('intro');

    // Laid out about its own centre, so it can be sized to cover the screen.
    if (!this.anims.exists(CAMP.src)) {
      this.anims.create({ key: CAMP.src, frames: this.anims.generateFrameNumbers(CAMP.src), frameRate: CAMP.fps, repeat: -1 });
    }
    this.back = this.add.container(W / 2, H / 2, [
      this.add.image(0, 0, BACK.src),
      this.add.sprite(CAMP.x - BACK.w / 2, CAMP.y - BACK.h / 2, CAMP.src).setOrigin(0).play(CAMP.src),
    ]);

    this.texts.push(this.add.text(W / 2, 15, 'Elegí tu destino', {
      fontFamily: GOTHIC, fontSize: BIG, color: '#e2c478', stroke: '#0d0b12', strokeThickness: 4,
    }).setOrigin(0.5).setLetterSpacing(1));
    this.texts.push(this.add.text(W / 2, H - 10, touch.on ? 'Tocá un personaje para elegir el modo' : 'Flechas para elegir   ·   Enter o clic para continuar', {
      fontFamily: GOTHIC, fontSize: BIG, color: '#b8ad98', stroke: '#0d0b12', strokeThickness: 4,
    }).setOrigin(0.5).setScale(HALF));

    const campaign = load('cabral');
    const cabral = campaign ? 'Continuar · Nivel ' + (campaign.growth?.level ?? 1)
      : saveWarning('cabral') ? 'Guardado no disponible' : 'Nueva campaña';
    CARDS.forEach((card, i) => {
      const x = W / 2 + (i - (CARDS.length - 1) / 2) * APART;
      const key = `select-${card.hero}`;
      if (!this.anims.exists(key)) {
        this.anims.create({ key, frames: this.anims.generateFrameNumbers(key), frameRate: FPS, repeat: -1 });
      }
      const picture = this.add.sprite(x, CARD_Y, key, 0).setInteractive({ useHandCursor: true });
      const border = this.add.rectangle(x, CARD_Y, picture.width + 4, picture.height + 4)
        .setStrokeStyle(2, card.accent).setFillStyle();
      const below = CARD_Y + picture.height / 2;
      const left = x - picture.width / 2;
      const name = this.add.text(left + 2, below + 13, card.name, {
        fontFamily: GOTHIC, fontSize: BIG, color: '#f0e3c4', stroke: '#0d0b12', strokeThickness: 4,
      }).setOrigin(0, 0.5).setLetterSpacing(1);
      const calling = this.add.text(left + 2, below + 29, card.calling, {
        fontFamily: GOTHIC, fontSize: BIG, color: hex(card.accent), stroke: '#0d0b12', strokeThickness: 4,
      }).setOrigin(0, 0.5).setScale(HALF);
      const icons = card.icons.map((icon, n) =>
        this.add.image(x + picture.width / 2 - 10 - (card.icons.length - 1 - n) * 21, below + 20, icon).setDisplaySize(ICON, ICON));
      const status = card.hero === 'cabral' ? cabral : card.hero === 'guemes' ? 'Demo · 3 oleadas' : 'Nuevo viaje';
      const progress = this.add.text(x, below - 27, status, {
        fontFamily: GOTHIC, fontSize: BIG, color: '#ffdf97', backgroundColor: '#17110eff',
        padding: { x: 10, y: 3 },
      }).setOrigin(0.5).setScale(0.85);
      this.texts.push(name, calling, progress);
      this.shown.push({ card, picture, border, name, calling, progress, icons, lit: i === this.chosen ? 1 : 0 });

      // One not to be played yet stays in shadow, saying so.
      if (card.soon) {
        this.texts.push(this.add.text(x, CARD_Y, card.soon, {
          fontFamily: GOTHIC, fontSize: BIG, color: '#f0e3c4', stroke: '#0d0b12', strokeThickness: 4,
        }).setOrigin(0.5).setLetterSpacing(1));
      }
      // Let the chosen card keep moving behind the mode picker.
      picture.on('pointerover', () => this.choose(i));
      picture.on('pointerdown', () => { if (card.soon) return; this.choose(i); this.leave(); });
    });

    // One against another, online (vs/): a room is made or come into over this screen.
    const versus = this.add.text(W / 2, 34, touch.on ? '» Versus en línea «' : '» Versus en línea (V) «', {
      fontFamily: GOTHIC, fontSize: BIG, color: '#ffcf6a', stroke: '#0d0b12', strokeThickness: 4,
    }).setOrigin(0.5).setScale(HALF).setInteractive({ useHandCursor: true });
    versus.on('pointerdown', () => this.versus());
    this.texts.push(versus);

    const keys = this.input.keyboard;
    keys?.on('keydown-V', () => this.versus());
    const move = (direction: number) => (event: KeyboardEvent) => {
      // Phaser can process the same queued key twice before the next frame.
      event.stopPropagation();
      this.choose(Phaser.Math.Clamp(this.chosen + direction, 0, CARDS.length - 1));
    };
    keys?.on('keydown-LEFT', move(-1));
    keys?.on('keydown-A', move(-1));
    keys?.on('keydown-RIGHT', move(1));
    keys?.on('keydown-D', move(1));
    const openModes = (event: KeyboardEvent) => {
      // Don't activate the dialog's first button with the same key that opened it.
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) this.leave();
    };
    keys?.on('keydown-ENTER', openModes);
    keys?.on('keydown-SPACE', openModes);

    for (const shown of this.shown) this.show(shown);
    this.choose(this.chosen);
    this.layout();
    // A shared link to a room (?sala=CODE) goes straight into it.
    const room = new URLSearchParams(location.search).get('sala');
    if (room) this.versus(room);
    this.scale.on(Phaser.Scale.Events.RESIZE, this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scale.off(Phaser.Scale.Events.RESIZE, this.layout, this));
    this.cameras.main.fadeIn(FADE, 6, 10, 20);
  }

  // The chosen card comes to life; the other stops where it began.
  private choose(index: number): void {
    if (this.leaving || CARDS[index].soon) return;
    this.chosen = index;
    this.shown.forEach(({ picture }, i) => {
      if (i !== index) picture.stop().setFrame(0);
      else if (!picture.anims.isPlaying) picture.play(picture.texture.key);
    });
  }

  // The chosen card comes forward and the other falls back, a little at a
  // time: quick at first, settling at the end.
  update(_time: number, delta: number): void {
    if (loading() && waitingForScene(this)) return;
    const step = Math.min(0.05, delta / 1000) / TURN;
    this.shown.forEach((shown, i) => {
      const to = i === this.chosen ? 1 : 0;
      if (shown.lit === to) return;
      shown.lit = to > shown.lit ? Math.min(1, shown.lit + step) : Math.max(0, shown.lit - step);
      this.show(shown);
    });
  }

  private show({ picture, border, name, calling, progress, icons, lit }: Shown): void {
    const p = lit * lit * (3 - 2 * lit);
    const size = SMALL + (1 - SMALL) * p;
    picture.setScale(size);
    border.setScale(size).setAlpha(p);
    // From shadow to its own colours, each channel on its own.
    const shade = (shift: number) => {
      const dim = (DIM >> shift) & 0xff;
      return Math.round(dim + (255 - dim) * p) << shift;
    };
    picture.setTint(shade(16) | shade(8) | shade(0));
    name.setAlpha(0.35 + 0.65 * p);
    calling.setAlpha(0.3 + 0.7 * p);
    progress.setAlpha(0.8 + 0.2 * p);
    for (const icon of icons) icon.setAlpha(0.3 + 0.7 * p);
  }

  // Shown as large as fits, in whole pixels where there is room, so the
  // cards stay crisp; the lettering is drawn at the size it is seen at.
  private layout(): void {
    const { width, height } = this.scale;
    // On a screen held upright the cards alone fill its width.
    const upright = height > width;
    const fit = Math.min(width / (upright ? CARDS_W : W), height / H);
    const zoom = fit >= 1 && !upright ? Math.floor(fit * 2) / 2 : fit;
    this.cameras.main.setZoom(zoom).centerOn(W / 2, H / 2);
    // The river covers the whole screen, whatever its shape, at a whole
    // number of screen pixels to each of its own.
    this.back.setScale(Math.ceil(Math.max(width / BACK.w, height / BACK.h)) / zoom);
    for (const text of this.texts) text.setResolution(Math.max(1, zoom) * window.devicePixelRatio);
  }

  /** The versus lobby, over this screen; while it is open the cards take no keys. */
  private versus(code?: string): void {
    if (this.leaving) return;
    const keys = this.input.keyboard;
    if (keys) keys.enabled = false;
    this.input.enabled = false;
    openLobby(hero => {
      // The code is not kept in the address: reloading is not coming back into the same room.
      if (code) history.replaceState(null, '', location.pathname);
      this.leaving = true;
      document.body.classList.add('playing');
      this.scene.launch('hud');
      this.scene.start('game', { hero, versus: true });
    }, () => {
      if (code) history.replaceState(null, '', location.pathname);
      if (keys) keys.enabled = true;
      this.input.enabled = true;
    }, code);
  }

  private leave(): void {
    if (this.leaving || loading()) return;
    this.leaving = true;
    const hero = CARDS[this.chosen].hero;
    this.input.enabled = false;
    const keys = this.input.keyboard;
    if (keys) keys.enabled = false;
    playMode(hero, tutorial => this.startMode(hero, tutorial), () => {
      this.leaving = false;
      this.input.enabled = true;
      if (keys) keys.enabled = true;
    }, { resume: hero === 'cabral' && !!load('cabral') });
  }

  private startMode(hero: Playable, tutorial: boolean): void {
    this.cameras.main.fadeOut(FADE, 6, 10, 20);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      if (hero === 'guemes') {
        launch(hero, tutorial);
        return;
      }
      document.body.classList.add('playing');
      this.scene.launch('hud');
      this.scene.start('game', { hero, tutorial });
    });
  }
}
