import * as THREE from 'three';

// Index only flexible plants. A foot checks the surrounding cells at landing,
// independent of how many plants are on the rest of the map.
export class BrushIndex {
  private cells = new Map<string, THREE.Vector3[]>();

  add(x: number, z: number, size: number) {
    const key = Math.floor(x / 64) + ',' + Math.floor(z / 64);
    const cell = this.cells.get(key) ?? [];
    cell.push(new THREE.Vector3(x, z, Math.min(50, 18 + 19 * size)));
    this.cells.set(key, cell);
  }

  touches(x: number, z: number) {
    const i = Math.floor(x / 64), j = Math.floor(z / 64);
    for (let a = i - 1; a <= i + 1; a++) {
      for (let b = j - 1; b <= j + 1; b++) {
        const cell = this.cells.get(a + ',' + b);
        if (cell?.some(p => (p.x - x) ** 2 + (p.y - z) ** 2 < p.z ** 2)) return true;
      }
    }
    return false;
  }
}

// Share the water contact clock. Dust expands and fades, leaves turn edge-on
// and fall back under gravity. All contacts fit in a single draw.
export function groundSteps(cover: string, uniforms: Record<string, THREE.IUniform>, count: number) {
  const bits = 12;
  const shape = new THREE.InstancedBufferGeometry();
  const quad = new THREE.PlaneGeometry(1, 1);
  shape.setIndex(quad.index);
  shape.setAttribute('position', quad.attributes.position);
  shape.instanceCount = count * bits;
  const material = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: cover + /* glsl */ `
      uniform vec4 stepsInWater[${count}];
      uniform float stepForce[${count}];
      uniform vec2 stepKinds[${count}];
      varying vec4 ink;
      varying vec2 local;
      void main() {
        int index = gl_InstanceID / ${bits};
        vec4 hit = stepsInWater[index];
        vec2 kind = stepKinds[index];
        float t = hit.w;
        bool leaf = kind.y > 0.5;
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        if (t > 0.78 || groundFX <= 0.0 || hit.y < -1.7 || (!leaf && kind.x < 0.5)) return;
        if (standingWater(hit.xz) > 0.2) return;
        int bit = gl_InstanceID % ${bits};
        if (leaf && bit >= 4) return;
        float id = float(gl_InstanceID);
        float seed = soilHash(hit.xz + id);
        float angle = id * 2.4 + seed * 1.6;
        float life = t / (0.45 + 0.31 * seed);
        if (life >= 1.0) return;
        vec3 p = hit.xyz;
        vec2 size;
        float roll = angle;
        vec2 dir = vec2(cos(angle), sin(angle));
        if (leaf) {
          p.xz += dir * (6.0 + t * 39.0) + vec2(t * 22.0, t * 7.0);
          p.y += (18.0 + seed * 17.0) * (1.0 - life) + 104.0 * life * (1.0 - life);
          roll += t * (6.0 + seed * 8.0);
          size = vec2(6.0, 1.3 + 2.1 * abs(cos(roll * 1.4)));
          ink = vec4(mix(vec3(0.25,0.24,0.055),vec3(0.76,0.43,0.09),seed), 0.94);
        } else {
          float bare = 1.0 - smoothstep(0.18, 0.57, grassDensity(coverage(hit.xz)));
          float dry = bare * (1.0 - smoothstep(0.15, 0.55, softMud(hit.xz)));
          if (dry < 0.05) return;
          p.xz += dir * (3.0 + life * (10.0 + seed * 17.0)) + vec2(13.0,4.0) * t;
          p.y += 2.0 + life * (8.0 + seed * 13.0);
          size = vec2(1.10, 0.76) * (3.5 + seed * 6.0 + life * 9.0);
          ink = vec4(vec3(0.66,0.46,0.25), dry * (0.125 + 0.085 * seed) * (1.0 - life));
        }
        ink.a *= stepForce[index] * groundFX * (1.0 - smoothstep(0.63, 1.0, life));
        local = position.xy;
        vec4 eye = viewMatrix * vec4(p, 1.0);
        eye.xy += mat2(cos(roll),sin(roll),-sin(roll),cos(roll)) * (local * size);
        gl_Position = projectionMatrix * eye;
      }
    `,
    fragmentShader: /* glsl */ `
      layout(location = 1) out highp vec4 gNormal;
      varying vec4 ink;
      varying vec2 local;
      void main() {
        if (dot(local,local) > 0.24) discard;
        gl_FragColor = ink;
        gNormal = vec4(0.0);
      }
    `,
  });
  material.forceSinglePass = true;
  const mesh = new THREE.Mesh(shape, material);
  mesh.frustumCulled = false;
  return mesh;
}
