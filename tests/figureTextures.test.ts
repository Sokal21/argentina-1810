import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { afterEach, expect, it, vi } from 'vitest';
import { model } from '../src/three/figure';
import { loadModel } from '../src/three/loadModel';

vi.mock('../src/three/loadModel', () => ({ loadModel: vi.fn() }));
afterEach(() => { vi.unstubAllGlobals(); });

it('keeps base colour and emissive maps pixel sharp without generating unsampled levels', async () => {
  vi.stubGlobal('self', globalThis);
  // Keep the actual GLTFLoader sampler setup. Only pixel decoding needs a browser.
  vi.stubGlobal('createImageBitmap', async (blob: Blob) => {
    const header = new DataView(await blob.arrayBuffer());
    return { width: header.getUint32(16), height: header.getUint32(20) };
  });
  const textures = new Set<THREE.Texture>();
  const lights = new Set<THREE.Texture>();
  for (const who of ['machi/3d/inti', 'cabral/3d/cabral', 'apestado/3d/apestado', 'realista/3d/realista']) {
    const url = who + '_animado.glb';
    const gltf = await new GLTFLoader().parseAsync(Uint8Array.from(readFileSync('assets/' + url)).buffer, '');
    vi.mocked(loadModel).mockResolvedValueOnce(gltf);
    const body = await model(url, 80);
    body.traverse(node => {
      if (!(node instanceof THREE.Mesh)) return;
      const { map, lightMap } = node.material as THREE.MeshToonMaterial;
      if (map) textures.add(map);
      if (lightMap) { lights.add(lightMap); textures.add(lightMap); }
    });
  }
  expect(lights.size).toBeGreaterThan(0);
  expect(textures.size).toBeGreaterThan(lights.size);
  let extraBytes = 0;
  for (const texture of textures) {
    expect(texture.minFilter).toBe(THREE.NearestFilter);
    expect(texture.magFilter).toBe(THREE.NearestFilter);
    let { width, height } = texture.image as { width: number; height: number };
    while (texture.generateMipmaps && (width > 1 || height > 1)) {
      width = Math.max(1, width >> 1);
      height = Math.max(1, height >> 1);
      extraBytes += 4 * width * height;
    }
  }
  expect(extraBytes).toBe(0);
});

it('preserves the HUD texture mip chain and smooth filtering', async () => {
  vi.stubGlobal('self', globalThis);
  vi.stubGlobal('createImageBitmap', async () => ({ width: 512, height: 512 }));
  const url = 'hud/3d/hud_inti.glb';
  const gltf = await new GLTFLoader().parseAsync(Uint8Array.from(readFileSync('assets/' + url)).buffer, '');
  vi.mocked(loadModel).mockResolvedValueOnce(gltf);
  const hud = await model(url, 1, 'smooth');
  const maps = new Set<THREE.Texture>();
  hud.traverse(node => {
    if (node instanceof THREE.Mesh && node.material.map) maps.add(node.material.map);
  });
  expect(maps.size).toBeGreaterThan(0);
  for (const map of maps) {
    expect(map.generateMipmaps).toBe(true);
    expect(map.minFilter).toBe(THREE.LinearMipmapLinearFilter);
    expect(map.magFilter).toBe(THREE.LinearFilter);
  }
});
