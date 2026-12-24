import * as THREE from 'three';
import { expect, it } from 'vitest';
import { shadowSort } from '../src/three/shadowMaterials';

const box = () => new THREE.BoxGeometry(), toon = () => new THREE.MeshToonMaterial();

it('gives each sort of mesh one shadow material, shared by all of that sort', () => {
  const plain = new THREE.Mesh(box(), toon()), other = new THREE.Mesh(box(), toon());
  const skin = new THREE.SkinnedMesh(box(), toon());
  const many = new THREE.InstancedMesh(box(), toon(), 2), tinted = new THREE.InstancedMesh(box(), toon(), 2);
  tinted.setColorAt(0, new THREE.Color());
  const mapped = new THREE.Mesh(box(), new THREE.MeshToonMaterial({ map: new THREE.Texture() }));
  const sorts = [plain, skin, many, tinted, mapped];
  for (const property of ['customDepthMaterial', 'customDistanceMaterial'] as const) {
    expect(new Set(sorts.map(m => m[property])).size).toBe(sorts.length);
    expect(other[property]).toBe(plain[property]);
    expect(plain.clone()[property]).toBe(plain[property]);
  }
  expect(plain.customDepthMaterial).toBeInstanceOf(THREE.MeshDepthMaterial);
  expect(plain.customDistanceMaterial).toBeInstanceOf(THREE.MeshDistanceMaterial);
});

it('keeps a material given to a mesh, as the wind gives the trees', () => {
  const tree = new THREE.Mesh(box(), toon()), own = new THREE.MeshDepthMaterial();
  tree.customDepthMaterial = own;
  expect(tree.customDepthMaterial).toBe(own);
  expect(tree.customDistanceMaterial).not.toBe(own);
  tree.customDepthMaterial = undefined;
  expect(tree.customDepthMaterial).toBeInstanceOf(THREE.MeshDepthMaterial);
  expect(tree.customDepthMaterial).not.toBe(own);
});

it('marks the shadows of figures, and only theirs, for the light shafts to pass by', () => {
  const alive = toon(), skinned = new THREE.SkinnedMesh(box(), alive), sabre = new THREE.Mesh(box(), alive);
  alive.defines = { ...alive.defines, FIGURE: 1 };
  for (const mesh of [skinned, sabre]) expect((mesh.customDepthMaterial as THREE.MeshDepthMaterial).opacity).toBe(0);
  expect((new THREE.Mesh(box(), toon()).customDepthMaterial as THREE.MeshDepthMaterial).opacity).toBe(1);
});

it('leaves to Three what needs a copy of its own', () => {
  const cut = toon();
  cut.clipShadows = true;
  cut.clippingPlanes = [new THREE.Plane()];
  const morphed = box();
  morphed.morphAttributes.position = [morphed.attributes.position];
  for (const mesh of [
    new THREE.Mesh(box(), new THREE.MeshToonMaterial({ map: new THREE.Texture(), alphaTest: 0.5 })),
    new THREE.Mesh(box(), cut), new THREE.Mesh(morphed, toon()), new THREE.Mesh(box(), [toon()]),
  ]) {
    expect(shadowSort(mesh)).toBe(-1);
    expect(mesh.customDepthMaterial).toBeUndefined();
  }
});
