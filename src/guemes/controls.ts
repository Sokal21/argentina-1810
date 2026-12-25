import './demo.css';
import { mountPause } from '../pause';
import { alongGround, touch } from '../touch';
import type { Look } from '../three/look';
import { mountHud, type Skill } from './hud';
export type { Skill } from './hud';

const actions: Record<string, Skill> = { ShiftLeft:'dodge', ShiftRight:'dodge', Space:'slash', KeyJ:'slash', KeyQ:'throw', KeyE:'guard', KeyF:'charge' };

export function controls(use: (skill: Skill) => void, release: (cancelled?: boolean) => void, reset: () => void, durations: Record<Skill, number>, effectsChanged: () => void, training = false) {
  const root = document.getElementById('game')!;
  root.classList.add('vado');
  root.innerHTML = `
    <div class="readings">
      <div class="hud"></div>
      <button class="wave" aria-label="Pausa"></button>
    </div>`;
  const find = (selector: string) => root.querySelector<HTMLElement>(selector)!;
  const hud = mountHud(find('.hud'), durations);
  const wave = find('.wave');
  const keys = new Set<string>();
  const held = new Map<number,Skill>();
  const menu = mountPause({
    active: () => true,
    pauseOnHide: true,
    effects: ['grain', 'light', 'crt'],
    effectsChanged,
    guide: {
      keys: [
        ['W A S D · Flechas', 'Moverse'],
        ['Clic · J · Espacio', 'Sablazo'],
        ['Shift', 'Esquivar con el poncho'],
        ['Q', 'Mantené para apuntar las boleadoras. Soltá cuando se ilumine la guía'],
        ['Clic derecho · E', 'Contraataque'],
        ['F', 'Llamar a los Infernales con el Temple completo'],
        ['M', 'Apuntar con el mouse'],
        ['H', 'Ocultar o mostrar el HUD'],
        ['R', 'Reiniciar la pelea'],
      ],
      taps: [
        ['Palanca', 'Moverse'],
        ['Sable', 'Atacar al enemigo más cercano o arrastrar para apuntar'],
        ['»', 'Esquivar con el poncho'],
        ['Boleadoras', 'Arrastrá para apuntar. Soltá cuando se ilumine la guía'],
        ['Sables cruzados', 'Contraataque'],
        ['Caballo', 'Llamar a los Infernales con el Temple completo'],
      ],
    },
    pause() {
      clear();
      return {
        hero: 'guemes',
        notice: training ? 'Estás en el tutorial. Tu partida sigue intacta.' : 'Güemes · La carga de los Infernales',
        tip: training
          ? 'En la práctica ganás el doble de Temple. En combate, un bloqueo perfecto suma 25 y acertar las boleadoras suma 15. Errarlas resta 10 y cada herida resta 15.'
          : 'Bloqueá justo antes del impacto para ganar 25 de Temple. Acertar las boleadoras suma 15 y errarlas resta 10. Cada herida te quita 15. Con 100, llamá a los Infernales.',
        leaveLabel: 'Cambiar de personaje',
        leave: () => location.replace(location.pathname + '?jugar=seleccion'),
        restart: { label: training ? 'Reiniciar tutorial' : 'Reiniciar la pelea', run: restart, inPlace: true },
      };
    },
  });
  const input = {
    loaded: hud.loaded,
    get paused() { return menu.paused; },
    pointer: null as { x: number; y: number } | null,
    get slashing() { return keys.has('KeyJ') || keys.has('Space') || [...held.values()].includes('slash'); },
    movement() {
      const down = (a: string,b: string) => Number(keys.has(a) || keys.has(b));
      const stick = touch.stick && alongGround(touch.stick);
      const x = (stick?.x ?? 0) + down('KeyD','ArrowRight') - down('KeyA','ArrowLeft');
      const z = (stick?.y ?? 0) + down('KeyS','ArrowDown') - down('KeyW','ArrowUp');
      const len = Math.max(1, Math.hypot(x,z));
      return { x: x/len, z: z/len };
    },
    paint(life: number, max: number, temple: number, round: number, total: number, left: number, cooldown: Record<Skill,number>, dt: number, light: Look) {
      hud.paint(life, max, temple, cooldown, dt, light);
      const text = training ? 'Ⅱ' : `Oleada ${round}/${total} · ${left}  Ⅱ`;
      if (wave.textContent !== text) wave.textContent = text;
    },
    finish(won: boolean) {
      menu.finish(won ? '¡Victoria!' : 'Caíste en combate');
    },
  };

  function clear() {
    keys.clear();
    held.clear();
    hud.hidePad();
    release(true);
  }
  function restart() {
    clear();
    input.pointer = null;
    reset();
  }
  wave.onclick = menu.toggle;
  window.addEventListener('blur', clear);
  window.addEventListener('keydown', e => {
    if (e.ctrlKey || e.altKey || e.metaKey || e.repeat) return;
    if (e.code === 'KeyR') return input.paused ? menu.restart() : restart();
    if (input.paused) return;
    if (e.code === 'KeyH') { document.body.classList.toggle('clean-vado'); return; }
    if (e.code === 'Space') e.preventDefault();
    keys.add(e.code);
    if (actions[e.code]) use(actions[e.code]);
  });
  window.addEventListener('keyup', e => {
    keys.delete(e.code);
    if (e.code === 'KeyQ') release(touch.cancelled.delete('first'));
  });
  root.oncontextmenu = e => e.preventDefault();
  function aim(e: PointerEvent) {
    input.pointer = e.pointerType === 'mouse' ? { x: e.clientX, y: e.clientY } : null;
  }
  root.onpointerdown = e => {
    if (input.paused || e.pointerType === 'touch') return;
    const button = (e.target as Element).closest('button');
    if (button && !button.dataset.skill) return;
    root.setPointerCapture(e.pointerId);
    if (button) input.pointer = null;
    else aim(e);
    const action = (button?.dataset.skill as Skill) ?? (e.button === 2 ? 'guard' : 'slash');
    held.set(e.pointerId, action);
    use(action);
  };
  root.onpointermove = e => {
    if (e.pointerType !== 'touch' && !(e.target as Element).closest('button')) aim(e);
  };
  root.onlostpointercapture = e => {
    if (held.get(e.pointerId) === 'throw') release();
    held.delete(e.pointerId);
  };
  return input;
}
