import { expect, it } from 'vitest';
import { Vector2, WebGLRenderTarget, type Mesh, type ShaderMaterial, type WebGLRenderer } from 'three';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { EyeAdaptation, prepareGlow } from '../src/three/lightFinish';
import { LOOK, STAGE_14A, STAGE_14B } from '../src/three/look';

it('keeps preview effects optional and restores all four when switching back', () => {
  expect({ ...LOOK, ...STAGE_14B, ...STAGE_14A }).toEqual(LOOK);
  expect(LOOK).toMatchObject({ fireGlow: 0, spiritGlow: 0, roomTone: 0, adaptation: 0 });
});

it('adjusts to a doorway in both directions, without a flash on resume', () => {
  const eye = new EyeAdaptation();
  expect(eye.sample(0, 0, 0)).toBe(1);
  for (let i = 1; i < 18; i++) eye.sample(i/60, i/18, 0);
  expect(eye.sample(0.3, 1, 0)).toBeLessThan(0.92);
  expect(eye.sample(0.8, 1, 0)).toBeCloseTo(1, 1);
  expect(eye.sample(0.9, 0.5, 0)).toBeGreaterThan(1);
  expect(eye.sample(2, 0, 0)).toBe(1);
});

it('limits canopy compensation and suppresses it indoors', () => {
  const eye = new EyeAdaptation();
  expect(eye.sample(0, 0, 1)).toBeCloseTo(1.034);
  expect(eye.sample(1, 1, 1)).toBe(1);
});

it('reuses the bright image only after the horizontal blur has consumed it', () => {
  const bloom = new UnrealBloomPass(new Vector2(640, 360), 0.7, 0.35, 0.92);
  prepareGlow(bloom);
  const input = new WebGLRenderTarget(), output = new WebGLRenderTarget();
  let target: WebGLRenderTarget;
  const writes: WebGLRenderTarget[] = [];
  const renderer = {
    getClearColor() {}, getClearAlpha() { return 1; }, setClearColor() {}, clear() {},
    setRenderTarget(next: WebGLRenderTarget) { target = next; },
    render(quad: Mesh) {
      writes.push(target);
      for (const uniform of Object.values((quad.material as ShaderMaterial).uniforms)) {
        expect(uniform.value).not.toBe(target.texture);
      }
    },
  } as unknown as WebGLRenderer;
  for (const [width, height] of [[640, 360], [853, 481], [1920, 1080]]) {
    bloom.setSize(width, height);
    writes.length = 0;
    bloom.render(renderer, output, input, 0, false);
    expect(writes[0]).toBe(bloom.renderTargetBright);
    expect(writes[1]).toBe(bloom.renderTargetsHorizontal[0]);
    expect(writes[2]).toBe(writes[0]);
    expect(writes[0].width).toBe(Math.round(width / 2));
    expect(writes[0].height).toBe(Math.round(height / 2));
    expect(writes.at(-1)).toBe(input);
  }
  bloom.dispose();
  input.dispose();
  output.dispose();
});
