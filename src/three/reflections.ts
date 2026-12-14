import * as THREE from 'three';
import { PLOT_W, type WorldMap } from '../world/zones';
import { waterLevels, WET } from '../world/water';
import { PITCH } from './space';

// One upright view from below for both surfaces. Project each fragment at its
// own elevation so shallow hollows on rolling terrain meet the reflected boots.
export class Reflections {
  readonly excluded = new THREE.Group();
  private camera = new THREE.OrthographicCamera();
  private target = new THREE.WebGLRenderTarget(1, 1, {
    minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
  });
  readonly uniforms = {
    mirrorMap: new THREE.Uniform(this.target.texture),
    mirrorMatrix: new THREE.Uniform(new THREE.Matrix4()),
    mirrorStrength: new THREE.Uniform(0),
  };
  private wet: number[][];

  constructor(map: WorldMap) {
    this.wet = waterLevels(map);
  }

  private nearby(camera: THREE.OrthographicCamera, detail: THREE.DataTexture, mud: number) {
    const { width, data } = detail.image;
    const x = camera.position.x / PLOT_W;
    const z = (camera.position.z - camera.position.y / Math.tan(PITCH)) / PLOT_W;
    const dx = camera.right / PLOT_W + 2;
    const dz = camera.top / Math.sin(PITCH) / PLOT_W + 2;
    for (let j = Math.max(0, Math.floor(z - dz)); j <= z + dz && j < this.wet.length; j++) {
      for (let i = Math.max(0, Math.floor(x - dx)); i <= x + dx && i < this.wet[j].length; i++) {
        if (this.wet[j][i] >= WET || (mud > 0 && data?.[(j * width + i) * 4])) return true;
      }
    }
    return false;
  }

  draw(renderer: THREE.WebGLRenderer, scene: THREE.Scene, eye: THREE.OrthographicCamera,
       w: number, h: number, strength: number, detail: THREE.DataTexture, mud: number) {
    this.uniforms.mirrorStrength.value = 0;
    if (!strength || !this.nearby(eye, detail, mud)) return;
    const camera = this.camera;
    camera.copy(eye, false);
    camera.position.y *= -1;
    camera.rotation.x = PITCH;
    camera.updateMatrixWorld();
    this.uniforms.mirrorMatrix.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.target.setSize(w, h);
    const background = scene.background, previous = renderer.getRenderTarget();
    const alpha = renderer.getClearAlpha(), shadows = renderer.shadowMap.autoUpdate;
    const visible = this.excluded.visible;
    try {
      this.excluded.visible = false;
      scene.background = null;
      renderer.setClearAlpha(0);
      renderer.shadowMap.autoUpdate = false;
      renderer.setRenderTarget(this.target);
      renderer.render(scene, camera);
    } finally {
      renderer.setRenderTarget(previous);
      renderer.shadowMap.autoUpdate = shadows;
      renderer.setClearAlpha(alpha);
      scene.background = background;
      this.excluded.visible = visible;
    }
    this.uniforms.mirrorStrength.value = strength;
  }
}

export const mirrorShader = /* glsl */ `
uniform sampler2D mirrorMap;
uniform mat4 mirrorMatrix;
uniform float mirrorStrength;
vec3 mirrored(vec3 base, vec3 world, float wave, float clarity) {
  if (mirrorStrength <= 0.0) return base;
  vec2 uv = (mirrorMatrix * vec4(world, 1.0)).xy * 0.5 + 0.5;
  uv.x += floor(wave + 0.5) / float(textureSize(mirrorMap, 0).x);
  if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) return base;
  vec4 sampleColour = texture2D(mirrorMap, uv);
  vec3 image = min(sampleColour.rgb, vec3(0.48)) * vec3(0.62, 0.73, 0.83);
  return mix(base, image, sampleColour.a * clarity * mirrorStrength);
}
`;
