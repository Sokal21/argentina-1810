import type { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

// The roof takes 300 ms to open. Follow its actual progress, so reversing at
// the threshold cancels the transient instead of firing a second flash.
export class EyeAdaptation {
  private last = -Infinity;
  private adapted = 0;
  private shade = 0;

  sample(now: number, inside: number, canopy: number): number {
    const dt = now - this.last;
    this.last = now;
    if (dt > 0.6 || dt < 0) {
      this.adapted = inside;
      this.shade = canopy;
    }
    this.adapted += (inside - this.adapted) * (1 - Math.exp(-Math.max(0, dt) / 0.17));
    this.shade += (canopy - this.shade) * (1 - Math.exp(-Math.max(0, dt) / 0.45));
    return 1 + 0.26 * (this.adapted - inside) + 0.034 * this.shade * (1 - inside);
  }
}

// Reuse the half-resolution bright pass and its existing mip chain. Classify
// by colour and intensity so the same treatment works on reflected light.
export function prepareGlow(pass: UnrealBloomPass): void {
  // Three r186 reads the bright image only in the first horizontal blur.
  // Its vertical pass then overwrites this same half-size RGBA16F target.
  // Do this before the first render, while neither target owns GPU storage.
  pass.renderTargetBright = pass.renderTargetsVertical[0];
  const high = pass.materialHighPassFilter;
  high.uniforms.fireGlow = { value: 0 };
  high.uniforms.spiritGlow = { value: 0 };
  high.fragmentShader = `
    uniform sampler2D tDiffuse;
    uniform float luminosityThreshold, smoothWidth, fireGlow, spiritGlow;
    varying vec2 vUv;
    void main() {
      vec4 source = texture2D(tDiffuse, vUv);
      vec3 c = source.rgb;
      float base = smoothstep(luminosityThreshold, luminosityThreshold + smoothWidth, luminance(c));
      if (fireGlow + spiritGlow == 0.0) {
        gl_FragColor = source * base;
        return;
      }
      float warm = smoothstep(0.68, 1.3, c.r) * smoothstep(0.14, 0.55, c.g - c.b);
      float red = smoothstep(0.65, 1.12, c.r) * smoothstep(0.42, 0.8, c.r - max(c.g, c.b))
                * (1.0 - smoothstep(0.12, 0.38, c.g));
      float cyan = smoothstep(0.095, 0.46, min(c.b, c.g)) * smoothstep(0.075, 0.30, c.b - c.r);
      float water = smoothstep(0.70, 1.04, min(c.b, c.g)) * step(c.r, c.b);
      vec3 extra = fireGlow * (warm * vec3(0.84, 0.48, 0.17) + water * vec3(0.12, 0.24, 0.32))
                 + spiritGlow * (red * vec3(1.2, 0.24, 0.14) + cyan * vec3(0.22, 0.84, 1.0));
      gl_FragColor = vec4(c * (base + extra), source.a * base);
    }`;
}
