import * as THREE from 'three';
import { flat } from './paint';

// A soldier drawn in one call. His model is a skinned body and, hung from its bones, what he carries,
// each a mesh for every material: a fusilier was ten meshes, drawn again for the red shape seen through
// what hides him and again for his shadow, and in a fight they were most of what the processor had to
// send. Here what he carries is joined to his skin, and the node each thing hangs from (its socket)
// becomes one more bone, which moves all of it. The sockets stay where they were, under their names:
// one hidden (`visible`), moved or let fall from his hands takes its part of the skin with it.

/** What a corner belongs to, in one number: its surface (figure.ts's FIGURE), and this more if it is a thing carried, which the body's picture is not laid on. */
const CARRIED = 8;

/** A skeleton whose bones past the body's own are sockets: what hangs from a hidden one is shrunk to nothing. */
export class Rig extends THREE.Skeleton {
  constructor(bones: THREE.Bone[], inverses: THREE.Matrix4[], readonly own: number) {
    super(bones, inverses);
  }

  override update(): void {
    super.update();
    for (let i = this.own; i < this.bones.length; i++) if (!this.bones[i].visible) this.boneMatrices!.fill(0, i * 16, i * 16 + 16);
  }

  // SkeletonUtils copies a skeleton this way, then gives the copy its own bones.
  override clone(): this {
    return new Rig(this.bones, this.boneInverses, this.own) as this;
  }
}

/** Makes a material read each corner's own surface and leave the body's picture off what is carried. */
export function pieced(material: THREE.MeshToonMaterial): void {
  material.userData.pieced = true;
  material.defines = { ...material.defines, FIGURE: `(int(vPiece + 0.5) % ${CARRIED})` };
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', 'attribute float piece;\nvarying float vPiece;\n#include <common>')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPiece = piece;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', 'varying float vPiece;\n#include <common>')
      .replace('#include <map_fragment>', `#ifdef USE_MAP\nif (vPiece < ${CARRIED}.0 - 0.5) diffuseColor *= texture2D(map, vMapUv);\n#endif`);
  };
  material.customProgramCacheKey = () => 'pieced';
}

/**
 * Joins what a model carries to its skin. The model is changed and given back; one that is not a
 * single skin with plainly coloured things hung from it is left as it is.
 */
export function oneSkin(model: THREE.Group): THREE.Group {
  const skins: THREE.SkinnedMesh[] = [], things: THREE.Mesh[] = [];
  model.traverse(node => {
    if (node instanceof THREE.SkinnedMesh) skins.push(node);
    else if (node instanceof THREE.Mesh) things.push(node);
  });
  const [skin] = skins, dress = skin?.material as THREE.MeshToonMaterial;
  const plain = (mesh: THREE.Mesh) => {
    const m = mesh.material as THREE.MeshToonMaterial;
    return !Array.isArray(m) && m.isMeshToonMaterial && !m.map && !m.lightMap && !m.transparent && !mesh.children.length
      && !!mesh.parent && mesh.parent !== model && !(mesh.parent as THREE.Bone).isBone;
  };
  if (skins.length !== 1 || !things.length || !dress.map || dress.vertexColors || dress.side !== THREE.FrontSide || !things.every(plain)) return model;

  const { skeleton, geometry } = skin;
  const own = skeleton.bones.length;
  const sockets = [...new Set(things.map(thing => thing.parent!))];
  const position: number[] = [], normal: number[] = [], uv: number[] = [], color: number[] = [];
  const skinIndex: number[] = [], skinWeight: number[] = [], piece: number[] = [], index: number[] = [];
  const from = (g: THREE.BufferGeometry, name: string) => g.getAttribute(name) as THREE.BufferAttribute;

  const at = from(geometry, 'position'), faces = from(geometry, 'normal'), laid = from(geometry, 'uv');
  const bones = from(geometry, 'skinIndex'), weights = from(geometry, 'skinWeight');
  for (let v = 0; v < at.count; v++) {
    position.push(at.getX(v), at.getY(v), at.getZ(v));
    normal.push(faces.getX(v), faces.getY(v), faces.getZ(v));
    uv.push(laid.getX(v), laid.getY(v));
    color.push(1, 1, 1);
    for (let k = 0; k < 4; k++) { skinIndex.push(bones.getComponent(v, k)); skinWeight.push(weights.getComponent(v, k)); }
    piece.push(Number(dress.defines?.FIGURE ?? 1));
  }
  for (let i = 0; i < (geometry.index?.count ?? at.count); i++) index.push(geometry.index?.getX(i) ?? i);

  const p = new THREE.Vector3(), n = new THREE.Vector3(), turned = new THREE.Matrix3();
  for (const thing of things) {
    const material = thing.material as THREE.MeshToonMaterial, shape = thing.geometry;
    const place = from(shape, 'position'), face = from(shape, 'normal'), tint = material.vertexColors ? from(shape, 'color') : null;
    const bone = own + sockets.indexOf(thing.parent!), count = shape.index?.count ?? place.count;
    thing.updateMatrix();
    turned.getNormalMatrix(thing.matrix);
    // What is seen from both sides is given a back of its own, lit as Three lights the back of a face.
    for (const side of material.side === THREE.DoubleSide ? [1, -1] : [1]) {
      const first = position.length / 3;
      for (let v = 0; v < place.count; v++) {
        p.fromBufferAttribute(place, v).applyMatrix4(thing.matrix);
        n.fromBufferAttribute(face, v).applyMatrix3(turned).normalize().multiplyScalar(side);
        position.push(p.x, p.y, p.z);
        normal.push(n.x, n.y, n.z);
        uv.push(0, 0);
        const { r, g, b } = material.color;
        color.push(r * (tint?.getX(v) ?? 1), g * (tint?.getY(v) ?? 1), b * (tint?.getZ(v) ?? 1));
        skinIndex.push(bone, 0, 0, 0);
        skinWeight.push(1, 0, 0, 0);
        piece.push(CARRIED + Number(material.defines?.FIGURE ?? 1));
      }
      for (let i = 0; i < count; i += 3) for (const k of side > 0 ? [0, 1, 2] : [0, 2, 1]) index.push(first + (shape.index?.getX(i + k) ?? i + k));
    }
  }

  const whole = new THREE.BufferGeometry();
  const give = (name: string, values: number[], size: number) => whole.setAttribute(name, new THREE.Float32BufferAttribute(values, size));
  give('position', position, 3); give('normal', normal, 3); give('uv', uv, 2); give('color', color, 3);
  give('skinWeight', skinWeight, 4); give('piece', piece, 1);
  whole.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndex, 4));
  whole.setIndex(index);

  const material = flat();
  material.map = dress.map;
  material.lightMap = dress.lightMap;
  material.lightMapIntensity = dress.lightMapIntensity;
  material.defines = { ...dress.defines };
  pieced(material);
  // A thing's corners are kept in its socket's own space: the socket carries them from there to the world.
  const unbind = skin.bindMatrix.clone().invert();
  const rig = new Rig([...skeleton.bones, ...sockets as THREE.Bone[]], [...skeleton.boneInverses, ...sockets.map(() => unbind.clone())], own);
  geometry.dispose();
  dress.dispose();
  skin.geometry = whole;
  skin.material = material;
  skin.bind(rig, skin.bindMatrix);
  for (const thing of things) {
    thing.removeFromParent();
    (thing.material as THREE.Material).dispose();
  }
  return model;
}
