import { expect, it } from 'vitest';
import * as THREE from 'three';
import { AMBIENCES, LOOK, STAGE_TWO } from '../src/three/look';
import { Lamps } from '../src/three/lamps';
import type { WorldMap } from '../src/world/zones';

it('keeps character and camera settings when changing the atmosphere', () => {
  for (const preset of Object.values(AMBIENCES)) {
    const look = { ...LOOK, poseFps: 24, rim: 0.32, far: 1.1, ...preset };
    expect(look).toMatchObject({ poseFps: 24, rim: 0.32, far: 1.1 });
    expect({ ...look, ...STAGE_TWO }).toMatchObject({
      mist: 0, shafts: 0, motes: 0, lamps: 0, ordered: 0, rim: 0.15, poseFps: 0,
      cloudSpeed: 30, hazeColour: '#8e8f86',
    });
  }
});

it('keeps a bonfire fixed when the view moves, without adding lights on ignition', () => {
  const lamps = new Lamps({ spots: [{ fire: true }] } as WorldMap, []);
  const lights = lamps.group.children.filter(o => o instanceof THREE.PointLight);
  const centre = new THREE.Vector3();
  lamps.update(centre, 0, LOOK);
  expect(lights.length).toBeGreaterThan(0);
  expect(lights.every(l => l.intensity === 0)).toBe(true);
  lamps.bonfire(12, 30);
  lamps.update(centre, 1, LOOK);
  const source = lights.find(l => l.intensity > 0)!;
  const original = source.position.clone();
  lamps.update(centre.set(120, 0, 200), 2, LOOK);
  expect(source.position.equals(original)).toBe(true);
  expect(lamps.group.children).toHaveLength(lights.length);
  lamps.update(centre, 3, { ...LOOK, lamps: 0 });
  expect(source.intensity).toBe(0);
});
