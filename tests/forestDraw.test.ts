import { expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { Forest3D } from '../src/three/forest';
import { SunCasters } from '../src/three/sunCasters';
import type { Soil } from '../src/three/soil';
import type { Wind } from '../src/three/wind';
import type { WorldMap } from '../src/world/zones';

vi.mock('../src/world/trees', () => ({
  plantTrees: () => [60, 320, 560].map(x => ({ x, y: 10, kind: 0, size: 1 })),
}));
vi.mock('../src/three/figure', () => ({
  model: async () => new THREE.Group().add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1))),
}));

it('trims only trailing trees and restores each draw, including solar and moving batches', async () => {
  const camera = new THREE.OrthographicCamera(-100, 100, 100, -100, 1, 1000);
  camera.position.set(60, 0, 300);
  camera.updateMatrixWorld();
  const shadow = camera.clone();
  const sun = new SunCasters(new THREE.Frustum().setFromProjectionMatrix(
    new THREE.Matrix4().multiplyMatrices(shadow.projectionMatrix, shadow.matrixWorldInverse)), shadow);
  const wind = { sway() {}, uniforms: { windPower: { value: 0 }, brush: { value: 0 } } } as unknown as Wind;
  const forest = new Forest3D({} as WorldMap, { root() {} } as unknown as Soil, wind, sun);
  await Promise.resolve();
  const mesh = forest.group.children[0] as THREE.InstancedMesh;
  const renderer = { info: { render: { frame: 1 } } } as THREE.WebGLRenderer;
  const scene = new THREE.Scene(), group = new THREE.Group(), material = new THREE.MeshBasicMaterial();
  const args = [renderer, scene, camera, mesh.geometry, material, group] as const;
  expect(mesh.count).toBe(3);
  mesh.onBeforeRender(...args);
  expect(mesh.count).toBe(1);
  mesh.onAfterRender(...args);
  expect(mesh.count).toBe(3);
  camera.position.x = 560;
  camera.updateMatrixWorld();
  renderer.info.render.frame++;
  mesh.onBeforeRender(...args);
  expect(mesh.count).toBe(3);
  mesh.onAfterRender(...args);
  const depth = [renderer, scene, camera, shadow, mesh.geometry, material, group] as const;
  mesh.onBeforeShadow(...depth);
  expect(mesh.count).toBe(1);
  mesh.onAfterShadow(...depth);
  expect(mesh.count).toBe(3);
  mesh.instanceMatrix.needsUpdate = true;
  mesh.onBeforeShadow(...depth);
  expect(mesh.count).toBe(3);
});
