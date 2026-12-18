import { Object3D, Box3, Matrix4, SkinnedMesh, Vector3, AttachedBindMode } from 'three';

// Install on the final instances only. SkeletonUtils clones share geometry
// but have their own bones and do not inherit custom frustum callbacks.
export function boundActor(body: Object3D): void {
  body.traverse(node => {
    if (node instanceof SkinnedMesh && !node.userData.twin) boundSkin(node);
  });
}

/** Bound the animated pose without skinning every vertex on the CPU. For rigid
 * bind data, each weighted vertex lies in the convex hull of its bone transforms. */
function boundSkin(mesh: SkinnedMesh): void {
  const { geometry, skeleton } = mesh;
  const { position, skinIndex, skinWeight } = geometry.attributes;
  if (!position || !skinIndex || !skinWeight || geometry.morphAttributes.position?.length ||
      mesh.bindMode !== AttachedBindMode || !skeleton) return;

  const local = skeleton.boneInverses.map(inv => new Matrix4().multiplyMatrices(inv, mesh.bindMatrix));
  const radii = local.map(() => -1);
  const p = new Vector3();
  for (let v = 0; v < position.count; v++) {
    let sum = 0;
    for (let k = 0; k < 4; k++) {
      const w = skinWeight.getComponent(v, k);
      if (w === 0) continue;
      const i = skinIndex.getComponent(v, k);
      if (!(w > 0) || !local[i] || !skeleton.bones[i]) return;
      sum += w;
      p.fromBufferAttribute(position, v).applyMatrix4(local[i]);
      radii[i] = Math.max(radii[i], Math.abs(p.x), Math.abs(p.y), Math.abs(p.z));
    }
    if (Math.abs(sum - 1) > 1e-6) return;
  }

  const box = new Box3();
  mesh.intersectsFrustum = frustum => {
    if (mesh.bindMode !== AttachedBindMode || mesh.skeleton !== skeleton) return true;
    box.makeEmpty();
    // Attached skins cancel the inverse bind with matrixWorld. Transform each
    // local cube by the absolute linear part, including nonuniform scale.
    for (let i = 0; i < radii.length; i++) {
      const r = radii[i];
      if (r < 0) continue;
      const m = skeleton.bones[i].matrixWorld.elements;
      const x = r * (Math.abs(m[0]) + Math.abs(m[4]) + Math.abs(m[8]));
      const y = r * (Math.abs(m[1]) + Math.abs(m[5]) + Math.abs(m[9]));
      const z = r * (Math.abs(m[2]) + Math.abs(m[6]) + Math.abs(m[10]));
      box.expandByPoint(p.set(m[12] - x, m[13] - y, m[14] - z));
      box.expandByPoint(p.set(m[12] + x, m[13] + y, m[14] + z));
    }
    // Leave a world-space margin for GPU rounding and normalized weights.
    return box.isEmpty() || frustum.intersectsBox(box.expandByScalar(2));
  };
  mesh.frustumCulled = true;
}
