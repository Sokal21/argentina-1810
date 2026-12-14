import { expect, test } from 'vitest';
import * as THREE from 'three';
import { Impacts } from '../src/three/impact';
import { LOOK } from '../src/three/look';

test('successive impacts reuse rings and leave nothing visible after expiry', () => {
  const hit = new Impacts(new THREE.Camera(), () => LOOK);
  const strike = () => hit.spawn(new THREE.Vector3(), new THREE.Vector3(1, 0, 0));
  strike();
  const pieces = [...hit.group.children];
  hit.update(1);
  expect(hit.group.children.some(c => c.visible)).toBe(false);
  strike();
  hit.update(0.1);
  expect(hit.group.children).toHaveLength(3);
  expect(hit.group.children.every(c => pieces.includes(c))).toBe(true);
});
