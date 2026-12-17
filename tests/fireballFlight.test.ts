import { expect, it } from 'vitest';
import { Vector3 } from 'three';
import { FireballFlight, RED_FIRE } from '../src/three/fireballFlight';

it.each([30, 60, 120])('allows a late sidestep but hits a stationary target at %i fps', fps => {
  const tall = 150 / Math.cos(Math.PI / 6);
  const flight = new FireballFlight();
  function hits(speed: number) {
    const at = new Vector3(), way = new Vector3(1, 0, 0), prey = new Vector3(220, 0, 0);
    flight.launch();
    for (let frame = 0; frame < fps * RED_FIRE.lasts; frame++) {
      if (frame >= fps * .5) prey.z += speed / fps;
      if (at.distanceTo(prey) < RED_FIRE.near * tall) return true;
      flight.advance(1 / fps, tall, at, way, prey);
    }
    return false;
  }
  expect(hits(0)).toBe(true);
  expect(hits(119)).toBe(false);
});

it('commits once per cast and can track again on the next throw', () => {
  const flight = new FireballFlight(), at = new Vector3(), way = new Vector3(1, 0, 0);
  flight.advance(.01, 100, at, way, new Vector3(60, 0, 0));
  const far = new Vector3(180, 0, 90);
  flight.advance(.01, 100, at, way, far);
  expect(way.z).toBe(0);
  flight.launch();
  flight.advance(.01, 100, at, way, far);
  expect(way.z).toBeGreaterThan(0);
});
