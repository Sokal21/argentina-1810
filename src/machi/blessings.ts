import type { Vitals } from '../world/vitals';
import type { Plague } from '../tropa/vomit';
import { MANA, type Abilities } from './abilities';
import { DRAUGHTS } from './flask';
import { STEP, type Stat } from './growth';

export type Item = 'fang' | 'storm' | 'refill' | 'spring' | 'moon' | 'harvest' | 'lunar';
export type Blessing = Stat | Item;
const boost = (stat: Stat) => Math.round(STEP[stat] * 100) + '%';
export const GIFTS: Record<Blessing, { name: string; icon: string; text: string }> = {
  fang: { name: 'Colmillo de Nahuel', icon: 'nahuel', text: 'Cada orbe carga un 50% más la invocación del Nahuel.' },
  storm: { name: 'Trueno del sur', icon: 'storm', text: 'El radio de impacto del rayo aumenta un 30%.' },
  refill: { name: 'Muday fresco', icon: 'calabaza', text: `Volvés a tener los ${DRAUGHTS} tragos de maná en tu calabaza.` },
  basic: { name: 'Rama viva', icon: 'basic', text: 'Tus hechizos básicos hacen un ' + boost('basic') + ' más de daño.' },
  first: { name: 'Piedra del trueno', icon: 'rayo', text: 'El rayo causa un ' + boost('first') + ' más de daño.' },
  second: { name: 'Buen lawen', icon: 'second', text: 'Cada curación recupera un ' + boost('second') + ' más de vida.' },
  life: { name: 'Raíz de arrayán', icon: 'life', text: 'Ganás 1 de vida máxima y recuperás ese punto.' },
  flow: { name: 'Agua de deshielo', icon: 'flow', text: 'Regenerás maná un ' + boost('flow') + ' más rápido.' },
  ultimate: { name: 'Huella del Nahuel', icon: 'ultimate', text: 'El Nahuel permanece un ' + boost('ultimate') + ' más de tiempo a tu lado.' },
  spring: { name: 'Manantial', icon: 'spring', text: 'Cada orbe que recogés te devuelve 8 de maná.' },
  moon: { name: 'Luz de Küyen', icon: 'moon', text: 'Los orbes duran el doble y podés recogerlos desde el doble de distancia.' },
  lunar: { name: 'Bendición de la Luna', icon: 'luna', text: 'Revivís una vez con toda la vida y el maná.' },
  harvest: { name: 'Savia', icon: 'harvest', text: 'Recuperás 1 de vida ahora y al completar cada sala siguiente.' },
};

// Each journey starts empty. Bonuses come directly from the objects in hand.
export class RunItems {
  readonly chosen: Blessing[] = [];
  readonly milestones: number[];
  private spent = false;
  get lunarSpent() { return this.spent; }

  tryRevive(vitals: Vitals, abilities: Abilities, plague: Plague): boolean {
    if (vitals.standing || this.spent || !this.chosen.includes('lunar')) return false;
    this.spent = true;
    vitals.revive(3);
    abilities.mana = MANA;
    plague.cure();
    return true;
  }

  private cleared = 0;
  private healedRoom = 0;
  items: Blessing[] = [];

  constructor(readonly rooms: number) {
    this.milestones = Array.from({ length: Math.floor(rooms / 2) }, (_, i) => 2 * (i + 1));
  }

  get nextRoom() { return this.milestones[this.chosen.length]; }

  gives(stat: Stat) { return this.chosen.includes(stat) ? 1 + STEP[stat] : 1; }

  clear(room: number, random = Math.random, draughts = DRAUGHTS): boolean {
    if (this.items.length || room !== this.cleared + 1 || room > this.rooms) return false;
    this.cleared = room;
    if (room !== this.nextRoom) return false;
    const pool = (Object.keys(GIFTS) as Blessing[]).filter(key =>
      key !== 'lunar' && !this.chosen.includes(key) && (key !== 'refill' || draughts < DRAUGHTS));
    const draw = (options: Blessing[]) => {
      const key = options[Math.floor(random() * options.length)];
      pool.splice(pool.indexOf(key), 1);
      this.items.splice(Math.floor(random() * (this.items.length + 1)), 0, key);
    };
    draw(pool.filter(key => key in STEP));
    draw(pool.filter(key => !(key in STEP)));
    // Roll once per visit, independently of the size of the ordinary pool.
    if (!this.chosen.includes('lunar') && random() < 0.01) {
      this.items.splice(Math.floor(random() * 3), 0, 'lunar');
    } else draw(pool);
    return true;
  }

  choose(key: Blessing): boolean {
    if (!this.items.includes(key)) return false;
    this.chosen.push(key);
    this.items = [];
    return true;
  }

  get chargeScale() { return this.chosen.includes('fang') ? 1.5 : 1; }
  get radiusScale() { return this.chosen.includes('storm') ? 1.3 : 1; }

  get orbScale() { return this.chosen.includes('moon') ? 2 : 1; }

  get manaPerOrb() { return this.chosen.includes('spring') ? 8 : 0; }

  // Resolve after the choice so Savia also works in the room where it was found.
  takeRoomHealing() {
    if (this.cleared <= this.healedRoom || !this.chosen.includes('harvest')) return 0;
    this.healedRoom = this.cleared;
    return 1;
  }
}
