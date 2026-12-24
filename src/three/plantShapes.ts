import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { flat } from './paint';
import { UPRIGHT } from './space';
import type { Wind } from './wind';

// The plants of open country, each modelled as it grows: curved blades, stems, pads, and crowns of
// many small leaves over a dark heart. Made of a few cones and balls with every face lit flat they
// looked cut out of paper; drawn on cards they looked like cards. Here no face is lit as a face:
// each vertex takes the light of the round thing it is part of (a clump, a tuft, a crown), so the
// light steps across the whole plant and its outline is made of leaves.

type Spot = [number, number, number];

/** A number from 0 up to 1, the next of a run that is always the same for the same seed. */
function run(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const UP = new THREE.Vector3(0, 1, 0);
const lerp = THREE.MathUtils.lerp;

/** A plant being put together, triangle by triangle. */
class Growth {
  private readonly at: number[] = [];
  private readonly facing: number[] = [];
  private readonly paint: number[] = [];
  private readonly rough: number[] = [];
  /** What is added next is too small to be missed: left out of the light shape. */
  fine = false;
  /** How broken up into leaves or threads the light on what is added next is (0: smooth). */
  tufted = 0;
  readonly random: () => number;
  /** `light`: the same plant of about a third of the triangles, for its shadow and for slow phones. */
  constructor(seed: number, private readonly light: boolean) { this.random = run(seed); }

  /** The round thing others are made from: as many faces as asked, or few but with a round outline. */
  private round(detail: number): THREE.BufferAttribute | THREE.InterleavedBufferAttribute {
    const shape = this.light && detail ? new THREE.SphereGeometry(1.05, 7, 3).toNonIndexed() : new THREE.IcosahedronGeometry(1, detail);
    return shape.getAttribute('position');
  }

  between(low: number, high: number): number { return lerp(low, high, this.random()); }

  /** A face of a leaf, seen from either side; what is closed (a ball, a stem) is painted from outside alone. */
  private face(p: THREE.Vector3, q: THREE.Vector3, s: THREE.Vector3, n: THREE.Vector3, a: THREE.Color, b: THREE.Color, c: THREE.Color): void {
    this.corner(p, n, a); this.corner(q, n, b); this.corner(s, n, c);
    this.corner(p, n, a); this.corner(s, n, c); this.corner(q, n, b);
  }

  private corner(p: THREE.Vector3, n: THREE.Vector3, c: THREE.Color): void {
    this.at.push(p.x, p.y, p.z);
    this.facing.push(n.x, n.y, n.z);
    this.paint.push(c.r, c.g, c.b);
    this.rough.push(this.tufted);
  }

  /**
   * A leaf that leaves `from` toward `round` (an angle over the ground), rising at `rise` and by its
   * tip at `end` (angles up from the level), `long` and `wide`; coloured from its foot to its tip.
   */
  blade(from: Spot, round: number, rise: number, end: number, long: number, wide: number, low: string, high: string, rows = 3): void {
    const out = new THREE.Vector3(Math.cos(round), 0, Math.sin(round)), side = new THREE.Vector3(-out.z, 0, out.x);
    // Turned a little about its own length, so that no blade is ever quite edge on.
    side.applyAxisAngle(out, this.between(-0.5, 0.5));
    const n = out.clone().multiplyScalar(0.62).addScaledVector(UP, 0.7).addScaledVector(side, this.between(-0.3, 0.3)).normalize();
    const foot = new THREE.Color(low), tip = new THREE.Color(high), shade = this.between(0.86, 1.14);
    if (this.light) {
      if (this.fine) return;
      rows = Math.min(rows, 2);
    }
    const p = new THREE.Vector3(...from);
    let left = p.clone().addScaledVector(side, -wide * 0.3), right = p.clone().addScaledVector(side, wide * 0.3), was = foot.clone().multiplyScalar(shade);
    for (let i = 1; i <= rows; i++) {
      const t = i / rows, up = lerp(rise, end, (i - 0.5) / rows);
      p.addScaledVector(out, Math.cos(up) * long / rows).addScaledVector(UP, Math.sin(up) * long / rows);
      const now = foot.clone().lerp(tip, t).multiplyScalar(shade);
      if (i === rows) {
        this.face(left, right, p, n, was, was, now);
        break;
      }
      const half = wide * 0.5 * Math.sin(Math.PI * (0.25 + 0.75 * t));
      const l = p.clone().addScaledVector(side, -half), r = p.clone().addScaledVector(side, half);
      this.face(left, right, r, n, was, was, now);
      this.face(left, r, l, n, was, now, now);
      left = l; right = r; was = now;
    }
  }

  /** A stem or a branch from one spot to another, as thick as said at each end. */
  stem(a: Spot, b: Spot, thick: number, thin: number, low: string, high = low, sides = 5): void {
    if (this.light) sides = 3;
    const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b), way = to.clone().sub(from).normalize();
    const u = new THREE.Vector3(1, 0, 0).cross(way).normalize(), v = way.clone().cross(u);
    const foot = new THREE.Color(low), top = new THREE.Color(high);
    const ring = (i: number) => u.clone().multiplyScalar(Math.cos(i / sides * Math.PI * 2)).addScaledVector(v, Math.sin(i / sides * Math.PI * 2));
    for (let i = 0; i < sides; i++) {
      const n = ring(i), m = ring(i + 1);
      const p = from.clone().addScaledVector(n, thick), q = from.clone().addScaledVector(m, thick);
      const r = to.clone().addScaledVector(n, thin), s = to.clone().addScaledVector(m, thin);
      this.corner(p, n, foot); this.corner(q, m, foot); this.corner(s, m, top);
      this.corner(p, n, foot); this.corner(s, m, top); this.corner(r, n, top);
    }
  }

  /** Something round, stretched, its top toward `along` and drawn out there to a point by `taper` (0: not at all); coloured from its foot to its top. */
  ball(middle: Spot, size: Spot, low: string, high: string, detail = 1, along: Spot = [0, 1, 0], taper = 0): void {
    const at = this.round(detail);
    const turned = new THREE.Quaternion().setFromUnitVectors(UP, new THREE.Vector3(...along).normalize());
    this.shaped(at, new THREE.Vector3(...size), turned, new THREE.Vector3(...middle), low, high, taper);
  }

  /** The same, turned any way. */
  shaped(at: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, size: THREE.Vector3, turned: THREE.Quaternion, middle: THREE.Vector3, low: string, high: string, taper = 0): void {
    const under = new THREE.Color(low), top = new THREE.Color(high);
    for (let i = 0; i < at.count; i++) {
      const p = new THREE.Vector3().fromBufferAttribute(at, i), k = p.y * 0.5 + 0.5, n = p.clone().divide(size).normalize().applyQuaternion(turned);
      const thin = 1 - taper * k;
      p.x *= thin;
      p.z *= thin;
      this.corner(p.multiply(size).applyQuaternion(turned).add(middle), n, under.clone().lerp(top, k));
    }
  }

  /** A clump of a crown: round and full, mottled with leaves, and leaves standing off it all over so that its edge is made of them. */
  leaves(middle: Spot, size: Spot, many: number, leaf: number, low: string, high: string): void {
    this.tufted = 1.7;
    const under = new THREE.Color(low), top = new THREE.Color(high), whole = new THREE.Vector3(...size);
    // Lumpy: hollows, which are darker, and bosses, each corner moved alike in every face it is part of.
    const lump = this.round(1), off = this.random() * 9;
    for (let i = 0; i < lump.count; i++) {
      const p = new THREE.Vector3().fromBufferAttribute(lump, i), n = p.clone().divide(whole).normalize();
      const swell = Math.sin(p.x * 4.1 + off) * Math.sin(p.y * 4.7 + off * 2) + Math.sin(p.z * 4.4 - off) * 0.6;
      const k = THREE.MathUtils.clamp(0.42 + p.y * 0.5 + swell * 0.24, 0, 1);
      this.corner(p.multiply(whole).multiplyScalar(1 + swell * 0.13).add(new THREE.Vector3(...middle)), n, under.clone().lerp(top, k * k * (3 - 2 * k)));
    }
    for (let i = 0; i < many; i++) {
      // Evenly over it, a turn of the golden angle apart.
      const y = 0.95 - 1.75 * (i + 0.5) / many, round = i * 2.39996 + this.between(-0.4, 0.4), level = Math.sqrt(1 - y * y);
      const way = new THREE.Vector3(Math.cos(round) * level, y, Math.sin(round) * level), n = way.clone().divide(whole).normalize();
      const p = way.multiply(whole).add(new THREE.Vector3(...middle));
      const a = new THREE.Vector3(this.between(-1, 1), this.between(-1, 1), this.between(-1, 1)).cross(n).normalize();
      const s = leaf * this.between(0.8, 1.4) * (this.light ? 1.35 : 1), c = under.clone().lerp(top, THREE.MathUtils.clamp(y * 0.5 + 0.5 + this.between(-0.1, 0.25), 0, 1));
      const lean = this.between(-0.9, 0.9);
      // Of the light one, a leaf in three, larger: enough to fray its edge.
      if (this.light && i % 3) continue;
      this.face(p.clone().addScaledVector(a, -s * 0.7), p.clone().addScaledVector(a, s * 0.7), p.clone().addScaledVector(n, s * 1.25).addScaledVector(a, s * lean), n, c, c, c);
    }
    this.tufted = 0;
  }

  done(): THREE.BufferGeometry {
    const shape = new THREE.BufferGeometry();
    shape.setAttribute('position', new THREE.Float32BufferAttribute(this.at, 3));
    shape.setAttribute('normal', new THREE.Float32BufferAttribute(this.facing, 3));
    shape.setAttribute('color', new THREE.Float32BufferAttribute(this.paint, 3));
    shape.setAttribute('tufted', new THREE.Float32BufferAttribute(this.rough, 1));
    return shape;
  }
}

const TURN = Math.PI * 2;

/** Pampas grass: a fountain of long blades and its feathery plumes standing out of it. */
function cortadera(light: boolean): THREE.BufferGeometry {
  const g = new Growth(11, light);
  g.tufted = 0.9;
  g.ball([0, 13, 0], [21, 21, 21], '#4a4a26', '#a3985a', 1);
  g.tufted = 0.35;
  for (let i = 0; i < 46; i++) {
    const round = i * 2.39996, k = i / 46, up = lerp(30, 9, k), out = lerp(4, 17, k);
    g.blade([Math.cos(round) * out, up, Math.sin(round) * out], round, lerp(1.35, 0.7, k), lerp(-0.7, -1.35, k), g.between(24, 34), 4.6, '#7d7a40', i % 3 ? '#cdbd76' : '#a8a659', 3);
  }
  for (let i = 0; i < 7; i++) {
    const round = i * 2.4 + 0.5, lean = i ? g.between(11, 25) : 2, high = g.between(54, 66) - lean * 0.35;
    const x = Math.cos(round) * lean, z = Math.sin(round) * lean, long = g.between(12, 15);
    const along = new THREE.Vector3(x * 0.022, 1, z * 0.022).normalize(), tip = (k: number): Spot => [x + along.x * k, high + along.y * k, z + along.z * k];
    g.tufted = 0;
    g.stem([x * 0.25, 24, z * 0.25], tip(0), 0.9, 0.8, '#9a8f50', '#cdbf8b', 3);
    g.tufted = 0.8;
    g.ball(tip(long * 0.95), [5.2, long * 1.05, 5.2], '#cfbd90', '#fbf2d6', 0, [along.x, along.y, along.z], 0.72);
    g.tufted = 0.3;
    g.fine = true;
    for (let j = 0; j < 8; j++) g.blade(tip(2 + j * long * 0.2), j * 2.4 + round, 1.25, 1.05, 9, 2.4, '#d8c799', '#fdf5dd', 1);
    g.fine = false;
  }
  return g.done();
}

/** Thistle: a stem that forks, jagged leaves up it, a purple brush out of each head. */
function cardo(light: boolean): THREE.BufferGeometry {
  const g = new Growth(23, light), tall = 108 * UPRIGHT;
  const head = (x: number, y: number, z: number, size: number) => {
    g.tufted = 0.8;
    g.ball([x, y, z], [size, size, size], '#566238', '#a0aa72', 1);
    // The brush opens upward from the head, and frays.
    g.ball([x, y + size * 1.25, z], [size * 0.62, size * 0.8, size * 0.62], '#6f3f8c', '#c98add', 0, [0, 1, 0], -0.75);
    g.tufted = 0;
    g.fine = true;
    for (let i = 0; i < 11; i++) g.blade([x, y + size * 0.9, z], i * 2.4, 0.9, 0.9, size * 1.7, size * 0.55, '#8a4fa6', '#e0aaf0', 1);
    g.fine = false;
  };
  g.stem([0, 0, 0], [1, tall * 0.5, 0], 2.6, 2, '#5b6b3e', '#7f8e56');
  g.stem([1, tall * 0.5, 0], [0, tall * 0.8, 1], 2, 1.4, '#7f8e56', '#92a066');
  head(0, tall * 0.84, 1, 7.4);
  for (let i = 0; i < 4; i++) {
    const round = i * 1.75 + 0.4, out = g.between(18, 26), from = tall * (0.28 + i * 0.09), to = tall * g.between(0.56, 0.74);
    const x = Math.cos(round) * out, z = Math.sin(round) * out, mid = lerp(from, to, 0.55);
    g.stem([0.6, from, 0], [x * 0.75, mid, z * 0.75], 1.6, 1.3, '#6f7e4a', '#7f8e56', 4);
    g.stem([x * 0.75, mid, z * 0.75], [x, to, z], 1.3, 1, '#7f8e56', '#92a066', 4);
    head(x, to + 4, z, g.between(5, 6.2));
  }
  // The rosette at its foot, and smaller leaves up the stem, spines along each.
  for (let i = 0; i < 17; i++) {
    const low = i < 9, round = i * 2.39996, up = low ? 3 + i * 0.8 : 15 + (i - 9) * 7, long = low ? g.between(28, 36) : lerp(26, 15, (i - 9) / 8);
    g.blade([0, up, 0], round, low ? 0.85 : 1, -0.4, long, 9, '#5c6f3e', '#a6b678', 3);
    g.fine = true;
    for (const [k, off] of [[0.3, 0.8], [0.3, -0.8], [0.6, 0.7], [0.6, -0.7]]) {
      const d = long * k;
      g.blade([Math.cos(round) * d * 0.85, up + d * 0.5, Math.sin(round) * d * 0.85], round + off, 0.4, 0, long * 0.32, 5, '#71844c', '#bccb8c', 1);
    }
    g.fine = false;
  }
  return g.done();
}

/** A pad of few faces, round seen from the front: ten to a side, from its rim to its middle. */
function lens(): THREE.BufferAttribute {
  const at: number[] = [], rim = (i: number) => [Math.sin(i / 10 * TURN) * 1.03, Math.cos(i / 10 * TURN) * 1.03, 0];
  for (const face of [1, -1]) for (let i = 0; i < 10; i++) at.push(0, 0, face, ...rim(face > 0 ? i + 1 : i), ...rim(face > 0 ? i : i + 1));
  return new THREE.Float32BufferAttribute(at, 3);
}

/** Prickly pear: pads growing out of the edges of pads, a few fruit along the topmost. */
function tuna(light: boolean): THREE.BufferGeometry {
  const g = new Growth(37, light), smooth = light ? lens() : new THREE.IcosahedronGeometry(1, 1).getAttribute('position'), bead = new THREE.OctahedronGeometry(1).getAttribute('position');
  const pad = (x: number, y: number, z: number, size: number, lean: number, round: number, left: number) => {
    const wide = size * 0.72, turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, round, lean, 'YXZ'));
    const at = (a: number, d: number) => new THREE.Vector3(Math.sin(a) * wide * d, size + Math.cos(a) * size * d, 0).applyQuaternion(turn).add(new THREE.Vector3(x, y, z));
    g.tufted = 0.3;
    g.shaped(smooth, new THREE.Vector3(wide, size, size * 0.26), turn, at(0, 0), '#4a6a3c', left ? '#84a55c' : '#9dbd6c');
    g.tufted = 0;
    if (!left) {
      if (g.random() < 0.55 && !light) for (const a of [-0.3, 0.35]) {
        const p = at(a, 1.07);
        g.shaped(bead, new THREE.Vector3(1.8, 2.7, 1.8), turn, p, '#6e2532', '#b04a48');
      }
      return;
    }
    const many = left > 1 ? 3 : 2;
    for (let i = 0; i < many; i++) {
      const a = (i - (many - 1) / 2) * 1.15 + g.between(-0.2, 0.2), p = at(a, 0.9);
      pad(p.x, p.y, p.z, size * g.between(0.74, 0.88), lean - a * 0.62, round + g.between(-0.8, 0.8), left - 1);
    }
  };
  pad(0, -4, 0, 15, 0.08, 0.2, 2);
  pad(13, -3, 7, 12, -0.5, 1.2, 1);
  pad(-14, -3, 5, 12.5, 0.5, -0.9, 1);
  pad(3, -3, -13, 12, 0.1, 2.3, 1);
  pad(-2, -4, 15, 9.5, 0.15, 1.7, 0);
  return g.done();
}

/** Maize: a stand of stalks, their long leaves arching over, a cob or two and the tassel. */
function maiz(light: boolean): THREE.BufferGeometry {
  const g = new Growth(41, light);
  for (let i = 0; i < 5; i++) {
    const round = i * 2.5, out = i ? g.between(17, 28) : 0, x = Math.cos(round) * out, z = Math.sin(round) * out;
    const tall = 104 * UPRIGHT * g.between(0.8, 1), lx = x + g.between(-4, 4), lz = z + g.between(-4, 4);
    g.stem([x, 0, z], [lx, tall * 0.88, lz], 2.3, 1.3, '#6d7a34', '#a9b552', 4);
    const on = (k: number): Spot => [lerp(x, lx, k), tall * 0.88 * k, lerp(z, lz, k)];
    for (let j = 0; j < 7; j++) {
      g.blade(on(0.16 + j * 0.12), round + j * Math.PI + g.between(-0.6, 0.6), 1.1, -1.05, lerp(44, 29, j / 6), 8.5, '#617a30', j < 2 ? '#c2b45c' : '#b4c65a', 4);
    }
    g.tufted = 0.8;
    g.ball([on(0.5)[0] + 2.8, tall * 0.47, on(0.5)[2] + 1.8], [3.2, 8.5, 3.2], '#93a04a', '#e2d077', 0, [0.25, 1, 0.1], 0.5);
    g.tufted = 0;
    for (let j = 0; j < 7; j++) g.blade(on(1), j * 2.4, 1.45, j ? 0.55 : 1.4, 18, 3, '#c0a656', '#f0d88f', 2);
  }
  return g.done();
}

/** Tala: a crooked trunk that forks, and a wide low crown of clumps of small leaves. */
function tala(light: boolean): THREE.BufferGeometry {
  const g = new Growth(53, light), tall = 112 * UPRIGHT, dark = '#3a3028', bark = '#7a6752';
  const bend: Spot = [7, tall * 0.2, -2], fork: Spot = [-2, tall * 0.4, 2];
  g.tufted = 0.45;
  g.stem([0, -2, 0], bend, 7, 5.2, dark, bark, 8);
  g.stem(bend, fork, 5.2, 4.4, bark, bark, 8);
  for (let i = 0; i < 5; i++) {
    const a = i * 1.26 + 0.3;
    g.stem([Math.cos(a) * 3, 6, Math.sin(a) * 3], [Math.cos(a) * 14, -2, Math.sin(a) * 14], 3.4, 1, bark, dark, 4);
  }
  // Tiers of them, so that each stands clear of the next: a wide skirt, a ring over it, one on top.
  const clumps: [number, number, number, number][] = [[2, 0.95, -2, 25]];
  for (let i = 0; i < 4; i++) clumps.push([Math.cos(i * 1.571 + 0.5) * 32, 0.84 + (i % 2) * 0.05, Math.sin(i * 1.571 + 0.5) * 29, g.between(20, 24)]);
  for (let i = 0; i < 6; i++) clumps.push([Math.cos(i * 1.047 + 0.1) * 58, 0.7 + (i % 3) * 0.05, Math.sin(i * 1.047 + 0.1) * 50, g.between(17, 22)]);
  clumps.forEach(([x, k, z, r], i) => {
    const y = tall * k;
    g.tufted = 0.3;
    if (i) {
      const mid: Spot = [lerp(fork[0], x, 0.5), lerp(fork[1], y, 0.45) + 3, lerp(fork[2], z, 0.5)];
      g.stem(fork, mid, 3, 2.2, bark, bark, 4);
      g.stem(mid, [x, y - r * 0.25, z], 2.2, 1.2, bark, dark, 4);
    }
    g.leaves([x, y, z], [r * 1.12, r * 0.52, r], 44, 3.9, '#24301a', i % 3 ? '#93a354' : '#a9b25f');
  });
  return g.done();
}

/** Cattail: stiff reeds in a tuft and the brown heads among them. */
function junco(light: boolean): THREE.BufferGeometry {
  const g = new Growth(67, light), tall = 80 * UPRIGHT;
  for (let i = 0; i < 30; i++) {
    const round = i * 2.39996, out = 1.5 + Math.sqrt(i) * 2, k = i / 30;
    g.blade([Math.cos(round) * out, -1, Math.sin(round) * out], round, 1.5, lerp(1.3, 0.2, k * g.between(0.5, 1)), tall * g.between(0.6, 0.92), 3.8, '#4d6034', i % 4 ? '#9db062' : '#c0b46c', 3);
  }
  for (let i = 0; i < 5; i++) {
    const round = i * 2.5 + 0.8, x = Math.cos(round) * (6 + i * 2.2), z = Math.sin(round) * (6 + i * 2.2), high = tall * g.between(0.74, 0.92);
    g.stem([x * 0.4, 0, z * 0.4], [x, high, z], 1, 0.9, '#6f7e44', '#a19c5c', 3);
    g.ball([x * 1.05, high + 6, z * 1.05], [3, 8.6, 3], '#5a3520', '#a8683d', 0);
    g.stem([x * 1.09, high + 12, z * 1.09], [x * 1.13, high + 19, z * 1.13], 0.8, 0.4, '#a19c5c', '#cfc27c', 3);
  }
  return g.done();
}

const SHAPES: Record<string, (light: boolean) => THREE.BufferGeometry> = { cortadera, cardo, tuna, maiz, tala, junco };

/**
 * A plant of this kind at size 1, standing on its foot; none if the kind has no shape here. It holds
 * two of it, one after the other: the whole one, its first `userData.whole` corners, and the light one,
 * the rest; one of them is drawn at a time (grove.ts).
 */
export function plantShape(kind: string): THREE.BufferGeometry | undefined {
  const grow = SHAPES[kind];
  if (!grow) return undefined;
  const whole = grow(false), light = grow(true);
  // Corners that are alike are reckoned once for all the faces that share them.
  const both = mergeVertices(mergeGeometries([whole, light])!);
  both.userData.whole = whole.getAttribute('position').count;
  return both;
}

/** How far toward the sun a leaf looks for shadows, in world units: past the leaves next to it. */
const CLEAR = 20;
/** How far the leaves and threads of what is tufted turn from the light of the whole, how much lighter or darker each is, and how small they are, in world units at size 1. */
const TUFT = { turn: 1.15, tone: 0.3, size: 2.1 };

/** What plants are painted with: every leaf lit from either side as the clump it is part of, and moved by the wind. */
export function plantMaterial(wind: Wind): THREE.MeshToonMaterial {
  const material = flat();
  // Leaves have a face to either side (Growth.face); what is closed is not painted within.
  material.shadowSide = THREE.FrontSide;
  material.customProgramCacheKey = () => 'plant';
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'uniform vec2 sunFlat;\nuniform float sunRise;\nattribute float tufted;\nvarying float vTufted;\nvarying vec3 vGrown;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vTufted = tufted;\n  vGrown = position;')
      .replace('#include <shadowmap_vertex>', `worldPosition.xyz += vec3(sunFlat.x, sunRise, sunFlat.y) * ${CLEAR.toFixed(1)};\n#include <shadowmap_vertex>`);
    shader.fragmentShader = `varying float vTufted;
varying vec3 vGrown;
// One turn of whole numbers for all three: every pixel of every plant asks for it.
vec3 leafAt(vec3 p) {
  uvec3 c = uvec3(ivec3(p) + 512);
  uint h = c.x * 73856093u ^ c.y * 19349663u ^ c.z * 83492791u;
  h = (h ^ (h >> 13u)) * 1274126177u;
  h ^= h >> 16u;
  return vec3(h & 1023u, (h >> 10u) & 1023u, (h >> 20u) & 1023u) / 1023.0;
}
` + shader.fragmentShader
      // Leaves too small to model, told apart by where on the plant they are, so they go with it.
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 leaf = leafAt(floor(vGrown / ${TUFT.size.toFixed(1)} + 0.01)) - 0.5;
        diffuseColor.rgb *= 1.0 + leaf.x * vTufted * ${(TUFT.tone * 2).toFixed(2)};`)
      // The side seen makes no difference: Three would turn the light round on a leaf's back.
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
          normal = normalize(normalize(vNormal) + leaf * vTufted * ${TUFT.turn.toFixed(2)});`)
      // Outlined, a leaf a pixel or two wide is all outline (unoutlinedShader).
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n  gNormal = vec4(1.0, 0.0, 0.0, 1.0);');
  };
  wind.sway(material);
  return material;
}
