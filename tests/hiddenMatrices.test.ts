import * as THREE from 'three';
import { expect, it } from 'vitest';
import { skipHidden } from '../src/three/hiddenMatrices';

function staged() {
  const scene = new THREE.Scene(), body = new THREE.Group(), hand = new THREE.Group();
  scene.add(body);
  body.add(hand);
  hand.position.x = 1;
  skipHidden(scene);
  scene.updateMatrixWorld();
  return { scene, body, hand, x: () => hand.matrixWorld.elements[12] };
}

it('passes over what is hidden, and has it right in the frame it is shown', () => {
  const { scene, body, x } = staged();
  body.visible = false;
  body.position.x = 10;
  scene.updateMatrixWorld();
  expect(x()).toBe(1);
  body.visible = true;
  scene.updateMatrixWorld();
  expect(x()).toBe(11);
});

it('catches up something frozen whose parent moved while it was hidden', () => {
  const { scene, body, hand, x } = staged();
  hand.matrixAutoUpdate = body.matrixAutoUpdate = false;
  hand.visible = false;
  body.position.x = 10;
  body.updateMatrix();
  body.matrixWorldNeedsUpdate = true;
  scene.updateMatrixWorld();
  hand.visible = true;
  scene.updateMatrixWorld();
  expect(x()).toBe(11);
});

it('still answers whoever asks where something hidden is', () => {
  const { body, hand, x } = staged();
  body.visible = false;
  body.position.x = 10;
  expect(hand.getWorldPosition(new THREE.Vector3()).x).toBe(11);
  body.position.x = 20;
  body.updateMatrixWorld(true);
  expect(x()).toBe(21);
});

it('moves hidden bones, whose skin may be seen, and leaves other scenes as they were', () => {
  const { scene } = staged(), bone = new THREE.Bone(), tip = new THREE.Bone();
  scene.add(bone);
  bone.add(tip);
  bone.visible = false;
  bone.position.x = 5;
  scene.updateMatrixWorld();
  expect(tip.matrixWorld.elements[12]).toBe(5);
  const other = new THREE.Scene(), hidden = new THREE.Group();
  other.add(hidden);
  hidden.visible = false;
  hidden.position.x = 3;
  other.updateMatrixWorld();
  expect(hidden.matrixWorld.elements[12]).toBe(3);
});
