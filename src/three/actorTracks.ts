import * as THREE from 'three';
import { ISO_Y } from '../machi/data';
import { FootContact, type Footprints } from './footprints';
import { heightAt } from './space';
import { WATER_LEVEL } from './terrain';

const LIMIT = 64;

function bind(body: THREE.Object3D) {
  const paw = body.userData.gait === 'paw';
  // GLTFLoader removes the dots in the nahuel's FF.L and FFB.L controls.
  const names = paw ? ['FFL', 'FFR', 'FFBL', 'FFBR'] : ['L_ToeBase', 'R_ToeBase'];
  const feet = names.flatMap(name => {
    const toe = body.getObjectByName(name);
    return toe ? [{ toe, contact: new FootContact() }] : [];
  });
  return { feet, paw, frame: -1, x: 0, z: 0 };
}

// A single instanced contact pass, independent of the number of actors.
// Only the nearby, visible bodies need their toe transforms sampled.
export class ActorTracks {
  private readonly rigs = new WeakMap<THREE.Object3D, ReturnType<typeof bind>>();
  private readonly shade = new THREE.InstancedBufferAttribute(new Float32Array(LIMIT), 1);
  private readonly pose = new THREE.Matrix4();
  private frame = 0;
  private dt = 0;
  private x = 0;
  private z = 0;
  private across = 0;
  private deep = 0;
  readonly shadows: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;

  constructor(private readonly prints: Footprints) {
    const shape = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    shape.setAttribute('shade', this.shade);
    const material = new THREE.ShaderMaterial({
      transparent: true, premultipliedAlpha: true, depthWrite: false, blending: THREE.MultiplyBlending,
      uniforms: { strength: { value: 1 } },
      vertexShader: `
        attribute float shade;
        varying float weight;
        varying vec2 spot;
        void main() {
          weight = shade;
          spot = 2.0 * uv - 1.0;
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        layout(location = 1) out highp vec4 gNormal;
        uniform float strength;
        varying float weight;
        varying vec2 spot;
        void main() {
          float r = dot(spot, spot);
          if (r >= 1.0) discard;
          float dark = 0.46 * (1.0 - smoothstep(0.0, 0.31, r)) + 0.36 * (1.0 - smoothstep(0.05, 1.0, r));
          gl_FragColor = vec4(vec3(1.0 - dark * strength * weight), 1.0);
          gNormal = vec4(1.0);
        }`,
    });
    this.shadows = new THREE.InstancedMesh(shape, material, LIMIT);
    this.shadows.frustumCulled = false;
    this.shadows.count = 0;
    this.shadows.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }

  begin(dt: number, centre: {x: number; y: number}, camera: THREE.OrthographicCamera, strength: number) {
    this.frame++;
    this.dt = dt;
    this.x = centre.x;
    this.z = centre.y / ISO_Y;
    this.across = camera.right + 72;
    this.deep = (camera.top + 112) / ISO_Y;
    this.shadows.material.uniforms.strength.value = strength;
    this.shadows.count = 0;
    this.shadows.visible = false;
  }

  group(root?: THREE.Group) {
    if (!root?.visible) return;
    for (const body of root.children) {
      if (body.visible && body.userData.gait) this.body(body);
    }
  }

  indoors(body: THREE.Object3D) {
    body.updateWorldMatrix(true, false);
    const m = body.matrixWorld.elements;
    if (this.near(m[12], m[14])) this.shadow(m[12], m[14], 20, 0.8, m[13]);
  }

  airborne(group: THREE.Group) {
    const { x, y, z } = group.position;
    if (!group.visible || !this.near(x, z)) return;
    const altitude = Math.max(0, y - heightAt(x, z * ISO_Y));
    this.shadow(x, z, 16 + altitude * 0.1, 0.55 / (1 + altitude / 55));
  }

  private near(x: number, z: number) {
    return Math.abs(x - this.x) < this.across && Math.abs(z - this.z) < this.deep;
  }

  private shadow(x: number, z: number, radius: number, weight: number, floor?: number) {
    const mesh = this.shadows, i = mesh.count;
    if (weight <= 0 || i >= LIMIT || !mesh.material.uniforms.strength.value) return;
    const y = z * ISO_Y, h = floor ?? heightAt(x, y);
    if (h <= WATER_LEVEL) return;
    const dx = floor !== undefined ? 0 : (heightAt(x + radius, y) - heightAt(x - radius, y)) / 2;
    const dz = floor !== undefined ? 0 : (heightAt(x, y + radius * ISO_Y) - heightAt(x, y - radius * ISO_Y)) / 2;
    this.pose.set(radius, 0, 0, x, dx, 1, dz, h + 0.55, 0, 0, radius, z, 0, 0, 0, 1);
    mesh.setMatrixAt(i, this.pose);
    this.shade.setX(i, weight);
    mesh.count++;
    if (!i) {
      mesh.visible = true;
      mesh.instanceMatrix.needsUpdate = this.shade.needsUpdate = true;
    }
  }

  private body(body: THREE.Object3D) {
    body.updateWorldMatrix(true, false);
    const m = body.matrixWorld.elements, x = m[12], z = m[14];
    if (!this.near(x, z)) return;
    if (body.userData.gait === 'giant') {
      // Wekufe floats and dives below the earth.
      if (!body.userData.submerged) this.shadow(x, z, 32, 0.48);
      return;
    }
    let rig = this.rigs.get(body);
    if (!rig) { rig = bind(body); this.rigs.set(body, rig); }
    if (!rig.feet.length) { this.shadow(x, z, 19, 0.75); return; }
    const distance = Math.hypot(x - rig.x, z - rig.z);
    const moving = Math.abs(m[13] - heightAt(x, z * ISO_Y)) < 6 && rig.frame === this.frame - 1 && this.dt > 0 && distance > 0.02 && distance < Math.min(90, this.dt * 650 + 4);
    const running = distance > 150 * this.dt;
    rig.x = x; rig.z = z; rig.frame = this.frame;
    const scale = Math.hypot(m[8], m[10]) || 1;
    const s = m[8] / scale, c = m[10] / scale;
    const gait = body.userData.gait;
    const offset = gait === 'inti' ? 0.078 * scale : rig.paw ? 1.8 : 0;
    for (const { toe, contact } of rig.feet) {
      toe.updateWorldMatrix(true, false);
      const t = toe.matrixWorld.elements;
      const lift = t[13] - m[13] - offset;
      const px = t[12] - s * (rig.paw ? 0 : 3), pz = t[14] - c * (rig.paw ? 0 : 3);
      this.shadow(px, pz, rig.paw ? 13 : 17, 1 - THREE.MathUtils.smoothstep(lift, 2, 13));
      if (contact.lands(lift, moving)) this.prints.stamp(px, pz, s, c, running, rig.paw, rig.paw ? 0.64 : 0.85);
    }
  }
}
