import { skipDarkLights } from './pointLights';
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

// The pixel pass: the world drawn at its own few pixels, with lines along its outlines (where the
// depth jumps) and its creases (where the normal turns). Three's RenderPixelatedPass drew the whole
// scene twice for it, once for its colours and once again for its normals; here every material
// writes its normal beside its colour in the one drawing (a second colour attachment, see
// `writeNormals`), and the scene is drawn once. The lines are found as Three finds them, except
// that only lit surfaces have creases: what has no normal of its own (a sprite, a line, a glow)
// writes none, and no crease is drawn against it.

/**
 * Makes every material write its normal, in view space and packed 0 to 1, as a second output
 * beside its colour, with 1 in the alpha; or, if it has no normal (unlit things: sprites, lines,
 * points, shadows, plain colours), nothing, with 0 in the alpha. Done once, before any material is
 * compiled: Three's shader chunks and libraries are patched where every one of them passes.
 * Where the picture is drawn into has no second attachment (the screen, a shadow map), the
 * output goes nowhere, as GLSL ES 3.0 says.
 */
function writeNormals(): void {
  // Some twenty point lights are always in the scene, most of them out (see lamps.ts).
  for (const lib of [THREE.ShaderLib.toon, THREE.ShaderLib.lambert]) {
    lib.fragmentShader = lib.fragmentShader.replace(
      '#include <lights_fragment_begin>', skipDarkLights(THREE.ShaderChunk.lights_fragment_begin),
    );
  }
  const declare = 'layout(location = 1) out highp vec4 gNormal;\n';
  // The lit materials (toon, lambert, basic and the rest of that family): their shaders include
  // these chunks, the first at the top, the second last in main; and normal_fragment_begin, which
  // defines `normal`, only in those that are lit.
  THREE.ShaderChunk.dithering_pars_fragment = declare + THREE.ShaderChunk.dithering_pars_fragment;
  THREE.ShaderChunk.normal_fragment_begin = THREE.ShaderChunk.normal_fragment_begin + '\n#define PIXELS_LIT\n';
  // Use the same shadowed incident lights as Three's toon shading. Keep the
  // strongest warm light and a quantized specular response for the pixel pass.
  THREE.ShaderChunk.lights_toon_pars_fragment = `
#ifdef FIGURE
  float sunFacing = 0.0;
  float fireFacing = 0.0;
  float glint = 0.0;
  float sheen = 0.0;
#endif
` + THREE.ShaderChunk.lights_toon_pars_fragment.replace('vec3 irradiance = getGradient', `
#ifdef FIGURE
  vec3 power = directLight.color;
  float facing = max(0.0, dot(geometryNormal, directLight.direction));
  float strength = min(1.0, max(power.r, max(power.g, power.b)));
  if (power.r > 2.0 * power.g && power.r > 2.0 * power.b)
    fireFacing = max(fireFacing, facing * strength);
  else sunFacing = max(sunFacing, facing * strength);
  vec3 halfDir = normalize(directLight.direction + geometryViewDir);
  sheen = max(sheen, step(0.08, facing) * step(0.18, strength) * max(0.0, dot(geometryNormal, halfDir)));
  glint = max(glint, strength * step(0.94, dot(geometryNormal, halfDir)) * step(0.05, facing));
#endif
  vec3 irradiance = getGradient`);
  THREE.ShaderChunk.dithering_fragment = THREE.ShaderChunk.dithering_fragment + `
#ifdef PIXELS_LIT
  gNormal = vec4(normalize(normal) * 0.5 + 0.5, 1.0);
  #ifdef FIELD_GROUND
    gNormal.a = 1.25;
  #endif
  #ifdef FIGURE
    // Floating-point alpha: 2 = shade, 3 = sun, 4 = fire. Fractions carry
    // material response in eighths; ordinary lit scenery always has alpha 1.
    float response = 0.0;
    vec3 base = diffuseColor.rgb;
    bool brown = base.r > base.g * 1.45 && base.g > base.b * 1.25;
    if (FIGURE == 2 || FIGURE == 5) response = glint > 0.25 ? 3.0 : 0.0;
    else if (FIGURE == 3 || (brown && base.r < 0.22)) response = glint > 0.25 ? 2.0 : 0.0;
    else if (brown && base.g > 0.07) response = 1.0;
    // Low five bits distinguish the surface and four half-vector bands.
    // All values are exactly representable in the half-float normal target.
    float surface = float(FIGURE);
    if (FIGURE == 1 && brown && base.r < 0.22) surface = 3.0;
    float gleam = step(0.68, sheen) + step(0.84, sheen) + step(0.94, sheen);
    gNormal.a = (fireFacing > 0.23 ? 4.0 : sunFacing > 0.35 ? 3.0 : 2.0) + response * 0.125 + (surface * 4.0 + gleam) / 256.0;
  #endif
#else
  gNormal = vec4(0.0);
#endif
`;
  // The unlit ones that do not pass through those chunks.
  for (const name of ['sprite', 'points', 'dashed', 'shadow'] as const) {
    const lib = THREE.ShaderLib[name];
    if (!lib || lib.fragmentShader.includes('gNormal')) continue;
    lib.fragmentShader = declare + unlit(lib.fragmentShader);
  }
}

/** A fragment shader of something unlit, made to write no normal (ShaderMaterials of the game's own pass through here too). */
export function unlit(fragmentShader: string): string {
  const write = '\n  gNormal = vec4(0.0);\n';
  const at = fragmentShader.indexOf('#include <colorspace_fragment>');
  if (at >= 0) return fragmentShader.slice(0, at) + write + fragmentShader.slice(at);
  const end = fragmentShader.lastIndexOf('}');
  return fragmentShader.slice(0, end) + write + fragmentShader.slice(end);
}

/** A ShaderMaterial of the game's own, unlit: its fragment shader declaring the normal output and writing none. */
export function unlitShader(fragmentShader: string): string {
  return 'layout(location = 1) out highp vec4 gNormal;\n' + unlit(fragmentShader);
}

/**
 * As `unlitShader`, for something that takes no outline: it writes pure red where a normal would go,
 * which no surface facing the camera can write (their blue is always large), even with smoke over it.
 */
export function unoutlinedShader(fragmentShader: string): string {
  const end = fragmentShader.lastIndexOf('}');
  return 'layout(location = 1) out highp vec4 gNormal;\n' + fragmentShader.slice(0, end) + '\n  gNormal = vec4(1.0, 0.0, 0.0, 1.0);\n' + fragmentShader.slice(end);
}

writeNormals();

export class PixelPass extends Pass {
  /** How strongly the creases (lighter) and the outlines (darker) are drawn. */
  get depth(): THREE.DepthTexture { return this.target.depthTexture!; }
  get normals(): THREE.Texture { return this.target.textures[1]; }
  rim = 0;
  highlights = 0;
  fabrics = 0;
  finishDetail = 0;
  ao = 0;
  aoRadius = 14;
  normalEdgeStrength: number;
  depthEdgeStrength: number;
  readonly target: THREE.WebGLRenderTarget;
  private readonly quad: FullScreenQuad;
  private readonly material: THREE.ShaderMaterial;
  private readonly resolution = new THREE.Vector2();
  private pixelSize: number;

  constructor(pixelSize: number, private readonly scene: THREE.Scene, private readonly camera: THREE.OrthographicCamera, options: { normalEdgeStrength?: number; depthEdgeStrength?: number } = {}) {
    super();
    this.pixelSize = pixelSize;
    this.normalEdgeStrength = options.normalEdgeStrength ?? 0.3;
    this.depthEdgeStrength = options.depthEdgeStrength ?? 0.4;
    // The colours and, beside them, the normals; and the depth, for the outlines.
    this.target = new THREE.WebGLRenderTarget(1, 1, { count: 2, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(1, 1) });
    this.material = pixelated();
    this.quad = new FullScreenQuad(this.material);
  }

  dispose(): void {
    this.target.dispose();
    this.material.dispose();
    this.quad.dispose();
  }

  setSize(width: number, height: number): void {
    this.resolution.set(width, height);
    const x = (width / this.pixelSize) | 0, y = (height / this.pixelSize) | 0;
    this.target.setSize(x, y);
    (this.material.uniforms.resolution.value as THREE.Vector4).set(x, y, 1 / x, 1 / y);
  }

  setPixelSize(pixelSize: number): void {
    this.pixelSize = pixelSize;
    this.setSize(this.resolution.x, this.resolution.y);
  }

  render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget): void {
    const u = this.material.uniforms;
    u.rim.value = this.rim;
    u.highlights.value = this.highlights;
    u.fabrics.value = this.fabrics;
    u.finishDetail.value = this.finishDetail;
    u.ao.value = this.ao;
    u.aoRadius.value = this.aoRadius;
    const camera = this.camera;
    u.viewScale.value.set((camera.right - camera.left) / this.target.width,
      (camera.top - camera.bottom) / this.target.height, camera.far - camera.near);
    u.normalEdgeStrength.value = this.normalEdgeStrength;
    u.depthEdgeStrength.value = this.depthEdgeStrength;
    renderer.setRenderTarget(this.target);
    renderer.render(this.scene, this.camera);
    u.tDiffuse.value = this.target.textures[0];
    u.tNormal.value = this.target.textures[1];
    u.tDepth.value = this.target.depthTexture;
    if (this.renderToScreen) renderer.setRenderTarget(null);
    else {
      renderer.setRenderTarget(writeBuffer);
      if (this.clear) renderer.clear();
    }
    this.quad.render(renderer);
  }
}

/** The lines along outlines and creases, as Three's RenderPixelatedPass draws them; creases only between lit surfaces. */
function pixelated(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      rim: { value: 0 },
      highlights: { value: 0 },
      fabrics: { value: 0 }, finishDetail: { value: 0 },
      ao: { value: 0 },
      aoRadius: { value: 14 },
      viewScale: { value: new THREE.Vector3() },
      tDiffuse: { value: null },
      tDepth: { value: null },
      tNormal: { value: null },
      resolution: { value: new THREE.Vector4() },
      normalEdgeStrength: { value: 0 },
      depthEdgeStrength: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse;
      uniform sampler2D tDepth;
      uniform sampler2D tNormal;
      uniform vec4 resolution;
      uniform float normalEdgeStrength;
      uniform float depthEdgeStrength;
      varying vec2 vUv;

      uniform float rim, highlights, fabrics, finishDetail;
      uniform float ao, aoRadius;
      uniform vec3 viewScale;

      // Fixed taps on the pixel grid avoid temporal noise. Orthographic depth is linear.
      float contactShade(float depth, vec3 normal) {
        const vec2 taps[12] = vec2[12](
          vec2(1,0), vec2(-1,0), vec2(0,1), vec2(0,-1),
          vec2(1,1), vec2(-1,1), vec2(1,-1), vec2(-1,-1),
          vec2(2,1), vec2(-1,2), vec2(-2,-1), vec2(1,-2)
        );
        float sum = 0.0;
        for (int i = 0; i < 12; ++i) {
          float stride = i < 4 ? 1.0 : max(1.0, floor(aoRadius / viewScale.x * 0.23 + 0.5));
          vec2 offset = taps[i] * stride;
          vec2 uv = vUv + offset * resolution.zw;
          if (any(lessThan(uv, vec2(0))) || any(greaterThanEqual(uv, vec2(1)))) continue;
          float sampleDepth = texture2D(tDepth, uv).r;
          vec3 delta = vec3(offset, depth - sampleDepth) * viewScale;
          float dist = length(delta);
          // Reject coplanar samples and unrelated silhouettes at different depths.
          sum += max(0.0, dot(normal, delta) / dist - 0.12)
               * (1.0 - smoothstep(aoRadius * 0.35, aoRadius, dist));
        }
        return floor(min(sum / 3.0, 1.0) * 3.0 + 0.5) / 3.0;
      }

      float getDepth(int x, int y) {
        return texture2D(tDepth, vUv + vec2(x, y) * resolution.zw).r;
      }

      // The normal, and in its alpha whether there is one (0: unlit, no creases against it).
      vec4 getNormal(int x, int y) {
        vec4 n = texture2D(tNormal, vUv + vec2(x, y) * resolution.zw);
        return vec4(n.rgb * 2.0 - 1.0, min(n.a, 1.0));
      }

      // The inner pixel of the silhouette, excluding edges hidden by foreground objects.
      bool exposed(int x, int y, float depth) {
        return getDepth(x, y) > depth && texture2D(tNormal, vUv + vec2(x,y) * resolution.zw).a < 1.5;
      }

      float depthEdgeIndicator(float depth) {
        float diff = 0.0;
        diff += clamp(getDepth(1, 0) - depth, 0.0, 1.0);
        diff += clamp(getDepth(-1, 0) - depth, 0.0, 1.0);
        diff += clamp(getDepth(0, 1) - depth, 0.0, 1.0);
        diff += clamp(getDepth(0, -1) - depth, 0.0, 1.0);
        return floor(smoothstep(0.01, 0.02, diff) * 2.) / 2.;
      }

      float neighborNormalEdgeIndicator(int x, int y, float depth, vec4 normal) {
        float depthDiff = getDepth(x, y) - depth;
        vec4 neighborNormal = getNormal(x, y);
        // Edge pixels should yield to faces whose normals are closer to the bias normal.
        vec3 normalEdgeBias = vec3(1., 1., 1.);
        float normalDiff = dot(normal.xyz - neighborNormal.xyz, normalEdgeBias);
        float normalIndicator = clamp(smoothstep(-.01, .01, normalDiff), 0.0, 1.0);
        // Only the shallower pixel should detect the normal edge.
        float depthIndicator = clamp(sign(depthDiff * .25 + .0025), 0.0, 1.0);
        return (1.0 - dot(normal.xyz, neighborNormal.xyz)) * depthIndicator * normalIndicator * normal.a * neighborNormal.a;
      }

      float normalEdgeIndicator(float depth, vec4 normal) {
        float indicator = 0.0;
        indicator += neighborNormalEdgeIndicator(0, -1, depth, normal);
        indicator += neighborNormalEdgeIndicator(0, 1, depth, normal);
        indicator += neighborNormalEdgeIndicator(-1, 0, depth, normal);
        indicator += neighborNormalEdgeIndicator(1, 0, depth, normal);
        return step(0.1, indicator);
      }

      void main() {
        vec4 texel = texture2D(tDiffuse, vUv);
        float depth = 0.0;
        vec4 normal = vec4(0.0);
        if (depthEdgeStrength > 0.0 || normalEdgeStrength > 0.0 || ao > 0.0 || rim > 0.0) {
          depth = getDepth(0, 0);
          normal = getNormal(0, 0);
        }
        float dei = 0.0;
        if (depthEdgeStrength > 0.0) dei = depthEdgeIndicator(depth);
        float nei = 0.0;
        if (normalEdgeStrength > 0.0) nei = normalEdgeIndicator(depth, normal);
        float strength = dei > 0.0 ? (1.0 - depthEdgeStrength * dei) : (1.0 + normalEdgeStrength * nei);
        // What takes no outline (see unoutlinedShader).
        vec4 written = texture2D(tNormal, vUv);
        if (written.b * 4.0 < written.r) strength = 1.0;
        else if (ao > 0.0 && normal.a > 0.5 && depth < 1.0)
          texel.rgb *= 1.0 - ao * contactShade(depth, normal.xyz);
        texel *= strength;
        if (written.a >= 1.5) {
          float packedTag = floor(fract(written.a) * 256.0 + 0.5);
          float response = floor(packedTag / 32.0);
          float surface = floor(mod(packedTag, 32.0) / 4.0);
          float gleam = mod(packedTag, 4.0);
          bool fire = written.a >= 4.0;
          bool sun = written.a >= 3.0;
          vec3 bounce = fire ? vec3(1.0,0.42,0.14) : sun ? vec3(1.0,0.88,0.69) : vec3(0.52,0.72,1.0);
          float top = smoothstep(0.4, 0.83, written.g);
          if (surface == 1.0) {
            // Soft cloth: lift the light-facing folds, retain dark seams.
            float plane = floor(top * 2.99) * 0.5;
            float fold = (sun ? 0.21 : -0.04) + 0.46 * (plane - 0.5);
            texel.rgb *= 1.0 + fabrics * fold;
            float dye = smoothstep(0.006, 0.045, max(texel.b,max(texel.r,texel.g)));
            texel.rgb += fabrics * bounce * plane * dye * (sun ? 0.063 : 0.028);
          }
          // Fade out the old highlight as the directional finish takes over.
          if (response == 3.0) texel.rgb += (1.0 - finishDetail) * highlights * vec3(0.78, 0.76, 0.70);
          if (response == 2.0) texel.rgb += (1.0 - finishDetail) * highlights * vec3(0.10, 0.055, 0.028);
          if (response == 1.0) texel.rgb += highlights * vec3(0.033, 0.012, 0.006);
          if (surface > 1.0 && finishDetail > 0.0) {
            vec3 finish = texel.rgb;
            if (surface == 2.0 || surface == 5.0) {
              vec3 alloy = surface == 5.0 ? vec3(1.0,0.61,0.18) : vec3(0.73,0.88,1.0);
              float band = gleam == 3.0 ? 0.72 : gleam == 2.0 ? 0.36 : gleam == 1.0 ? 0.095 : 0.0;
              // Compress broad white planes so the narrow highlights read as pixels.
              finish = finish / (1.0 + 0.88 * finish) * (0.52 + 0.52 * top)
                     + alloy * (0.045 * top + highlights * band * bounce);
            } else if (surface == 3.0) {
              finish *= vec3(1.1,0.91,0.80);
              finish += bounce * vec3(0.105,0.068,0.039) * highlights * step(2.0, gleam);
            } else if (surface == 6.0) {
              // Keep the spirit's own cyan glow, shape the fur with matte bands.
              finish *= 0.81 + 0.16 * step(0.38, top) + 0.19 * step(0.76, top);
              finish += vec3(0.012, 0.042, 0.052) * top;
            } else if (surface == 4.0) {
              finish *= vec3(1.38,1.05,0.85) * (0.8 + 0.46 * top);
            }
            texel.rgb = mix(texel.rgb, finish, finishDetail);
          }
          if (rim > 0.0 && (exposed(1,0,depth) || exposed(-1,0,depth) ||
                             exposed(0,1,depth) || exposed(0,-1,depth))) {
            if (written.a >= 4.0) texel.rgb += rim * vec3(0.64, 0.085, 0.018);
            else if (written.a >= 3.0) texel.rgb += rim * vec3(0.39, 0.215, 0.065);
            else if (written.g > 0.58) texel.rgb += rim * vec3(0.045, 0.081, 0.15);
          }
        }
        gl_FragColor = texel;
      }
    `,
  });
}
