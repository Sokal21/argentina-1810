import { brokenWheel } from './wheel';
import { flat, joined, part, placed } from './paint';
import { ground } from './space';
import * as THREE from 'three';
import { overlaps, type Footprint } from '../world/footprint';
import { vadoDeLasVizcachas } from '../world/maps/vado';
import { middle, zoneAt, WILD, type WorldMap } from '../world/zones';

// Linear ground tint, extra mist, and a camera stop in plot coordinates.
// The village is neutral, including its original grading and ground texture.
interface Region {
  tint: [number, number, number];
  fog: number;
  at: [number, number];
}
export const regions: Record<string, Region> = {
  P: { tint: [1, 1, 1], fog: 0, at: [16, 46] },
  H: { tint: [1.27, 1.33, 0.87], fog: 0.08, at: [26, 44.75] },
  D: { tint: [0.79, 1.05, 1.07], fog: 0.04, at: [40, 42] },
  B: { tint: [0.82, 0.61, 0.62], fog: 0.42, at: [58.75, 37.35] },
  M: { tint: [0.46, 0.91, 1.28], fog: 0.92, at: [77.5, 40.45] },
  C: { tint: [1.24, 0.82, 0.78], fog: 0.05, at: [61, 25] },
  T: { tint: [0.49, 0.83, 0.96], fog: 0.48, at: [97, 31] },
  S: { tint: [0.82, 0.87, 1.12], fog: 0.28, at: [107, 25] },
  K: { tint: [0.74, 0.85, 1.32], fog: 0.78, at: [118, 21] },
  1: { tint: [1.08, 0.95, 0.75], fog: 0.12, at: [51, 20] },
  2: { tint: [0.87, 0.88, 1.03], fog: 0.24, at: [62, 20] },
  3: { tint: [0.89, 0.98, 1.18], fog: 0.32, at: [74, 20] },
  V: { tint: [0.56, 1.04, 1.56], fog: 0.58, at: [62, 10] },
  N: { tint: [0.69, 0.92, 1.39], fog: 0.45, at: [62, 7] },
};

// Keep a clear margin around the boots and reject buildings/vegetation. Search
// locally in case the scenery is moved independently of the camera stops.
export function landing(key: string, obstacles: Footprint[], indoors: (p: {x: number; y: number}) => boolean) {
  const map = vadoDeLasVizcachas, start = middle(regions[key].at);
  for (let radius = 0; radius <= 24; radius++) {
    for (let i = 0; i < Math.max(1, radius * 8); i++) {
      const angle = i * Math.PI / (4 * Math.max(1, radius));
      const p = { x: start.x + Math.cos(angle) * radius * 16, y: start.y + Math.sin(angle) * radius * 8 };
      if (zoneAt(map, p.x, p.y) !== map.zones[key] || indoors(p)) continue;
      const feet = { ...p, hw: 22, hh: 11 };
      if (!obstacles.some(o => overlaps(o, feet))) return p;
    }
  }
  return null;
}

// One texel per plot. Extend each palette into the adjoining wilderness
// before bilinear filtering so a tree line won't revert to the village palette.
export function regionMaps(map: WorldMap) {
  const active = map.name === vadoDeLasVizcachas.name;
  const w = active ? map.plots[0].length : 1, h = active ? map.plots.length : 1;
  const cells = active ? map.plots.join('').split('') : ['P'];
  const queue: number[] = [];
  cells.forEach((key, i) => { if (key !== WILD) queue.push(i); });
  for (let n = 0; n < queue.length; n++) {
    const i = queue[n];
    for (const j of [i - w, i + w, i % w ? i - 1 : -1, i % w < w - 1 ? i + 1 : -1]) {
      if (cells[j] !== WILD) continue;
      cells[j] = cells[i];
      queue.push(j);
    }
  }
  const palette = new Uint8Array(w * h * 4), detail = new Uint8Array(w * h * 4);
  cells.forEach((key, i) => {
    const { tint, fog } = regions[key] ?? regions.P;
    palette.set([...tint.map(x => Math.round(x * 128)), Math.round(fog * 255)], i * 4);
    detail.set([key === 'B' ? 255 : 0, key === 'M' ? 255 : key === 'V' ? 160 : 0,
      key === 'C' ? 255 : 0, key === 'T' ? 255 : 0], i * 4);
  });
  const texture = (bytes: Uint8Array) => {
    const tex = new THREE.DataTexture(bytes, w, h);
    tex.minFilter = tex.magFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    return tex;
  };
  return { palette: texture(palette), detail: texture(detail), active };
}

// Low fragments left along the old crossing. Visual only, below boot height.
export function cartRemains(): THREE.Group {
  const remains = new THREE.Group();
  const planks = [];
  for (const [x, z, turn] of [[57.2, 36.6, 0.48], [60.15, 38.2, -0.72], [63.7, 33.25, 1.4]]) {
    const at = middle([x, z]);
    const wheel = brokenWheel(26, 1.32);
    wheel.position.copy(ground(at.x, at.y, 2));
    wheel.rotation.y = turn;
    remains.add(wheel);
    for (let i = 0; i < 4; i++) {
      const p = ground(at.x + 26 + i * 12, at.y + 14 - i * 9, 2.5);
      planks.push(part(placed(new THREE.BoxGeometry(33 + i * 9, 4, 8), p.toArray(), [0, turn + i * 1.76, 0]),
        ['#634733', '#392b23', '#4e362a', '#846044'][i]));
    }
  }
  const wood = new THREE.Mesh(joined(planks), flat());
  wood.castShadow = wood.receiveShadow = true;
  remains.add(wood);
  return remains;
}
