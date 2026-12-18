import { expect, it } from 'vitest';
import { Bone, BufferGeometry, Float32BufferAttribute, Frustum, Matrix4, Skeleton, SkinnedMesh, Vector3 } from 'three';
import { boundActor } from '../src/three/skinBounds';
import { seenThrough } from '../src/three/xray';

function actor(weight = 0.75) {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute([1, 2, 3], 3));
  geometry.setAttribute('skinIndex', new Float32BufferAttribute([0, 1, 0, 0], 4));
  geometry.setAttribute('skinWeight', new Float32BufferAttribute([0.25, weight, 0, 0], 4));
  const mesh = new SkinnedMesh(geometry);
  mesh.frustumCulled = false;
  const a = new Bone(), b = new Bone();
  mesh.add(a, b);
  b.position.x = 2;
  mesh.position.x = 100;
  mesh.updateMatrixWorld();
  mesh.bind(new Skeleton([a, b]));
  boundActor(mesh);
  return { mesh, b };
}

it('keeps a blended vertex visible as its pose leaves the bind bounds', () => {
  const { mesh, b } = actor();
  const view = new Frustum().setFromProjectionMatrix(new Matrix4());
  expect(mesh.frustumCulled).toBe(true);
  expect(mesh.intersectsFrustum(view)).toBe(false);
  b.scale.set(-2, 3, 1);
  for (let i = 0; i < 50; i++) {
    b.rotation.z = i * 0.2;
    b.position.x = -140 + i;
    mesh.updateMatrixWorld();
    const p = mesh.getVertexPosition(0, new Vector3()).applyMatrix4(mesh.matrixWorld);
    view.setFromProjectionMatrix(new Matrix4().makeTranslation(p.negate()));
    expect(mesh.intersectsFrustum(view)).toBe(true);
  }
});

it('keeps the fallback for unnormalized weights and silhouette copies', () => {
  expect(actor(0.1).mesh.frustumCulled).toBe(false);
  const { mesh } = actor();
  seenThrough(mesh);
  expect(mesh.children.find(o => o.userData.twin)?.frustumCulled).toBe(false);
});

it('keeps independent poses and checks the bind transform on shared geometry', () => {
  const { mesh } = actor();
  const view = new Frustum().setFromProjectionMatrix(new Matrix4());
  const copy = new SkinnedMesh(mesh.geometry);
  const a = new Bone(), b = new Bone();
  copy.add(a, b);
  copy.bind(new Skeleton([a, b], mesh.skeleton.boneInverses), mesh.bindMatrix);
  boundActor(copy);
  copy.updateMatrixWorld();
  expect(copy.intersectsFrustum(view)).toBe(true);
  expect(mesh.intersectsFrustum(view)).toBe(false);
  // Same vertex data, different inverse binds. The larger offsets must
  // widen the envelope enough to keep a vertex at the origin visible.
  const other = new SkinnedMesh(mesh.geometry);
  const left = new Bone(), right = new Bone();
  left.position.x = right.position.x = 50;
  other.add(left, right);
  const inverse = new Matrix4().makeTranslation(-51, -2, -3);
  other.bind(new Skeleton([left, right], [inverse, inverse]), new Matrix4());
  boundActor(other);
  other.updateMatrixWorld();
  expect(other.getVertexPosition(0, new Vector3()).length()).toBeCloseTo(0);
  expect(other.intersectsFrustum(view)).toBe(true);
});

it('shares first-pose sorting work without sharing mutable bounds with the silhouette', () => {
  const { mesh, b } = actor();
  seenThrough(mesh);
  const twin = mesh.children.find(o => o.userData.twin) as SkinnedMesh;
  mesh.updateMatrixWorld();
  mesh.computeBoundingSphere();
  const first = mesh.boundingSphere!.clone();
  expect(twin.boundingSphere).toEqual(first);
  expect(twin.boundingSphere).not.toBe(mesh.boundingSphere);
  twin.computeBoundingSphere();
  expect(twin.boundingSphere).toEqual(first);
  b.position.x += 30;
  mesh.updateMatrixWorld();
  mesh.computeBoundingSphere();
  expect(mesh.boundingSphere).not.toEqual(first);
  expect(twin.boundingSphere).toEqual(first);
});

it('keeps independent bounds when a silhouette has a separate transform', () => {
  const { mesh } = actor();
  seenThrough(mesh);
  const twin = mesh.children.find(o => o.userData.twin) as SkinnedMesh;
  twin.position.x += 10;
  mesh.updateMatrixWorld();
  mesh.computeBoundingSphere();
  expect(twin.boundingSphere).toBeNull();
});
