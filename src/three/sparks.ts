import * as THREE from 'three';
import { unlitShader } from './pixels';

// Reuse the oldest burst first. All flecks, including overlapping hits, draw together.
export class Sparks {
  private readonly slots = Array.from({ length: 12 }, () => ({
    origin: new THREE.Vector3(), age: 1, strength: 0, straw: false,
  }));
  private cursor = 0;
  private readonly geometry = new THREE.BufferGeometry();
  private readonly positions = new THREE.BufferAttribute(new Float32Array(12 * 9 * 3), 3).setUsage(THREE.DynamicDrawUsage);
  private readonly tint = new THREE.BufferAttribute(new Float32Array(12 * 9 * 4), 4).setUsage(THREE.DynamicDrawUsage);
  readonly mesh = new THREE.Points(this.geometry, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: `attribute vec4 tint; varying vec4 ink;
      void main(){
        ink=tint;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        gl_PointSize=ink.a>0.72 ? 3. : 2.;
      }`,
    fragmentShader: unlitShader('varying vec4 ink; void main(){ gl_FragColor=ink; }'),
  }));

  constructor() {
    this.geometry.setAttribute('position', this.positions);
    this.geometry.setAttribute('tint', this.tint);
    this.mesh.visible = this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 22;
  }

  spawn(at: THREE.Vector3, strength: number, straw: boolean): void {
    const slot = this.slots[this.cursor++ % this.slots.length];
    slot.origin.copy(at);
    slot.strength = strength;
    slot.straw = straw;
    slot.age = 0;
    this.mesh.visible = true;
    this.geometry.setDrawRange(0,0);
  }

  update(dt: number): void {
    if (!this.mesh.visible) return;
    let n = 0;
    for (const slot of this.slots) {
      if (slot.age >= 0.32) continue;
      const t = slot.age += dt, at = slot.origin;
      for (let i = 0; i < 9; i++) {
        const p = t / (0.2 + 0.03 * (i % 5));
        if (p >= 1) continue;
        const a = i*2.4 + at.x, d = (10 + i*3) * p * (2-p);
        this.positions.setXYZ(n, at.x+Math.cos(a)*d, at.y+Math.sin(a)*d+90*t-430*t*t, at.z+Math.sin(i*7)*d*0.5);
        this.tint.setXYZW(n++, 1, slot.straw ? 0.57 : 0.87-0.65*p, slot.straw ? 0.13 : 0.55*(1-p), slot.strength*(1-p*p));
      }
    }
    this.mesh.visible = n > 0;
    this.geometry.setDrawRange(0,n);
    this.positions.needsUpdate = this.tint.needsUpdate = n > 0;
  }
}
