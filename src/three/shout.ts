import * as THREE from 'three';
import { unlitShader } from './pixels';
import { drape } from './space';

// The first shock leaves with the cry. The two softer echoes die out
// before the officer lowers his arms. All three share one terrain mesh.
const START = .33, END = 1.88, ROOM = 3;

function roar() {
  const geometry = new THREE.PlaneGeometry(2,2,40,40).rotateX(-Math.PI/2);
  const clock = new THREE.Uniform(0), phase = new THREE.Uniform(0);
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    uniforms: { clock, phase },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      varying vec2 ground;
      void main() {
        ground = position.xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: unlitShader(`
      uniform float clock, phase;
      varying vec2 ground;

      // x is the dark crimson wash, y the hot, broken leading edge.
      vec2 wave(float d, float angle, float t, float strength, float width) {
        if (t <= 0. || t >= 1.) return vec2(0.);
        float front = .045 + .955*t*(2.-t);
        if (abs(d-front) > .25) return vec2(0.);
        float bend = sin(3.*angle+1.8*t)+.62*cos(5.*angle-2.3*t);
        float curl = sin(9.*angle+1.7*bend-4.*t);
        float ripple = sin(21.*angle+2.4*curl+5.*t)+.5*cos(43.*angle-4.*t+bend);
        // Let the moving lobes meet the actual rally radius as they fade.
        float r = d-front*(1.+(.062*bend+.034*curl+.016*ripple)*(1.-t*t));
        float heat = smoothstep(-.85,.87,cos(7.*angle+curl+3.*t)+.52*ripple);
        float w = width*(.65+.55*t)*(.78+.48*heat);
        float glow = 1.-smoothstep(0.,w,abs(r));
        float rim = 1.-smoothstep(0.,.014+.007*heat,abs(r));
        float wake = 1.-smoothstep(0.,w*.44,abs(r+w*(.98+.38*curl)));
        float fade = strength*smoothstep(0.,.08,t)*(1.-smoothstep(.34,1.,t));
        return fade*vec2((.28+.6*heat)*glow+.42*heat*wake, (.17+.83*heat)*rim);
      }

      void main() {
        float d = length(ground);
        if (d >= 1.) discard;
        float a = atan(ground.y,ground.x)+phase;
        vec2 pulse = wave(d,a,clock/.76,1.,.105)
                   + wave(d,a+1.8,(clock-.21)/.91,.53,.068)
                   + wave(d,a-1.2,(clock-.48)/1.07,.32,.052);
        pulse *= 1.-smoothstep(.94,1.,d);
        if (pulse.x+pulse.y < .008) discard;
        vec3 light = vec3(1.2,.017,.006)*pulse.x + vec3(2.3,.39,.055)*pulse.y;
        gl_FragColor = vec4(light,1.);
      }`),
  }));
  mesh.visible = false;
  return { mesh, clock, phase, elapsed: Infinity };
}

export class Shouts {
  readonly group = new THREE.Group();
  private readonly voices = Array.from({ length: ROOM }, roar);
  private next = 0;
  felt: (at: THREE.Vector3) => void = () => {};

  constructor() {
    for (const { mesh } of this.voices) this.group.add(mesh);
  }

  clear() {
    for (const voice of this.voices) {
      voice.mesh.visible = false;
      voice.elapsed = Infinity;
    }
  }

  shout(at: THREE.Vector3, reach: number): void {
    const voice = this.voices[this.next++ % ROOM];
    const { mesh } = voice;
    voice.elapsed = 0;
    voice.phase.value = Math.random()*Math.PI*2;
    mesh.visible = false;
    mesh.position.copy(at);
    mesh.scale.set(reach,1,reach);
    mesh.updateMatrix();
    drape(mesh.geometry,mesh.matrix,1.2);
  }

  update(dt: number): void {
    for (const voice of this.voices) {
      if (voice.elapsed >= END) continue;
      const before = voice.elapsed;
      voice.elapsed += dt;
      if (before < START && voice.elapsed >= START) this.felt(voice.mesh.position);
      voice.clock.value = voice.elapsed-START;
      voice.mesh.visible = voice.elapsed >= START && voice.elapsed < END;
    }
  }
}
