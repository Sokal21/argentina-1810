import { chance } from './chance';
import { banks, letterAt, PLOT_H, PLOT_W, reachOf, zoneAt, type Clearing, type WorldMap } from './zones';

// Where a map's trees stand. Nobody places them one by one: the country too
// thick to cross is walled with great trees where it meets the ground people
// walk, thinning out behind, and smaller ones are scattered through the zones.

/** How many times its drawn size a tree is shown, give or take: in a zone, and in the wall at its edge. */
export const STANDING = 2, WALL = 3;
/** No two trees are quite the same height: each is this share taller or shorter, at most. */
export const UNEVEN = 0.2;
/** Plots of wall before the thick country is left bare: more than is ever seen from the ground. */
export const DEPTH = 5;
const WALLED = [1, 0.85, 0.7, 0.6, 0.5]; // chance of a tree in a plot of the wall, by how far in it is
const TWICE = 0.5;               // chance of a second tree in the plots right at the edge
const SCATTERED = 0.12;          // chance of a tree in a plot of a zone that is not safe
const OPEN_SOUTH = 8;            // plots south of a clearing left bare, between it and the camera (4 let the tallest stand before it)
/**
 * A clearing's edge, marked so it is seen where the ground can be walked and where not (the user,
 * 28/10/2026: the monte stood back, its edge was a wall nobody could see): young trees along it, so
 * many to a plot's side, as big as `side`; and along its south edge, before the camera, `south`, low,
 * so as to mark it and hide nothing. How far into the thick country they stand, in world pixels; round
 * a round clearing, how far apart along its circle, and how far behind it the monte begins.
 */
const EDGE = { many: 2, side: 1.3, south: 0.6, into: 6, every: 55, back: 70 };
/**
 * A round clearing's edge, so as not to look drawn (the user, 28/10/2026): trees of every size along
 * it, `side` the smallest and largest of them, a share `old` of them grown ones; `apart` how far apart
 * at the least and most; how far behind the edge each stands, at most (`back`); and of how many in a
 * clump, at most. Along its south edge, low ones: `south`, smallest and largest.
 */
const RING = { side: [0.9, 2.6], old: 0.35, apart: [30, 85], back: 45, clump: 3, south: [0.35, 0.85] };
/**
 * The monte round a round clearing, out to `far` from its edge: `each` tries a plot, `thick` the
 * chance of a tree at each; south of it, young trees `low` at its edge growing a size every `grows`
 * further off, to `tallest`.
 */
const BELT = { far: 700, each: 3, thick: 0.75, low: 0.35, grows: 420, tallest: 1.5 };

export interface Tree {
  /** The foot of its trunk, in world pixels. */
  x: number;
  y: number;
  /** Which drawing of a tree it is, counting from 0. */
  kind: number;
  /** How many times its drawn size it is shown. */
  size: number;
  /** Drawn the other way round. */
  flipped: boolean;
}

/** How many plots each plot of thick country is from ground people walk; 0 for that ground. */
function depths(map: WorldMap): number[][] {
  const rows = map.plots.length, cols = map.plots[0]?.length ?? 0;
  const far = map.plots.map(line => [...line].map(() => Infinity));
  let edge: [number, number][] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (letterAt(map, c, r) !== undefined) { far[r][c] = 0; edge.push([c, r]); }
    }
  }
  for (let d = 1; edge.length; d++) {
    const next: [number, number][] = [];
    for (const [c, r] of edge) {
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const nc = c + dc, nr = r + dr;
          if (far[nr]?.[nc] !== Infinity) continue;
          far[nr][nc] = d;
          next.push([nc, nr]);
        }
      }
    }
    edge = next;
  }
  return far;
}

// Clumps follow the curved lawn. Leave a gap between each pair of tall crowns
// and keep the foreground low enough to see Inti approaching either trail.
function campTrees(c: Clearing, young: number, random: () => number, trees: Tree[]) {
  for (const side of [-1, 1]) {
    let lastX = c.x, lastY = c.y - c.radiusY, spacing = random() * 60;
    for (let n = 0; n <= 360; n++) {
      const t = -Math.cos(Math.PI * n / 360);
      const { left, right } = banks(c, t);
      const x = side < 0 ? left : right, y = c.y + t * c.radiusY;
      if (Math.hypot(x - lastX, 2 * (y - lastY)) < spacing) continue;
      lastX = x;
      lastY = y;
      spacing = 46 + random() * 100;
      const count = 2 + Math.floor(random() * 4);
      for (let j = 0; j < count; j++) {
        const depth = 10 + j * 67 + random() * 41;
        const ty = y + t * depth * 0.5;
        const slice = (ty - c.y) / c.radiusY;
        const bounds = banks(c, slice);
        const tx = x + side * (depth * Math.sqrt(1 - t * t) + random() * 50 - 25);
        if (Math.abs(slice) <= 1 && tx >= bounds.left && tx <= bounds.right) continue;
        if (Math.abs(ty - c.y - 112) < 58 && Math.abs(tx - c.x) > 1100) continue;
        const front = t > 0.12;
        const adult = front ? j === 0 && t > 0.6 && random() < 0.25 : j < 3 && random() < 0.46;
        const size = front && adult ? 0.84 + random() * 0.48 : front ? 0.38 + random() * 0.65 + j * 0.15
          : adult ? 0.88 + random() * 1.33 : 0.64 + random() * 1.6;
        trees.push({ x: tx, y: ty, kind: adult ? 0 : young, size, flipped: random() < 0.5 });
      }
    }
  }
}

/** Every tree of a map, the same each time for the same map. `kinds` is how many drawings there are. */
export function plantTrees(map: WorldMap, kinds: number, seed = 1): Tree[] {
  const trees: Tree[] = [];
  const far = depths(map);
  const plant = (col: number, row: number, size: number, n: number) => {
    // Numbered well clear of the draws below that decide whether a tree is planted at all.
    const s = seed + 100 + n * 10;
    trees.push({
      x: Math.floor((col + chance(col, row, s)) * PLOT_W),
      y: Math.floor((row + chance(col, row, s + 1)) * PLOT_H),
      kind: Math.floor(chance(col, row, s + 2) * kinds),
      size: size * (1 + (chance(col, row, s + 4) * 2 - 1) * UNEVEN),
      flipped: chance(col, row, s + 3) < 0.5,
    });
  };
  // Round a clearing the monte stands back a plot, so its crowns do not close over it; and south of it,
  // between it and the camera, it is left bare a few plots deep, or its trees stand before the clearing
  // and hide it (the user found it full of trees, 28/10/2026).
  const open = (col: number, row: number) => {
    const letter = letterAt(map, col, row);
    return letter !== undefined && !!map.zones[letter].open;
  };
  const byOpen = (col: number, row: number) => {
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) if (open(col + dc, row + dr)) return true;
    for (let up = 1; up <= OPEN_SOUTH; up++) for (let dc = -2; dc <= 2; dc++) if (open(col + dc, row - up)) return true;
    return false;
  };
  // A plot of thick country next to a clearing: young trees along each side of it that meets the
  // clearing, right at the edge (the youngest drawing, if there are several).
  const young = kinds > 1 ? 1 : 0;
  // Follow the same banks as movement. Sample by distance so the trees stay close
  // around tight bends. Leave the four trees that fall at the northern pass together.
  for (const { clearing: c } of Object.values(map.zones)) {
    if (!c) continue;
    let i = 0;
    const random = () => chance(c.x, i++, seed + 830);
    if (c.camp) { campTrees(c, young, random, trees); continue; }
    for (const dx of [-98, -33, 33, 98]) {
      trees.push({ x: c.x + dx + random() * 12 - 6, y: c.y - c.radiusY - 6,
        kind: young, size: 1.15 + 0.32 * random(), flipped: random() < 0.5 });
    }
    for (const side of [-1, 1]) {
      let lastX = c.x, lastY = c.y - c.radiusY, spacing = 135;
      for (let n = 1; n <= 240; n++) {
        const t = -Math.cos(n * Math.PI / 240);
        const { left, right } = banks(c, t);
        const x = side < 0 ? left : right, y = c.y + c.radiusY * t;
        if (Math.hypot(x - lastX, (y - lastY) * PLOT_W / PLOT_H) < spacing) continue;
        lastX = x;
        lastY = y;
        spacing = 35 + random() * 34;
        const foreground = t > 0.25;
        const low = foreground ? 0.46 : 1.05;
        for (let layer = 0; layer < 3; layer++) {
          const out = 6 + random() * 20 + layer * (64 + 45 * random());
          const tx = x + side * out;
          const ty = y + t * out * PLOT_H / PLOT_W;
          if (Math.abs(tx - c.x) <= 132 && t < 0) continue;
          const size = low + random() * (foreground ? 0.44 : 0.88) + layer * (foreground ? 0.23 : 0.6);
          trees.push({ x: tx, y: ty, kind: !foreground && random() < 0.32 ? 0 : young, size, flipped: random() < 0.5 });
        }
      }
    }
  }
  const edge = (col: number, row: number) => {
    let n = 0;
    const tree = (x: number, y: number, size: number) => {
      const s = seed + 200 + n++ * 10;
      trees.push({ x: Math.floor(x), y: Math.floor(y), kind: young, size: size * (1 + (chance(col, row, s) * 2 - 1) * UNEVEN), flipped: chance(col, row, s + 1) < 0.5 });
    };
    const along = (i: number) => (i + 0.5 + (chance(col, row, seed + 300 + i) - 0.5) * 0.5) / EDGE.many;
    for (let i = 0; i < EDGE.many; i++) {
      if (open(col, row - 1)) tree((col + along(i)) * PLOT_W, row * PLOT_H + EDGE.into, EDGE.south);
      if (open(col, row + 1)) tree((col + along(i)) * PLOT_W, (row + 1) * PLOT_H - EDGE.into, EDGE.side);
      if (open(col - 1, row)) tree(col * PLOT_W + EDGE.into, (row + along(i)) * PLOT_H, EDGE.side);
      if (open(col + 1, row)) tree((col + 1) * PLOT_W - EDGE.into, (row + along(i)) * PLOT_H, EDGE.side);
    }
    // Only a corner meeting it: one at the corner.
    if (!open(col, row - 1) && !open(col, row + 1) && !open(col - 1, row) && !open(col + 1, row)) {
      for (const [dc, dr] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        if (!open(col + dc, row + dr)) continue;
        const x = (col + (dc > 0 ? 1 : 0)) * PLOT_W - dc * EDGE.into, y = (row + (dr > 0 ? 1 : 0)) * PLOT_H - dr * EDGE.into;
        tree(x, y, dr < 0 ? EDGE.south : EDGE.side);
      }
    }
  };
  const touches = (col: number, row: number) => {
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) if (open(col + dc, row + dr) && !map.zones[map.plots[row + dr][col + dc]].clearing) return true;
    return false;
  };
  // A round clearing (map.round) has its edge marked along its circle instead, and the monte about it (BELT).
  const round = map.round;
  const southOf = (y: number) => !!round && y > round.y + round.reach * (PLOT_H / PLOT_W) * 0.2;
  if (round) {
    // Round its edge, unevenly spaced, now one, now a clump, each its own size and a little further
    // back or less; grown trees among the young, but low ones only along its south.
    const between = (a: number[], u: number) => a[0] + u * (a[1] - a[0]);
    for (let along = 0, i = 0; along < 2 * Math.PI * round.reach; i++) {
      along += between(RING.apart, chance(i, 0, seed + 400));
      const clump = 1 + Math.floor(chance(i, 1, seed + 401) * RING.clump);
      for (let n = 0; n < clump; n++) {
        const a = (along + n * 14) / round.reach, edge = reachOf(round, a);
        const out = edge + EDGE.into + chance(i, 2 + n, seed + 402) * RING.back;
        const x = round.x + Math.cos(a) * out, y = round.y + Math.sin(a) * out * (PLOT_H / PLOT_W);
        const south = southOf(y), u = chance(i, 10 + n, seed + 403);
        const grown = !south && chance(i, 20 + n, seed + 404) < RING.old;
        trees.push({ x: Math.floor(x), y: Math.floor(y), kind: grown ? 0 : young, size: south ? between(RING.south, u) : between(RING.side, u), flipped: chance(i, 30 + n, seed + 405) < 0.5 });
      }
    }
  }
  // Round a round clearing, the monte itself, thick, out to where it is no longer seen (BELT): grown
  // trees north of it and at its sides; south of it, between it and the camera, young ones growing
  // with how far they stand from its edge, low by it and taller further off, so that it is a wood
  // there too and not bare ground (the user, 28/10/2026), yet none stands before the clearing.
  const beyond = (x: number, y: number) => {
    const dx = x - round!.x, dy = (y - round!.y) / (PLOT_H / PLOT_W);
    return Math.hypot(dx, dy) - reachOf(round!, Math.atan2(dy, dx));
  };
  map.plots.forEach((line, row) => [...line].forEach((letter, col) => {
    const d = far[row][col];
    if (round) {
      const mid = beyond((col + 0.5) * PLOT_W, (row + 0.5) * PLOT_H);
      if (mid < BELT.far) {
        for (let n = 0; n < BELT.each; n++) {
          if (chance(col, row, seed + 600 + n) > BELT.thick) continue;
          const x = (col + chance(col, row, seed + 500 + n)) * PLOT_W, y = (row + chance(col, row, seed + 510 + n)) * PLOT_H;
          const off = beyond(x, y) - EDGE.into - RING.back;
          if (off < 0) continue;
          const u = chance(col, row, seed + 530 + n), flipped = chance(col, row, seed + 540 + n) < 0.5;
          if (southOf(y)) {
            const size = Math.min(BELT.tallest, BELT.low + off / BELT.grows) * (1 + (u * 2 - 1) * UNEVEN);
            trees.push({ x: Math.floor(x), y: Math.floor(y), kind: size > 1.2 && chance(col, row, seed + 520 + n) < 0.5 ? 0 : young, size, flipped });
          } else {
            trees.push({ x: Math.floor(x), y: Math.floor(y), kind: Math.floor(chance(col, row, seed + 520 + n) * kinds), size: WALL * (0.6 + 0.5 * u), flipped });
          }
        }
        return;
      }
    }
    if (d === 1 && touches(col, row)) { edge(col, row); return; }
    if (d > 0 && byOpen(col, row)) return;
    if (d === 0) {
      if (!map.zones[letter].safe && !map.zones[letter].open && chance(col, row, seed + 4) < SCATTERED) plant(col, row, STANDING, 0);
    } else if (d <= DEPTH) {
      if (chance(col, row, seed + 5) < WALLED[d - 1]) plant(col, row, WALL, 1);
      if (d === 1 && chance(col, row, seed + 6) < TWICE) plant(col, row, WALL, 2);
    }
  }));
  // Leave the front of the mound open, including the path to its steps.
  const hill = map.arrayan;
  if (hill) return trees.filter(t => !zoneAt(map, t.x, t.y)?.clearing && Math.hypot((t.x - hill.x) / 340, (t.y - hill.y) / 160) > 1);
  return trees;
}
