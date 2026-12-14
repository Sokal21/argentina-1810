import { BrushIndex, groundSteps } from './groundSteps';
import { rings, spray, WaterSteps } from './waterSteps';
import { Reflections, mirrorShader } from './reflections';
import { hollows, mudShader } from './battleMud';
import { cartRemains, regionMaps } from './regions';
import * as THREE from 'three';
import { ISO_Y } from '../machi/data';
import { vadoDeLasVizcachas } from '../world/maps/vado';
import { extent, middle, PLOT_W, PLOT_H, type WorldMap } from '../world/zones';
import { MODELS, placed } from './buildings';
import type { Look } from './look';

// Marks in plot coordinates. They describe worn ground only, never navigation.
const tracks: [number, number][][] = [
  [[5,46],[8,46.4],[10,46.1],[12,46.4],[14,46.2],[16,46],[19,45.1],[23,45.4],[27,44.5],[31,45],[34,44],[36,43]],
  [[14,46.2],[14.4,45.4],[14,44]],
  [[8,46.4],[7.3,45.4],[7,43.3]],
  [[62,12],[61.8,15],[62,18],[61.4,22],[61,25],[60.3,28],[59.4,31],[60,36]],
  [[70,34],[71,31],[75,28],[79,27],[85,26.8],[89,28],[90,31]],
  [[103,30],[104,27.8],[106,25.4],[109,23],[111,20]],
];

// One low-resolution coverage map shared by terrain and grass. Red is traffic,
// green is contact with a wall or roots, blue marks grass along the wall.
export class Soil {
  private readonly drops: THREE.Points;
  private readonly debris: THREE.Mesh;
  readonly brush = new BrushIndex();
  readonly bootContacts = [new THREE.Vector3(), new THREE.Vector3()];
  private readonly bootShade = new THREE.Uniform(0);
  readonly steps = new WaterSteps();
  readonly reflections: Reflections;
  private readonly ctx: CanvasRenderingContext2D;
  readonly remains?: THREE.Group;
  readonly regions: ReturnType<typeof regionMaps>;
  readonly uniforms: {
    regionPalette: THREE.Uniform<THREE.DataTexture>;
    regionDetail: THREE.Uniform<THREE.DataTexture>;
    groundFX: THREE.Uniform<number>;
    stepKinds: THREE.Uniform<THREE.Vector2[]>;
    stepForce: THREE.Uniform<Float32Array>;
    latestStep: THREE.Uniform<number>;
    stepsInWater: THREE.Uniform<THREE.Vector4[]>;
    battleMud: THREE.Uniform<number>;
    mudTime: THREE.Uniform<number>;
    skyReflection: THREE.Uniform<THREE.Color>;
    regional: THREE.Uniform<number>;
    soilMap: THREE.Uniform<THREE.CanvasTexture>;
    soilSpan: THREE.Uniform<THREE.Vector2>;
    soilLook: THREE.Uniform<THREE.Vector4>;
  };

  constructor(map: WorldMap) {
    const { width, height } = extent(map);
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(width / 8);
    canvas.height = Math.ceil(height / ISO_Y / 8);
    const ctx = this.ctx = canvas.getContext('2d')!;
    ctx.fillStyle = 'black';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.scale(1 / 8, 1 / 8);
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = ctx.lineJoin = 'round';
    if (map.name === vadoDeLasVizcachas.name) {
      for (const path of tracks) {
        ctx.beginPath();
        for (const [i, j] of path) ctx.lineTo((i + 0.5) * PLOT_W, (j + 0.5) * PLOT_H / ISO_Y);
        this.wear(116);
      }
    }
    for (const building of map.buildings ?? []) {
      const site = placed(building);
      if (!site) continue;
      const room = MODELS[building.name].inside;
      const w = room?.walls.long ?? site.long * 0.8, d = room?.walls.deep ?? site.deep * 0.8;
      ctx.save();
      ctx.translate(site.x, site.y / ISO_Y);
      ctx.rotate(-site.turn);
      for (const [pad, colour] of [[40, '#00004c'], [22, '#003a40'], [10, '#008100']] as const) {
        ctx.fillStyle = colour;
        ctx.fillRect(-w / 2 - pad, -d / 2 - pad, w + 2 * pad, d + 2 * pad);
      }
      if (room) {
        ctx.beginPath();
        ctx.moveTo(room.door.x, d / 2);
        ctx.quadraticCurveTo(room.door.x, d / 2 + 62, room.door.x + 30, d / 2 + 132);
        this.wear(room.door.wide * 1.5);
      }
      ctx.restore();
    }
    for (const objective of map.objectives) {
      if (!objective.thing) continue;
      const { x, y } = middle(objective.plot);
      this.root(x, y, 1, false);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.flipY = false;
    texture.generateMipmaps = false;
    texture.minFilter = texture.magFilter = THREE.LinearFilter;
    this.reflections = new Reflections(map);
    this.regions = regionMaps(map);
    if (this.regions.active) this.remains = cartRemains();
    this.uniforms = {
      regionPalette: new THREE.Uniform(this.regions.palette),
      regionDetail: new THREE.Uniform(this.regions.detail),
      groundFX: new THREE.Uniform(1),
      stepKinds: new THREE.Uniform(this.steps.kinds),
      stepForce: new THREE.Uniform(this.steps.force),
      latestStep: this.steps.latest,
      stepsInWater: new THREE.Uniform(this.steps.hits),
      battleMud: new THREE.Uniform(0),
      mudTime: new THREE.Uniform(0),
      skyReflection: new THREE.Uniform(new THREE.Color()),
      regional: new THREE.Uniform(0),
      soilMap: new THREE.Uniform(texture),
      soilSpan: new THREE.Uniform(new THREE.Vector2(canvas.width * 8, canvas.height * 8)),
      soilLook: new THREE.Uniform(new THREE.Vector4()),
    };
    this.drops = spray(coverShader, this.uniforms);
    this.debris = groundSteps(coverShader, this.uniforms, this.steps.hits.length);
    this.reflections.excluded.add(this.drops, this.debris);
  }

  private wear(width: number): void {
    for (const [scale, ink] of [[1.4, 35], [1.05, 54], [0.8, 72], [0.51, 65], [0.24, 30]]) {
      this.ctx.lineWidth = width * scale;
      this.ctx.strokeStyle = 'rgb(' + ink + ',0,0)';
      this.ctx.stroke();
    }
  }

  // Tree proximity, not a GPU shadow readback. Only nearby crowns are
  // considered, with a soft falloff so overlapping trees never stack.
  private readonly crowns = new Map<number, { x: number; z: number; radius: number }[]>();

  canopy(x: number, z: number): number {
    const near = this.crowns.get(Math.floor(x / 128) + 65536 * Math.floor(z / 128));
    let cover = 0;
    if (near) for (const tree of near) {
      const d = (tree.x - x) ** 2 + (tree.z - z) ** 2;
      cover = Math.max(cover, 1 - d / (tree.radius * tree.radius));
    }
    return cover;
  }

  root(x: number, y: number, size: number, tree = true): void {
    if (tree) {
      const crown = { x, z: y / ISO_Y, radius: 72 * size };
      for (let i = Math.floor((x - crown.radius) / 128); i <= (x + crown.radius) / 128; i++) {
        for (let j = Math.floor((crown.z - crown.radius) / 128); j <= (crown.z + crown.radius) / 128; j++) {
          const key = i + 65536 * j;
          const nearby = this.crowns.get(key) ?? [];
          nearby.push(crown);
          this.crowns.set(key, nearby);
        }
      }
    }
    const ctx = this.ctx, z = y / ISO_Y, r = size * 46;
    const shade = ctx.createRadialGradient(x, z, 0, x, z, r);
    shade.addColorStop(0, '#00ff00');
    shade.addColorStop(0.48, '#00882e');
    shade.addColorStop(1, '#000000');
    ctx.fillStyle = shade;
    ctx.fillRect(x - r, z - r, r * 2, r * 2);
  }

  apply(look: Look): void {
    if (this.remains) this.remains.visible = look.regional > 0;
    this.uniforms.regional.value = this.regions.active ? look.regional : 0;
    this.bootShade.value = look.bootShade;
    this.drops.visible = this.steps.hits.some(hit => hit.w <= 0.32);
    this.debris.visible = look.groundFX > 0 && this.steps.hits.some((hit, i) =>
      hit.w <= 0.78 && this.steps.kinds[i].lengthSq() > 0);
    this.uniforms.groundFX.value = look.groundFX;
    this.uniforms.battleMud.value = look.battleMud;
    this.uniforms.mudTime.value = performance.now() / 1000;
    this.uniforms.skyReflection.value.set(look.skyColour);
    this.uniforms.soilLook.value.set(look.soil, look.paths, look.cover, look.pebbles);
  }

  paint(material: THREE.MeshToonMaterial): void {
    material.defines = { ...material.defines, FIELD_GROUND: 1 };
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, this.uniforms, this.reflections.uniforms);
      shader.uniforms.bootShade = this.bootShade;
      shader.uniforms.bootContacts = { value: this.bootContacts };
      shader.vertexShader = 'varying vec3 earthAt;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\nearthAt = position;');
      shader.fragmentShader = 'varying vec3 earthAt;\n' + soilShader + shader.fragmentShader.replace(
        '#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb = paintEarth(diffuseColor.rgb, earthAt) * bootLight(earthAt.xz);');
    };
  }
}

export const coverShader = /* glsl */ `
uniform sampler2D soilMap, regionPalette, regionDetail;
uniform float regional, groundFX;
uniform vec2 soilSpan;
uniform vec4 soilLook;

float soilHash(vec2 p) {
  vec3 q = fract(p.xyx * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float soilNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(soilHash(i), soilHash(i + vec2(1,0)), f.x),
             mix(soilHash(i + vec2(0,1)), soilHash(i + 1.0), f.x), f.y);
}
${hollows}
float softMud(vec2 p) {
  float field = texture2D(regionDetail, p / soilSpan).r * regional * battleMud * soilLook.x;
  return field > 0.0 ? field * smoothstep(0.28, 0.65, hollow(p)) : 0.0;
}
// The midpoint between neighbouring plots is a blend, never a hard border.
vec3 groundPalette(vec2 p) {
  return mix(vec3(1.0), texture2D(regionPalette, p / soilSpan).rgb * (255.0 / 128.0), regional);
}
float scorch(vec2 p) {
  return smoothstep(0.46, 0.72, soilNoise(p / 108.0) * 0.62 + soilNoise(p / 32.0) * 0.38);
}
// These values are shared by the blades and the earth under them.
vec3 coverage(vec2 p) {
  vec3 marks = texture2D(soilMap, p / soilSpan).rgb;
  float broad = soilNoise(p / vec2(122.0, 95.0));
  float broken = soilNoise(p / 39.0 + 12.0);
  float grass = smoothstep(0.29, 0.72, broad * 0.61 + broken * 0.39);
  float road = smoothstep(0.13, 0.94, marks.r + (broken - 0.5) * 0.39) * soilLook.y;
  if (regional > 0.0) {
    vec4 zone = texture2D(regionDetail, p / soilSpan) * regional;
    grass += 0.24 * smoothstep(1.04, 1.3, groundPalette(p).g);
    if (zone.r > 0.0) {
      grass *= 1.0 - zone.r * (0.44 + 0.56 * scorch(p));
      if (battleMud > 0.0) grass *= 1.0 - zone.r * battleMud * smoothstep(0.38, 0.65, hollow(p));
    }
    grass *= 1.0 - zone.b * 0.4;
  }
  return vec3(road, marks.g, min(1.0, grass + marks.b));
}
float grassDensity(vec3 cover) {
  float cluster = smoothstep(0.0, 0.85, cover.z) * (1.0 - cover.x);
  return mix(1.0, (0.08 + 0.92 * cluster) * (1.0 - cover.x), soilLook.x * soilLook.z);
}
`;

const soilShader = coverShader + rings(true) + mirrorShader + mudShader + /* glsl */ `
uniform vec3 bootContacts[2];
uniform float bootShade;
float bootLight(vec2 p) {
  float shade = 0.0;
  for (int i = 0; i < 2; i++) {
    vec2 d = p - bootContacts[i].xy;
    float r = dot(d,d);
    shade = max(shade, bootContacts[i].z * (0.42 * (1.0 - smoothstep(6.0, 90.0, r))
                                        + 0.36 * (1.0 - smoothstep(25.0, 340.0, r))));
  }
  return 1.0 - shade * bootShade;
}
vec3 paintEarth(vec3 base, vec3 world) {
  if (soilLook.x <= 0.0) return base;
  vec2 p = world.xz;
  vec3 field = coverage(p);
  float chips = soilNoise(p / vec2(13.0, 9.0));
  float grit = soilNoise(p / vec2(5.0, 4.0));
  float edge = (chips - 0.5) * 0.32 + (grit - 0.5) * 0.16;
  float grass = floor(clamp(field.z + edge, 0.0, 1.0) * 4.0) * 0.25;
  float wear = floor(clamp(field.x + edge, 0.0, 1.0) * 4.0 + 0.5) * 0.25;
  float wet = (1.0 - smoothstep(-2.5, 3.0, world.y)) * smoothstep(0.37, 0.65, chips * 0.25 + soilNoise(p / 78.0) * 0.75);
  vec3 tint = mix(vec3(1.07, 0.93, 0.92), vec3(0.58, 0.82, 0.66), grass);
  tint = mix(tint, vec3(1.22, 1.02, 1.18), wear);
  tint *= 1.0 - 0.37 * wet - 0.52 * field.y * (1.0 - 0.68 * wear);
  tint *= 1.0 + 0.075 * (floor(chips * 3.0) - 1.0);
  // Tiny chips of stone, lit on top and dark below, concentrated at track edges.
  // Rotate the scattering grid away from the camera axes. Sample the density
  // at each cluster's centre so a colour transition cannot cut a stone in half.
  vec2 scatter = mat2(0.8, 0.6, -0.6, 0.8) * p;
  vec2 cell = floor(scatter / 26.0);
  vec2 off = mod(scatter, 26.0) - 7.0 - 12.0 * vec2(soilHash(cell), soilHash(cell + 4.0));
  vec2 centre = (p - mat2(0.8,-0.6,0.6,0.8) * off) / soilSpan;
  vec2 marks = texture2D(soilMap, centre).rg;
  float shoulder = 1.0 - smoothstep(0.12, 0.55, abs(marks.r - 0.43));
  float chance = 0.026 + 0.34 * shoulder * soilLook.y + 0.18 * marks.g;
  if (soilHash(cell + 9.0) < chance * soilLook.w) {
    float r = 2.3 + 3.4 * soilHash(cell + 8.0);
    vec2 shape = abs(off);
    float dist = max(shape.x, shape.y) + 0.42 * min(shape.x, shape.y);
    float side = off.y * 0.8 - off.x * 0.6;
    if (dist < r) tint = side > 0.6 ? vec3(0.45,0.43,0.49) : vec3(1.26,1.29,1.92);
    if (r > 4.0 && length(off - vec2(-5.0, 4.0)) < 1.9) tint = vec3(0.62,0.58,0.57);
  }
  float amount = 0.0;
  if (regional > 0.0) {
    vec4 zone = texture2D(regionDetail, p / soilSpan) * regional;
    amount = zone.r * battleMud;
    tint *= groundPalette(p);
    if (zone.r > 0.0) {
      float burnt = scorch(p) * zone.r;
      tint = mix(tint, vec3(0.21, 0.23, 0.36) * (0.75 + chips * 0.6), burnt);
      tint += vec3(0.29, 0.34, 0.53) * burnt * step(0.74, grit);
    }
    // Both sides of the worn track have a shallow wheel rut.
    float track = texture2D(soilMap, p / soilSpan).r;
    float rut = 1.0 - smoothstep(0.025, 0.095, abs(track - 0.765 + (chips - 0.5) * 0.084));
    tint *= 1.0 - zone.b * rut * 0.35 * soilLook.y;
    tint *= 1.0 - zone.g * smoothstep(0.42, 0.63, soilNoise(p / 64.0) + edge) * 0.35;
  }
  vec3 painted = base * tint;
  if (amount > 0.0) painted = churnedEarth(painted, p, amount, chips, grit);
  return mix(base, painted, soilLook.x);
}
`;
