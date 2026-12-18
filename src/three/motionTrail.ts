import * as THREE from 'three';
import { unoutlinedShader } from './pixels';

// A short history of the actual bone path. Keep the ribbon facing the camera
// even when the jaguar rolls over or leaps straight towards the player.
const COUNT = 40;
export class MotionTrail {
  private readonly path = Array.from({ length: COUNT }, () => ({ at: new THREE.Vector3(), age: 0 }));
  private readonly position = new THREE.BufferAttribute(new Float32Array(COUNT * 6), 3);
  private readonly tangent = new THREE.BufferAttribute(new Float32Array(COUNT * 6), 3);
  private readonly strength = new THREE.BufferAttribute(new Float32Array(COUNT * 2), 1);
  private readonly delta = new THREE.Vector3();
  private size = 0;
  readonly mesh: THREE.Mesh;

  constructor(private readonly source: THREE.Object3D, width: number, private readonly life = .26,
    tint = new THREE.Color(.02,.43,1), highlight = new THREE.Color(.46,1,1), opacity = 1) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', this.position);
    geometry.setAttribute('direction', this.tangent);
    geometry.setAttribute('strength', this.strength);
    const indices = [];
    for (let i = 0; i < 2 * COUNT - 2; i += 2) indices.push(i, i+1, i+2, i+2, i+1, i+3);
    geometry.setIndex(indices);
    this.mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
      blending: THREE.AdditiveBlending, uniforms: { width: { value: width }, tint: {value:tint}, highlight: {value:highlight}, opacity: {value:opacity} },
      vertexShader: `
        attribute vec3 direction;
        attribute float strength;
        uniform float width;
        varying float edge, light;
        void main() {
          vec4 p = modelViewMatrix * vec4(position, 1.);
          vec2 d = (modelViewMatrix * vec4(direction, 0.)).xy;
          edge = mod(float(gl_VertexID), 2.) * 2. - 1.;
          light = strength;
          p.xy += vec2(-d.y, d.x) / max(length(d), .001) * width * edge * strength;
          gl_Position = projectionMatrix * p;
        }`,
      fragmentShader: unoutlinedShader(`
        uniform vec3 tint, highlight;
        uniform float opacity;
        varying float edge, light;
        void main() {
          float core = 1. - smoothstep(.04, .28, abs(edge));
          float a = opacity * light * (.68 * core + .46 * (1. - abs(edge)));
          if (a < .035) discard;
          gl_FragColor = vec4(mix(tint, highlight, core), a);
        }`),
    }));
    this.mesh.visible = this.mesh.frustumCulled = false;
  }

  update(dt: number, tracing: boolean): void {
    if (!tracing && !this.size) return;
    for (let i = 0; i < this.size; i++) this.path[i].age += dt;
    while (this.size && this.path[this.size - 1].age >= this.life) this.size--;
    if (tracing && dt > 0) {
      const at = this.delta.setFromMatrixPosition(this.source.matrixWorld);
      if (!this.size || at.distanceToSquared(this.path[0].at) > 1) {
        const sample = this.path.pop()!;
        sample.at.copy(at);
        sample.age = 0;
        this.path.unshift(sample);
        this.size = Math.min(this.size + 1, COUNT);
      }
    }
    this.mesh.visible = this.size > 1;
    if (!this.mesh.visible) return;
    for (let i = 0; i < this.size; i++) {
      const { at, age } = this.path[i];
      const dir = this.delta.subVectors(this.path[Math.max(0, i-1)].at, this.path[Math.min(this.size-1, i+1)].at);
      for (let j = i*2; j < i*2+2; j++) {
        this.position.setXYZ(j, at.x, at.y, at.z);
        this.tangent.setXYZ(j, dir.x, dir.y, dir.z);
        this.strength.setX(j, i === this.size-1 ? 0 : 1 - age / this.life);
      }
    }
    this.mesh.geometry.setDrawRange(0, (this.size-1)*6);
    this.position.needsUpdate = this.tangent.needsUpdate = this.strength.needsUpdate = true;
  }
}
