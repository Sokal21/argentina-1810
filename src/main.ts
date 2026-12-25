import { graphicsRecovery, graphicsRetry } from './graphicsRecovery';
import { paceLimitedFrames } from './framePacing';
import { mountShop } from './shop';
import { mountSheet } from './sheet';
import Phaser from 'phaser';
import { mountPause } from './pause';
import { LOWEST, nextQuality, quality, setQuality, STEPS } from './quality';
import { GameScene } from './scenes/GameScene';
import { HudScene } from './scenes/HudScene';
import { SelectScene } from './scenes/SelectScene';
import { TitleScene } from './scenes/TitleScene';
import { mountTouch, touch } from './touch';
import { mountPad, pad } from './pad';
import { forget, saveWarning } from './save';
import { nowPlaying } from './music';
import { mountSupport } from './support';
import { View } from './three/view';

// The pixel type is fetched now, so it is there by the time anything is written in it.
void document.fonts.load("8px 'Silkscreen'");
void document.fonts.load("21px 'Jacquard 12'");

// The game is drawn two screen pixels to each of its own, which on a phone leaves room for very
// little of it. Where the screen is small it is drawn as if it were larger and shown smaller: its
// short side is never fewer than this many pixels.
// On a phone it may have to be fewer, if it does not run smoothly (see `quality` below).
// The steps of quality, from the whole picture down: each gives up a little more (`STEPS`: the
// screen's pixels, what the 3D picture gives up (View.economise), whether it is held to 30 frames).
const shown = () => Math.min(1, Math.min(innerWidth, innerHeight) / STEPS[quality].short);
const sized = (k: number) => [Math.ceil(innerWidth / k), Math.ceil(innerHeight / k)] as const;

// Chrome on the iPhone may open the page before it knows how big its window is, 0 by 0, and a game
// started that small never starts (the screen stays black): it waits for the window to have a size.
while (!innerWidth || !innerHeight) await new Promise(next => requestAnimationFrame(next));

// Keep the title and HUD off WebGL in Chrome on iOS. The 3D world
// still uses its own Three.js renderer when the player enters the game.
const chromeIOS = /CriOS\//.test(navigator.userAgent);
const game = new Phaser.Game({
  type: chromeIOS || graphicsRetry ? Phaser.CANVAS : Phaser.AUTO,
  // READY runs before Phaser installs its frame callback. Starting the loop
  // there would lock returning players at 30 FPS into an empty callback.
  fps: { limit: STEPS[quality].fps },
  callbacks: { preBoot: game => paceLimitedFrames(game.loop) },
  parent: 'game',
  backgroundColor: '#14110f',
  // Clear, so that the world drawn in 3D under it shows through (see GameScene); the page is this colour.
  transparent: true,
  pixelArt: true,
  roundPixels: true,
  scale: { mode: Phaser.Scale.NONE, width: sized(shown())[0], height: sized(shown())[1], zoom: shown() },
  input: { activePointers: 4 },
  physics: { default: 'arcade' },
  // Only the first starts by itself; it starts the others.
  scene: [TitleScene, SelectScene, GameScene, HudScene],
});

graphicsRecovery(game, () => {
  if (game.scene.isActive('game')) (game.scene.getScene('game') as GameScene).keep();
});

// Handy from the browser console while developing.
if (import.meta.env.DEV) {
  (globalThis as { game?: Phaser.Game }).game = game;
  (globalThis as { musica?: typeof nowPlaying }).musica = nowPlaying;
  // The panel and its sliders exist only here; the published build drops them.
}
// The panel for trying things out: always while developing. In the published game it is turned on
// by opening it once with ?dev, and stays on in that browser until it is opened with ?dev=0.
const devAsked = new URLSearchParams(location.search).get('dev');
try {
  if (devAsked === '0') localStorage.removeItem('1810.dev');
  else if (devAsked !== null) localStorage.setItem('1810.dev', '1');
} catch { /* only this once, then */ }
const devOn = (() => { try { return localStorage.getItem('1810.dev') === '1'; } catch { return false; } })();
if (import.meta.env.DEV || (devAsked !== null && devAsked !== '0') || devOn) {
  void import('./devPanel').then(({ mountDevPanel }) => mountDevPanel(game));
}

// It fills the window, whatever becomes of it: turned on its side, or the browser's bars coming and going.
const fit = () => {
  // Nor is it shrunk to nothing, if the window says for a moment it has no size.
  if (!innerWidth || !innerHeight) return;
  const k = shown(), [width, height] = sized(k);
  if (game.scale.zoom !== k) game.scale.setZoom(k);
  if (game.scale.width !== width || game.scale.height !== height) game.scale.resize(width, height);
};
addEventListener('resize', fit);
visualViewport?.addEventListener('resize', fit);

// How smoothly it runs, on a phone. A phone that has been playing a while warms up and slows
// itself down; when the game has run under FLUID frames a second for several seconds together,
// it asks less of it, a step at a time (STEPS): first it is drawn at fewer pixels and the sun's
// shadow map is smaller, then the glow goes, then the shadows, and last it is held to thirty
// frames a second, which is steadier than sixty that stumble. The step is kept for next time; the
// pause menu's button goes round the steps.
const FLUID = 45, WATCHED = 6;
const playingCabral = () => (game.scene.getScene('game') as GameScene | null)?.playing === 'cabral';
const limit = (fps: number) => {
  const loop = game.loop;
  if (loop.fpsLimit === fps) return;
  loop.fpsLimit = fps;
  loop.hasFpsLimit = fps > 0;
  // The loop chooses how it steps when it starts.
  const step = loop.callback;
  loop.stop();
  loop.start(step);
};
const qualityChanged = () => {
  fit();
  limit(STEPS[quality].fps);
};
View.economise(STEPS[quality].economy);
const rates: number[] = [];
let settling = 0;
setInterval(() => {
  const playing = game.scene.isActive('game') && document.visibilityState === 'visible';
  if (!touch.on || !playing || quality >= LOWEST) { rates.length = 0; settling = 0; return; }
  // The first seconds of play are not counted: it is still loading and settling.
  if (settling++ < 5) return;
  rates.push(game.loop.actualFps);
  if (rates.length > WATCHED) rates.shift();
  if (rates.length === WATCHED && rates.reduce((a, b) => a + b, 0) / WATCHED < FLUID) {
    rates.length = 0;
    setQuality(nextQuality(playingCabral()));
    qualityChanged();
  }
}, 1000);

mountTouch(game);
mountPad(game);
mountSupport();
mountSheet(game);
mountShop(game);

mountPause({
  active: () => game.scene.isActive('game'),
  gamepad: () => pad.on,
  qualityChanged,
  resume: () => game.scene.resume('game'),
  pause() {
    const scene = game.scene.getScene('game') as GameScene;
    game.scene.pause('game');
    const mode = scene.session;
    const campaign = mode === 'campaign';
    const warning = () => saveWarning(scene.playing) ?? 'No se pudo guardar la partida.';
    const notice = campaign ? (scene.keep() ? 'Partida de Cabral guardada en este dispositivo.' : warning())
      : mode === 'versus' ? 'Al salir, termina el duelo.'
      : mode === 'tutorial' ? 'Estás en el tutorial. Tu partida sigue intacta.'
      : mode === 'preview' ? 'Esta prueba no se guarda.'
      : 'Al volver con Inti, empezás un viaje nuevo desde el campamento.';
    return {
      hero: scene.playing, notice,
      tip: scene.playing === 'inti' ? 'Recogé los orbes de los enemigos caídos para invocar al Nahuel.'
        : mode === 'tutorial' ? 'En la práctica ganás el triple de furia. Con el frasco lleno, dos sablazos cargan la Ira.'
        : 'Dar y recibir golpes suma furia. Con el frasco lleno, cada sablazo que aciertes carga la Ira.',
      leaveLabel: campaign ? 'Guardar y cambiar de personaje' : 'Cambiar de personaje',
      leave(confirmed) {
        const failed = campaign && !scene.keep();
        if (!confirmed && (failed || mode === 'run' || mode === 'versus')) {
          return {
            notice: failed ? warning() : undefined,
            confirm: failed ? 'Confirmar salida sin guardar'
              : mode === 'run' ? 'Abandonar el viaje y salir' : 'Abandonar el duelo y salir',
          };
        }
        location.replace(location.pathname + '?jugar=seleccion');
      },
      restart: campaign || mode === 'run' ? {
        label: campaign ? 'Reiniciar campaña' : 'Volver al campamento',
        confirm: campaign ? 'Confirmar borrado de partida' : 'Confirmar abandono del viaje',
        run() {
          if (campaign) forget(scene.playing);
          location.replace(location.pathname + '?jugar=' + scene.playing);
        },
      } : undefined,
    };
  },
});

// While developing: which animation is on screen.
const state = document.getElementById('state')!;
if (import.meta.env.DEV) {
  game.events.on(Phaser.Core.Events.POST_STEP, () => {
    const scene = game.scene.getScene('game') as GameScene | null;
    if (scene?.state) state.textContent = scene.state;
  });
} else state.remove();
