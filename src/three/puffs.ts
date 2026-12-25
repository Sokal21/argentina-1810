import * as THREE from 'three';

// Smoke, dust and specks of blood: many little solids of one shape, each with its own place, size,
// colour and clearness, drawn all in one call. A mesh each was a call each: a volley's smoke alone
// was sixty. They are drawn the furthest first, as Three draws what is see-through.

export interface Puff { at: THREE.Vector3; turn: THREE.Quaternion; size: number; colour: THREE.Color; clear: number }

export class Puffs {
  mesh: THREE.InstancedMesh;
  private clear: THREE.InstancedBufferAttribute;
  private readonly way = new THREE.Vector3();
  private readonly order: { puff: Puff; far: number }[] = [];

  /** Of this shape, lit by the scene or of their plain colour. There is room for as many as are shown. */
  constructor(private readonly shape: THREE.BufferGeometry, lit: boolean, private readonly group: THREE.Group, private room = 64) {
    const material = lit ? new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false }) : new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false });
    material.onBeforeCompile = shader => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', 'attribute float clear;\nvarying float vClear;\n#include <common>')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvClear = clear;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', 'varying float vClear;\n#include <common>')
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= vClear;');
    };
    material.customProgramCacheKey = () => 'puffs';
    [this.mesh, this.clear] = this.make(material);
  }

  private make(material: THREE.Material): [THREE.InstancedMesh, THREE.InstancedBufferAttribute] {
    const shape = this.shape.clone();
    const clear = new THREE.InstancedBufferAttribute(new Float32Array(this.room), 1).setUsage(THREE.DynamicDrawUsage);
    shape.setAttribute('clear', clear);
    const mesh = new THREE.InstancedMesh(shape, material, this.room);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.room * 3), 3).setUsage(THREE.DynamicDrawUsage);
    mesh.count = 0;
    mesh.visible = false;
    mesh.frustumCulled = false;
    // Three takes from it how far off they stand, to order them among whatever else is see-through.
    mesh.boundingSphere = new THREE.Sphere();
    this.group.add(mesh);
    return [mesh, clear];
  }

  /** Shows these and no others, as `camera` sees them. */
  show(puffs: readonly Puff[], camera: THREE.Camera): void {
    this.mesh.visible = puffs.length > 0;
    this.mesh.count = puffs.length;
    if (!puffs.length) return;
    if (puffs.length > this.room) {
      while (this.room < puffs.length) this.room *= 2;
      const was = this.mesh;
      [this.mesh, this.clear] = this.make(was.material as THREE.Material);
      this.mesh.visible = true;
      this.mesh.count = puffs.length;
      was.removeFromParent();
      was.geometry.dispose();
      was.dispose();
    }
    this.way.set(0, 0, 1).applyQuaternion(camera.quaternion);
    this.order.length = 0;
    for (const puff of puffs) this.order.push({ puff, far: puff.at.dot(this.way) });
    this.order.sort((a, b) => a.far - b.far);
    const { instanceMatrix, instanceColor, boundingSphere } = this.mesh, middle = boundingSphere!.center.set(0, 0, 0);
    this.order.forEach(({ puff }, i) => {
      matrix.compose(puff.at, puff.turn, size.setScalar(puff.size)).toArray(instanceMatrix.array, i * 16);
      puff.colour.toArray(instanceColor!.array, i * 3);
      this.clear.array[i] = puff.clear;
      middle.add(puff.at);
    });
    middle.divideScalar(puffs.length);
    for (const [attribute, each] of [[instanceMatrix, 16], [instanceColor!, 3], [this.clear, 1]] as const) {
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(0, puffs.length * each);
      attribute.needsUpdate = true;
    }
  }
}

const matrix = new THREE.Matrix4(), size = new THREE.Vector3();
