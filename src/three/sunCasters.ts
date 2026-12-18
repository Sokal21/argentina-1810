import { Box3, Frustum, Matrix4, OrthographicCamera, Vector3 } from 'three';

/** Extend the four screen edges toward the sun, retaining offscreen casters.
 * The reflected camera mirrors the same screen about ground level. */
export class SunCasters {
  private readonly screen = new Frustum();
  private readonly mirror = new Frustum();
  private readonly projection = new Matrix4();
  private active = false;
  private reflected = false;

  constructor(readonly frustum: Frustum, readonly camera?: OrthographicCamera) {}

  update(camera: OrthographicCamera, toward: Vector3, low: number, pad: number, reflections: boolean) {
    this.active = toward.y > 0.1;
    if (!this.active) return;
    this.reflected = reflections;
    this.projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.screen.setFromProjectionMatrix(this.projection);
    if (reflections) {
      this.mirror.copy(this.screen);
      for (const plane of this.mirror.planes) plane.normal.y *= -1;
      this.extend(this.mirror, toward, low, pad);
    }
    this.extend(this.screen, toward, low, pad);
  }

  private extend(volume: Frustum, toward: Vector3, low: number, pad: number) {
    for (let i = 0; i < 4; i++) {
      const plane = volume.planes[i];
      // A receiver at height >= low reaches a caster at height y after at
      // most (y - low) / toward.y along the sunlight axis. Relax only edges
      // crossed outward, leaving the other half-spaces unchanged.
      const slope = Math.max(0, -plane.normal.dot(toward) / toward.y);
      plane.normal.y += slope;
      plane.constant += pad * plane.normal.length() - slope * low;
    }
    // Ignore camera depth, as the sun already clips along its own axis.
    for (let i = 4; i < 6; i++) volume.planes[i].setComponents(0, 0, 0, 1);
  }

  intersects(box: Box3) {
    return !this.active || this.screen.intersectsBox(box) || (this.reflected && this.mirror.intersectsBox(box));
  }
}
