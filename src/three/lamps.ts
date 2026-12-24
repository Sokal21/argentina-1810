import * as THREE from 'three';
import type { Look } from './look';
import type { House } from './house';
import { MODELS, placed } from './buildings';
import { ground } from './space';
import type { WorldMap } from '../world/zones';

interface Source {
  at: THREE.Vector3;
  power: number;
  reach: number;
  distance: number;
  fixture?: THREE.Group;
  bulb?: THREE.MeshBasicMaterial;
  house?: House;
}

/**
 * How often the hearth's shadows are drawn again, in times a second: its six faces are a fifth of the
 * calls of a frame by the fire, and at this pace whoever moves there still has their shadow with them.
 */
const HEARTH_HZ = 20;
/** How far past the hearth's reach it may still be seen lit: its mirror image in the water. */
const MIRRORED = 150;

// A constant number of point lights keeps Three's lighting programs stable when
// a bonfire is lit. The sources stay attached to the map, including off camera.
export class Lamps {
  readonly group = new THREE.Group();
  private readonly hearth?: THREE.PointLight;
  private readonly pool = Array.from({ length: 4 }, () => new THREE.PointLight('#ff9b48', 0, 240, 1.2));
  private readonly sources: Source[] = [];
  private readonly seen = new THREE.Frustum();
  private readonly clip = new THREE.Matrix4();
  private readonly lit = new THREE.Sphere();
  /** When the hearth's shadows were last drawn, or -Infinity if they must be at its next sight. */
  private drawn = -Infinity;

  constructor(map: WorldMap, private readonly houses: House[]) {
    // Keep the hearth separate: sorting the pooled lights must never move its shadow.
    if (map.hearth) {
      const fire = this.hearth = new THREE.PointLight('#ff963d', 0, 510, 0.45);
      fire.position.copy(ground(map.hearth.x, map.hearth.y, 62));
      fire.shadow.mapSize.setScalar(256);
      fire.shadow.camera.near = 6;
      fire.shadow.camera.far = fire.distance;
      fire.shadow.camera.updateProjectionMatrix();
      fire.shadow.bias = -0.0005;
      fire.shadow.normalBias = 0.6;
      this.group.add(fire);
    }
    if (map.buildings?.length || map.spots?.some(s => s.fire)) this.group.add(...this.pool);
    let index = 0;
    for (const b of map.buildings ?? []) {
      const place = placed(b);
      if (!place) continue;
      const house = houses[index++];
      const inside = MODELS[b.name].inside;
      const spot = (x: number, y: number, z: number) =>
        house.group.localToWorld(new THREE.Vector3(x, y, z));
      if (inside) {
        const { door, walls } = inside;
        this.fixture(spot(door.x + door.wide / 2 + 15, 69, walls.deep / 2 + 9), place.turn, false, house);
        if (b.name === 'La posada') this.fixture(spot(86, 74, walls.deep / 2 + 7), place.turn, true, house);
      } else if (b.name === 'La fragua') {
        this.fixture(spot(122, 74, 92), place.turn, false, house);
        this.add(spot(-42, 41, 52), 750, 165);
      } else if (MODELS[b.name].embers) this.add(spot(0, 32, 8), 270, 150);
    }
  }

  private add(at: THREE.Vector3, power: number, reach: number): Source {
    const source = { at, power, reach, distance: 0 };
    this.sources.push(source);
    return source;
  }

  bonfire(x: number, y: number): void {
    this.add(ground(x, y, 48), 1650, 275);
  }

  private fixture(at: THREE.Vector3, turn: number, windowPane: boolean, house: House): void {
    const fixture = new THREE.Group();
    fixture.position.copy(at);
    fixture.rotation.y = turn;
    this.group.add(fixture);
    const bulb = new THREE.MeshBasicMaterial({ color: '#ffb24d' });
    const frame = new THREE.MeshBasicMaterial({ color: '#32231d' });
    const w = windowPane ? 34 : 9, h = windowPane ? 32 : 14, d = windowPane ? 4 : 9;
    const box = (width: number, height: number, depth: number, y: number, z: number, mat = frame) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), mat);
      mesh.position.set(0, y, z);
      fixture.add(mesh);
    };
    box(w + 5, h + 5, d, 0, -2);
    box(w, h, d, 0, 0, bulb);
    box(2, h, 1, 0, d / 2 + 0.5);
    box(w + 2, 2, 1, 0, d / 2 + 0.5);
    if (!windowPane) {
      box(3, 9, 3, h / 2 + 6, 0);
      box(3, 3, 22, h / 2 + 10, -10);
    }
    // Keep the light forward of the plaster so the wall retains its texture.
    const light = this.add(fixture.localToWorld(new THREE.Vector3(0, 0, 47)), windowPane ? 115 : 235, 215);
    Object.assign(light, { fixture, bulb, house });
  }

  /** Whether anything within a light's reach may be in view. */
  private lights(light: THREE.PointLight, camera: THREE.Camera): boolean {
    this.seen.setFromProjectionMatrix(this.clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    this.lit.set(light.position, light.distance + MIRRORED);
    return this.seen.intersectsSphere(this.lit);
  }

  update(centre: THREE.Vector3, time: number, look: Look, shadows = look.shadows, camera?: THREE.Camera): number {
    if (this.hearth) {
      const fire = this.hearth;
      fire.intensity = 66 * look.lamps * (1 + look.flicker * (0.6 * Math.sin(time * 7) + 0.4 * Math.sin(time * 13.7)));
      fire.castShadow = shadows && fire.intensity > 0;
      // Skip the six cube faces while nothing it lights is in view, as in a combat room.
      fire.shadow.autoUpdate = false;
      const near = !camera || this.lights(fire, camera);
      if (!near || !fire.castShadow) this.drawn = -Infinity;
      // Half a frame early, so that at 60 a second it is every third and never the fourth.
      const due = Math.abs(time - this.drawn) >= 1 / HEARTH_HZ - 1 / 120;
      // Three needs its map made once, wherever the camera is.
      fire.shadow.needsUpdate = fire.castShadow && (!fire.shadow.map || (near && due));
      if (fire.shadow.needsUpdate) this.drawn = time;
    }
    let inside = 0;
    for (const house of this.houses) inside = Math.max(inside, house.interior);
    for (const source of this.sources) {
      source.distance = source.at.distanceToSquared(centre);
      if (source.fixture) source.fixture.visible = look.lamps > 0 && !source.house?.interior;
    }
    this.sources.sort((a, b) => a.distance - b.distance);
    for (let i = 0; i < this.pool.length; i++) {
      const light = this.pool[i], source = this.sources[i];
      if (!source || !look.lamps) { light.intensity = 0; continue; }
      const t = time + source.at.x;
      const wave = 1 + look.flicker * (0.6 * Math.sin(t * 7) + 0.4 * Math.sin(t * 13.7));
      light.position.copy(source.at);
      light.distance = source.reach;
      light.intensity = source.power * look.lamps * wave * (1 - inside);
      source.bulb?.color.setRGB(2.4, 0.85, 0.16).multiplyScalar(wave * look.lamps);
    }
    return 1 - inside;
  }
}
