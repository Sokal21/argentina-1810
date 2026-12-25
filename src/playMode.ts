import { media } from './media';
import type { Hero } from './machi/data';
import './playMode.css';

export type Playable = Hero | 'guemes';
const names = { inti: 'Inti', cabral: 'Cabral', guemes: 'Güemes' };
const paths = { inti: 'Empezar en el campamento', cabral: 'La campaña del Vado', guemes: 'Resistí tres oleadas realistas' };

export function launch(hero: Playable, tutorial = false) {
  location.replace(location.pathname + '?jugar=' + hero + (tutorial ? '&tutorial=1' : ''));
}

/** Same choice before and after practice. A full navigation out of the
 * tutorial discards its actors, inventory and input state. */
export function playMode(hero: Playable, choose: (tutorial: boolean) => void, back: () => void,
    options: { completed?: boolean; resume?: boolean } = {}) {
  const box = document.createElement('dialog');
  box.id = 'play-mode';
  box.setAttribute('aria-labelledby','mode-title');
  box.dataset.hero = hero;
  box.classList.toggle('mode-complete', !!options.completed);
  box.innerHTML = `
    <div class="mode-river" aria-hidden="true"><div></div></div>
    <div class="mode-stage">
      <div class="mode-art" aria-hidden="true">
        <div class="mode-portrait"></div>
        <i></i><i></i><i></i><i></i>
      </div>
      <div class="mode-options">
        <header>
          <h1 id="mode-title">${names[hero]}</h1>
          <div class="mode-crest" aria-hidden="true"><i></i></div>
          <p>${options.completed ? 'Tutorial completo' : 'Elegí cómo jugar'}</p>
        </header>
        <button type="button" class="mode-option">
          <strong>${options.resume ? 'Continuar' : 'Jugar'}</strong>
          <span>${options.resume ? 'Retomá tu campaña guardada' : paths[hero]}</span>
        </button>
        <button type="button" class="mode-option">
          <strong>${options.completed ? 'Repetir tutorial' : 'Tutorial'}</strong>
          <span>Practicá sin perder progreso</span>
        </button>
        <button type="button" class="mode-back">Elegir otro personaje</button>
      </div>
    </div>`;
  for (const [name, path] of Object.entries({
    portrait: 'seleccion/' + hero, river: 'seleccion/fondo', camp: 'seleccion/campamento', sun: 'titulo/sol',
  })) box.style.setProperty('--' + name, `url("${media(path + '.png')}")`);
  const buttons = Array.from(box.querySelectorAll('button'));
  function remove() {
    window.removeEventListener('keydown', key, true);
    box.close();
    box.remove();
  }
  function key(e: KeyboardEvent) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    e.stopImmediatePropagation();
    if (e.key === 'Tab') return;
    e.preventDefault();
    if (e.repeat) return;
    const i = Math.max(0, buttons.indexOf(document.activeElement as HTMLButtonElement));
    if (e.code === 'Escape') buttons[2].click();
    else if (e.code === 'Enter' || e.code === 'Space') buttons[i].click();
    else if (['ArrowRight','ArrowDown','KeyD','KeyS'].includes(e.code)) buttons[(i+1)%3].focus();
    else if (['ArrowLeft','ArrowUp','KeyA','KeyW'].includes(e.code)) buttons[(i+2)%3].focus();
  }
  buttons.forEach((button, i) => {
    // Keep mouse, keyboard and gamepad on the same option.
    button.onpointermove = e => {
      if (e.pointerType === 'mouse' && document.activeElement !== button) {
        button.focus({ preventScroll: true });
      }
    };
    button.onclick = () => { remove(); if (i === 2) back(); else choose(i === 1); };
  });
  box.onpointerdown = e => {
    if (!(e.target as Element).closest('button')) e.preventDefault();
  };
  box.oncancel = e => { e.preventDefault(); buttons[2].click(); };
  document.body.append(box);
  box.showModal();
  buttons[0].focus({ preventScroll: true });
  window.addEventListener('keydown', key, true);
}
