import * as THREE from 'three';
import type { Vec } from '../machi/controller';
import { model } from './figure';
import { ground } from './space';
import { breeze, type Wind } from './wind';

// The roots and the rock are one mesh. The light follows the cyan in its UV map.
const HEIGHT = 386;
const COUNT = 38;

// This tree is a single normalized mesh. Only the high crown and the outstretched
// left bough flex. Sample the same gusts as the surrounding instanced trees.
function swayCrown(material: THREE.Material, wind: Wind): void {
  material.customProgramCacheKey = () => 'arrayan-wind';
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, wind.uniforms);
    shader.vertexShader = breeze + shader.vertexShader.replace('#include <project_vertex>', `
      vec3 world = (modelMatrix * vec4(transformed, 1.)).xyz;
      float tip = smoothstep(.08, .54, -position.x) * smoothstep(.36, .53, position.y);
      float flex = max(tip, smoothstep(.43, .96, position.y));
      float gust = gustAt(mix(modelMatrix[3].xz, world.xz, .55));
      float ripple = sin(world.x * .051 + world.z * .024 - windTime * 3.4);
      float lean = gust * .041 + windPower * (.009 * sin(windTime * 1.6) + .004 * ripple);
      transformed.xz += windDir * lean * flex;
      transformed.y += flex * (tip * lean * .55 + .005 * ripple * windPower);
      #include <project_vertex>
    `);
  };
}

export class Arrayan {
  readonly group = new THREE.Group();
  // Keep both point lights in the scene even when the tree is out of range.
  // Changing the light count invalidates shaders for the whole forest and spells.
  private readonly art = new THREE.Group();
  private readonly lit: THREE.MeshToonMaterial[] = [];
  private readonly rootLight = new THREE.PointLight('#38e4db', 0, 294, 0.55);
  private readonly flies = new THREE.BufferGeometry();
  private time = 0;
  ready = false;
  private readonly moon = new THREE.PointLight('#d3eeff', 0, 350, .55);

  constructor(private readonly spot: Vec, wind: Wind) {
    this.group.name = 'Arrayán de la loma';
    this.group.position.copy(ground(spot.x, spot.y, -4));
    // In front of the trunk, above the glowing steps.
    this.rootLight.position.set(0, 54, 164);
    this.group.add(this.rootLight, this.moon, this.art);
    this.flies.setAttribute('position', new THREE.BufferAttribute(new Float32Array(COUNT * 3), 3));
    this.flies.setAttribute('color', new THREE.BufferAttribute(new Float32Array(COUNT * 3), 3));
    const lights = new THREE.Points(this.flies, new THREE.PointsMaterial({
      vertexColors: true, size: 2, sizeAttenuation: false, blending: THREE.AdditiveBlending,
      depthWrite: false, transparent: true,
    }));
    lights.frustumCulled = false;
    void model('arrayan/3d/arrayan.glb', HEIGHT).then(tree => {
      const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
      swayCrown(depth, wind);
      tree.traverse(node => {
        if (!(node instanceof THREE.Mesh)) return;
        node.customDepthMaterial = depth;
        swayCrown(node.material, wind);
        if (node.material.lightMap) this.lit.push(node.material);
      });
      const leaves = wind.leaves([
        { ...spot, x: spot.x - 184, size: 2.9 },
        { ...spot, x: spot.x - 96, size: 3.5 },
        { ...spot, x: spot.x + 95, size: 3.8 },
      ]);
      leaves.position.copy(this.group.position).negate();
      this.art.add(tree, lights, leaves);
      this.ready = true;
    });
  }

  update(dt: number, centre: Vec, rebirth = 1): void {
    this.art.visible = Math.abs(centre.x - this.spot.x) < 1200 && Math.abs(centre.y - this.spot.y) < 850;
    if (!this.art.visible) {
      this.rootLight.intensity = this.moon.intensity = 0;
      return;
    }
    this.time += dt;
    const t = this.time;
    const pulse = Math.sin(t * 1.65);
    const descent = THREE.MathUtils.smootherstep(rebirth, .09, .49);
    const surge = Math.sin(Math.PI * rebirth) ** 2;
    this.moon.position.set(0, 355 - 294 * descent, 90 + 430 * THREE.MathUtils.smootherstep(rebirth, .32, .59));
    this.moon.intensity = 58 * surge;
    this.rootLight.intensity = 22 + 5 * pulse + 35 * surge;
    for (const material of this.lit) material.lightMapIntensity = 4.5 + 2 * pulse + 9 * surge;
    const { position, color } = this.flies.attributes;
    for (let i = 0; i < COUNT; i++) {
      const phase = i * 2.4;
      const a = phase + t * (0.09 + (i % 4) * 0.025);
      const r = 96 + 65 * Math.sin(phase * 3);
      const h = 45 + (i * 43) % 184 + 15 * Math.sin(t * 0.8 + phase);
      position.setXYZ(i, r * Math.cos(a), h, 75 + 0.63 * r * Math.sin(a));
      const light = Math.pow(0.5 + 0.5 * Math.sin(phase + t * 2), 2);
      color.setXYZ(i, 0.22 * light, light, light);
    }
    position.needsUpdate = color.needsUpdate = true;
  }
}
