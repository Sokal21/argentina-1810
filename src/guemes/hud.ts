import infernales from './hud/infernales.svg?inline';
import { media } from '../media';
import { clearOf, mountTouchPad, touch, type TouchLook } from '../touch';
import { Hud3D, type HudLook } from '../three/hud3d';
import type { Look } from '../three/look';
import { templeHorse } from './templeHorse';
import './hud.css';

const skills = {
  slash: ['J', 'Sablazo', media('hud/iconos/sablazo_guemes.png')],
  throw: ['Q', 'Boleadoras', media('hud/iconos/boleadoras_guemes.png')],
  charge: ['F', 'Infernales', infernales],
  guard: ['E', 'Contraataque', media('hud/iconos/contraataque_guemes.png')],
  dodge: ['Shift', 'Quite'],
} as const;
export type Skill = keyof typeof skills;

const slots = ['slash', 'throw', 'guard'] as const;
const touchLook: TouchLook = {
  accent: '#ff7a35', attack: skills.slash[2], attackIcon: true,
  first: skills.throw[2], second: skills.guard[2], power: skills.charge[2],
  labels: { attack: skills.slash[1], first: skills.throw[1], second: skills.guard[1], power: skills.charge[1] },
};
const casa: HudLook = {
  shape: {
    url: 'hud/3d/hud_guemes_fachada.glb', wide: 2.10,
    glasses: [{ x: -.796, y: .409, z: .28 }],
    radius: .203,
    // Visible dome between the wicker and the handle of the demijohn.
    profile: [[.203, 0], [.203, .046], [.199, .09], [.19, .116], [.173, .15],
      [.153, .174], [.134, .192], [.103, .213], [.071, .232], [.055, .253]],
    slots: { xs: [-.324, .003, .329], y: .453, z: .355, size: .187 },
    stamina: { from: -.516, to: .586, y: .068, h: .047, z: .396 },
    contrast: { edge: 'drop-shadow(0 2px 1px #13090c) drop-shadow(0 0 4px #090614ae)', light: 1.2 },
  },
  vessels: [
    ['#571227', '#8a1730', '#c22f48', '#e0607a'],
  ],
  settle: 6,
  level: [0xc9962e, 0xf2d27a],
  breath: { fill: [0x4f8a3a, 0x9fd46e], spent: [0x8a2e1e, 0xd8604a] },
  icons: slots.map(id => skills[id][2]),
};

function buttons() {
  return [...slots, 'charge' as const].map(id => {
    const [key, name] = skills[id];
    const title = name + ' (' + key + ')';
    return `<button data-skill="${id}" title="${title}" aria-label="${title}"><b></b></button>`;
  }).join('');
}

export function mountHud(host: HTMLElement, durations: Record<Skill, number>) {
  host.innerHTML = `<div class="casa">
      <div class="jug life" role="meter" aria-label="Vida" aria-valuemin="0"></div>
      <div class="jug temple" role="meter" aria-label="Temple" aria-valuemin="0"></div>
      <nav aria-label="Habilidades">${buttons()}</nav>
    </div>`;
  const pad = mountTouchPad({ powerKey: 'KeyF' });
  new ResizeObserver(() => clearOf(host.offsetHeight)).observe(host);
  const model = new Hud3D(casa, host.querySelector('.casa')!, true);
  const horse = templeHorse(model.group);
  const buttonsBySkill = Array.from(host.querySelectorAll<HTMLButtonElement>('button'), el => ({
    el, id: el.dataset.skill as Skill, label: el.querySelector('b')!,
  }));
  function gauge(name: string) {
    const jug = host.querySelector<HTMLElement>('.' + name)!;
    return (value: number, max: number) => {
      const shown = Math.floor(value);
      if (jug.getAttribute('aria-valuenow') !== String(shown)) jug.setAttribute('aria-valuenow', String(shown));
      if (jug.getAttribute('aria-valuemax') !== String(max)) jug.setAttribute('aria-valuemax', String(max));
    };
  }
  const health = gauge('life'), temple = gauge('temple');
  function paint(life: number, max: number, share: number, cooldown: Record<Skill, number>, dt: number, light: Look) {
    const skill = (id: 'throw' | 'guard') => ({ ready: !cooldown[id], cooldown: cooldown[id] / durations[id] });
    const abilities = [skill('throw'), skill('guard')];
    const dashCooldown = cooldown.dodge / durations.dodge;
    if (touch.on) pad.read({ look: touchLook, skills: abilities, ultimate: share, dashCooldown });
    horse.paint(share, dt);
    model.read({
      life: life / max, mana: 0, ultimate: share, skills: [{ ready: true, cooldown: 0 }, ...abilities],
      breath: 1 - dashCooldown, winded: cooldown.dodge > 0,
      level: 0, growth: 0, draughts: 0,
    }, dt, light);
    health(life, max);
    temple(share * 100, 100);
    for (const { el, id, label } of buttonsBySkill) {
      const seconds = Math.ceil(cooldown[id]);
      const waiting = seconds > 0 || (id === 'charge' && share < 1);
      if (el.ariaDisabled !== String(waiting)) el.ariaDisabled = String(waiting);
      const text = seconds ? String(seconds) : '';
      if (label.textContent !== text) label.textContent = text;
    }
  }
  return { loaded: Promise.all([model.loaded, horse.loaded]), paint, hidePad: pad.hide };
}
