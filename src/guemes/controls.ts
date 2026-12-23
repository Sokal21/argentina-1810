import { media } from '../media';
import './demo.css';

const skills = {
  slash: ['J', 'Sablazo'],
  throw: ['Q', 'Boleadoras'],
  dodge: ['Shift', 'Quite'],
  guard: ['E', 'Contra'],
  charge: ['F', 'Infernales'],
} as const;
export type Skill = keyof typeof skills;
const actions: Record<string, Skill> = { ShiftLeft:'dodge', ShiftRight:'dodge', Space:'slash', KeyJ:'slash', KeyQ:'throw', KeyE:'guard', KeyF:'charge' };

export function controls(use: (skill: Skill) => void, release: () => void, reset: () => void) {
  const root = document.getElementById('game')!;
  root.classList.add('vado');
  root.innerHTML = `
    <div class="readings">
      <div class="leader"><img alt=""><div>Güemes<div class="health"><i></i></div></div></div>
      <button class="wave" aria-label="Pausa"></button>
      <div class="stick"><i></i></div>
      <nav>${Object.entries(skills).map(([id,[key,name]]) =>
        `<button data-skill="${id}"><b>${key}</b>${name}</button>`).join('')}</nav>
      <aside>WASD · Mover &nbsp; Q · Mantener y soltar &nbsp; H · Interfaz &nbsp; R · Reiniciar</aside>
    </div>
    <section hidden><h1></h1><button class="resume">Seguir</button>
      <button class="reset">Reiniciar</button><a>Volver al menú</a></section>`;
  const find = (selector: string) => root.querySelector<HTMLElement>(selector)!;
  root.querySelector('img')!.src = media('seleccion/guemes.png');
  root.querySelector('a')!.href = location.pathname;
  const wave = find('.wave'), bar = find('.health i'), panel = find('section'), stick = find('.stick');
  const buttons = Array.from(root.querySelectorAll<HTMLButtonElement>('nav button'));
  const keys = new Set<string>();
  const held = new Map<number,Skill>();
  let joystick: { id: number; x: number; y: number } | undefined;
  let dx = 0, dz = 0, ended = false;
  const input = {
    get paused() { return !panel.hidden; },
    pointer: null as { x: number; y: number } | null,
    get slashing() { return keys.has('KeyJ') || keys.has('Space') || [...held.values()].includes('slash'); },
    movement() {
      const down = (a: string,b: string) => Number(keys.has(a) || keys.has(b));
      const x = dx + down('KeyD','ArrowRight') - down('KeyA','ArrowLeft');
      const z = dz + down('KeyS','ArrowDown') - down('KeyW','ArrowUp');
      const len = Math.max(1, Math.hypot(x,z));
      return { x: x/len, z: z/len };
    },
    paint(life: number, round: number, total: number, left: number, cooldown: Record<Skill,number>) {
      bar.style.transform = `scaleX(${life})`;
      const text = `Oleada ${round}/${total} · ${left}  Ⅱ`;
      if (wave.textContent !== text) wave.textContent = text;
      for (const button of buttons) {
        const [key] = skills[button.dataset.skill as Skill];
        const time = Math.ceil(cooldown[button.dataset.skill as Skill]);
        button.classList.toggle('waiting', time > 0);
        const label = time ? String(time) : key;
        if (button.firstChild!.textContent !== label) button.firstChild!.textContent = label;
      }
    },
    finish(won: boolean) {
      ended = true;
      pause(won ? '¡Victoria!' : 'Caíste en combate');
    },
  };

  function clear() {
    keys.clear();
    held.clear();
    joystick = undefined;
    stick.style.display = '';
    dx = dz = 0;
    release();
  }
  function pause(label = 'Pausa') {
    clear();
    panel.hidden = false;
    find('h1').textContent = label;
    find('.resume').hidden = ended;
  }
  function toggle() {
    if (ended) return;
    if (panel.hidden) pause();
    else panel.hidden = true;
  }
  function restart() {
    clear();
    panel.hidden = true;
    ended = false;
    input.pointer = null;
    reset();
  }
  wave.onclick = toggle;
  find('.resume').onclick = toggle;
  find('.reset').onclick = restart;
  window.addEventListener('blur', clear);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && !input.paused) pause();
  });
  window.addEventListener('keydown', e => {
    if (e.ctrlKey || e.altKey || e.metaKey || e.repeat) return;
    if (e.code === 'Escape') return toggle();
    if (e.code === 'KeyR') return restart();
    if (e.code === 'KeyH') { document.body.classList.toggle('clean-vado'); return; }
    if (input.paused) return;
    if (e.code === 'Space') e.preventDefault();
    keys.add(e.code);
    if (actions[e.code]) use(actions[e.code]);
  });
  window.addEventListener('keyup', e => {
    keys.delete(e.code);
    if (e.code === 'KeyQ') release();
  });
  root.oncontextmenu = e => e.preventDefault();
  function aim(e: PointerEvent) {
    input.pointer = e.pointerType === 'mouse' ? { x: e.clientX, y: e.clientY } : null;
  }
  root.onpointerdown = e => {
    if (input.paused) return;
    const button = (e.target as Element).closest('button');
    if (button && !button.dataset.skill) return;
    root.setPointerCapture(e.pointerId);
    if (!button && e.pointerType !== 'mouse' && e.clientX < innerWidth*.55) {
      joystick = { id: e.pointerId, x: e.clientX, y: e.clientY };
      Object.assign(stick.style, { display:'block', left:e.clientX+'px', top:e.clientY+'px' });
      find('.stick i').style.transform = '';
      return;
    }
    if (button) input.pointer = null;
    else aim(e);
    const action = (button?.dataset.skill as Skill) ?? (e.button === 2 ? 'guard' : 'slash');
    held.set(e.pointerId, action);
    use(action);
  };
  root.onpointermove = e => {
    if (joystick?.id === e.pointerId) {
      const x = e.clientX - joystick.x, y = e.clientY - joystick.y;
      const len = Math.max(36, Math.hypot(x,y));
      dx = x/len; dz = y/len;
      find('.stick i').style.transform = `translate(${dx*34}px,${dz*34}px)`;
    } else if (!(e.target as Element).closest('button')) aim(e);
  };
  root.onlostpointercapture = e => {
    if (e.pointerId === joystick?.id) {
      joystick = undefined;
      dx = dz = 0;
      stick.style.display = '';
    }
    if (held.get(e.pointerId) === 'throw') release();
    held.delete(e.pointerId);
  };
  return input;
}
