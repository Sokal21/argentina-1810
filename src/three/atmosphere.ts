import * as THREE from 'three';
import type { Look } from './look';

// The camera is orthographic. Integrate the air between the visible surface and
// the top of a low layer, using the same sun depth map that shades the ground.
export const airUniforms = {
  interior: { value: 0 }, regional: { value: 0 }, regionSpan: { value: new THREE.Vector2(1, 1) },
  regionPalette: { value: null }, regionDetail: { value: null },
  surfaceDepth: { value: null }, sunDepth: { value: null }, sunCaster: { value: null },
  fromClip: { value: new THREE.Matrix4() }, toSun: { value: new THREE.Matrix4() },
  airTint: { value: new THREE.Color() }, rayTint: { value: new THREE.Color() },
  mist: { value: 0 }, drift: { value: 0 }, shafts: { value: 0 }, motes: { value: 0 },
  dustWind: { value: 0 }, ordered: { value: 0 }, hasSun: { value: false },
};

export function updateAir(u: Record<string, THREE.IUniform>, camera: THREE.OrthographicCamera,
  sun: THREE.DirectionalLight, depth: THREE.DepthTexture, look: Look, outdoors: number): void {
  u.interior.value = 1 - outdoors;
  u.surfaceDepth.value = depth;
  u.fromClip.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
  u.sunDepth.value = sun.shadow.map?.depthTexture ?? null;
  u.sunCaster.value = sun.shadow.map?.texture ?? null;
  u.hasSun.value = sun.castShadow && !!u.sunDepth.value;
  u.toSun.value = sun.shadow.matrix;
  u.airTint.value.setStyle(look.mistColour, THREE.LinearSRGBColorSpace);
  u.rayTint.value.setStyle(look.sunColour, THREE.LinearSRGBColorSpace);
  u.mist.value = outdoors * look.mist;
  u.drift.value = look.drift;
  u.shafts.value = outdoors * look.shafts;
  u.motes.value = outdoors * look.motes;
  u.dustWind.value = look.wind;
  u.ordered.value = outdoors * look.ordered;
}

// Included after the finishing pass's noise and Bayer helpers. The dither
// threshold stays on the camera's snapped world grid, never on moving noise.
export const airShader = /* glsl */ `
  uniform float regional, interior;
  uniform vec2 regionSpan;
  uniform sampler2D regionPalette, regionDetail;
  uniform sampler2D surfaceDepth, sunDepth, sunCaster;
  uniform mat4 fromClip, toSun;
  uniform vec3 airTint, rayTint;
  uniform float mist, drift, shafts, motes, ordered, dustWind;
  uniform bool hasSun;

  float sunlight(vec3 p) {
    if (any(lessThan(p, vec3(0.0))) || any(greaterThan(p, vec3(1.0)))) return 1.0;
    return step(p.z - 0.0008, texture2D(sunDepth, p.xy).r);
  }

  // As much, but a body in the way lets it by (shadowMaterials.ts marks them): the air beside a
  // person's shadow is no shaft, and lit as one it glowed along the shadow's edge.
  float beamlight(vec3 p) {
    if (sunlight(p) > 0.0) return 1.0;
    return 1.0 - step(0.5, texelFetch(sunCaster, ivec2(p.xy * vec2(textureSize(sunCaster, 0))), 0).a);
  }

  float bands(float value, float threshold, float levels) {
    return mix(value, floor(value * levels + threshold) / levels, ordered);
  }

  vec3 atmosphere(vec3 col, vec2 at, vec2 grid, float tag) {
    float depth = texture2D(surfaceDepth, at).r;
    if (depth >= 1.0) return col;
    vec3 surface = (fromClip * vec4(vec3(at, depth) * 2.0 - 1.0, 1.0)).xyz;
    vec4 zone = vec4(0.0);
    float localFog = 0.0;
    vec3 fogTint = airTint;
    if (regional > 0.0) {
      vec2 uv = surface.xz / regionSpan;
      vec4 palette = texture2D(regionPalette, uv);
      zone = texture2D(regionDetail, uv) * regional;
      localFog = palette.a * regional;
      // Keep character colours and bright effects readable. The terrain already
      // has its own pigment, so its second pass only supplies the local light.
      float scene = (1.0 - step(1.5, tag)) * (1.0 - smoothstep(0.58, 0.95, col.r));
      vec3 pigment = palette.rgb * (255.0 / 128.0);
      vec3 litColour = col * mix(vec3(1.0), pigment, tag == 1.25 ? 0.12 : 0.42);
      float grey = dot(litColour, vec3(0.3, 0.58, 0.12));
      float cold = smoothstep(1.0, 1.32, pigment.b);
      litColour = mix(litColour, vec3(grey) * vec3(0.90, 0.99, 1.13), cold * 0.46);
      litColour = mix(litColour, vec3(grey) * vec3(0.59, 1.06, 1.17), zone.g * 0.56);
      litColour *= vec3(1.0 - 0.17 * zone.a, 1.0 - 0.05 * zone.a, 1.0 + 0.24 * zone.a);
      // Reuse the filtered region weights: ash, marsh, road and tala forest.
      // Grade in screen colour space, leaving uniforms and faces untouched.
      if (grade > 0.0) {
        vec3 zoneTint = vec3(0.04, 0.06, -0.07);
        zoneTint += zone.r * vec3(-0.08, -0.07, 0.10);
        zoneTint += zone.g * vec3(-0.16, -0.01, 0.19);
        zoneTint += zone.b * vec3(0.04, 0.01, -0.04);
        zoneTint += zone.a * vec3(-0.14, 0.08, 0.02);
        zoneTint += cold * (1.0 - zone.g) * vec3(0.01, -0.11, 0.24);
        float ash = zone.r * (1.0 - 0.7 * smoothstep(0.15, 0.42, col.r - col.g));
        vec3 local = mix(litColour, vec3(grey), 0.38 * ash) * (1.0 + zoneTint);
        litColour = mix(litColour, local, grade);
      }
      col = mix(col, litColour, scene * regional);
      fogTint = mix(airTint, vec3(0.52, 0.66, 0.74), cold * regional * 0.65);
      fogTint = mix(fogTint, vec3(0.38, 0.55, 0.57), zone.g * 0.75);
      fogTint = mix(fogTint, vec3(0.42, 0.44, 0.46), zone.r * 0.8);
    }
    float layer = clamp(145.0 - surface.y, 0.0, 165.0);
    if (layer <= 0.0) return col;
    vec3 segment = normalize(fromClip[2].xyz) * (-layer / 0.5);
    float threshold = bayer(grid);
    float fog = 0.0;
    float lit = 0.0;
    vec3 origin = (toSun * vec4(surface, 1.0)).xyz;
    vec3 span = mat3(toSun) * segment;
    vec2 wind = time * drift * vec2(1.0, 0.28);
    for (int i = 0; i < 10; i++) {
      float t = (float(i) + 0.5) * 0.1;
      vec3 p = surface + segment * t;
      if (mist > 0.0 && p.y < 80.0) {
        float bank = noise((p.xz - wind) * vec2(0.004, 0.009));
        float curl = noise((p.xz + wind * 0.4 + p.y) * 0.023);
        fog += (0.09 + smoothstep(0.28, 0.82, bank * 0.72 + curl * 0.28))
             * exp(-max(p.y, 0.0) * 0.036);
      }
      if (hasSun && shafts > 0.0) lit += beamlight(origin + span * t);
    }
    float low = 1.0 - smoothstep(-3.0, 8.0, surface.y);
    float density = mist * fog * layer / 320.0 * (1.0 + 0.6 * low);
    density *= 1.0 + localFog * 1.35;
    density = mix(density, min(density, 0.32) * 0.85, min(1.0, 1.6 * zone.g));
    float veil = bands(min(0.68, density), threshold, 16.0);
    col = mix(col, fogTint, veil * (1.0 - smoothstep(0.6, 1.0, col.r)));
    if (hasSun && (shafts > 0.0 || ordered > 0.0)) {
      // A small penumbra at shadow boundaries. Keep clear sky and deep shade intact.
      vec2 tap = vec2(2.0, 0.0) / vec2(textureSize(sunDepth, 0));
      float edge = (sunlight(origin + tap.xyy) + sunlight(origin - tap.xyy)
                  + sunlight(origin + tap.yxy) + sunlight(origin - tap.yxy)) * 0.25;
      col *= 1.0 + ordered * 0.14 * (step(threshold, edge) - edge);
      // Only broken sunlight makes shafts. Open fields receive no uniform wash.
      float part = lit * 0.1;
      float beam = shafts * (1.0 + zone.a * 1.15) * min(part, (1.0 - part) * 2.0) * layer / 145.0;
      col += rayTint * bands(beam, threshold, 14.0) * 0.27;
    }
    // Smoke drifts up and across the field. A few embers wink through the ash.
    if (zone.r > 0.0 && surface.y < 98.0) {
      vec2 ground = surface.xz - vec2(0.0, surface.y * 1.732);
      float source = smoothstep(0.61, 0.82, noise(ground / 114.0));
      float smoke = billows((ground - vec2(time * 10.0, -time * 18.0)) / vec2(53.0, 111.0));
      float opacity = source * smoothstep(0.28, 0.8, smoke) * (1.0 - smoothstep(10.0, 98.0, surface.y));
      col = mix(col, vec3(0.37, 0.35, 0.33), zone.r * bands(opacity, threshold, 8.0) * 0.52);
      vec2 ash = floor(grid - vec2(time * 3.0, time * 6.0));
      float spark = step(0.997, hash(ash)) * source * (0.5 + 0.5 * sin(time * 3.5 + ash.x));
      col += vec3(0.78, 0.25, 0.05) * zone.r * spark;
    }
    if (motes > 0.0 && hasSun) {
      // Two independent drifts. Leave gaps between patches, with the occasional
      // pair of grains catching the same light. Keep every step on the pixel grid.
      for (int i = 0; i < 2; i++) {
        float size = i == 0 ? 19.0 : 31.0;
        vec2 speed = i == 0 ? vec2(1.15, 0.32) : vec2(2.45, -0.55);
        // Ground +Z projects down the screen at half scale.
        if (dustWind > 0.0) speed = vec2(speed.x, -0.175 * speed.x) * (0.62 + dustWind);
        vec2 field = floor(grid + 0.5) - floor(time * speed) + float(i) * 73.0;
        vec2 cell = floor(field / size);
        float seed = hash(cell + float(i) * 53.0);
        if (seed > 0.62) continue;
        float phase = hash(cell + 18.0) * 6.283;
        float clock = time * (0.32 + seed * 0.58) + phase;
        vec2 point = 3.0 + (size - 7.0) * vec2(hash(cell + 9.0), hash(cell + 37.0));
        point += vec2(2.2 * sin(clock), 2.5 * cos(clock * 0.73 + phase)) + fract(time * speed);
        vec2 delta = mod(field, size) - floor(point);
        bool flake = i == 1 && seed < 0.14 && delta.x == 1.0 && delta.y == 0.0;
        if (!flake && any(notEqual(delta, vec2(0.0)))) continue;
        float h = 12.0 + 106.0 * hash(cell + 4.0);
        if (h <= surface.y) continue;
        float clusterDensity = noise((cell * size + float(i) * 17.0) * 0.009);
        float fade = smoothstep(0.32, 0.72, clusterDensity) * (0.55 + 0.45 * sin(clock + phase));
        float light = sunlight(origin + span * ((h - surface.y) / layer));
        col += mix(rayTint, vec3(0.62), zone.r) * motes * (1.0 + zone.r) * light * fade * (flake ? 0.21 : 0.19 + seed * 0.57);
      }
    }
    return col;
  }
`;
