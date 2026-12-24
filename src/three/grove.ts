import * as THREE from 'three';
import type { Wind } from './wind';

// The plants of the whole map, each drawn only while it can be seen. In patches, as fences are, a
// corner of a patch in view had all of it drawn, and again for its shadow: with plants of hundreds
// of triangles that was two million a frame. Here every kind is one mesh whose copies are sorted as
// the camera moves: first those in view, then those out of it whose shadows fall into it; the
// colours are drawn of the first alone. So it is also one draw a kind, whatever is in view.

/** How far the camera goes, in world units, before the plants are sorted again. */
const SLACK = 24;
/** How far below a plant's foot the ground its shadow falls on may lie, and how far wind and touch move it. */
const DROP = 40, SWAY = 30;

interface Stand { mesh: THREE.InstancedMesh; places: Float32Array; tints: Float32Array; wide: number; tall: number; all: number; seen: number }

export class Grove {
  private readonly stands: Stand[] = [];
  private readonly last = new THREE.Vector4(Infinity, 0, 0, 0);
  private readonly now = new THREE.Vector4();
  private readonly sun = new THREE.Vector3();
  private readonly lit = new THREE.Vector3();

  /** Whether the light shapes are drawn instead of the whole ones. */
  light = false;

  constructor(private readonly wind: Wind) {}

  /** Takes in every plant of a kind, as one mesh already filled with them. Until the first sorting all are drawn. */
  add(mesh: THREE.InstancedMesh): void {
    // The nearest the camera first: what they hide of those behind is never painted. (It never turns.)
    const from = mesh.instanceMatrix.array.slice(), dyes = mesh.instanceColor!.array.slice();
    Array.from({ length: mesh.count }, (_, i) => i).sort((a, b) => from[b * 16 + 14] - from[a * 16 + 14]).forEach((was, i) => {
      mesh.instanceMatrix.array.set(from.subarray(was * 16, was * 16 + 16), i * 16);
      mesh.instanceColor!.array.set(dyes.subarray(was * 3, was * 3 + 3), i * 3);
    });
    // Its two shapes (plantShapes.ts): the light one makes every shadow, and on a slow phone the picture too.
    const { geometry } = mesh, corners = geometry.index?.count ?? Infinity, whole: number = geometry.userData.whole ?? corners;
    const light = () => { if (whole < corners) geometry.setDrawRange(whole, corners - whole); };
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox!;
    const stand: Stand = {
      mesh, places: mesh.instanceMatrix.array.slice() as Float32Array, tints: mesh.instanceColor!.array.slice() as Float32Array,
      wide: Math.hypot(Math.max(-min.x, max.x), Math.max(-min.z, max.z)), tall: max.y, all: mesh.count, seen: mesh.count,
    };
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage);
    mesh.matrixAutoUpdate = false;
    mesh.intersectsFrustum = () => stand.all > 0;
    mesh.onBeforeRender = () => {
      mesh.count = stand.seen;
      if (this.light) light();
    };
    mesh.onBeforeShadow = () => { mesh.count = stand.all; light(); };
    mesh.onAfterRender = mesh.onAfterShadow = () => { mesh.count = stand.all; geometry.setDrawRange(0, whole); };
    geometry.setDrawRange(0, whole);
    this.stands.push(stand);
  }

  /** Sorts them for what this camera sees, if it has moved enough since the last time. */
  sort(camera: THREE.OrthographicCamera): void {
    camera.updateMatrixWorld();
    const view = camera.matrixWorldInverse.elements, { sunFlat, sunRise } = this.wind.uniforms;
    const half = (camera.right - camera.left) / 2 / camera.zoom, high = (camera.top - camera.bottom) / 2 / camera.zoom;
    this.now.set(view[12], view[13], half, high);
    this.lit.set(sunFlat.value.x, sunRise.value, sunFlat.value.y);
    if (Math.abs(this.now.x - this.last.x) < SLACK && Math.abs(this.now.y - this.last.y) < SLACK
      && this.now.z === this.last.z && this.now.w === this.last.w && this.lit.equals(this.sun)) return;
    this.last.copy(this.now);
    this.sun.copy(this.lit);
    // Across and up the screen: a unit of height, and a unit of the way a shadow falls.
    const upX = view[4], upY = view[5], fall = 1 / Math.max(0.12, this.lit.y);
    const wayX = -(view[0] * this.lit.x + view[8] * this.lit.z), wayY = -(view[1] * this.lit.x + view[9] * this.lit.z);
    for (const stand of this.stands) {
      const { mesh, places, tints } = stand, into = mesh.instanceMatrix.array, colours = mesh.instanceColor!.array;
      const many = places.length / 16, shading: number[] = [];
      let n = 0;
      const put = (i: number) => {
        for (let k = 0; k < 16; k++) into[n * 16 + k] = places[i * 16 + k];
        for (let k = 0; k < 3; k++) colours[n * 3 + k] = tints[i * 3 + k];
        n++;
      };
      for (let i = 0; i < many; i++) {
        const o = i * 16, x = places[o + 12], y = places[o + 13], z = places[o + 14];
        const size = Math.hypot(places[o], places[o + 1], places[o + 2]);
        const tall = stand.tall * size, r = stand.wide * size + SWAY + SLACK;
        const sx = view[0] * x + view[4] * y + view[8] * z + view[12], sy = view[1] * x + view[5] * y + view[9] * z + view[13];
        // As far up from its foot as it stands, and as far down: the water shows it upside down.
        if (Math.abs(sx) < half + r + Math.abs(upX) * tall && Math.abs(sy) < high + r + Math.abs(upY) * tall) { put(i); continue; }
        // Else whatever lies between it and where its shadow ends.
        const long = (tall + DROP) * fall, tx = sx + wayX * long, ty = sy + wayY * long - upY * DROP;
        if (Math.min(sx, tx) < half + r && Math.max(sx, tx) > -half - r
          && Math.min(sy, ty) < high + r && Math.max(sy + upY * tall, ty) > -high - r) shading.push(i);
      }
      stand.seen = n;
      for (const i of shading) put(i);
      stand.all = mesh.count = n;
      for (const [attribute, each] of [[mesh.instanceMatrix, 16], [mesh.instanceColor!, 3]] as const) {
        attribute.clearUpdateRanges();
        attribute.addUpdateRange(0, n * each);
        attribute.needsUpdate = n > 0;
      }
    }
  }
}
