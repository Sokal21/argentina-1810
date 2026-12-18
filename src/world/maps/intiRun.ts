import { arenaDeRoca } from './arena';
import { banks, middle, PLOT_H, PLOT_W, type WorldMap } from '../zones';

type Foe = 'frontera' | 'apestado' | 'chonchon';
type Plot = [number, number];

// Radii are in ground units. A pinched waist makes two connected lobes.
const clearings = [
  { name: 'Paso del viento', radiusX: 420, depth: 4, bend: 85, waist: 0.32, phase: 0 },
  { name: 'La quebrada', radiusX: 500, depth: 4, bend: 95, waist: 0.06, phase: 1.8 },
  { name: 'El abra', radiusX: 610, depth: 3, bend: 50, waist: 0, phase: 3.7 },
  { name: 'La garganta', radiusX: 320, depth: 5, bend: 88, waist: 0.18, phase: 5 },
];

export function crossroads(preview = false) {
  // Separate clearings on one map keep the renderer and the player's state alive.
  const plots = arenaDeRoca.plots.map(line => line + '.'.repeat(36));
  const zones = { ...arenaDeRoca.zones };
  const layouts = clearings.map(({ name, depth, ...shape }, i) => {
    const col = 39 + 18 * (i % 2), row = 7 + 15 * Math.floor(i / 2);
    const letter = String(i);
    const clearing = { ...middle([col, row]), ...shape, radiusY: (depth + 0.5) * PLOT_H };
    zones[letter] = { name, open: true, clearing };
    const spots: Plot[] = [];
    // Plots cover the entire curved boundary. Only spawn well inside it.
    const half = Math.ceil((shape.radiusX * 1.1 + Math.abs(shape.bend)) / PLOT_W);
    for (let j = -depth; j <= depth; j++) {
      const line = plots[row + j];
      plots[row + j] = line.slice(0, col - half) + letter.repeat(2 * half + 1) + line.slice(col + half + 1);
      if (j >= depth - 1) continue;
      const { left, right } = banks(clearing, j * PLOT_H / clearing.radiusY);
      for (let x = -half; x <= half; x++) {
        const at = clearing.x + x * PLOT_W;
        if (at > left + 64 && at < right - 64) spots.push([col + x, row + j]);
      }
    }
    const entry: Plot = [col, row + depth];
    const exit = { x: clearing.x, y: clearing.y - clearing.radiusY };
    return { name, entry, spots, exit };
  });
  zones.F = { name: 'La loma', open: true };
  for (const path of ['FFF.....FFF', 'FFFFFFFFFFF', 'FFFFFFFFFFF', '....FFF....', '....FFF....']) {
    plots.push('.'.repeat(43) + path + '.'.repeat(13));
  }
  // Keep ground behind the HUD when the camera pulls back to show the crown.
  for (let i = 0; i < 5; i++) plots.push('.'.repeat(plots[0].length));
  if (preview) {
    // Clear a wider lawn for inspecting the two roofs without canopy shadows.
    for (let row = 29; row <= 35; row++) {
      plots[row] = plots[row].slice(0, 41) + 'F'.repeat(9) + plots[row].slice(50);
    }
  }
  const rukas: NonNullable<WorldMap['rukas']> = [];
  const spawn: Plot = [48, preview ? 33 : 35];
  const start = middle(spawn);
  if (!preview) {
    // Stagger the rear pair and turn the entrances toward the common path.
    const sites = [
      [-980, -151, 0.54, 194], [-721, -229, -0.14, 180], [-435, -178, 0.77, 209],
      [373, -182, -0.66, 195], [671, -212, 0.21, 189], [953, -156, -0.48, 192],
    ];
    const yards = ['wood', 'wood', 'burnt', 'sick', 'dry', 'dry'] as const;
    sites.forEach(([dx, dy, angle, height], i) => {
      rukas.push({ yard: yards[i], x: start.x + dx, y: start.y + dy, angle, height: Math.round(height * 0.85), variant: i % 2 ? 'blender' : 'tripo' });
    });
    // The plots only bound the lawn. Its actual outline comes from banks().
    zones.F.clearing = { x: start.x, y: start.y - 112, radiusX: 1420, radiusY: 360,
      bend: 48, waist: 0, phase: 1.6, camp: true };
    for (let row = 28; row <= 39; row++) {
      plots[row] = plots[row].slice(0, 35) + 'F'.repeat(27) + plots[row].slice(62);
    }
  }
  const ruins = rukas.find(site => site.yard === 'burnt');
  const family = rukas.find(site => site.yard === 'sick');
  const map: WorldMap = {
    chief: ruins && { x: ruins.x + 100, y: ruins.y + 108 },
    mother: family && { x: family.x - 38, y: family.y + 112 },
    rukas,
    ...arenaDeRoca, plots, zones, start: spawn,
    hearth: preview ? undefined : { x: start.x - 90, y: start.y - 71 },
    arrayan: middle([preview ? 50 : 48, 31]),
    round: { ...arenaDeRoca.round!, letters: 'AE' },
  };
  return { map, layouts };
}

export const CHIEF = {
  id: 'cacique',
  name: 'Cacique',
  says: '¡Mirá lo que hicieron, Inti! Quemaron nuestras casas. El ejército de Roca marcha al oeste. ¡Tenés que frenarlo ya!',
};

export const MOTHER = {
  id: 'madre',
  name: 'Madre',
  says: 'La plaga recorre el pueblo, Inti. Mi hija arde de fiebre… Seguí la senda de la derecha y ahuyentá a los espíritus malignos.',
};

export const CAMP_EXIT = 1176;

export function destination(dx: number) {
  if (dx <= -CAMP_EXIT) return 'roca';
  if (dx >= CAMP_EXIT) return 'wekufe';
}

export function intiRun(boss: 'roca' | 'wekufe', layouts: ReturnType<typeof crossroads>['layouts'], random = Math.random) {
  const pick = (n: number) => Math.floor(random() * n);
  const first = 1 + pick(2), total = 6;
  let previous = -1;
  const rooms = Array.from({ length: total }, (_, i) => {
    const guardian = boss === 'wekufe' && i === 3;
    // Give the Arrayán the same wide clearing as its combat preview.
    // Reserve it on the approach so the player never repeats a room.
    const options = layouts.filter((layout, n) => n !== previous &&
      (guardian ? layout.name === 'La quebrada' :
        boss !== 'wekufe' || i !== 2 || layout.name !== 'La quebrada'));
    const layout = options[pick(options.length)];
    previous = layouts.indexOf(layout);
    const spots = [...layout.spots];
    const enemies = [];
    const baqueano = boss === 'roca' && i === 3;
    let budget = baqueano || guardian ? 0 : 3 + i + Number(i >= first);
    let heavy = 0;
    while (budget > 0) {
      const kinds: Foe[] = ['frontera', 'chonchon', boss === 'roca' ? 'frontera' : 'chonchon'];
      if (i && budget >= 3 && heavy < 2) kinds.push('apestado');
      const kind = kinds[pick(kinds.length)];
      if (kind === 'apestado') heavy++;
      budget -= kind === 'apestado' ? 3 : 1;
      const [spot] = spots.splice(pick(spots.length), 1);
      enemies.push({ kind, ...middle(spot) });
    }
    // Leave room for the dogs to pass behind Inti during the introduction.
    const entry: Plot = baqueano ? [layout.entry[0], layout.entry[1]-1] : layout.entry;
    return { name: layout.name, entry, exit: layout.exit, baqueano, guardian, enemies };
  });
  return { boss, rooms, final: arenaDeRoca.start };
}
