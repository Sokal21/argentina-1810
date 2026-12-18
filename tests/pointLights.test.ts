import { ShaderChunk } from 'three';
import { expect, it } from 'vitest';
import { skipDarkLights } from '../src/three/pointLights';

it('guards only point lighting, including shadow lookup, before Three unrolls the loop', () => {
  const chunk = ShaderChunk.lights_fragment_begin;
  const shader = skipDarkLights(chunk);
  const start = shader.indexOf('if (pointLight.color != vec3(0.0))');
  const end = shader.indexOf('#pragma unroll_loop_end', start);
  expect(start).toBeGreaterThan(shader.indexOf('pointLight = pointLights[ i ];'));
  expect(shader.slice(start, end)).toMatch(/getPointLightInfo[\s\S]+getPointShadow[\s\S]+RE_Direct[\s\S]+}\s*}\s*$/);
  expect(shader.slice(end)).toBe(chunk.slice(chunk.indexOf('#pragma unroll_loop_end')));
});
