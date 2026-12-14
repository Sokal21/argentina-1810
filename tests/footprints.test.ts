import { BrushIndex } from '../src/three/groundSteps';
import { WaterSteps } from '../src/three/waterSteps';
import { expect, it } from 'vitest';
import * as THREE from 'three';
import { FootContact, Footprints } from '../src/three/footprints';
import type { Soil } from '../src/three/soil';
import { standOn } from '../src/three/space';

it('only prints once per landing, even if the toe rocks or movement stops', () => {
  const foot = new FootContact();
  const contacts = [1, 3, 4, 2, 1, 2, 1].map(h => foot.lands(h, true));
  expect(contacts).toEqual([false, false, false, false, true, false, false]);
  foot.lands(4, true);
  foot.lands(1, false);
  expect(foot.lands(1, true)).toBe(false);
});

it('leaves a stationary print on dry land and clears it after the fade', () => {
  const body = new THREE.Group(), toe = new THREE.Bone(), foot = new THREE.Bone();
  toe.name = 'L_ToeBase';
  foot.name = 'L_Foot';
  body.add(toe, foot);
  const steps = new WaterSteps();
  const tracks = new Footprints({ uniforms: {}, steps, bootContacts: [new THREE.Vector3(), new THREE.Vector3()], brush: new BrushIndex() } as Soil, []);
  const step = () => {
    for (const h of [4, 1]) {
      toe.position.set(0, h, 3);
      body.updateMatrixWorld();
      tracks.update(0.05, body, true);
    }
  };
  standOn(() => -3);
  step();
  expect(steps.hits[0].toArray()).toEqual([0, -3, 4, 0]);
  standOn(() => 0);
  expect(tracks.mesh.count).toBe(0);
  step();
  expect(tracks.mesh.count).toBe(1);
  body.position.x = 30;
  step();
  expect(tracks.mesh.count).toBe(2);
  expect(tracks.mesh.instanceMatrix.array[12]).toBe(0);
  expect(steps.hits[0].w).toBeCloseTo(0.2);
  tracks.update(10, body, false);
  expect(steps.hits.every(hit => hit.w >= 1)).toBe(true);
  expect(tracks.mesh.count).toBe(0);
});

it('checks foliage across cell boundaries and replaces the old contact on reuse', () => {
  const brush = new BrushIndex();
  brush.add(63, 63, 1);
  expect(brush.touches(70, 70)).toBe(true);
  expect(brush.touches(100, 100)).toBe(false);
  const steps = new WaterSteps();
  steps.land(70, 0, 70, true, brush.touches(70, 70));
  expect(steps.kinds[0].toArray()).toEqual([1, 1]);
  for (let i = 0; i < steps.hits.length; i++) steps.land(i, 0, 0);
  expect(steps.kinds[0].toArray()).toEqual([0, 0]);
});

it('grounds a resting boot and clears contact when lifted or switching models', () => {
  const body = new THREE.Group(), toe = new THREE.Bone(), foot = new THREE.Bone();
  toe.name = 'R_ToeBase';
  foot.name = 'R_Foot';
  body.add(toe, foot);
  const bootContacts = [new THREE.Vector3(), new THREE.Vector3()];
  const prints = new Footprints({ uniforms: {}, steps: new WaterSteps(), bootContacts } as Soil, []);
  toe.position.set(4, 0, 10);
  body.updateMatrixWorld();
  prints.update(0.02, body, false);
  expect(bootContacts[1].toArray()).toEqual([2, 5, 1]);
  toe.position.y = 16;
  body.updateMatrixWorld();
  prints.update(0.02, body, false);
  expect(bootContacts[1].z).toBe(0);
  prints.update(0.02, new THREE.Group(), false);
  expect(bootContacts[1].z).toBe(0);
  expect(prints.mesh.count).toBe(0);
});
