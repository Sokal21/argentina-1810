import * as THREE from 'three';
import { glow, star, WARN } from './realista';

const WARNING = { glow: [6, 16], opacity: [0.35, 0.9], star: 42, halo: 56 };

/** A glint that peaks as the attack is released. */
export class AttackGlint {
  readonly group = new THREE.Group();
  private readonly glow = sprite(glow(), WARN.colour);
  private readonly halo = sprite(star(), '#c80e04');
  private readonly star = sprite(star(), '#ff4a30');

  constructor(colour: 'red' | 'amber' = 'red') {
    if (colour === 'amber') {
      this.glow.material.color.set('#ff961f');
      this.halo.material.color.set('#e5660b');
      this.star.material.color.set('#ffe399');
    }
    this.group.add(this.glow, this.halo, this.star);
    this.group.visible = false;
  }

  /** As it is `t` seconds into a warning of `lasts`; shown only while it lasts. Its glow and its glint grow together the whole while, brightest at release. */
  show(at: THREE.Vector3 | null, t: number, lasts: number): void {
    this.group.visible = !!at && t < lasts;
    if (!at || !this.group.visible) return;
    const k = Math.min(1, t / lasts), eased = k * k * (3 - 2 * k);
    this.glow.scale.setScalar(WARNING.glow[0] + (WARNING.glow[1] - WARNING.glow[0]) * eased);
    this.glow.material.opacity = WARNING.opacity[0] + (WARNING.opacity[1] - WARNING.opacity[0]) * eased;
    for (const [ray, size] of [[this.halo, WARNING.halo], [this.star, WARNING.star]] as const) {
      ray.scale.setScalar(size * (0.3 + 0.7 * eased));
      ray.material.opacity = 0.4 + 0.6 * eased;
      ray.material.rotation = k * WARN.turn * 2;
    }
    this.group.position.copy(at);
  }
}

function sprite(map: THREE.Texture, colour: string): THREE.Sprite {
  return new THREE.Sprite(new THREE.SpriteMaterial({ map, color: colour, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }));
}
