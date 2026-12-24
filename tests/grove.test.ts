import { expect, it } from 'vitest';
import * as THREE from 'three';
import { Wind } from '../src/three/wind';

/** A field of posts every 100 units, seen by the game's camera over `x`, `z`. */
function field() {
  const wind = new Wind(), side = 60, mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(20, 100, 20).translate(0, 50, 0), new THREE.MeshBasicMaterial(), side * side);
  const m = new THREE.Matrix4(), c = new THREE.Color();
  for (let i = 0; i < mesh.count; i++) {
    mesh.setMatrixAt(i, m.makeTranslation(i % side * 100, 0, Math.floor(i / side) * 100));
    mesh.setColorAt(i, c.setRGB(i, 0, 0));
  }
  wind.grove.add(mesh);
  const camera = new THREE.OrthographicCamera(-270, 270, 130, -130, 1, 5000);
  const see = (x: number, z: number) => {
    camera.position.set(x, 1000, z + 1000 * Math.sqrt(3));
    camera.lookAt(x, 0, z);
    wind.grove.sort(camera);
  };
  const foot = (i: number) => { mesh.getMatrixAt(i, m); return new THREE.Vector3().setFromMatrixPosition(m); };
  return { wind, mesh, camera, see, foot };
}
const pass = (mesh: THREE.InstancedMesh, which: 'onBeforeRender' | 'onBeforeShadow') => { (mesh[which] as () => void)(); return mesh.count; };

it('draws every plant in view, and few others', () => {
  const { mesh, camera, see, foot } = field();
  const total = mesh.count, spots = Array.from({ length: total }, (_, i) => foot(i));
  see(3000, 3000);
  const all = pass(mesh, 'onBeforeShadow'), seen = pass(mesh, 'onBeforeRender');
  expect(seen).toBeLessThan(all);
  expect(all).toBeLessThan(total / 8);
  const drawn = new Set(Array.from({ length: seen }, (_, i) => foot(i).toArray().join()));
  for (const spot of spots) {
    const shown = [0, 50, 100].some(h => { const p = spot.clone().setY(h).project(camera); return Math.abs(p.x) < 1 && Math.abs(p.y) < 1; });
    if (shown) expect(drawn.has(spot.toArray().join())).toBe(true);
  }
});

it('keeps whatever casts a shadow into view', () => {
  const { wind, mesh, camera, see, foot } = field();
  const spots = Array.from({ length: mesh.count }, (_, i) => foot(i));
  see(3000, 3000);
  const kept = new Set(Array.from({ length: pass(mesh, 'onBeforeShadow') }, (_, i) => foot(i).toArray().join()));
  const { sunFlat, sunRise } = wind.uniforms;
  for (const spot of spots) for (const h of [25, 50, 75, 100]) {
    const p = spot.clone();
    p.x -= sunFlat.value.x * h / sunRise.value;
    p.z -= sunFlat.value.y * h / sunRise.value;
    p.project(camera);
    if (Math.abs(p.x) < 1 && Math.abs(p.y) < 1) expect(kept.has(spot.toArray().join())).toBe(true);
  }
});

it('sorts again only once the camera has gone some way, and keeps each its colour', () => {
  const { mesh, see, foot } = field();
  see(3000, 3000);
  const version = mesh.instanceMatrix.version;
  see(3010, 3000);
  expect(mesh.instanceMatrix.version).toBe(version);
  see(1000, 2000);
  expect(mesh.instanceMatrix.version).toBeGreaterThan(version);
  const c = new THREE.Color(), at = foot(0);
  mesh.getColorAt(0, c);
  expect(c.r).toBe(at.z / 100 * 60 + at.x / 100);
});
