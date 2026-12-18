import { expect, it } from 'vitest';
import { Box3, Frustum, OrthographicCamera, Vector3 } from 'three';
import { SunCasters } from '../src/three/sunCasters';

function box(at: Vector3) {
  return new Box3().setFromCenterAndSize(at, new Vector3(1, 1, 1));
}

it('keeps rays from screen edges and their water reflections across zoom and sun directions', () => {
  const camera = new OrthographicCamera(-320, 320, 180, -180, 1, 5000);
  camera.rotation.x = -Math.PI / 6;
  camera.position.set(400, 500, 1000);
  camera.updateMatrixWorld();
  const casters = new SunCasters(new Frustum());
  for (const zoom of [0.864, 1, 1.35]) {
    camera.zoom = zoom;
    camera.updateProjectionMatrix();
    for (let i = 0; i < 12; i++) {
      const sun = new Vector3(Math.sin(i), 0.3, Math.cos(i)).normalize();
      casters.update(camera, sun, -80, 0, true);
      for (const x of [-1, 1]) for (const y of [-1, 1]) {
        const origin = new Vector3(x, y, -1).unproject(camera);
        const ray = camera.getWorldDirection(new Vector3());
        for (const sign of [-1, 1]) for (const height of [-80, 0, 125]) {
          const receiver = origin.clone().addScaledVector(ray, (sign * height - origin.y) / ray.y);
          receiver.y *= sign;
          const caster = receiver.addScaledVector(sun, (300 - height) / sun.y);
          expect(casters.intersects(box(caster))).toBe(true);
        }
      }
    }
  }
});

it('rejects a tree on the wrong side of the screen and falls back for a low sun', () => {
  const camera = new OrthographicCamera(-10, 10, 10, -10);
  const casters = new SunCasters(new Frustum());
  const tree = box(new Vector3(-50, 0, 0));
  expect(casters.intersects(tree)).toBe(true);
  casters.update(camera, new Vector3(1, 1, 0).normalize(), -80, 2, false);
  expect(casters.intersects(tree)).toBe(false);
  casters.update(camera, new Vector3(1, 0, 0), -80, 2, false);
  expect(casters.intersects(tree)).toBe(true);
});
