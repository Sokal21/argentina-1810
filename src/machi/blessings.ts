import { DRAUGHTS } from './flask';
import { Growth, STEP, type Stat } from './growth';

export type Item = 'fang' | 'storm' | 'refill' | 'spring' | 'moon' | 'harvest';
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
  harvest: { name: 'Savia', icon: 'harvest', text: 'Recuperás 1 de vida al recoger cada tercer orbe.' },
};

// A fresh instance per journey. One room always has the same weight regardless
// of the route, number of enemies or which ally dealt the last hit.
export class RunGrowth extends Growth {
  readonly chosen: Blessing[] = [];
  readonly milestones: number[];
  private cleared = 0;
  private partial = 0;
  private collected = 0;
  items: Blessing[] = [];

  constructor(readonly rooms: number) {
    super();
    this.milestones = Array.from({ length: Math.floor(rooms / 2) }, (_, i) => 2 * (i + 1));
  }

  get nextRoom() { return this.milestones[this.level - 1]; }
  override get share() {
    const last = this.milestones[this.level - 2] ?? 0;
    return this.nextRoom ? (this.cleared + this.partial - last) / (this.nextRoom - last) : 1;
  }

  progress(room: number, remaining: number, total: number) {
    if (room === this.cleared + 1 && total > 0)
      this.partial = Math.max(this.partial, 1 - remaining / total);
  }

  clear(room: number, random = Math.random, draughts = DRAUGHTS): boolean {
    if (this.items.length || room !== this.cleared + 1 || room > this.rooms) return false;
    this.cleared = room;
    this.partial = 0;
    if (room !== this.nextRoom) return false;
    const pool = (Object.keys(GIFTS) as Blessing[]).filter(key =>
      !this.chosen.includes(key) && (key !== 'refill' || draughts < DRAUGHTS));
    const draw = (options: Blessing[]) => {
      const key = options[Math.floor(random() * options.length)];
      pool.splice(pool.indexOf(key), 1);
      this.items.splice(Math.floor(random() * (this.items.length + 1)), 0, key);
    };
    draw(pool.filter(key => key in this.spent));
    draw(pool.filter(key => !(key in this.spent)));
    draw(pool);
    return true;
  }

  choose(key: Blessing): boolean {
    if (!this.items.includes(key)) return false;
    if (key === 'harvest') this.collected = 0;
    this.chosen.push(key);
    this.items = [];
    this.level++;
    if (key in this.spent) this.spent[key as Stat]++;
    return true;
  }

  get chargeScale() { return this.chosen.includes('fang') ? 1.5 : 1; }
  get radiusScale() { return this.chosen.includes('storm') ? 1.3 : 1; }

  get orbScale() { return this.chosen.includes('moon') ? 2 : 1; }

  collect() {
    this.collected++;
    return {
      mana: this.chosen.includes('spring') ? 8 : 0,
      life: this.chosen.includes('harvest') && this.collected % 3 === 0 ? 1 : 0,
    };
  }
}
