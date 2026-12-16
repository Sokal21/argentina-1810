import * as THREE from 'three';
import { model } from './figure';
import { ground } from './space';
import { charRoof } from './yards';
import type { Vec } from '../machi/controller';

import type { WorldMap } from '../world/zones';

export function placeRukas(scene: THREE.Scene, sites: NonNullable<WorldMap['rukas']>) {
  const models = new Map<string, Promise<THREE.Group>>();
  return sites.map(({ x, y, angle, height, variant, yard }) => {
    // Clone the groups while sharing geometry and textures across the settlement.
    const source = models.get(variant) ?? model('ruka/3d/familiar-' + variant + '.glb', 1);
    models.set(variant, source);
    void source.then(template => {
      const house = template.clone();
      house.name = 'ruka-' + variant;
      if (yard === 'burnt') charRoof(house);
      house.scale.multiplyScalar(height);
      house.position.copy(ground(x, y, -5));
      house.rotation.y = angle;
      scene.add(house);
    });
    const length = variant === 'blender' ? 1.02 : 0.84;
    const across = Math.cos(angle), along = Math.sin(angle);
    return { x, y, hw: height * Math.hypot(0.59 * across, length * along),
      hh: height * Math.hypot(0.59 * along, length * across) / 2 };
  });
}

// Same site, light, orientation and ridge height for both exteriors.
export function compareRukas(scene: THREE.Scene, sign: HTMLElement, start: Vec, initial: string) {
  const site = new THREE.Group();
  site.position.copy(ground(start.x - 352, start.y - 146, -4));
  site.rotation.y = 0.78;
  scene.add(site);
  sign.replaceChildren();
  sign.style.pointerEvents = 'auto';
  const variants = ['Tripo', 'Blender'].map(label => {
    const id = label.toLowerCase();
    const button = document.createElement('button');
    button.textContent = label;
    button.style.cssText = 'cursor:pointer;border:none;padding:2px 12px;font:inherit';
    sign.append(button);
    const group = new THREE.Group();
    site.add(group);
    button.onclick = () => select(id);
    void model('ruka/3d/familiar-' + id + '.glb', 220).then(mesh => group.add(mesh))
      .catch(() => { button.textContent = label + ' (error)'; });
    return { id, group, button };
  });
  function select(choice: string) {
    for (const { id, group, button } of variants) {
      group.visible = id === choice;
      button.setAttribute('aria-pressed', String(group.visible));
      button.style.background = group.visible ? '#e0bb79' : 'transparent';
      button.style.color = group.visible ? '#22190e' : '#f0e3c4';
    }
    const url = new URL(location.href);
    url.searchParams.set('ruka', choice);
    history.replaceState(history.state, '', url);
  }
  select(initial);
  const back = document.createElement('a');
  back.href = '?jugar=inti';
  back.textContent = 'Jugar →';
  back.style.cssText = 'color:inherit;margin-left:14px';
  sign.append(back);
  return { x: start.x - 300, y: start.y - 136 };
}
