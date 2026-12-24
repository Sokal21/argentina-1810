import * as THREE from 'three';
import { loadingJob } from '../loading';
import { media } from '../media';
import { chance } from '../world/chance';
import type { Plant } from '../world/plants';
import { flat } from './paint';
import { DRAWINGS, SHEET } from './plantAtlas';
import { ground, UPRIGHT } from './space';
import type { Wind } from './wind';

// The plants of open country as their own pixel-art drawings (assets/campo), each on a card. The
// camera never turns, so a card facing it always shows the drawing whole, one of its pixels to one
// of the world's; made of cones and balls they looked cut out of paper. All of them are on one
// sheet, so a patch of every kind is a single draw, of a few triangles a plant.
//
// What a flat card lacks its shader gives it: the light falls on it as on something round, its
// edge broken up by the drawing itself; and its shadow is cast by the same card turned to face the
// sun, so it is the plant's whole shape on the ground and not a sliver.

/** Rows of squares up a card: the wind bends it along them. */
const ROWS = 4;
/** How round the light takes a plant to be, how far it is tipped up to the sky, how much its drawing breaks the light's edge up, and how much each pixel does, like leaves. */
const ROUND = { across: 0.45, up: 0.42, broken: 0.9, leaves: 0.55 };
/** How dark a plant is at its very foot, and how high up that is gone, in world units. */
const FOOT = { dark: 0.62, high: 26 };
/** How far toward the sun a card looks for shadows, clear of its own. */
const CLEAR = 7;

/** A share of the sheet for each plant: left, top, width (backwards if it is mirrored), height; and its size in world units. */
const shape = /* glsl */ `
attribute vec4 drawn;
attribute vec2 spread;
varying vec2 vDrawn;
varying float vAcross;
uniform vec2 sunFlat;
`;
/** The card opened out; for the shadow, square to the sun instead of to the camera. */
const opened = (toSun: boolean) => /* glsl */ `
  vec3 transformed = vec3(position.x * spread.x, position.y * spread.y, 0.0);
  ${toSun ? 'transformed.xz = transformed.x * vec2(sunFlat.y, -sunFlat.x);' : ''}
  vDrawn = drawn.xy + vec2(position.x + 0.5, 1.0 - position.y) * drawn.zw;
  vAcross = position.x * 2.0;
`;

/** How tall the tallest drawing of a kind stands at size 1, in the drawings' pixels. */
export function drawnTall(kind: string): number {
  const { scale, drawings } = DRAWINGS[kind] ?? { scale: 1, drawings: [] };
  return Math.max(0, ...drawings.map(([, , , h]) => h / scale));
}

export class PlantCards {
  private readonly sheet: THREE.Texture;
  private readonly material = flat('#ffffff');
  private readonly shadow: THREE.MeshDepthMaterial;

  constructor(wind: Wind) {
    const finish = loadingJob();
    this.sheet = new THREE.TextureLoader().load(media('campo/3d/plantas.png'), () => finish(), undefined, () => finish(true));
    this.sheet.minFilter = this.sheet.magFilter = THREE.NearestFilter;
    this.sheet.generateMipmaps = false;
    this.sheet.colorSpace = THREE.SRGBColorSpace;
    // Addressed from its top, as the table is written.
    this.sheet.flipY = false;
    this.shadow = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
    // A card has no far side for the sun to cast (Three casts only the back of what is one-sided).
    this.material.shadowSide = THREE.DoubleSide;
    this.paint();
    wind.sway(this.material);
    wind.sway(this.shadow);
  }

  private paint(): void {
    const sheet = { value: this.sheet };
    const cut = 'vec4 ink = texture2D(plantSheet, vDrawn);\n  if (ink.a < 0.5) discard;\n';
    const read = 'uniform sampler2D plantSheet;\nvarying vec2 vDrawn;\nvarying float vAcross;\n';
    this.shadow.customProgramCacheKey = () => 'plant-shadow';
    this.shadow.onBeforeCompile = shader => {
      shader.uniforms.plantSheet = sheet;
      shader.vertexShader = shape + shader.vertexShader.replace('#include <begin_vertex>', opened(true));
      shader.fragmentShader = read + shader.fragmentShader.replace('void main() {', 'void main() {\n  ' + cut);
    };
    this.material.customProgramCacheKey = () => 'plant-card';
    this.material.onBeforeCompile = shader => {
      shader.uniforms.plantSheet = sheet;
      shader.vertexShader = shape + 'uniform float sunRise;\nvarying float vHigh;\n' + shader.vertexShader
        .replace('#include <begin_vertex>', opened(false) + '  vHigh = transformed.y * length(instanceMatrix[1].xyz);\n')
        // Each spot takes the light of the spot of the sun's card that it stands for: moved along
        // the sun's own way onto that card, and clear of it.
        .replace('#include <shadowmap_vertex>', `
          float behind = -(worldPosition.x - instanceMatrix[3].x) * sunFlat.x;
          worldPosition.xyz += vec3(sunFlat.x, sunRise, sunFlat.y) * (behind + ${CLEAR.toFixed(1)});
          #include <shadowmap_vertex>`);
      shader.fragmentShader = read + `varying float vHigh;\nconst vec2 plantTexels = vec2(${SHEET.width.toFixed(1)}, ${SHEET.height.toFixed(1)});\n` + shader.fragmentShader
        .replace('#include <map_fragment>', cut + `  diffuseColor.rgb *= ink.rgb * mix(${FOOT.dark.toFixed(2)}, 1.0, smoothstep(0.0, ${FOOT.high.toFixed(1)}, vHigh));`)
        .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
          float tone = dot(ink.rgb, vec3(0.3, 0.6, 0.1));
          // By the drawing's own pixels, so it goes with the plant.
          float leaf = fract(sin(dot(floor(vDrawn * plantTexels), vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
          normal = normalize(vec3(vAcross * ${ROUND.across.toFixed(2)} , ${ROUND.up.toFixed(2)}, 0.8)
            + vec3(-0.5, 0.5, 0.0) * ((sqrt(tone) - 0.5) * ${ROUND.broken.toFixed(2)} + leaf * ${ROUND.leaves.toFixed(2)}));`)
        // Its own drawing has its outlines: the pixel pass adds none (unoutlinedShader).
        .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n  gNormal = vec4(1.0, 0.0, 0.0, 1.0);');
    };
  }

  /** Whether there is a drawing of this kind of plant to put on a card. */
  static has(kind: string): boolean {
    return kind in DRAWINGS;
  }

  /** A patch of plants of any kinds, each `size` times its drawn size, as one mesh. */
  patch(plants: Plant[]): THREE.InstancedMesh {
    const card = new THREE.PlaneGeometry(1, 1, 1, ROWS).translate(0, 0.5, 0);
    const drawn = new Float32Array(plants.length * 4), spread = new Float32Array(plants.length * 2);
    const mesh = new THREE.InstancedMesh(card, this.material, plants.length);
    const m = new THREE.Matrix4(), still = new THREE.Quaternion(), tint = new THREE.Color();
    let wide = 0, tall = 0;
    plants.forEach((plant, i) => {
      const { scale, drawings } = DRAWINGS[plant.kind];
      const [x, y, w, h] = drawings[Math.floor(plant.which * drawings.length)];
      drawn.set(plant.flipped ? [(x + w) / SHEET.width, y / SHEET.height, -w / SHEET.width, h / SHEET.height]
        : [x / SHEET.width, y / SHEET.height, w / SHEET.width, h / SHEET.height], i * 4);
      const across = w / scale, up = h / scale * UPRIGHT;
      spread.set([across, up], i * 2);
      wide = Math.max(wide, across / 2);
      tall = Math.max(tall, up);
      mesh.setMatrixAt(i, m.compose(ground(plant.x, plant.y), still, new THREE.Vector3().setScalar(plant.size)));
      // No two quite the same colour.
      const k = 0.88 + chance(plant.x, plant.y, 3) * 0.24;
      mesh.setColorAt(i, tint.setRGB(k, k, k));
    });
    card.setAttribute('drawn', new THREE.InstancedBufferAttribute(drawn, 4));
    card.setAttribute('spread', new THREE.InstancedBufferAttribute(spread, 2));
    // As far as any of them reaches, whichever way its card is turned.
    card.boundingBox = new THREE.Box3(new THREE.Vector3(-wide, 0, -wide), new THREE.Vector3(wide, tall, wide));
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.customDepthMaterial = this.shadow;
    return mesh;
  }
}
