import * as THREE from 'three';

type Point = [number, number, number];
type Station = [number, number, number, number];

// Sweep a faceted section along a centreline. Separate the faces so the bevels
// catch the same stepped lighting as the rest of the character.
export function surface() {
  const positions: number[] = [], colors: number[] = [];
  function face(color: number, ...points: Point[]) {
    const tint = new THREE.Color(color);
    for (const i of points.length === 3 ? [0, 1, 2] : [0, 1, 2, 0, 2, 3]) {
      const [x, y, z] = points[i];
      positions.push(x / 1000, y / 1000, z / 1000);
      colors.push(tint.r, tint.g, tint.b);
    }
  }
  function sweep(path: Station[], section: number[][], palette: number[], bend = false, offsetZ = 0) {
    const rings = path.map(([x, y, w, h], i) => {
      const a = path[Math.max(i - 1, 0)], b = path[Math.min(i + 1, path.length - 1)];
      const angle = bend ? Math.atan2(b[1] - a[1], b[0] - a[0]) : 0;
      return section.map(([u, v]): Point => [
        x - w * u * Math.sin(angle), y + w * u * Math.cos(angle), offsetZ + h * v,
      ]);
    });
    for (let i = 1; i < rings.length; i++) {
      const a = rings[i - 1], b = rings[i];
      for (let j = 0; j < a.length; j++) {
        const k = (j + 1) % a.length;
        face(palette[j], a[j], a[k], b[k], b[j]);
      }
    }
    for (const end of [0, rings.length - 1]) {
      const [x, y] = path[end], ring = rings[end];
      ring.forEach((p, j) => {
        const q = ring[(j + 1) % ring.length];
        face(palette[j], [x, y, offsetZ], end ? p : q, end ? q : p);
      });
    }
  }
  function finish() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return geo;
  }
  return { sweep, finish };
}
