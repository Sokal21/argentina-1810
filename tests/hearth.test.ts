import * as THREE from 'three';
import { expect, it } from 'vitest';
import { Lamps } from '../src/three/lamps';
import { LOOK } from '../src/three/look';
import type { WorldMap } from '../src/world/zones';

function fireside() {
  const lamps = new Lamps({ hearth: { x: 0, y: 0 } } as unknown as WorldMap, []);
  const fire = lamps.group.children.find(o => (o as THREE.PointLight).isPointLight) as THREE.PointLight;
  const camera = new THREE.OrthographicCamera(-270, 270, 130, -130, 1, 6000);
  const look = (x: number) => {
    camera.position.set(x, 1500, 2598);
    camera.rotation.x = -Math.PI / 6;
    camera.updateMatrixWorld();
  };
  look(0);
  /** How often the shadows are asked for over so many frames, the map being there as Three makes it. */
  const run = (frames: number, fps: number, from: number) => {
    let asked = 0;
    for (let i = 0; i < frames; i++) {
      lamps.update(new THREE.Vector3(), from + i / fps, LOOK, true, camera);
      if (fire.shadow.needsUpdate) asked++;
      fire.shadow.map ??= {} as never;
    }
    return asked;
  };
  return { fire, look, run };
}

it('draws the hearth shadows about twenty times a second at any frame rate', () => {
  for (const [fps, wanted] of [[60, 20], [30, 15], [120, 20]]) {
    const asked = fireside().run(fps * 3, fps, 100) / 3;
    expect(Math.abs(asked - wanted)).toBeLessThanOrEqual(2);
  }
});

it('draws none while its light is out of view, and at once when it comes back', () => {
  const { look, run } = fireside();
  run(1, 60, 100);
  look(2000);
  expect(run(60, 60, 101)).toBe(0);
  look(0);
  expect(run(1, 60, 102)).toBe(1);
});

it('has the map made once even if the game starts far from the fire', () => {
  const { look, run } = fireside();
  look(5000);
  expect(run(60, 60, 100)).toBe(1);
});
