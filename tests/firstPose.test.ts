import { expect, it } from 'vitest';
import { Bone, BufferGeometry, Float32BufferAttribute, SkinnedMesh, Skeleton, Uint16BufferAttribute } from 'three';
import { prepareFirstPose } from '../src/three/firstPose';

function soldier() {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute([1, 0, 3, 0, 4, 2, 5, 3, -1], 3));
  geometry.setAttribute('skinIndex', new Uint16BufferAttribute([0, 1, 2, 3, 1, 2, 3, 0, 3, 0, 0, 0], 4));
  geometry.setAttribute('skinWeight', new Float32BufferAttribute([.1, .2, .3, .4, .6, 0, .4, 0, 1, 0, 0, 0], 4));
  const mesh = new SkinnedMesh(geometry);
  const bones = Array.from({ length: 4 }, (_, i) => {
    const bone = new Bone();
    bone.position.set(i, 3 - i, i * 2);
    mesh.add(bone);
    return bone;
  });
  mesh.position.set(250, 3, -120);
  mesh.updateMatrixWorld();
  mesh.bind(new Skeleton(bones));
  return mesh;
}

it('matches native skinning exactly for each first pose and restores Three for later poses', () => {
  for (let step = 0; step < 24; step++) {
    const mesh = soldier();
    prepareFirstPose(mesh);
    mesh.skeleton.bones.forEach((bone, i) => {
      bone.rotation.y = i * step * .05;
      bone.scale.set(.9, 1 + i * .2, -1);
    });
    mesh.updateMatrixWorld();
    mesh.computeBoundingSphere();
    const first = mesh.boundingSphere!.clone();
    expect(mesh.computeBoundingSphere).toBe(SkinnedMesh.prototype.computeBoundingSphere);
    mesh.computeBoundingSphere();
    expect(mesh.boundingSphere).toEqual(first);
  }
});

it('leaves position morph targets to Three', () => {
  const mesh = soldier();
  mesh.geometry.morphAttributes.position = [mesh.geometry.getAttribute('position').clone()];
  prepareFirstPose(mesh);
  expect(mesh.computeBoundingSphere).toBe(SkinnedMesh.prototype.computeBoundingSphere);
});
