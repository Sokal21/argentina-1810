import * as THREE from 'three';
import { expect, it } from 'vitest';
import { Puffs, type Puff } from '../src/three/puffs';

const puff = (z: number, clear = 0.5): Puff => ({ at: new THREE.Vector3(0, 0, z), turn: new THREE.Quaternion(), size: 2, colour: new THREE.Color(z / 100, 0, 0), clear });

it('draws all the puffs in one mesh, the furthest first, and none when there are none', () => {
  const group = new THREE.Group(), camera = new THREE.OrthographicCamera(), puffs = new Puffs(new THREE.IcosahedronGeometry(1, 0), true, group, 2);
  camera.position.z = 200;
  expect(puffs.mesh.visible).toBe(false);
  puffs.show([puff(30, 0.3), puff(10, 0.1), puff(20, 0.2)], camera);
  // It has made room for the third.
  expect(group.children).toEqual([puffs.mesh]);
  expect([puffs.mesh.visible, puffs.mesh.count]).toEqual([true, 3]);
  const m = new THREE.Matrix4(), at = [0, 1, 2].map(i => { puffs.mesh.getMatrixAt(i, m); return m.elements[14]; });
  expect(at).toEqual([10, 20, 30]);
  expect([...puffs.mesh.geometry.getAttribute('clear').array].slice(0, 3).map(c => +c.toFixed(2))).toEqual([0.1, 0.2, 0.3]);
  expect(puffs.mesh.boundingSphere!.center.z).toBeCloseTo(20);
  puffs.show([], camera);
  expect(puffs.mesh.visible).toBe(false);
});
