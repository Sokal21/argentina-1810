import * as THREE from 'three';
import { expect, it } from 'vitest';
import { ActorTracks } from '../src/three/actorTracks';
import { Footprints } from '../src/three/footprints';
import { BrushIndex } from '../src/three/groundSteps';
import { WaterSteps } from '../src/three/waterSteps';
import type { Soil } from '../src/three/soil';
import { standOn } from '../src/three/space';

function field() {
  standOn(() => 0);
  const steps = new WaterSteps();
  const prints = new Footprints({ steps, uniforms: {}, brush: new BrushIndex() } as Soil, []);
  const tracks = new ActorTracks(prints);
  const actors = new THREE.Group();
  const camera = new THREE.OrthographicCamera(-200, 200, 120, -120);
  function add(gait: string, bones: string[]) {
    const body = new THREE.Group();
    body.userData.gait = gait;
    body.scale.setScalar(100);
    for (const name of bones) {
      const toe = new THREE.Bone();
      toe.name = name;
      body.add(toe);
    }
    actors.add(body);
    return body;
  }
  function frame() {
    prints.advance(0.02);
    tracks.begin(0.02, { x: 0, y: 0 }, camera, 1);
    tracks.group(actors);
  }
  return { steps, prints, tracks, add, frame };
}

it('tracks Inti and four independent paws with one clock and separate impressions', () => {
  const { steps, prints, tracks, add, frame } = field();
  const hero = add('inti', ['L_ToeBase']);
  const beast = add('paw', ['FFL', 'FFR', 'FFBL', 'FFBR']);
  for (const lift of [0, 0.12, 0]) {
    for (const actor of [hero, beast]) {
      actor.position.x += 4;
      for (const toe of actor.children) toe.position.y = lift + (actor === hero ? 0.078 : 0.018);
    }
    frame();
  }
  expect(prints.mesh.count).toBe(5);
  expect(tracks.shadows.count).toBe(5);
  expect(Array.from(prints.mesh.geometry.getAttribute('paw').array.slice(0, 5))).toEqual([0, 1, 1, 1, 1]);
  frame();
  expect(steps.hits[0].w).toBeCloseTo(0.02);
  expect(prints.mesh.count).toBe(5);
});

it('ignores distant or hidden actors and never stamps after a teleport', () => {
  const { add, frame, tracks, prints } = field();
  const actor = add('boot', ['R_ToeBase']);
  frame();
  actor.children[0].position.y = 0.1;
  actor.position.x = 2;
  frame();
  actor.position.x = 150;
  actor.children[0].position.y = 0;
  frame();
  expect(prints.mesh.count).toBe(0);
  actor.visible = false;
  frame();
  expect(tracks.shadows.visible).toBe(false);
  actor.visible = true;
  actor.position.x = 2000;
  frame();
  expect(tracks.shadows.count).toBe(0);
});

it('bounds shadows and keeps airborne actors from leaving prints', () => {
  const { add, frame, tracks, prints } = field();
  const flyer = add('still', []);
  frame();
  for (let i = 0; i < 200; i++) tracks.airborne(flyer);
  expect(tracks.shadows.count).toBe(tracks.shadows.instanceMatrix.count);
  expect(prints.mesh.count).toBe(0);
});
