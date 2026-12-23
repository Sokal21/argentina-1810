import { graphicsRecovery, graphicsRetry } from './graphicsRecovery';
import { paceLimitedFrames } from './framePacing';
import { mountShop } from './shop';
import { mountSheet } from './sheet';
import Phaser from 'phaser';
import { controls, EFFECTS, fx, setEffect, setMouseControl, type Effect } from './fx/settings';
import { GameScene } from './scenes/GameScene';
import { HudScene } from './scenes/HudScene';
import { SelectScene } from './scenes/SelectScene';
import { TitleScene } from './scenes/TitleScene';
import { key, mountTouch, touch } from './touch';
import { mountPad, pad } from './pad';
import { forget, saveWarning } from './save';
import { music, nowPlaying, setMusic, suspendMusic } from './music';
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
const STEPS: { name: string; short: number; economy: number; fps: number }[] = [
  { name: 'alta', short: 560, economy: 0, fps: 0 },
  { name: 'liviana', short: 440, economy: 1, fps: 0 },
  { name: 'liviana, sin brillo', short: 440, economy: 2, fps: 0 },
  { name: 'liviana, sin sombras', short: 440, economy: 3, fps: 0 },
  { name: 'liviana, sin sombras, a 30 cuadros', short: 440, economy: 3, fps: 30 },
];
const SHORTS = STEPS.map(s => s.short);
const LOWEST = STEPS.length - 1;
const QUALITY = '1810.calidad';
let quality = (() => { try { return Math.min(LOWEST, Math.max(0, Number(localStorage.getItem(QUALITY)) || 0)); } catch { return 0; } })();
const shown = () => Math.min(1, Math.min(innerWidth, innerHeight) / SHORTS[quality]);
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
const qualityName = () => {
  const step = STEPS[quality];
  if (step.economy !== 3 || !playingCabral()) return step.name;
  return step.fps ? 'liviana, con sombras, 30 FPS' : 'liviana, con sombras';
};
// Cabral keeps the sun, so the uncapped third economy duplicates the second.
// Still accept saved level 3 from previous installs.
const nextQuality = () => quality === 2 && playingCabral() ? LOWEST : (quality + 1) % STEPS.length;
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
const setQuality = (level: number) => {
  quality = level;
  try { localStorage.setItem(QUALITY, String(level)); } catch { /* kept for this sitting only */ }
  fit();
  View.economise(STEPS[level].economy);
  limit(STEPS[level].fps);
  const shownAs = document.getElementById('quality');
  if (shownAs) shownAs.textContent = `Calidad: ${qualityName()}`;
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
    setQuality(nextQuality());
  }
}, 1000);

mountTouch(game);
mountPad(game);
mountSupport();
mountSheet(game);
mountShop(game);

// The effects, in the menu that pausing opens, and their number keys; 0 turns everything off.
const bar = document.getElementById('fx')!;
const buttons = new Map<Effect, HTMLButtonElement>();
const mouseButton = document.createElement('button');
const refresh = () => {
  buttons.forEach((b, name) => b.classList.toggle('on', fx[name]));
  mouseButton.classList.toggle('on', controls.mouse);
};

EFFECTS.forEach(([name, label], i) => {
  const b = document.createElement('button');
  b.innerHTML = `<b>${i + 1}</b>${label}`;
  // Keep keyboard focus on the page so WASD and the number keys keep working.
  b.addEventListener('mousedown', e => e.preventDefault());
  b.addEventListener('click', () => { setEffect(name, !fx[name]); refresh(); });
  bar.appendChild(b);
  buttons.set(name, b);
});
mouseButton.className = 'mouse';
mouseButton.innerHTML = '<b>M</b>Apuntar con el mouse';
mouseButton.addEventListener('mousedown', e => e.preventDefault());
mouseButton.addEventListener('click', () => { setMouseControl(!controls.mouse); refresh(); });
bar.appendChild(mouseButton);
refresh();

// Escape stops the game where it is, and starts it again.
const pause = document.getElementById('pause')!;
let paused = false;
// What the game asked less of the phone is shown in the pause menu, and touched it goes back to the best.
const qualityButton = document.getElementById('quality')!;
qualityButton.addEventListener('click', () => { setQuality(nextQuality()); });

// The music: how loud, and silenced or not, kept for next time.
const mute = document.getElementById('mute')!, volume = document.getElementById('volume') as HTMLInputElement, volumeShown = document.getElementById('volume-shown')!;
const titleMute = document.getElementById('title-mute')!;
const showMusic = () => {
  titleMute.setAttribute('aria-pressed', String(music.muted));
  titleMute.title = music.muted ? 'Activar música' : 'Silenciar música';
  mute.textContent = music.muted ? 'Activar' : 'Silenciar';
  volume.value = String(Math.round(music.volume * 100));
  volume.disabled = music.muted;
  volumeShown.textContent = music.muted ? 'sin' : `${volume.value}%`;
};
const toggleMusic = () => { setMusic({ muted: !music.muted }); showMusic(); };
mute.addEventListener('click', toggleMusic);
titleMute.addEventListener('click', event => {
  toggleMusic();
  if (event.detail) titleMute.blur();
});
volume.addEventListener('input', () => { setMusic({ volume: Number(volume.value) / 100 }); showMusic(); });
// Once let go it gives the keyboard back to the game.
volume.addEventListener('change', () => volume.blur());
showMusic();

// How bright the picture is, the 3D world and what the 2D game draws over it (not the menus), kept for next time.
const BRIGHTNESS = 'argentina-1810-brillo';
const brightness = document.getElementById('brightness') as HTMLInputElement, brightnessShown = document.getElementById('brightness-shown')!;
const setBrightness = (percent: number) => {
  for (const id of ['world', 'game']) document.getElementById(id)!.style.filter = percent === 100 ? '' : `brightness(${percent / 100})`;
  brightness.value = String(percent);
  brightnessShown.textContent = `${percent}%`;
  try { localStorage.setItem(BRIGHTNESS, String(percent)); } catch { /* kept for this sitting only */ }
};
brightness.addEventListener('input', () => setBrightness(Number(brightness.value)));
brightness.addEventListener('change', () => brightness.blur());
let keptBrightness = 100;
try { keptBrightness = Number(localStorage.getItem(BRIGHTNESS)) || 100; } catch { /* none kept */ }
setBrightness(Math.min(200, Math.max(100, keptBrightness)));

const again = document.getElementById('again')!;
const change = document.getElementById('switch-hero')!;
const saved = pause.querySelector<HTMLElement>('.saved')!;
const currentGame = () => game.scene.getScene('game') as GameScene;

function showSession(scene: GameScene) {
  const mode = scene.session;
  change.classList.remove('sure');
  change.textContent = mode === 'campaign' ? 'Guardar y cambiar de personaje' : 'Cambiar de personaje';
  again.classList.remove('sure');
  again.textContent = mode === 'campaign' ? 'Reiniciar la campaña de Cabral' : 'Volver al campamento';
  document.getElementById('restart')!.hidden = mode !== 'campaign' && mode !== 'run';
  if (mode === 'campaign') {
    saved.textContent = scene.keep()
      ? 'Partida de Cabral guardada en este dispositivo.'
      : saveWarning(scene.playing) ?? 'No se pudo guardar la partida.';
  } else if (mode === 'versus') {
    saved.textContent = 'Al salir, termina el duelo.';
  } else {
    saved.textContent = mode === 'preview' ? 'Esta prueba no se guarda.'
      : 'Al volver con Inti, empezás un viaje nuevo desde el campamento.';
  }
}

change.addEventListener('click', () => {
  if (!paused) return;
  const scene = currentGame();
  const mode = scene.session;
  const failed = mode === 'campaign' && !scene.keep();
  if (!change.classList.contains('sure') && (failed || mode === 'run' || mode === 'versus')) {
    if (failed) saved.textContent = saveWarning(scene.playing) ?? 'No se pudo guardar la partida.';
    change.textContent = failed ? 'Confirmar salida sin guardar'
      : mode === 'run' ? 'Abandonar el viaje y salir' : 'Abandonar el duelo y salir';
    change.classList.add('sure');
    return;
  }
  location.replace(location.pathname + '?jugar=seleccion');
});

again.addEventListener('click', () => {
  if (!paused) return;
  const scene = currentGame();
  if (scene.session !== 'campaign' && scene.session !== 'run') return;
  if (!again.classList.contains('sure')) {
    again.classList.add('sure');
    again.textContent = scene.session === 'campaign' ? '¿Borrar la partida de Cabral? Tocá de nuevo' : '¿Abandonar el viaje? Tocá de nuevo';
    return;
  }
  if (scene.session === 'campaign') forget(scene.playing);
  location.replace(location.pathname + '?jugar=' + scene.playing);
});

// Without keys: the menu is left by its own button.
document.getElementById('resume')!.addEventListener('click', () => key('Escape'));
const togglePause = () => {
  // There is nothing to stop until the game itself is on.
  if (!paused && (!game.scene.isActive('game') || !document.getElementById('loading')!.hidden)) return;
  paused = !paused;
  // What it says of the controls is what there is to hand: keys, or the buttons on the screen.
  document.getElementById('keys')!.hidden = touch.on || pad.on;
  document.getElementById('taps')!.hidden = !touch.on;
  document.getElementById('padmap')!.hidden = !pad.on || touch.on;
  // Each hero's own buttons.
  if (game.scene.isActive('game')) pause.dataset.hero = (game.scene.getScene('game') as GameScene).playing;
  qualityButton.textContent = `Calidad: ${qualityName()}`;
  if (paused) {
    game.scene.pause('game');
    showSession(currentGame());
  } else game.scene.resume('game');
  pause.hidden = !paused;
  if (paused) pause.querySelector('.panel')!.scrollTop = 0;
};

// Returning from another app should never drop the player straight into combat.
document.addEventListener('visibilitychange', () => {
  if (!touch.on) return;
  suspendMusic(document.hidden);
  if (document.hidden && !paused) togglePause();
});

// Android falls back to the system action outside the game.
addEventListener('1810-back', event => {
  const leave = document.querySelector<HTMLElement>(
    '#sheet:not([hidden]) .leave, #shop:not([hidden]) .leave, #dialog:not([hidden]) #dialog-leave',
  );
  if (leave) {
    event.preventDefault();
    leave.click();
  } else if (document.querySelector('video[data-opening]')) {
    event.preventDefault();
    key('Escape');
  } else if (paused || game.scene.isActive('game') || game.scene.isPaused('game')) {
    event.preventDefault();
    togglePause();
  }
});

addEventListener('keydown', e => {
  // Typing to someone is not pressing the game's keys.
  if (e.repeat || (e.target as { tagName?: string } | null)?.tagName === 'INPUT') return;
  if (e.code === 'Escape') { togglePause(); return; }
  if (e.code === 'KeyM') { setMouseControl(!controls.mouse); refresh(); return; }
  const digit = /^Digit(\d)$/.exec(e.code);
  if (!digit) return;
  const n = Number(digit[1]);
  if (n === 0) EFFECTS.forEach(([name]) => setEffect(name, false));
  else if (EFFECTS[n - 1]) setEffect(EFFECTS[n - 1][0], !fx[EFFECTS[n - 1][0]]);
  refresh();
});

// While developing: which animation is on screen.
const state = document.getElementById('state')!;
if (import.meta.env.DEV) {
  game.events.on(Phaser.Core.Events.POST_STEP, () => {
    const scene = game.scene.getScene('game') as GameScene | null;
    if (scene?.state) state.textContent = scene.state;
  });
} else state.remove();
