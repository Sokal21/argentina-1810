import { Matrix4, Object3D, SkinnedMesh, Sphere, Vector3, Vector4 } from 'three';

// Three computes the first sorting sphere by skinning every vertex on the CPU.
// Match SkinnedMesh.applyBoneTransform's operation order, but form the matrix
// for each bone just once per mesh. Keep double precision (not boneMatrices).
export function prepareFirstPose(body: Object3D): void {
  body.traverse(mesh => {
    if (!(mesh instanceof SkinnedMesh) || mesh.boundingSphere ||
        mesh.geometry.morphAttributes.position?.length ||
        mesh.computeBoundingSphere !== SkinnedMesh.prototype.computeBoundingSphere) return;
    const original = mesh.computeBoundingSphere;
    mesh.computeBoundingSphere = function () {
      this.computeBoundingSphere = original;
      const { position, skinWeight, skinIndex } = this.geometry.attributes;
      const { bones, boneInverses } = this.skeleton;
      const palette = bones.map((bone, i) => new Matrix4().multiplyMatrices(bone.matrixWorld, boneInverses[i]));
      const point = new Vector3(), base = new Vector4(), part = new Vector4();
      const sphere = this.boundingSphere = new Sphere();
      for (let v = 0; v < position.count; v++) {
        point.fromBufferAttribute(position, v);
        base.set(point.x, point.y, point.z, 1).applyMatrix4(this.bindMatrix);
        point.set(0, 0, 0);
        for (let k = 0; k < 4; k++) {
          const weight = skinWeight.getComponent(v, k);
          if (weight === 0) continue;
          part.copy(base).applyMatrix4(palette[skinIndex.getComponent(v, k)]);
          point.x += part.x * weight;
          point.y += part.y * weight;
          point.z += part.z * weight;
        }
        sphere.expandByPoint(point.applyMatrix4(this.bindMatrixInverse));
      }
    };
  });
}
