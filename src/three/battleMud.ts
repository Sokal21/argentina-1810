// The same depressions control vegetation, old tracks and fresh boot prints.
// Everything is anchored in the ground plane, including the shoreline.
export const hollows = /* glsl */ `
uniform float battleMud;
float hollow(vec2 p) {
  vec2 warp = vec2(soilNoise(p / 64.0), soilNoise(p / 56.0 + 35.0));
  return 0.71 * soilNoise((p + warp * 40.0) / vec2(100.0, 72.0) + 49.0)
       + 0.21 * soilNoise(p / vec2(42.0, 25.0))
       + 0.08 * soilNoise(p / vec2(11.0, 7.0));
}
// Paired grooves, with a narrow ridge of soil on the outer lip.
vec2 furrows(vec2 p) {
  float across = p.y + 0.39 * p.x + 31.0 * sin(p.x * 0.005) + 6.0 * soilNoise(p / 42.0);
  float lane = floor((across + 213.0) / 426.0);
  float bend = 49.0 * sin(p.x * 0.006 + lane * 4.1) + 18.0 * sin(p.x * 0.011 - lane * 2.3);
  float d = abs(abs(across - lane * 426.0 + bend) - 29.0);
  float broken = smoothstep(0.29, 0.60, soilNoise(p / 115.0) * 0.72 + soilNoise(p / 19.0) * 0.28);
  return vec2(1.0 - smoothstep(2.0, 6.0, d), 1.0 - smoothstep(1.0, 3.0, abs(d - 7.0))) * broken;
}

float standingWater(vec2 p) {
  if (regional * battleMud <= 0.0) return 0.0;
  float amount = texture2D(regionDetail, p / soilSpan).r * regional * battleMud;
  return amount > 0.0 ? amount * smoothstep(0.672, 0.688, hollow(p) + furrows(p).x * 0.043) : 0.0;
}
`;

export const mudShader = /* glsl */ `
uniform float mudTime;
uniform vec3 skyReflection;

// A broken line of staggered toe and heel marks crossing the cart tracks.
float bootMarks(vec2 p) {
  vec2 q = mat2(0.8, -0.6, 0.6, 0.8) * p;
  q.x += 16.0 * sin(q.y * 0.014);
  vec2 cell = floor(q / vec2(241.0, 32.0));
  vec2 local = mod(q, vec2(241.0, 32.0)) - vec2(120.5, 16.0);
  local.x += (mod(cell.y, 2.0) - 0.5) * 11.0;
  local += (vec2(soilHash(cell), soilHash(cell + 7.0)) - 0.5) * 6.0;
  float toe = length((local - vec2(0.0, 3.0)) / vec2(4.2, 5.2));
  float heel = length((local + vec2(0.0, 5.0)) / vec2(3.5, 2.6));
  return (1.0 - smoothstep(0.8, 1.18, min(toe, heel))) * smoothstep(0.16, 0.61, soilHash(cell + 1.0));
}

vec3 churnedEarth(vec3 dry, vec2 p, float strength, float chips, float grit) {
  float basin = hollow(p);
  vec2 tracks = furrows(p);
  float mud = smoothstep(0.28, 0.65, basin + 0.12 * (chips - 0.5) + 0.18 * tracks.x);
  vec3 dirt = mix(dry, vec3(0.074, 0.043, 0.027), mud * 0.82);
  dirt *= 1.0 + mud * (floor(grit * 4.0) - 1.5) * 0.15;
  dirt *= 1.0 - 0.56 * tracks.x + 0.29 * tracks.y - 0.53 * bootMarks(p);
  // Dark banks and a thin wet edge, interrupted by clods.
  dirt *= 1.0 - 0.42 * smoothstep(0.61, 0.674, basin);
  float pool = basin + tracks.x * 0.043;
  float water = smoothstep(0.672, 0.688, pool);
  if (water > 0.0) {
    float deep = smoothstep(0.68, 0.8, pool);
    float reflection = soilNoise(p / vec2(76.0, 21.0) + vec2(mudTime * 0.025, 0.0));
    float streak = soilNoise(p / vec2(20.0, 3.8) + vec2(0.0, mudTime * 0.28));
    vec3 sky = skyReflection * (0.11 + 0.055 * floor(reflection * 3.0));
    vec3 puddle = mix(vec3(0.064, 0.048, 0.042), sky, 0.43 + 0.48 * deep);
    puddle += vec3(0.18, 0.17, 0.14) * step(0.84, streak) * step(0.42, reflection);
    puddle += vec3(0.09, 0.08, 0.067) * (1.0 - smoothstep(0.681, 0.702, pool)) * step(0.48, chips);
    float wave = (streak - 0.5) * 2.7 + 0.35 * sin(p.y * 0.27 + mudTime);
    puddle += skyReflection * mirrorStrength * (0.08 + 0.09 * deep);
    float wake = wakeAt(p);
    puddle = mirrored(puddle, earthAt, wave + wake * 2.5, 0.78 + 0.16 * deep);
    puddle = puddle * (1.0 + min(wake, 0.0)) + vec3(0.31, 0.32, 0.32) * max(wake, 0.0);
    dirt = mix(dirt, puddle, water);
  }
  return mix(dry, dirt, strength);
}
`;
