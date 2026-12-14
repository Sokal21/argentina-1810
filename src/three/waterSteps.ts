import * as THREE from 'three';
import { WATER_LEVEL } from './terrain';

const COUNT = 12, DROPS = 10;
const contacts = /* glsl */ `
uniform int latestStep;
uniform float stepForce[${COUNT}];
uniform vec4 stepsInWater[${COUNT}];
const float surfaceY = ${WATER_LEVEL.toFixed(2)};
`;

// xyz = stationary boot contact, w = simulation seconds since landing.
// Ground contacts are checked against the procedural puddle mask on the GPU.
export class WaterSteps {
  readonly force = new Float32Array(COUNT);
  readonly kinds = Array.from({ length: COUNT }, () => new THREE.Vector2());
  readonly hits = Array.from({ length: COUNT }, () => new THREE.Vector4(0, 0, 0, 2));
  readonly latest = new THREE.Uniform(0);
  private next = 0;

  update(dt: number) {
    for (const hit of this.hits) hit.w = Math.min(2, hit.w + dt);
  }

  land(x: number, h: number, z: number, running = false, leaves = false, force = 1) {
    this.force[this.next] = force;
    this.latest.value = this.next;
    this.kinds[this.next].set(Number(running), Number(leaves));
    this.hits[this.next].set(x, h, z, 0);
    this.next = (this.next + 1) % COUNT;
  }
}

export function rings(puddle: boolean) {
  return contacts + /* glsl */ `
float wakeAt(vec2 p) {
  float wake = 0.0;
  for (int i = 0; i < ${COUNT}; i++) {
    int slot = (latestStep + ${COUNT} - i) % ${COUNT};
    vec4 hit = stepsInWater[slot];
    float age = hit.w;
    if (age >= 0.95) break;
    vec2 delta = p - hit.xz;
    if (dot(delta, delta) > 3600.0) continue;
    ${puddle ? 'if (standingWater(hit.xz) * soilLook.x < 0.35) continue;' : 'if (hit.y > surfaceY - 0.35) continue;'}
    float d = length(delta);
    float radius = 4.0 + stepForce[slot] * ${puddle ? '43.0' : '58.0'} * age;
    float front = d - radius + 0.8 * sin(delta.x * 0.38 + delta.y * 0.21);
    float crest = 1.0 - smoothstep(0.55, 1.65, abs(front));
    float trough = 1.0 - smoothstep(0.6, 2.0, abs(front + 2.5));
    float echo = (1.0 - smoothstep(0.4, 1.4, abs(front + 8.0))) * smoothstep(0.1, 0.23, age);
    wake += stepForce[slot] * (crest - 0.48 * trough + 0.52 * echo) * (1.0 - smoothstep(0.06, 0.95, age));
  }
  return clamp(wake, -0.65, 1.0);
}
`;
}

export function spray(cover: string, uniforms: Record<string, THREE.IUniform>) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(COUNT * DROPS * 3), 3));
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: cover + contacts + /* glsl */ `
      varying float lightness;
      void main() {
        int index = gl_VertexID / ${DROPS};
        vec4 hit = stepsInWater[index];
        float t = hit.w;
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        gl_PointSize = 1.0;
        if (t > 0.32 || float(gl_VertexID % ${DROPS}) >= stepForce[index] * ${DROPS.toFixed(1)}) return;
        bool river = hit.y <= surfaceY - 0.35;
        if (!river && standingWater(hit.xz) * soilLook.x < 0.35) return;
        float id = float(gl_VertexID);
        float seed = soilHash(hit.xz + id);
        float angle = id * 2.4 + seed;
        float duration = (0.16 + seed * 0.15) * (river ? 1.0 : 0.82);
        if (t >= duration) return;
        vec3 p = hit.xyz;
        if (river) p.y = surfaceY;
        p.xz += vec2(cos(angle), sin(angle)) * (3.0 + t * (37.0 + soilHash(hit.zx + id) * 54.0));
        p.y += 1.0 + 550.0 * t * (duration - t);
        lightness = (0.27 + 0.44 * seed) * (1.0 - smoothstep(0.62, 1.0, t / duration));
        gl_PointSize = seed > 0.78 && t < 0.11 ? 2.0 : 1.0;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      layout(location = 1) out highp vec4 gNormal;
      varying float lightness;
      void main() {
        if (lightness < 0.1) discard;
        gl_FragColor = vec4(vec3(0.83, 0.91, 1.0) * lightness, 1.0);
        gNormal = vec4(0.0);
      }
    `,
  });
  const drops = new THREE.Points(geometry, material);
  drops.frustumCulled = false;
  return drops;
}
