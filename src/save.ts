import type { Hero } from './machi/data';
import type { Growth, Stat } from './machi/growth';
import type { Pack, Place } from './machi/pack';
import type { KeptTalk } from './npc/talk';

// The game as it was left, kept in the browser, one for each hero: where they stood, how far
// they have grown, what they own, how much is left in the flask, everything that has happened
// in the story and how each conversation stood. Nothing else is kept: whoever was dead is up
// again, whoever was being led waits where they began, a stand under way is not, and whatever
// garrison was beaten is back at its post. Coming back is like having rested.

const VERSION = 1;
const KEY = (hero: Hero) => `1810.partida.${hero}`;

export interface Saved {
  v: number;
  at: { x: number; y: number };
  /** The building they were inside, if they were. */
  inside?: string;
  growth?: { level: number; xp: number; points: number; spent: Record<Stat, number> };
  pack: { gold: number; bag: Record<string, number>; worn: Partial<Record<Place, string>>; owned: string[] };
  flask: number;
  happened: string[];
  /** How far each mission that has opened has got. */
  reached: Record<string, number>;
  talks: Record<string, KeptTalk>;
}

const checkpoint = (hero: Hero) => KEY(hero) + '.actualizacion';
const unread = new Set<Hero>();
const backup = (hero: Hero) => KEY(hero) + '.anterior';
const wiped = new Set<Hero>();
const warnings = new Map<Hero, string>();
export const saveWarning = (hero: Hero) => warnings.get(hero);
const incompatible = 'Esta partida usa otra versión. Conservamos el archivo y desactivamos el guardado.';
const damaged = 'No pudimos leer tu partida. Conservamos el archivo y desactivamos el guardado.';
const unavailable = 'No se pudo guardar el progreso. Revisá el espacio disponible antes de salir.';

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
const strings = (value: unknown) => Array.isArray(value) && value.every(x => typeof x === 'string');
const numbers = (value: unknown) => record(value) && Object.values(value).every(Number.isFinite);

function valid(s: Saved): boolean {
  const g = s.growth, p = s.pack;
  return s.v === VERSION && Number.isFinite(s.at?.x) && Number.isFinite(s.at?.y)
    && (s.inside === undefined || typeof s.inside === 'string')
    && (g === undefined || (!!g && [g.level, g.xp, g.points].every(Number.isFinite) && numbers(g.spent)))
    && Number.isFinite(p?.gold) && numbers(p.bag) && strings(p.owned)
    && record(p.worn) && strings(Object.values(p.worn))
    && Number.isFinite(s.flask) && strings(s.happened) && numbers(s.reached)
    && record(s.talks) && Object.values(s.talks).every(t => Number.isFinite(t?.trust)
      && typeof t.over === 'boolean' && strings(t.granted) && strings(t.taken)
      && Array.isArray(t.lines) && t.lines.every(l => typeof l?.text === 'string' && ['player', 'npc'].includes(l.who)));
}

// Never guess a migration. An unknown schema must survive a rollback untouched.
function read(raw: string | null): Saved | 'unknown' | undefined {
  if (raw === null) return;
  try {
    const data = JSON.parse(raw);
    if (typeof data?.v === 'number' && data.v !== VERSION) return 'unknown';
    if (data && valid(data)) return data;
  } catch { /* try the previous snapshot */ }
}

function inspect(hero: Hero) {
  const raw = localStorage.getItem(KEY(hero));
  const current = read(raw);
  if (current === 'unknown') return { blocked: incompatible };
  if (current) return { saved: current, raw };
  const prior = localStorage.getItem(backup(hero));
  const previous = read(prior);
  if (previous === 'unknown') return { blocked: incompatible };
  if (previous) return { saved: previous, recovered: true };
  const snapshot = localStorage.getItem(checkpoint(hero));
  const restored = read(snapshot);
  if (restored === 'unknown') return { blocked: incompatible };
  if (restored) return { saved: restored, recovered: true };
  if (raw !== null || prior !== null || snapshot !== null) return { blocked: damaged };
  return {};
}

// This snapshot stays separate from the rotating autosave until the next release.
export function protectBeforeUpdate(hero: Hero): boolean {
  try {
    const result = inspect(hero);
    if (result.blocked) return false;
    if (result.raw) localStorage.setItem(checkpoint(hero), result.raw);
    return true;
  } catch { return false; }
}

export function load(hero: Hero): Saved | undefined {
  if (wiped.has(hero)) return;
  try {
    const result = inspect(hero);
    if (result.blocked) {
      unread.add(hero);
      warnings.set(hero, result.blocked);
      return;
    }
    unread.delete(hero);
    if (result.recovered) warnings.set(hero, 'Recuperamos tu partida desde la copia anterior.');
    else warnings.delete(hero);
    return result.saved;
  } catch {
    unread.add(hero);
    warnings.set(hero, unavailable);
    return;
  }
}

export function keep(hero: Hero, saved: Omit<Saved, 'v'>): boolean {
  if (wiped.has(hero) || unread.has(hero)) return false;
  try {
    const next = JSON.stringify({ ...saved, v: VERSION });
    if (!read(next)) throw Error('Invalid save');
    const result = inspect(hero);
    if (result.blocked) { warnings.set(hero, result.blocked); return false; }
    // Back up only a verified primary. A failed write leaves it intact.
    if (result.raw && result.raw !== next) localStorage.setItem(backup(hero), result.raw);
    if (result.raw !== next) localStorage.setItem(KEY(hero), next);
    warnings.delete(hero);
    return true;
  } catch {
    warnings.set(hero, unavailable);
    return false;
  }
}

export function forget(hero: Hero): void {
  wiped.add(hero);
  try {
    localStorage.removeItem(checkpoint(hero));
    localStorage.removeItem(backup(hero));
    localStorage.removeItem(KEY(hero));
    warnings.delete(hero);
  } catch { warnings.set(hero, unavailable); }
}

export function grownOf(growth: Growth): NonNullable<Saved['growth']> {
  return { level: growth.level, xp: growth.xp, points: growth.points, spent: { ...growth.spent } };
}

export function regrow(growth: Growth, saved: NonNullable<Saved['growth']>): void {
  growth.level = saved.level;
  growth.xp = saved.xp;
  growth.points = saved.points;
  // Points put into what can no longer be grown (the pace, taken out) are given back to be put elsewhere.
  for (const [stat, points] of Object.entries(saved.spent) as [string, number][]) {
    if (stat in growth.spent) growth.spent[stat as Stat] = points;
    else growth.points += points;
  }
}

export function ownedOf(pack: Pack): Saved['pack'] {
  return { gold: pack.gold, bag: { ...pack.bag }, worn: { ...pack.worn }, owned: [...pack.owned] };
}

export function repack(pack: Pack, saved: Saved['pack']): void {
  pack.gold = saved.gold;
  for (const id of Object.keys(pack.bag)) delete pack.bag[id];
  Object.assign(pack.bag, saved.bag);
  for (const place of Object.keys(pack.worn) as Place[]) delete pack.worn[place];
  Object.assign(pack.worn, saved.worn);
  pack.owned.clear();
  for (const id of saved.owned) pack.owned.add(id);
}
