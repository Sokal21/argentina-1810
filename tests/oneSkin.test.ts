import * as THREE from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { expect, it } from 'vitest';
import { flashes } from '../src/three/figure';
import { oneSkin, Rig } from '../src/three/oneSkin';
import { flat } from '../src/three/paint';

/** A body on two bones, a sabre of two materials in his hand and a musket on his back. */
function soldier(): THREE.Group {
  const model = new THREE.Group(), hip = new THREE.Bone(), hand = new THREE.Bone();
  hand.name = 'R_Hand'; hand.position.set(0.3, 0.5, 0); hip.add(hand);
  const shape = new THREE.BoxGeometry(0.2, 1, 0.2), n = shape.getAttribute('position').count;
  shape.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Array(n * 4).fill(0), 4));
  shape.setAttribute('skinWeight', new THREE.Float32BufferAttribute(Array.from({ length: n * 4 }, (_, i) => i % 4 ? 0 : 1), 4));
  const cloth = flat('#ffffff'); cloth.map = new THREE.Texture(); cloth.defines = { FIGURE: 1 };
  const skin = new THREE.SkinnedMesh(shape, cloth);
  model.add(hip, skin); model.updateMatrixWorld(true);
  skin.bind(new THREE.Skeleton([hip, hand]), new THREE.Matrix4());
  const thing = (name: string, on: THREE.Bone, looks: [string, number][]) => {
    const socket = new THREE.Group(); socket.name = name; socket.position.set(0.05, 0.02, 0); socket.rotation.z = 0.4; on.add(socket);
    for (const [colour, surface] of looks) {
      const material = flat(colour); material.side = THREE.DoubleSide; material.defines = { FIGURE: surface };
      socket.add(new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.02, 0.02), material));
    }
  };
  thing('sable', hand, [['#ff0000', 2], ['#00ff00', 5]]);
  thing('mosquete', hip, [['#0000ff', 4]]);
  model.scale.setScalar(80);
  return model;
}
const meshes = (body: THREE.Object3D) => { const all: THREE.Mesh[] = []; body.traverse(o => { if (o instanceof THREE.Mesh) all.push(o); }); return all; };
/** Where a corner is drawn, as the graphics card reckons it. */
function drawn(skin: THREE.SkinnedMesh, v: number): THREE.Vector3 {
  const g = skin.geometry, at = new THREE.Vector3().fromBufferAttribute(g.getAttribute('position'), v);
  const p = new THREE.Vector4(at.x, at.y, at.z, 1).applyMatrix4(skin.bindMatrix), sum = new THREE.Vector4(0, 0, 0, 0);
  for (let k = 0; k < 4; k++) {
    const bone = new THREE.Matrix4().fromArray(skin.skeleton.boneMatrices!, g.getAttribute('skinIndex').getComponent(v, k) * 16);
    sum.addScaledVector(p.clone().applyMatrix4(bone), g.getAttribute('skinWeight').getComponent(v, k));
  }
  sum.applyMatrix4(skin.bindMatrixInverse);
  return new THREE.Vector3(sum.x, sum.y, sum.z).applyMatrix4(skin.matrixWorld);
}

it('draws a soldier and what he carries as one skin, each thing where its socket has it', () => {
  const apart = soldier(), whole = oneSkin(soldier());
  expect(meshes(whole)).toHaveLength(1);
  // Copied and posed as in the game.
  const pose = (body: THREE.Object3D) => { body.position.set(12000, 5, 3000); body.getObjectByName('R_Hand')!.rotation.x = 0.7; body.updateMatrixWorld(true); };
  const copy = clone(whole); pose(copy); pose(apart);
  const skin = meshes(copy)[0] as THREE.SkinnedMesh; skin.skeleton.update();
  expect(skin.skeleton).toBeInstanceOf(Rig);
  expect(skin.skeleton.bones[2]).toBe(copy.getObjectByName('sable'));
  let v = 24;
  for (const thing of meshes(apart).filter(m => !(m instanceof THREE.SkinnedMesh))) {
    const g = thing.geometry, colour = (thing.material as THREE.MeshToonMaterial).color, n = g.getAttribute('position').count;
    // Its front, then its back.
    for (const side of [1, -1]) for (let i = 0; i < n; i++, v++) {
      const want = new THREE.Vector3().fromBufferAttribute(g.getAttribute('position'), i).applyMatrix4(thing.matrixWorld);
      expect(drawn(skin, v).distanceTo(want)).toBeLessThan(1e-2);
      expect(skin.geometry.getAttribute('color').getX(v)).toBeCloseTo(colour.r);
      expect(skin.geometry.getAttribute('piece').getX(v)).toBe(8 + Number((thing.material as THREE.MeshToonMaterial).defines!.FIGURE));
      expect(skin.geometry.getAttribute('normal').getX(v)).toBeCloseTo(side * g.getAttribute('normal').getX(i));
    }
  }
  expect(v).toBe(skin.geometry.getAttribute('position').count);
});

it('hides what hangs from a hidden socket, in that soldier alone, and lets it be thrown to the field', () => {
  const shape = oneSkin(soldier()), field = new THREE.Group(), one = clone(shape), two = clone(shape);
  field.add(one, two);
  const [a, b] = [one, two].map(body => meshes(body)[0] as THREE.SkinnedMesh);
  one.getObjectByName('sable')!.visible = false;
  field.updateMatrixWorld(true); a.skeleton.update(); b.skeleton.update();
  expect(drawn(a, 24).distanceTo(drawn(a, 25))).toBe(0);
  expect(drawn(b, 24).distanceTo(drawn(b, 25))).toBeGreaterThan(0.1);
  const sabre = two.getObjectByName('sable')!;
  field.attach(sabre); sabre.position.set(500, 0, 0); field.updateMatrixWorld(true); b.skeleton.update();
  expect(drawn(b, 24).x).toBeGreaterThan(400);
});

it('keeps each corner its surface when the body is given materials of its own', () => {
  const body = clone(oneSkin(soldier())), was = meshes(body)[0].material as THREE.MeshToonMaterial;
  flashes(body)(0.5);
  const own = meshes(body)[0].material as THREE.MeshToonMaterial;
  expect(own).not.toBe(was);
  expect(own.customProgramCacheKey()).toBe('pieced');
  expect(own.defines!.FIGURE).toBe(was.defines!.FIGURE);
});

it('leaves alone a model that is only a body', () => {
  const body = soldier();
  for (const name of ['sable', 'mosquete']) body.getObjectByName(name)!.removeFromParent();
  const geometry = meshes(body)[0].geometry;
  expect(meshes(oneSkin(body))[0].geometry).toBe(geometry);
});
