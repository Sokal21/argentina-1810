import * as THREE from 'three';
import { unoutlinedShader } from './pixels';

// Pose timeline from guemes_tajo.py. Bake a ribbon in actor space once,
// so a dropped frame, a pause or slow motion can't break the cutting edge.
const FADE = 5.8, SAMPLES = 48;
const CUTS = {
  sablazo: { start: 7, end: 12.25, last: 25 },
  contraataque: { start: 16.5, end: 21.75, last: 35 },
};

export class GuemesSlash {
  readonly mesh: THREE.Mesh;
  private readonly reference: THREE.Matrix4[] = [];
  private readonly grip: THREE.Object3D;
  private readonly frame = new THREE.Uniform(0);
  private readonly framesPerSecond: number;

  constructor(body: THREE.Group, private readonly name: keyof typeof CUTS = 'sablazo') {
    const { start, end, last } = CUTS[name];
    const grip = this.grip = body.getObjectByName('Empunadura')!;
    const clip = THREE.AnimationClip.findByName(body.animations, name)!;
    this.framesPerSecond = last / clip.duration;
    const mixer = new THREE.AnimationMixer(body);
    const action = mixer.clipAction(clip).play();
    const positions: number[] = [], uv: number[] = [], indices: number[] = [];
    const local = new THREE.Matrix4(), inverse = new THREE.Matrix4();
    const point = new THREE.Vector3();
    for (let i = 0; i <= SAMPLES; i++) {
      const t = i/SAMPLES;
      mixer.setTime((start+(end-start)*t)/this.framesPerSecond);
      grip.updateWorldMatrix(true, false);
      local.multiplyMatrices(inverse.copy(body.matrixWorld).invert(), grip.matrixWorld);
      this.reference.push(local.clone().invert());
      // The curved point is .08 off axis (tools/blender/sable_guemes.py).
      const width = Math.pow(Math.sin(Math.PI*t), .62);
      for (const edge of [0, 1]) {
        const r = edge ? 1 + .24*width : 1 - .83*width;
        point.set(.08*Math.pow(r,2.6), .048+.443*r, 0).applyMatrix4(local);
        positions.push(point.x, point.y, point.z);
        uv.push(t, edge);
      }
      const j = i*2;
      if (i) indices.push(j-2,j-1,j, j-1,j+1,j);
    }
    action.stop();
    mixer.uncacheRoot(body);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geometry.setIndex(indices);
    this.mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
      uniforms: { frame: this.frame },
      vertexShader: `
        varying vec2 arc;
        void main() {
          arc = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        }`,
      fragmentShader: unoutlinedShader(`
        varying vec2 arc;
        uniform float frame;
        float stripe(float distanceToLine, float width) {
          float aa = max(.002, .55 * fwidth(distanceToLine));
          return 1. - smoothstep(width-aa, width+aa, abs(distanceToLine));
        }
        void main() {
          float age = (frame - mix(${start.toFixed(1)}, ${end}, arc.x)) / ${FADE};
          float fade = 1. - smoothstep(.24, 1., age);
          // A bright cutting edge with two thinner traces that peel away
          // during the fastest part of the swing.
          float peak = smoothstep(.12,.56,arc.x) * (1.-smoothstep(.64,.98,arc.x));
          float edge = .79 + .045*age;
          float rim = stripe(arc.y-edge, .036+.019*peak);
          float outer = stripe(arc.y-edge-.12*peak-.04*age, .012*peak);
          float inner = stripe(arc.y-.49-.18*age+.07*peak, .018*peak);
          if (age < 0. || age >= 1.) discard;
          float across = arc.y - .4*age;
          float body = smoothstep(.02,.58,across) * (1.-smoothstep(edge,edge+.09,arc.y));
          vec3 hot = mix(vec3(1.,.009,.002),vec3(1.,.28,.008),smoothstep(.29,.8,across));
          hot = mix(hot, vec3(1.,.89,.48), fade*max(rim,.55*inner));
          float alpha = max(body, .88*outer*peak);
          gl_FragColor = vec4(hot, fade*alpha);
        }`),
    }));
    this.mesh.renderOrder = 10;
    this.mesh.visible = false;
    body.add(this.mesh);
  }

  /** Carry the baked arc with the posed hand when footwork twists the torso. */
  followGrip() {
    if (!this.mesh.visible) return;
    const {start,end} = CUTS[this.name];
    // Once the blade leaves the arc, let the trail fade in place.
    if (this.frame.value > end) return;
    const t = (this.frame.value-start)/(end-start);
    const index = Math.round(t*SAMPLES);
    this.grip.updateWorldMatrix(true,false);
    this.mesh.matrixAutoUpdate = false;
    this.mesh.matrix.copy(this.mesh.parent!.matrixWorld).invert()
      .multiply(this.grip.matrixWorld).multiply(this.reference[index]);
    this.mesh.matrixWorldNeedsUpdate = true;
  }

  update(seconds: number) {
    this.frame.value = seconds*this.framesPerSecond;
    const { start, end } = CUTS[this.name];
    this.mesh.visible = this.frame.value >= start && this.frame.value < end+FADE;
  }
}
