import * as THREE from 'three';

// Three draws every shadow with one depth material (and one more for point lights). A program is made
// for a skinned mesh, or an instanced one, or neither, so as the casters alternate the one material
// has its program looked up again at nearly every draw: some eighty times a frame in a fight round
// the campfire. Here each sort of mesh has a depth material of its own, which keeps its program.
// The picture is the same: Three still sets their side, map and visibility from what casts.
// Whoever is alive has theirs apart too: it writes 0 in the alpha of the sun's map (beside its depth,
// where all else leaves 1), so that the air knows a body's shadow from a tree's (atmosphere.ts).
// A shadow material made elsewhere must not pack its depth into that colour (depthPacking).

const SKINNED = 1, INSTANCED = 2, TINTED = 4, MAPPED = 8, FIGURE = 16;
type Property = 'customDepthMaterial' | 'customDistanceMaterial';

/** What tells the shadow programs of two meshes apart, or -1 for what Three must clone a material for (cut open, see-through, morphed). */
export function shadowSort(mesh: THREE.Mesh): number {
  const { material } = mesh;
  if (Array.isArray(material)) return -1;
  const drawn = material as THREE.MeshToonMaterial;
  if (drawn.alphaTest > 0 || drawn.alphaToCoverage || drawn.alphaMap || drawn.displacementMap ||
      (drawn.clipShadows && drawn.clippingPlanes?.length) || mesh.geometry.morphAttributes.position) return -1;
  let sort = drawn.map ? MAPPED : 0;
  if (drawn.defines?.FIGURE) sort |= FIGURE;
  if ((mesh as THREE.SkinnedMesh).isSkinnedMesh) sort |= SKINNED;
  if ((mesh as THREE.InstancedMesh).isInstancedMesh) {
    sort |= INSTANCED;
    if ((mesh as THREE.InstancedMesh).instanceColor) sort |= TINTED;
  }
  return sort;
}

/** Whatever mesh is given no shadow material of its own (as the wind gives the trees) answers with its sort's. */
function share(property: Property, make: (figure: boolean) => THREE.Material): void {
  const given = new WeakMap<THREE.Mesh, THREE.Material>();
  const shared: THREE.Material[] = [];
  Object.defineProperty(THREE.Mesh.prototype, property, {
    configurable: true,
    // Object3D's constructor sets it undefined on every mesh, which comes here.
    set(this: THREE.Mesh, material: THREE.Material | undefined) {
      if (material) given.set(this, material);
      else given.delete(this);
    },
    get(this: THREE.Mesh) {
      const own = given.get(this);
      if (own) return own;
      const sort = shadowSort(this);
      return sort < 0 ? undefined : shared[sort] ??= make(!!(sort & FIGURE));
    },
  });
}

share('customDepthMaterial', figure => new THREE.MeshDepthMaterial({ opacity: figure ? 0 : 1 }));
share('customDistanceMaterial', () => new THREE.MeshDistanceMaterial());
