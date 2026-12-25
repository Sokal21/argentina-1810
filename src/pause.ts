import { controls, EFFECTS, fx, setEffect, setMouseControl, type Effect } from './fx/settings';
import { music, setMusic, suspendMusic } from './music';
import { nextQuality, qualityName, setQuality } from './quality';
import { key, touch } from './touch';
import { media } from './media';
import './pause.css';

interface Session {
  hero: string;
  notice: string;
  tip?: string;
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
  const actions = document.getElementById('pause-actions')!;
  const guide = document.getElementById('pause-controls')!;
  const settings = document.getElementById('pause-settings')!;
  const showGuide = document.getElementById('show-controls')!;
  const showSettings = document.getElementById('show-settings')!;
  const back = document.getElementById('pause-back')!;
  const tip = document.getElementById('pause-tip')!;
  let heading = 'Pausa';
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
    buttons.forEach((b, name) => b.setAttribute('aria-pressed', String(fx[name])));
    mouseButton.setAttribute('aria-pressed', String(controls.mouse));
  };

  EFFECTS.forEach(([name, label], i) => {
    if (options.effects && !options.effects.includes(name)) return;
    const b = document.createElement('button');
    b.innerHTML = `<b>${i + 1}</b>${label}`;
    b.addEventListener('click', () => { setEffect(name, !fx[name]); refresh(); });
    bar.appendChild(b);
    buttons.set(name, b);
  });
  mouseButton.className = 'mouse';
  mouseButton.innerHTML = '<b>M</b>Apuntar con el mouse';
  mouseButton.addEventListener('click', () => { setMouseControl(!controls.mouse); refresh(); });
  bar.appendChild(mouseButton);
  refresh();

  // The music: how loud, and silenced or not, kept for next time.
  const mute = document.getElementById('mute')!, volume = document.getElementById('volume') as HTMLInputElement, volumeShown = document.getElementById('volume-shown')!;
  const titleMute = document.getElementById('title-mute')!;
  const showMusic = () => {
    titleMute.setAttribute('aria-pressed', String(music.muted));
    titleMute.title = music.muted ? 'Activar música' : 'Silenciar música';
    mute.textContent = music.muted ? 'Activar música' : 'Silenciar música';
    volume.value = String(Math.round(music.volume * 100));
    volume.style.setProperty('--level', volume.value + '%');
    volume.disabled = music.muted;
    volumeShown.textContent = music.muted ? '—' : `${volume.value}%`;
  };
  const toggleMusic = () => { setMusic({ muted: !music.muted }); showMusic(); };
  mute.addEventListener('click', toggleMusic);
  titleMute.addEventListener('click', event => {
    toggleMusic();
    if (event.detail) titleMute.blur();
  });
  volume.addEventListener('input', () => { setMusic({ volume: Number(volume.value) / 100 }); showMusic(); });
  showMusic();

  // How bright the picture is, the 3D world and what the 2D game draws over it (not the menus), kept for next time.
  const BRIGHTNESS = 'argentina-1810-brillo';
  const brightness = document.getElementById('brightness') as HTMLInputElement, brightnessShown = document.getElementById('brightness-shown')!;
  const setBrightness = (percent: number) => {
    for (const id of ['world', 'game']) document.getElementById(id)!.style.filter = percent === 100 ? '' : `brightness(${percent / 100})`;
    brightness.value = String(percent);
    brightness.style.setProperty('--level', (percent - 100) + '%');
    brightnessShown.textContent = `${percent}%`;
    try { localStorage.setItem(BRIGHTNESS, String(percent)); } catch { /* kept for this sitting only */ }
  };
  brightness.addEventListener('input', () => setBrightness(Number(brightness.value)));
  let keptBrightness = 100;
  try { keptBrightness = Number(localStorage.getItem(BRIGHTNESS)) || 100; } catch { /* none kept */ }
  setBrightness(Math.min(200, Math.max(100, keptBrightness)));

  function cancelConfirmation() {
    change.classList.remove('sure');
    again.classList.remove('sure');
    change.textContent = session?.leaveLabel ?? '';
    again.textContent = session?.restart?.label ?? '';
  }

  function showPage(page: HTMLElement, focus: HTMLElement) {
    cancelConfirmation();
    actions.hidden = page !== actions;
    guide.hidden = page !== guide;
    settings.hidden = page !== settings;
    back.hidden = page === actions;
    title.textContent = page === actions ? heading : page === guide ? 'Controles' : 'Ajustes';
    panel.classList.toggle('details', page !== actions);
    page.scrollTop = 0;
    focus.focus({ preventScroll: true });
  }
  showGuide.onclick = () => showPage(guide, back);
  showSettings.onclick = () => showPage(settings, mute);
  back.onclick = () => showPage(actions, guide.hidden ? showSettings : showGuide);
  actions.addEventListener('pointermove', e => {
    if (e.pointerType === 'mouse' && e.target instanceof HTMLButtonElement && e.target !== document.activeElement) {
      e.target.focus({ preventScroll: true });
    }
  });
  actions.addEventListener('focusin', e => {
    const pending = actions.querySelector('.sure');
    if (pending && e.target !== pending) cancelConfirmation();
  });

  function open(result?: string) {
    if (session || document.getElementById('play-mode') || !options.active() || !document.getElementById('loading')!.hidden) return;
    session = options.pause();
    finished = !!result;
    heading = result ?? 'Pausa';
    pause.style.setProperty('--sun', `url("${media('titulo/sol.png')}")`);
    pause.dataset.hero = session.hero;
    resume.hidden = finished;
    again.hidden = !session.restart;
    // Once the battle is over, retry takes the place of Continue.
    actions.insertBefore(again, finished ? resume : change);
    keys.hidden = touch.on || !!options.gamepad?.();
    taps.hidden = !touch.on;
    map.hidden = !options.gamepad?.() || touch.on;
    tip.textContent = session.tip ?? '';
    saved.textContent = session.notice;
    showQuality();
    pause.hidden = false;
    showPage(actions, finished ? again : resume);
  }

  function close() {
    session = undefined;
    pause.hidden = true;
    options.resume?.();
  }
  function toggle() {
    if (!session) open();
    else if (actions.hidden) back.click();
    else if (actions.querySelector('.sure')) cancelConfirmation();
    else if (!finished) close();
  }
  resume.addEventListener('click', close);
  change.addEventListener('click', () => {
    const prompt = session?.leave(change.classList.contains('sure'));
    if (!prompt) return;
    if (prompt.notice) saved.textContent = prompt.notice;
    change.focus({ preventScroll: true });
    change.textContent = prompt.confirm;
    change.classList.add('sure');
  });
  function restartSession() {
    const action = session?.restart;
    if (!action) return;
    if (action.confirm && !again.classList.contains('sure')) {
      again.focus({ preventScroll: true });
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
      '#play-mode[open] .mode-back, #sheet:not([hidden]) .leave, #shop:not([hidden]) .leave, #dialog:not([hidden]) #dialog-leave',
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

  // Keep menu navigation out of the combat input handlers. Sliders keep
  // their native left/right keys and the controls list scrolls independently.
  addEventListener('keydown', e => {
    if (!session || e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.code === 'Escape') {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!e.repeat) toggle();
      return;
    }
    if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab', 'Enter', 'Space'].includes(e.code)) return;
    e.stopImmediatePropagation();
    const active = document.activeElement;
    if (e.code === 'Enter' || e.code === 'Space') {
      e.preventDefault();
      if (!e.repeat && active instanceof HTMLElement && pause.contains(active)) active.click();
      return;
    }
    if (active instanceof HTMLInputElement && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) return;
    e.preventDefault();
    const previous = e.code === 'ArrowUp' || e.code === 'ArrowLeft' || (e.code === 'Tab' && e.shiftKey);
    if (!guide.hidden && e.code !== 'Tab') {
      guide.scrollBy(0, previous ? -60 : 60);
      return;
    }
    const items = [...pause.querySelectorAll<HTMLElement>('button, input:enabled, a')].filter(el => el.offsetParent);
    const index = items.findIndex(item => item === active);
    items[(index + (previous ? -1 : 1) + items.length) % items.length]?.focus();
  }, true);

  addEventListener('keydown', e => {
    if (e.repeat || e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.code === 'Escape' && !(e.target instanceof HTMLInputElement)) {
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
