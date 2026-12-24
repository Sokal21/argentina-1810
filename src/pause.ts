import { controls, EFFECTS, fx, setEffect, setMouseControl, type Effect } from './fx/settings';
import { music, setMusic, suspendMusic } from './music';
import { nextQuality, qualityName, setQuality } from './quality';
import { key, touch } from './touch';

interface Session {
  hero: string;
  notice: string;
  leaveLabel: string;
  leave: (confirmed: boolean) => { confirm: string; notice?: string } | void;
  restart?: { label: string; confirm?: string; inPlace?: boolean; run: () => void };
}

interface PauseOptions {
  active: () => boolean;
  pause: () => Session;
  resume?: () => void;
  qualityChanged?: () => void;
  gamepad?: () => boolean;
  pauseOnHide?: boolean;
  effects?: Effect[];
  effectsChanged?: () => void;
  guide?: { keys: string[][]; taps: string[][] };
}

/** One pause panel for both the Phaser campaign and standalone encounters.
 * Only the running game knows how to stop, save, leave or restart its session. */
export function mountPause(options: PauseOptions) {
  const pause = document.getElementById('pause')!;
  const panel = pause.querySelector<HTMLElement>('.panel')!;
  const title = panel.querySelector('h1')!;
  const saved = panel.querySelector<HTMLElement>('.saved')!;
  const resume = document.getElementById('resume')!;
  const change = document.getElementById('switch-hero')!;
  const again = document.getElementById('again')!;
  const restart = document.getElementById('restart')!;
  const qualityButton = document.getElementById('quality')!;
  const keys = document.getElementById('keys')!, taps = document.getElementById('taps')!;
  const map = document.getElementById('padmap')!;
  let session: Session | undefined;
  let finished = false;

  if (options.guide) {
    for (const [list, rows] of [[keys, options.guide.keys], [taps, options.guide.taps]] as const) {
      list.replaceChildren();
      for (const [key, action] of rows) {
        const dt = document.createElement('dt'), dd = document.createElement('dd');
        dt.textContent = key;
        dd.textContent = action;
        list.append(dt, dd);
      }
    }
  }

  function showQuality() {
    qualityButton.textContent = `Calidad: ${qualityName(session?.hero === 'cabral')}`;
  }
  qualityButton.addEventListener('click', () => {
    setQuality(nextQuality(session?.hero === 'cabral'));
    options.qualityChanged?.();
    showQuality();
  });

  // The effects, in the menu that pausing opens, and their number keys; 0 turns everything off.
  const bar = document.getElementById('fx')!;
  const buttons = new Map<Effect, HTMLButtonElement>();
  const mouseButton = document.createElement('button');
  const refresh = () => {
    options.effectsChanged?.();
    buttons.forEach((b, name) => b.classList.toggle('on', fx[name]));
    mouseButton.classList.toggle('on', controls.mouse);
  };

  EFFECTS.forEach(([name, label], i) => {
    if (options.effects && !options.effects.includes(name)) return;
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

  function open(result?: string) {
    if (session || !options.active() || !document.getElementById('loading')!.hidden) return;
    session = options.pause();
    finished = !!result;
    title.textContent = result ?? 'Pausa';
    resume.hidden = finished;
    panel.querySelector('small')!.hidden = finished;
    pause.dataset.hero = session.hero;
    keys.hidden = touch.on || !!options.gamepad?.();
    taps.hidden = !touch.on;
    map.hidden = !options.gamepad?.() || touch.on;
    saved.textContent = session.notice;
    change.textContent = session.leaveLabel;
    change.classList.remove('sure');
    restart.hidden = !session.restart || !!session.restart.inPlace;
    if (session.restart?.inPlace) {
      again.className = 'leave';
      change.before(again);
    }
    again.classList.remove('sure');
    again.textContent = session.restart?.label ?? '';
    showQuality();
    pause.hidden = false;
    panel.scrollTop = 0;
  }

  function close() {
    session = undefined;
    pause.hidden = true;
    options.resume?.();
  }
  function toggle() {
    if (!session) open();
    else if (!finished) close();
  }
  resume.addEventListener('click', toggle);
  change.addEventListener('click', () => {
    const prompt = session?.leave(change.classList.contains('sure'));
    if (!prompt) return;
    if (prompt.notice) saved.textContent = prompt.notice;
    change.textContent = prompt.confirm;
    change.classList.add('sure');
  });
  function restartSession() {
    const action = session?.restart;
    if (!action) return;
    if (action.confirm && !again.classList.contains('sure')) {
      again.textContent = action.confirm;
      again.classList.add('sure');
      return;
    }
    action.run();
    if (action.inPlace) close();
  }
  again.addEventListener('click', restartSession);

  document.addEventListener('visibilitychange', () => {
    if (touch.on) suspendMusic(document.hidden);
    if (document.hidden && (touch.on || options.pauseOnHide)) open();
  });

  // Android backs out of an overlay before it stops the battle.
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
    } else if (session || options.active()) {
      event.preventDefault();
      toggle();
    }
  });

  addEventListener('keydown', e => {
    if (e.repeat || e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.code === 'Escape' && (session || !(e.target instanceof HTMLInputElement))) {
      toggle();
      return;
    }
    if (e.target instanceof HTMLInputElement) return;
    if (e.code === 'KeyM') { setMouseControl(!controls.mouse); refresh(); return; }
    const digit = /^Digit(\d)$/.exec(e.code);
    if (!digit) return;
    const n = Number(digit[1]);
    if (n === 0) buttons.forEach((_, name) => setEffect(name, false));
    else if (EFFECTS[n - 1] && buttons.has(EFFECTS[n - 1][0])) setEffect(EFFECTS[n - 1][0], !fx[EFFECTS[n - 1][0]]);
    refresh();
  });
  return { get paused() { return !!session; }, toggle, restart: restartSession, finish: (title: string) => open(title) };
}
