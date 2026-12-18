import type { SunCasters } from './sunCasters';
import { Dust } from './dust';
import type { Wind } from './wind';
import type { Soil } from './soil';
import * as THREE from 'three';
import { chance } from '../world/chance';
import { plantTrees, type Tree } from '../world/trees';
import type { WorldMap } from '../world/zones';
import { model } from './figure';
import { ground, UPRIGHT } from './space';

// A forest map's trees in 3D: araucarias where the 2D game plants its trees (world/trees.ts), the same
// ones, and walked round as there (the 2D game keeps their trunks). Two of them (Tripo from concepts,
// 25 October 2026): a grown one, its crown a parasol on a bare trunk, and a young cone. Each tree its
// own turn, size and green; the young one, a flat card as Tripo made it, stood twice across itself.
// All of one kind drawn at once (instanced): there are hundreds.

/** The two, and how tall each stands as a share of the 2D drawing's height (81) times its size. */
const KINDS = [
  { url: 'bosque/3d/araucaria_adulta.glb', tall: 1.5, crossed: false },
  { url: 'bosque/3d/araucaria_joven.glb', tall: 1.1, crossed: true },
];
const DRAWN = 81;
/**
 * The map is planted in square cells this wide (2D pixels), each drawn on its own: drawn as one, every
 * tree of the map was drawn every frame, three times over (picture, edges, shadows), at 21 a second.
 */
const CELL = 640;
/** How far each tree's green may wander from the model's, lighter or darker. */
const TINT = { low: 0.78, high: 1.12 };
/**
 * Seen through: where a tree stands between the camera and Inti, a round hole is opened in it about her,
 * as the 2D game thins a crown that hides her: how wide (world units, across the screen), how far in
 * from its edge it fades, in a dither of the world's pixels.
 */
const HOLE = { wide: 130, soft: 0.3 };
/** And in their shade: how wide a shaft of sun is let through onto her, along the sun's way. */
const SHAFT = 70;

/** Where she is on the picture, how deep, and how much of the world the camera spans, for the hole. */
const cut = {
  at: { value: new THREE.Vector3(9, 9, 9) },
  span: { value: new THREE.Vector2(1, 1) },
  /** Where she stands in the world, and the way toward the sun. */
  spot: { value: new THREE.Vector3(9e9, 0, 0) },
  sun: { value: new THREE.Vector3(0, 1, 0) },
  /** How wide the shaft of sun onto her is on this map (none in a clearing). */
  shaft: { value: SHAFT },
};

/** What a tree's shadow is cast with: none of it from within the shaft of sun onto her. */
function shaded(): THREE.Material {
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.onBeforeCompile = shader => {
    shader.uniforms.cutSpot = cut.spot;
    shader.uniforms.cutSun = cut.sun;
    shader.uniforms.cutShaft = cut.shaft;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorld;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 w = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          w = instanceMatrix * w;
        #endif
        vWorld = (modelMatrix * w).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorld;\nuniform vec3 cutSpot;\nuniform vec3 cutSun;\nuniform float cutShaft;')
      .replace('void main() {', `void main() {
        if (length(cross(vWorld - cutSpot, cutSun)) < cutShaft) discard;`);
  };
  return depth;
}

/** A tree's material, with the hole about her opened in it. */
function holed(material: THREE.Material): THREE.Material {
  const own = material.clone();
  own.onBeforeCompile = shader => {
    shader.uniforms.cutAt = cut.at;
    shader.uniforms.cutSpan = cut.span;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vClip;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvClip = gl_Position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vClip;\nuniform vec3 cutAt;\nuniform vec2 cutSpan;')
      .replace('void main() {', `void main() {
        vec3 ndc = vClip.xyz / vClip.w;
        float d = length((ndc.xy - cutAt.xy) * cutSpan) / ${(HOLE.wide / 2).toFixed(1)};
        if (ndc.z < cutAt.z && d < 1.0) {
          // Fully open in the middle; toward the edge, every other pixel and then fewer.
          vec2 px = floor(gl_FragCoord.xy);
          float bayer = mod(px.x + 2.0 * mod(px.y, 2.0), 4.0) / 4.0 + 0.125;
          if (d < 1.0 - ${HOLE.soft.toFixed(2)} || (1.0 - d) / ${HOLE.soft.toFixed(2)} > bayer) discard;
        }`);
  };
  return own;
}

export class Forest3D {
  readonly group = new THREE.Group();
  private readonly colour = new THREE.Frustum();
  private readonly clip = new THREE.Matrix4();
  private colourFrame = -1;
  /** How tall the tallest tree stands, in world units (0 on a bare map): the sun's shadows are reckoned up to there. */
  tallest = 0;

  /** Opens the hole about a spot (her middle) as this camera sees it. */
  static seeThrough(at: THREE.Vector3, camera: THREE.OrthographicCamera, sunward: THREE.Vector3): void {
    cut.spot.value.copy(at);
    cut.sun.value.copy(sunward).normalize();
    camera.updateMatrixWorld();
    cut.at.value.copy(at).project(camera);
    cut.span.value.set((camera.right - camera.left) / 2, (camera.top - camera.bottom) / 2);
  }

  constructor(map: WorldMap, soil: Soil, private readonly wind: Wind, private readonly casters?: SunCasters) {
    // In a clearing she is out in the open, and by its edge the shaft showed as a round of sun in
    // the trees' shade about her wherever she went (the user, 28/10/2026).
    cut.shaft.value = map.round ? 0 : SHAFT;
    if (map.bare) return;
    const trees = plantTrees(map, KINDS.length);
    for (const tree of trees) soil.root(tree.x, tree.y, tree.size);
    this.tallest = Math.max(0, ...trees.map(t => DRAWN * t.size * KINDS[t.kind].tall * UPRIGHT));
    KINDS.forEach((kind, k) => {
      const mine = trees.filter(t => t.kind === k);
      if (mine.length) void this.plant(kind, mine, !!map.round?.letters);
    });
  }

  // Each crossed card and each mesh of a trunk must rotate about the same cut.
  private readonly edgeTrees = new Map<Tree, { mesh: THREE.InstancedMesh; index: number; rest: THREE.Matrix4 }[]>();
  private dust?: Dust;
  private readonly stumps = new THREE.Group();
  private readonly wood = new THREE.MeshStandardMaterial({ color: 0xc08b50 });
  private readonly bark = new THREE.MeshStandardMaterial({ color: 0x543626 });
  private readonly stump = new THREE.CylinderGeometry(5, 7, 10, 8);
  private readonly chip = new THREE.BoxGeometry(3, 1.4, 2);
  private falling: { tree: Tree; delay: number; axis: THREE.Vector3; pivot: THREE.Vector3; chips: THREE.Mesh[] }[] = [];

  /** A detached mesh for compilation only. Wood and bark use the same shader. */
  warmCut(sample: THREE.Group): void {
    sample.add(new THREE.Mesh(this.chip, this.wood));
  }

  cut(exit: { x: number; y: number }): void {
    this.resetCut();
    if (!this.dust) {
      this.dust = new Dust();
      this.group.add(this.stumps, this.dust.group);
    }
    for (const tree of this.edgeTrees.keys()) {
      const dx = tree.x - exit.x;
      if (Math.abs(dx) > 128 || Math.abs(tree.y - exit.y) > 10) continue;
      const pivot = ground(tree.x, tree.y, 9);
      const base = new THREE.Mesh(this.stump, [this.bark, this.wood, this.bark]);
      base.position.copy(pivot).y -= 4;
      base.castShadow = true;
      this.stumps.add(base);
      const chips = Array.from({ length: 9 }, () => {
        const piece = new THREE.Mesh(this.chip, this.wood);
        piece.visible = false;
        this.stumps.add(piece);
        return piece;
      });
      const axis = new THREE.Vector3(-0.22 - chance(tree.x, tree.y, 42) * 0.55, 0, -Math.sign(dx)).normalize();
      this.falling.push({ tree, axis, pivot, chips, delay: Math.abs(dx) / 340 + chance(tree.x, tree.y, 21) * 0.12 });
    }
  }

  fall(time: number, dt: number): boolean {
    let impact = false;
    for (const { tree, delay, axis, pivot, chips } of this.falling) {
      const t = time - delay;
      if (t < 0) continue;
      const duration = 0.92 * Math.sqrt(tree.size / 1.3);
      const u = Math.min(1, t / duration);
      if (t >= duration && t - dt < duration) {
        const reach = DRAWN * tree.size * 0.8;
        this.dust?.cloud(ground(tree.x - axis.z * reach, tree.y + axis.x * reach * 0.5));
        impact = true;
      }
      // A slight lean, accelerating under gravity, then a damped bounce on the branches.
      const after = Math.max(0, t - duration);
      const angle = 1.42 * (0.09 * u + 0.91 * u ** 2.6) - 0.14 * Math.abs(Math.sin(after * 14)) * Math.exp(-after * 6);
      const turn = new THREE.Matrix4().makeTranslation(pivot.x, pivot.y, pivot.z)
        .multiply(new THREE.Matrix4().makeRotationAxis(axis, angle))
        .multiply(new THREE.Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z));
      for (const { mesh, index, rest } of this.edgeTrees.get(tree)!) {
        mesh.setMatrixAt(index, new THREE.Matrix4().multiplyMatrices(turn, rest));
        mesh.instanceMatrix.needsUpdate = true;
      }
      chips.forEach((piece, i) => {
        const a = i * 2.4, v = 42 + i * 6;
        const h = v * t - 190 * t * t;
        piece.visible = h > -8;
        piece.position.copy(pivot).add(new THREE.Vector3(Math.sin(a) * v * t, h, Math.cos(a) * v * t));
        piece.rotation.set(t * 8, a, a + t * 14);
      });
    }
    return impact;
  }

  update(dt: number): void {
    this.dust?.update(dt);
  }

  resetCut(): void {
    for (const { tree } of this.falling) for (const { mesh, index, rest } of this.edgeTrees.get(tree)!) {
      mesh.setMatrixAt(index, rest);
      mesh.instanceMatrix.needsUpdate = true;
    }
    this.stumps.clear();
    this.falling = [];
  }

  private async plant(kind: (typeof KINDS)[number], trees: ReturnType<typeof plantTrees>, cuttable: boolean): Promise<void> {
    // One unit tall as loaded (prepare_model.py): its meshes, each with where it stands in the model.
    const shape = await model(kind.url, 1 / UPRIGHT);
    shape.updateMatrixWorld(true);
    const parts: { geometry: THREE.BufferGeometry; material: THREE.Material; at: THREE.Matrix4 }[] = [];
    shape.traverse(o => { if (o instanceof THREE.Mesh) parts.push({ geometry: o.geometry, material: holed(o.material as THREE.Material), at: o.matrixWorld.clone() }); });
    const copies = kind.crossed ? 2 : 1;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), c = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);
    // Dense forest around Inti's clearings: smaller batches keep offscreen
    // trees out of both the colour and the sun's shadow pass.
    const span = cuttable ? 256 : CELL;
    const cells = new Map<string, typeof trees>();
    for (const tree of trees) {
      const key = `${Math.floor(tree.x / span)},${Math.floor(tree.y / span)}`;
      cells.set(key, [...(cells.get(key) ?? []), tree]);
    }
    const shadow = shaded();
    this.wind.sway(shadow);
    for (const part of parts) this.wind.sway(part.material);
    for (const part of parts) for (const cell of cells.values()) {
      const mesh = new THREE.InstancedMesh(part.geometry, part.material, cell.length * copies);
      cell.forEach((tree, i) => {
        const tall = DRAWN * tree.size * kind.tall * UPRIGHT;
        const tint = TINT.low + chance(tree.x, tree.y, 9) * (TINT.high - TINT.low);
        for (let n = 0; n < copies; n++) {
          q.setFromAxisAngle(up, chance(tree.x, tree.y, 7) * Math.PI * 2 + n * Math.PI / 2);
          s.setScalar(tall);
          m.compose(ground(tree.x, tree.y), q, s).multiply(part.at);
          mesh.setMatrixAt(i * copies + n, m);
          if (cuttable && kind.crossed && tree.size >= 1) {
            const parts = this.edgeTrees.get(tree) ?? [];
            parts.push({ mesh, index: i * copies + n, rest: m.clone() });
            this.edgeTrees.set(tree, parts);
          }
          mesh.setColorAt(i * copies + n, c.setRGB(tint, tint * (0.95 + chance(tree.x, tree.y, 11) * 0.1), tint));
        }
      });
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.customDepthMaterial = shadow;
      mesh.computeBoundingSphere();
      // Instance matrices already place these trees in world coordinates. Keep the
      // sphere test and reject batches entirely outside a frustum plane even
      // after wind and contact. Falling trees retain the original test.
      mesh.computeBoundingBox();
      const identity = new THREE.Matrix4();
      // wind.ts bounds for unit wind and brush: gust <= 1.16 * 170 * .055.
      // The brush term d * (1 - smoothstep(10, 42, d)) is <= 26 up to
      // d=26, then <= 42/2. Combined displacement < 28 world units.
      const margin = new THREE.Vector3(29, 1, 29);
      const bounds = mesh.boundingBox!.clone().expandByVector(margin);
      // A diagonal frustum plane can cross empty space between trees in a cell.
      // The original instance order and matrices stay in place, including for tree falls.
      const treesInCell: THREE.Box3[] = [];
      if (mesh.count > 1) for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, m);
        treesInCell.push(part.geometry.boundingBox!.clone().applyMatrix4(m).expandByVector(margin));
      }
      const version = mesh.instanceMatrix.version;
      const { windPower, brush } = this.wind.uniforms;
      if (import.meta.env.MODE !== 'desktop-profile') {
        const moved = () => mesh.instanceMatrix.version !== version || !mesh.matrixWorld.equals(identity) ||
          Math.abs(windPower.value) > 1 || Math.abs(brush.value) > 1;
        mesh.intersectsFrustum = frustum => frustum.intersectsObject(mesh) && (
          moved() || (frustum.intersectsBox(bounds) &&
            (frustum !== this.casters?.frustum || this.casters.intersects(bounds)) &&
            (!treesInCell.length || treesInCell.some(box => frustum.intersectsBox(box) &&
              (frustum !== this.casters?.frustum || this.casters.intersects(box)))))
        );
        if (treesInCell.length) {
          const full = mesh.count;
          // Only trim a contiguous suffix. Keep instance order, colours and
          // the stable indices used when a tree falls. Restore after each pass.
          const trim = (frustum: THREE.Frustum, sun?: SunCasters) => {
            if (moved()) return;
            while (mesh.count > 1) {
              const box = treesInCell[mesh.count - 1];
              if (frustum.intersectsBox(box) && (!sun || sun.intersects(box))) break;
              mesh.count--;
            }
          };
          mesh.onBeforeRender = (renderer, _scene, camera) => {
            // Three increments frame once per render, including reflections.
            if (this.colourFrame !== renderer.info.render.frame) {
              this.colourFrame = renderer.info.render.frame;
              this.clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
              this.colour.setFromProjectionMatrix(this.clip);
            }
            trim(this.colour);
          };
          mesh.onBeforeShadow = (_renderer, _object, _camera, shadowCamera) => {
            if (this.casters && shadowCamera === this.casters.camera) trim(this.casters.frustum, this.casters);
          };
          mesh.onAfterRender = mesh.onAfterShadow = () => { mesh.count = full; };
        }
      } else {
        const fullCount = mesh.count;
        let end = fullCount;
        mesh.intersectsFrustum = frustum => {
          end = fullCount;
          if (!frustum.intersectsObject(mesh)) return false;
          if (mesh.instanceMatrix.version !== version || !mesh.matrixWorld.equals(identity) ||
              Math.abs(windPower.value) > 1 || Math.abs(brush.value) > 1) return true;
          if (!frustum.intersectsBox(bounds)) return false;
          // Find the last potentially visible tree instead of the first. Three's
          // WebGLShadowMap tests and immediately draws each mesh for each light face.
          if (treesInCell.length) while (end && !frustum.intersectsBox(treesInCell[end - 1])) end--;
          return end > 0;
        };
        if (treesInCell.length) {
          // Limit only that shadow draw. The colour pass builds its render list
          // before shadows, so its earlier visibility result cannot be reused here.
          mesh.onBeforeShadow = () => { mesh.count = end; };
          mesh.onAfterShadow = () => { mesh.count = fullCount; };
        }
      }
      this.group.add(mesh);
    }
  }
}
