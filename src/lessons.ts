import type { Playable } from './playMode';
import { FURY } from './machi/fury';
import { MUSKET } from './machi/musket';
import { GRENADE } from './machi/grenade';

export const practiceGains = { temple: 2, fury: 3, blowsForIra: 2 } as const;

type CommonStep = 'move' | 'dash' | 'attack' | 'first' | 'second' | 'ultimate';
export type Step = CommonStep | 'orb' | 'fury' | 'charge';
const routes: Record<Playable, readonly Step[]> = {
  inti: ['move', 'dash', 'attack', 'orb', 'first', 'second', 'ultimate'],
  cabral: ['move', 'dash', 'attack', 'fury', 'first', 'second', 'charge', 'ultimate'],
  guemes: ['move', 'dash', 'attack', 'first', 'second', 'charge', 'ultimate'],
};

type Hint = [title: string, keyboard: string, touch: string, pad?: string];
const move: Hint = ['Movimiento', 'Movete con W, A, S y D.', 'Deslizá el pulgar izquierdo para moverte.', 'Mové la palanca izquierda.'];
const dash: Hint = ['Esquiva', 'Elegí una dirección y apretá Shift.', 'Movete y tocá el botón » para esquivar.', 'Movete y apretá B para esquivar.'];
const sabre: Hint = ['Sablazo', 'Acercate al soldado y pegale con clic izquierdo.', 'Acercate y tocá el sable para golpear al soldado.', 'Acercate y golpeá al soldado con RT.'];
const hints: Record<Playable, Record<CommonStep, Hint>> = {
  inti: {
    move, dash,
    attack: ['Ataque', 'Apuntá al soldado y mantené el clic izquierdo hasta vencerlo.', 'Arrastrá el ataque hacia el soldado hasta vencerlo.', 'Apuntá con la palanca derecha y mantené RT hasta vencerlo.'],
    first: ['Rayo', 'Mantené Q, apuntá al suelo y soltá para lanzar el rayo.', 'Arrastrá el rayo hasta los pies del soldado y soltá.', 'Mantené LT, apuntá y confirmá el rayo con RT.'],
    second: ['Lawen', 'Usá E para curarte. Esperá a que termine el ritual.', 'Tocá el lawen para curarte y esperá a que termine el ritual.', 'Usá RB para curarte y esperá a que termine el ritual.'],
    ultimate: ['Nahuel', 'Los orbes cargan tu poder. Invocá al Nahuel con R.', 'Los orbes cargan tu poder. Tocá el jaguar para invocarlo.', 'Con el poder lleno, invocá al Nahuel con ↑ en la cruceta.'],
  },
  cabral: {
    move, dash,
    attack: ['Sablazo', 'Pegale con clic izquierdo. Dar o recibir golpes suma furia.', 'Tocá el sable para atacar. Dar o recibir golpes suma furia.', 'Atacá con RT. Dar o recibir golpes suma furia.'],
    first: ['Mosquete', 'Mantené Q, apuntá y dispará con clic izquierdo.', 'Arrastrá el mosquete hacia el soldado y soltá.', 'Mantené LT, apuntá y dispará con RT.'],
    second: ['Granada', 'Mantené E, apuntá al suelo y lanzá con clic izquierdo.', 'Arrastrá la granada al lugar del impacto y soltá.', 'Mantené RB, apuntá y lanzá la granada con RT.'],
    ultimate: ['Ira', '¡Ira lista! Activala con R.', '¡Ira lista! Tocá la definitiva.', 'Activá la ira con ↑ en la cruceta.'],
  },
  guemes: {
    move, dash, attack: sabre,
    first: ['Boleadoras', 'Mantené Q, apuntá al soldado y soltá cuando brille la guía.', 'Apuntá las boleadoras al soldado y soltá cuando brille la guía.'],
    second: ['Contraataque', 'Esperá a que levante el sable y bloqueá con E.', 'Cuando levante el sable, tocá los sables cruzados.'],
    ultimate: ['Los Infernales', '¡El caballo arde! Apuntá y apretá F para ordenar la carga.', 'Con el Temple lleno, tocá el caballo para ordenar la carga.'],
  },
};

export function lesson(hero: Playable, step: Step, touch: boolean, pad: boolean) {
  if (step === 'orb') return {
    title: 'Orbe del Nahuel',
    instruction: '¿Ves ese orbe? Lo sueltan los enemigos al caer. Agarralo para cargar al Nahuel.',
  };
  if (step === 'fury') return {
    title: 'Furia',
    instruction: 'Seguí con el sable hasta llenar el frasco de furia.',
  };
  if (step === 'charge') return hero === 'cabral'
    ? { title: 'Ira', instruction: '¡Furia llena! Cada sablazo que aciertes ahora carga la Ira.' }
    : { title: 'Temple', instruction: 'Acertá boleadoras o bloqueá justo. Si errás el tiro o te pegan, perdés Temple.' };
  const [title, keys, taps, gamepad] = hints[hero][step];
  return { title, instruction: touch ? taps : pad && gamepad ? gamepad : keys };
}

/** Only confirmed actions count. A short beat gives the player time to see
 * the hit, and prevents one attack from completing consecutive lessons. */
export class Lessons {
  index = 0;
  private walked = 0;
  private delay = 0;

  readonly steps: readonly Step[];
  private fury = 0;
  private charge = 0;
  private perfect = false;

  constructor(readonly hero: Playable) {
    this.steps = routes[hero];
  }
  get step(): Step | undefined { return this.steps[this.index]; }
  get passed() { return this.delay > 0; }
  get fighting() { return this.index >= this.steps.indexOf('attack'); }

  // The meters belong to the combat simulation. The guide only observes them.
  resources(charge: number, fury = 0) {
    this.fury = fury;
    this.charge = charge;
    if (this.step === 'fury' && fury >= FURY) this.record('fury');
    if (this.step === 'charge' && charge >= 1) this.index++;
    // A wound or missed throw can undo readiness, but spending the power finishes the lesson.
    if (this.hero === 'guemes' && this.step === 'ultimate' && !this.passed && charge < 1) this.index--;
  }

  block(perfect: boolean) {
    if (this.step !== 'second' || this.passed) return;
    this.perfect = perfect;
    this.record('second');
  }

  get success() {
    if (this.step === 'orb') return '¡Subió la carga del Nahuel!';
    if (this.step === 'fury') return 'El mosquete y la granada gastan furia.';
    if (this.hero === 'guemes') {
      if (this.step === 'first') return '¡Acertaste! Las boleadoras suman Temple.';
      if (this.step === 'second') return this.perfect
        ? '¡Bloqueo perfecto! Ganaste Temple.'
        : 'Bloqueaste. Para ganar Temple, hacelo justo antes del golpe.';
    }
    return '¡Bien hecho!';
  }

  private get needsFury() {
    if (this.hero !== 'cabral') return false;
    if (this.step === 'first') return this.fury < MUSKET.cost;
    if (this.step === 'second') return this.fury < GRENADE.cost;
    return this.step === 'charge' && this.fury < FURY;
  }

  prompt(touch: boolean, pad: boolean) {
    if (!this.step) return;
    if (this.needsFury && !this.passed) {
      return { title: 'Furia', instruction: 'Recuperá furia con el sable. Los golpes que recibís también suman.' };
    }
    return lesson(this.hero, this.step, touch, pad);
  }

  get progress() {
    if (this.step === 'fury' || (this.needsFury && !this.passed)) return Math.floor(100 * this.fury / FURY);
    if (this.step === 'charge') return Math.floor(this.charge * 100);
    return undefined;
  }

  record(action: Exclude<Step, 'charge'>) {
    if (this.step !== action || this.passed) return;
    if (action === 'ultimate') this.delay = this.hero === 'guemes' ? 4.8 : 3;
    else if (action === 'fury' || (this.hero === 'guemes' && (action === 'first' || action === 'second'))) this.delay = 1.9;
    else this.delay = action === 'orb' ? 1.35 : .55;
  }

  update(dt: number, distance: number) {
    if (this.step === 'move') {
      this.walked += distance;
      if (this.walked >= 50) this.record('move');
    }
    if (!this.passed) return;
    this.delay = Math.max(0, this.delay - dt);
    if (!this.passed) this.index++;
  }
}
