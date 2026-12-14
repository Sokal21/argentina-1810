import * as THREE from 'three';
import { ISO_Y } from '../machi/data';
import type { House } from './house';
import { coverShader, type Soil } from './soil';
import { heightAt } from './space';
import { WATER_LEVEL } from './terrain';

const COUNT = 128, LIFE = 9;

// A toe has to leave the ground before it can make another impression.
// Separate thresholds keep a planted boot from stamping again as it rocks.
export class FootContact {
  private raised = false;

  lands(height: number, walking: boolean): boolean {
    if (!walking) this.raised = false;
    else if (height > 2.6) this.raised = true;
    else if (this.raised && height < 1.8) {
      this.raised = false;
      return true;
    }
    return false;
  }
}

export class Footprints {
  readonly mesh: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly paws = new THREE.InstancedBufferAttribute(new Float32Array(COUNT), 1);
  private readonly born = new THREE.InstancedBufferAttribute(new Float32Array(COUNT), 1);
  private readonly time = new THREE.Uniform(0);
  private readonly boots = ['L', 'R'].map((side, index) => ({
    index,
    side, contact: new FootContact(), toe: undefined as THREE.Object3D | undefined,
    ankle: undefined as THREE.Object3D | undefined,
  }));
  private owner?: THREE.Object3D;
  private readonly pose = new THREE.Matrix4();
  private next = 0;
  private last = -Infinity;

  constructor(private readonly soil: Soil, private readonly houses: House[]) {
    const shape = new THREE.PlaneGeometry(8, 16).rotateX(-Math.PI / 2);
    shape.setAttribute('born', this.born);
    shape.setAttribute('paw', this.paws);
    const material = new THREE.ShaderMaterial({
      transparent: true, premultipliedAlpha: true, depthWrite: false, blending: THREE.MultiplyBlending,
      uniforms: { ...soil.uniforms, clock: this.time },
      vertexShader: coverShader + /* glsl */ `
        attribute float born, paw;
        uniform float clock;
        varying vec2 sole;
        varying float pressure, mud, animal;
        void main() {
          sole = uv;
          animal = paw;
          float age = clock - born;
          mud = groundFX * softMud(instanceMatrix[3].xz);
          float blades = grassDensity(coverage(instanceMatrix[3].xz));
          pressure = (1.0 - standingWater(instanceMatrix[3].xz)) * (1.0 - smoothstep(0.12, 0.34, blades * (1.0 - 0.8 * mud))) *
                     (1.0 - smoothstep(3.0, ${LIFE.toFixed(1)}, age));
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position * (1.0 + mud * 0.32), 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        layout(location = 1) out highp vec4 gNormal;
        varying vec2 sole;
        varying float pressure, mud, animal;
        void main() {
          // Broad toe, narrower heel and an unmarked arch between them.
          vec2 p = vec2(abs(sole.x - 0.5), sole.y);
          bool front = p.y < 0.58 && p.x < 0.5 - max(0.0, 0.17 - p.y);
          bool heel = p.y > 0.72 && p.x < 0.39;
          if (pressure <= 0.0) discard;
          if (animal > 0.5) {
            // A broad pad and two mirrored pairs of toes.
            bool pad = length((p - vec2(0.0, 0.68)) * vec2(2.95, 4.1)) < 1.0;
            bool toes = length((p - vec2(0.14, 0.20)) * vec2(9.0, 7.0)) < 1.0 ||
                        length((p - vec2(0.38, 0.34)) * vec2(10.0, 7.5)) < 1.0;
            if (!(pad || toes)) discard;
          } else if (!(front || heel)) discard;
          float edge = smoothstep(0.29, 0.46, p.x);
          vec3 depth = mix(vec3(0.48, 0.55, 0.59), vec3(0.95, 0.96, 0.98) - 0.70 * edge, mud);
          gl_FragColor = vec4(1.0 - pressure * mix(depth, vec3(0.83, 0.86, 0.90), animal), 1.0);
          // Multiply by one to retain the terrain's normal and material tag.
          gNormal = vec4(1.0);
        }
      `,
    });
    this.mesh = new THREE.InstancedMesh(shape, material, COUNT);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
  }

  advance(dt: number): void {
    this.time.value += dt;
    this.soil.steps.update(dt);
    if (this.time.value - this.last >= LIFE) this.mesh.count = this.next = 0;
  }

  update(dt: number, body: THREE.Object3D, walking: boolean, running = false): void {
    this.advance(dt);
    const changed = this.owner !== body;
    this.owner = body;
    for (const boot of this.boots) {
      const contact = this.soil.bootContacts[boot.index];
      contact.z = 0;
      if (!walking) boot.contact.lands(0, false);
      if (changed) {
        boot.toe = body.getObjectByName(boot.side + '_ToeBase');
        boot.ankle = body.getObjectByName(boot.side + '_Foot');
        boot.contact.lands(0, false);
      }
      if (!boot.toe || !boot.ankle) continue;
      const toe = boot.toe.matrixWorld.elements, ankle = boot.ankle.matrixWorld.elements;
      const lift = toe[13] - body.position.y;
      contact.set((toe[12] + ankle[12]) * 0.5, (toe[14] + ankle[14]) * 0.5,
        1 - THREE.MathUtils.smoothstep(lift, 2, 14));
      if (!walking || !boot.contact.lands(lift, true)) continue;
      const dx = toe[12] - ankle[12], dz = toe[14] - ankle[14];
      const length = Math.hypot(dx, dz);
      if (length < 0.1) continue;
      const s = dx / length, c = dz / length;
      this.stamp(toe[12] + s, toe[14] + c, s, c, running, false);
    }
  }

  stamp(x: number, z: number, s: number, c: number, running: boolean, paw: boolean, force = 1): void {
    const y = z * ISO_Y;
    const h = heightAt(x, y);
    if (this.houses.some(house => house.within({ x, y }))) return;
    this.soil.steps.land(x, h, z, running, this.soil.brush.touches(x, z), force);
    if (h <= WATER_LEVEL + 0.8) return;
    // Follow the local slope so the sole stays against the ground.
    const gx = (heightAt(x + 5, y) - heightAt(x - 5, y)) / 10;
    const gz = (heightAt(x, y + 5 * ISO_Y) - heightAt(x, y - 5 * ISO_Y)) / 10;
    this.pose.set(c, 0, s, x, gx * c - gz * s, 1, gx * s + gz * c, h + 0.45, -s, 0, c, z, 0, 0, 0, 1);
    if (paw) this.pose.scale(pawScale);
    this.paws.setX(this.next, Number(paw));
    this.paws.needsUpdate = true;
    this.mesh.setMatrixAt(this.next, this.pose);
    this.mesh.instanceMatrix.needsUpdate = true;
    this.born.setX(this.next, this.last = this.time.value);
    this.born.needsUpdate = true;
    this.next = (this.next + 1) % COUNT;
    this.mesh.count = Math.min(COUNT, this.mesh.count + 1);
  }
}

const pawScale = new THREE.Vector3(1.35, 1, 0.72);
