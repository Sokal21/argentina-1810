import * as THREE from 'three';
import { LOOK, sunWay, type Look } from './look';
import { ISO_Y } from '../machi/data';
import { Grove } from './grove';
import { ground } from './space';
import { chance } from '../world/chance';

// Benchmark only: fewer vertex comparisons did not reliably improve live combat.
const contactBounds = import.meta.env.MODE === 'combat-profile' || import.meta.env.MODE === 'wind-profile' || import.meta.env.MODE === 'test';
const NEARBY = 12, SAMPLES = 16, INTERVAL = 0.075;

// XZ is the ground plane. Both the visible foliage and its shadow use this field.
export const breeze = /* glsl */ `
uniform vec2 windDir;
uniform float windTime, windPower, brush;
uniform vec2 walker;
uniform int nearbyCount;
${contactBounds ? 'uniform vec4 nearbyBounds;\n' : ''}uniform vec2 nearbyXZ[${NEARBY}];
vec2 closestOffset(vec2 p) {
  vec2 away = p - walker;
${contactBounds ? `  // Outside the actors' reach only the player can displace vegetation.
  if (any(lessThan(p, nearbyBounds.xy)) || any(greaterThan(p, nearbyBounds.zw))) return away;
` : ''}  for (int i = 0; i < nearbyCount; i++) {
    vec2 d = p - nearbyXZ[i];
    if (dot(d,d) < dot(away,away)) away = d;
  }
  return away;
}
float gustAt(vec2 p) {
  float along = dot(p, windDir);
  float across = dot(p, vec2(-windDir.y, windDir.x));
  float phase = along * 0.014 - windTime * 2.1 + sin(across * 0.015 + windTime * 0.46);
  float front = smoothstep(-0.75, 0.93, sin(phase));
  return windPower * (0.12 + 0.82 * front * front +
      0.13 * sin(phase * 2.35 + across * 0.037) + 0.09 * sin(along * 0.074 - windTime * 3.7));
}
`;

export const walkShader = /* glsl */ `
uniform vec3 stepsXZ[${SAMPLES}];
uniform float flatten;
uniform vec4 trailBounds;
vec3 bentGrass(vec2 at) {
  vec3 bend = vec3(0.0);
  if (flatten <= 0.0) return bend;
  if (nearbyCount > 0) {
    vec2 away = closestOffset(at);
    bend = vec3(away, 1.0 - smoothstep(20.0, 400.0, dot(away,away)));
  }
  if (any(lessThan(at, trailBounds.xy)) || any(greaterThan(at, trailBounds.zw))) return vec3(bend.xy, bend.z * flatten);
  for (int i = 0; i < ${SAMPLES}; i++) {
    vec2 d = at - stepsXZ[i].xy;
    float force = stepsXZ[i].z * (1.0 - smoothstep(20.0, 400.0, dot(d,d)));
    if (force > bend.z) bend = vec3(d, force);
  }
  return bend * vec3(1.0, 1.0, flatten);
}
`;

const sway = /* glsl */ `
#ifdef USE_INSTANCING
  if (windPower > 0.0 || brush > 0.0) {
    // Instances have a rotation and uniform scale. Bend in world space, then
    // take the offset back to local space so the normal projection still works.
    mat3 basis = mat3(instanceMatrix);
    vec3 rel = basis * transformed;
    vec2 root = instanceMatrix[3].xz;
    float height = max(0.0, rel.y);
    float flex = smoothstep(0.0, 100.0, height);
    vec2 push = windDir * gustAt(root + rel.xz * 0.35) * min(height, 170.0) * 0.055;
    vec2 away = closestOffset(root);
    float touch = (1.0 - smoothstep(10.0, 42.0, length(away))) * brush;
    push += away * touch * 0.64 * (1.0 - smoothstep(85.0, 140.0, height));
    transformed += (vec3(push.x, 0.0, push.y) * basis) * flex / dot(basis[0], basis[0]);
  }
#endif
`;

export class Wind {
  readonly trail = Array.from({ length: SAMPLES }, () => new THREE.Vector3());
  readonly uniforms = {
    trailBounds: new THREE.Uniform(new THREE.Vector4()),
    windDir: new THREE.Uniform(new THREE.Vector2(1, 0.35).normalize()),
    windTime: new THREE.Uniform(0), windPower: new THREE.Uniform(0),
    nearbyCount: new THREE.Uniform(0),
    ...(contactBounds && { nearbyBounds: new THREE.Uniform(new THREE.Vector4()) }),
    nearbyXZ: new THREE.Uniform(Array.from({ length: NEARBY }, () => new THREE.Vector2())),
    walker: new THREE.Uniform(new THREE.Vector2(-10000, -10000)),
    // The way to the sun over the ground, and how much it rises for each unit of it (plantCards.ts).
    sunFlat: new THREE.Uniform(new THREE.Vector2(0, 1)), sunRise: new THREE.Uniform(0),
    brush: new THREE.Uniform(0), flatten: new THREE.Uniform(0), stepsXZ: new THREE.Uniform(this.trail),
  };
  private since = 0;
  private next = 1;
  private readonly materials = new WeakSet<THREE.Material>();
  readonly depth = new THREE.MeshDepthMaterial();
  /** The plants it moves, sorted by what is seen. */
  readonly grove = new Grove(this);

  constructor() {
    this.sway(this.depth);
    this.face(LOOK);
  }

  private face(look: Look): void {
    const sun = sunWay(look), over = Math.hypot(sun.x, sun.z) || 1;
    this.uniforms.sunFlat.value.set(sun.x / over, sun.z / over);
    this.uniforms.sunRise.value = sun.y / over;
  }

  // Slot zero follows the boots. Older samples stay fixed as the grass springs back.
  step(dt: number, position: THREE.Vector3): void {
    const { x, z } = position;
    const at = this.uniforms.walker.value;
    if (Math.hypot(at.x - x, at.y - z) > 100) {
      for (const sample of this.trail) sample.z = 0;
    }
    at.set(x, z);
    for (const sample of this.trail) sample.z = Math.max(0, sample.z - dt / 1.1);
    this.trail[0].set(x, z, 1);
    this.since += dt;
    if (this.since >= INTERVAL) {
      this.since %= INTERVAL;
      this.trail[this.next].copy(this.trail[0]);
      this.next = this.next % (SAMPLES - 1) + 1;
    }
    // Only a 20-unit radius around each live sample can affect a blade.
    let minX = x, maxX = x, minZ = z, maxZ = z;
    for (const sample of this.trail) {
      if (!sample.z) continue;
      minX = Math.min(minX, sample.x);
      maxX = Math.max(maxX, sample.x);
      minZ = Math.min(minZ, sample.y);
      maxZ = Math.max(maxZ, sample.y);
    }
    this.uniforms.trailBounds.value.set(minX - 20, minZ - 20, maxX + 20, maxZ + 20);
  }

  // Bound the cost per blade even when a whole column is on the map.
  nearby(actors: readonly { x: number; y: number }[], hero: { x: number; y: number }): void {
    const distance = (p: { x: number; y: number }) => (p.x - hero.x) ** 2 + ((p.y - hero.y) / ISO_Y) ** 2;
    const close = actors.filter(p => distance(p) < 900 ** 2);
    if (close.length > NEARBY) close.sort((a, b) => distance(a) - distance(b));
    const count = this.uniforms.nearbyCount.value = Math.min(close.length, NEARBY);
    if (!contactBounds) {
      for (let i = 0; i < count; i++) this.uniforms.nearbyXZ.value[i].set(close[i].x, close[i].y / ISO_Y);
      return;
    }
    let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
    for (let i = 0; i < count; i++) {
      const { x, y } = this.uniforms.nearbyXZ.value[i].set(close[i].x, close[i].y / ISO_Y);
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
    // Trees reach 42 units, grass 20. Allow one extra for float rounding.
    const bounds = this.uniforms.nearbyBounds!.value;
    if (count) bounds.set(left - 43, top - 43, right + 43, bottom + 43);
    else bounds.set(0, 0, 0, 0);
  }

  // CPU counterpart of gustAt for articulated cloth, including its shadow.
  gust(x: number, z: number): number {
    const u = this.uniforms, dir = u.windDir.value, t = u.windTime.value;
    const along = x * dir.x + z * dir.y, across = -x * dir.y + z * dir.x;
    const phase = along * 0.014 - t * 2.1 + Math.sin(across * 0.015 + t * 0.46);
    const front = THREE.MathUtils.smoothstep(Math.sin(phase), -0.75, 0.93);
    return u.windPower.value * (0.12 + 0.82 * front * front
      + 0.13 * Math.sin(phase * 2.35 + across * 0.037) + 0.09 * Math.sin(along * 0.074 - t * 3.7));
  }

  apply(look: Look, seconds: number): void {
    const u = this.uniforms;
    u.windTime.value = seconds;
    u.windPower.value = look.wind;
    u.brush.value = look.brush;
    u.flatten.value = look.flatten;
    this.face(look);
  }

  sway(material: THREE.Material): void {
    if (this.materials.has(material)) return;
    this.materials.add(material);
    const before = material.onBeforeCompile;
    const key = material.customProgramCacheKey();
    material.customProgramCacheKey = () => key + ':wind';
    material.onBeforeCompile = (shader, renderer) => {
      before.call(material, shader, renderer);
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = breeze + shader.vertexShader.replace('#include <project_vertex>', sway + '\n#include <project_vertex>');
    };
  }

  /** A single batch of dry leaves drifting from the trees, with gaps between falls. */
  leaves(trees: { x: number; y: number; size: number }[]): THREE.InstancedMesh {
    const material = new THREE.MeshBasicMaterial({ color: '#b48543', side: THREE.DoubleSide });
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = breeze + shader.vertexShader.replace('#include <begin_vertex>', `
        float id = float(gl_InstanceID);
        float phase = fract(id * 0.618 + windTime * (0.079 + 0.024 * fract(id * 0.41)));
        float t = phase * 2.4;
        float roll = id * 31.0 + windTime * 3.1;
        vec3 transformed = position;
        transformed.x *= cos(roll);
        transformed.xy = mat2(cos(roll),sin(roll),-sin(roll),cos(roll)) * transformed.xy;
        transformed *= min(1.0, windPower * 3.0) * smoothstep(0.0,0.09,t) * (1.0 - smoothstep(0.84,1.0,t));
        transformed.y += (1.0 - t) * 94.0 + sin(roll * 1.4) * 4.0;
        transformed.xz += windDir * (t * 92.0 * windPower + 12.0 * sin(roll * 0.6))
                         + vec2(11.0 * sin(roll), 9.0 * cos(roll));
      `);
    };
    const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(6, 3), material, trees.length * 3);
    const m = new THREE.Matrix4();
    trees.forEach((tree, i) => {
      const at = ground(tree.x, tree.y);
      for (let n = 0; n < 3; n++) {
        const x = (chance(tree.x, tree.y, n + 20) - 0.5) * 90;
        const z = (chance(tree.x, tree.y, n + 40) - 0.5) * 90;
        mesh.setMatrixAt(i * 3 + n, m.makeScale(1, tree.size, 1).setPosition(at.x + x, at.y, at.z + z));
      }
    });
    mesh.frustumCulled = false;
    return mesh;
  }
}
