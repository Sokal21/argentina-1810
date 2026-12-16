import * as THREE from 'three';
import { chance } from '../world/chance';
import { ISO_Y } from '../machi/data';
import { ground } from './space';
import { flat } from './paint';

export const BLANKET_HEIGHT = 2.5;
const columns = 56, rows = 36;

// Colour each small section of the weave so the bands bend with the cloth.
function yarn(i: number, j: number) {
  const edge = Math.min(i, columns - 1 - i);
  const hem = Math.min(j, rows - 1 - j);
  if (hem === 0 || edge === 0) return '#582837';
  if (edge === 2 || edge === 12 || hem === 2) return '#d59359';
  if (edge >= 4 && edge <= 10) {
    const diamond = Math.abs(edge - 7) + Math.abs(j % 9 - 4);
    return diamond === 0 ? '#dc7641' : diamond === 3 || diamond === 4 ? '#f3d49c' : '#332642';
  }
  if (hem === 1 || edge === 13) return '#672633';
  return j % 4 === 1 ? '#a83c32' : '#953333';
}

export function blanket(at: { x: number; y: number }) {
  const positions: number[] = [], colours: number[] = [];
  const point = (u: number, v: number) => {
    const x = u * 57 + 4 * v + 1.8 * Math.sin(v * 5 + u);
    const z = v * 39 - 8 * u + 2.3 * Math.sin(5 * u + v) + 1.1 * Math.sin(11 * u);
    // Keep the centre flat under the knees. Gather the cloth near the edges.
    const loose = THREE.MathUtils.smoothstep(Math.hypot(u, v), 0.38, 1.16);
    const crease = Math.sin(12 * u + 3 * v) + 0.6 * Math.cos(10 * v - 4 * u);
    const curl = Math.max(0, u + v - 1.64) * 17;
    return ground(at.x + x, at.y + z * ISO_Y, BLANKET_HEIGHT + loose * (1 + 1.8 * crease) + curl);
  };
  const quad = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, colour: THREE.Color) => {
    for (const p of [a, b, c, a, c, d]) {
      positions.push(p.x, p.y, p.z);
      colours.push(colour.r, colour.g, colour.b);
    }
  };
  const grid = Array.from({ length: rows + 1 }, (_, j) =>
    Array.from({ length: columns + 1 }, (_, i) => point(2 * i / columns - 1, 2 * j / rows - 1)));
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < columns; i++) {
      const colour = new THREE.Color(yarn(i, j)).multiplyScalar(0.89 + chance(i, j, 71) * 0.22);
      quad(grid[j][i], grid[j+1][i], grid[j+1][i+1], grid[j][i+1], colour);
    }
    if (j % 2) continue;
    for (const side of [-1, 1]) {
      const i = side < 0 ? 0 : columns;
      const a = grid[j][i], b = grid[j+1][i];
      const x = a.x + side * (4 + chance(i, j, 14) * 6);
      const y = a.z * ISO_Y + chance(i, j, 28) * 2 - 1;
      const tip = ground(x, y, 1.2), end = ground(x, y + 0.8, 1.2);
      const thread = new THREE.Color(j % 6 ? '#debb87' : '#985537');
      if (side > 0) quad(a, b, end, tip, thread);
      else quad(b, a, tip, end, thread);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  geometry.computeVertexNormals();
  const cloth = new THREE.Mesh(geometry, flat());
  cloth.receiveShadow = cloth.castShadow = true;
  return cloth;
}
