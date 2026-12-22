import * as THREE from 'three';
import { BALL } from '../bolts';
import { MUSKET } from '../machi/musket';
import { ground, heightAt } from './space';
import { ISO_Y } from '../machi/data';

// What the 2D game draws while the musket is up, stood in 3D: the line of the shot, from the
// barrel out as far as a ball carries, and the ring of the blast round the spot aimed at, a true
// circle on the ground (the 2D game's ellipse is that circle foreshortened). Amber when it can be
// fired, dull when it cannot. Drawn over everything: flat on the ground's lie at the spot, a rise or
// dip under it hid part of it.

export const READY = new THREE.Color('#ffb45a'), SPENT = new THREE.Color('#8a8478');
/** How far above the ground the ring is drawn, so it lies over the ground's own pixels. */
const LIFT = 0.6;
const SEGMENTS = 48;

export class AimMarks {
  readonly group = new THREE.Group();
  private readonly line: THREE.Line;
  private readonly ring: THREE.LineLoop;

  constructor() {
    const lineMaterial = new THREE.LineBasicMaterial({ color: READY, transparent: true, opacity: 0.5, depthWrite: false, depthTest: false });
    this.line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), lineMaterial);
    const points = Array.from({ length: SEGMENTS }, (_, i) => {
      const a = (i / SEGMENTS) * Math.PI * 2;
      return new THREE.Vector3(Math.cos(a) * MUSKET.radius, 0, Math.sin(a) * MUSKET.radius);
    });
    this.ring = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(points),
      new THREE.LineBasicMaterial({ color: READY, transparent: true, opacity: 0.9, depthWrite: false, depthTest: false }));
    this.line.frustumCulled = this.ring.frustumCulled = false;
    this.group.add(this.line, this.ring);
    this.group.visible = false;
  }

  /**
   * Shown while aiming: from the muzzle (in 3D), toward the spot aimed at on the 2D ground.
   * The line runs level from the muzzle as far as a ball carries; the ring lies round the spot.
   */
  show(muzzle: THREE.Vector3 | null, at: { x: number; y: number } | null, ready = true): void {
    this.group.visible = !!(muzzle && at);
    if (!muzzle || !at) return;
    const spot = ground(at.x, at.y, LIFT);
    const way = new THREE.Vector3(spot.x - muzzle.x, 0, spot.z - muzzle.z);
    if (way.lengthSq() < 1e-6) way.set(0, 0, 1);
    way.normalize();
    // The ball's reach is along the ground as it truly is, which the 3D ground is.
    const end = muzzle.clone().addScaledVector(way, BALL.range);
    const positions = this.line.geometry.getAttribute('position') as THREE.BufferAttribute;
    positions.setXYZ(0, muzzle.x, muzzle.y, muzzle.z);
    positions.setXYZ(1, end.x, muzzle.y, end.z);
    positions.needsUpdate = true;
    this.ring.position.copy(spot);
    const colour = ready ? READY : SPENT;
    (this.line.material as THREE.LineBasicMaterial).color.copy(colour);
    (this.ring.material as THREE.LineBasicMaterial).color.copy(colour);
  }
}

/** The ring under whom he is locked onto with the gamepad (R3): Cabral's brass, as wide as Inti's in 2D. */
const LOCK_COLOUR = new THREE.Color('#e2c478'), LOCK_RADIUS = 22;

export class LockRing {
  readonly group = new THREE.Group();
  private readonly ring: THREE.LineLoop;
  private time = 0;

  constructor() {
    const points = Array.from({ length: SEGMENTS }, (_, i) => {
      const a = (i / SEGMENTS) * Math.PI * 2;
      return new THREE.Vector3(Math.cos(a) * LOCK_RADIUS, 0, Math.sin(a) * LOCK_RADIUS);
    });
    this.ring = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(points),
      new THREE.LineBasicMaterial({ color: LOCK_COLOUR, transparent: true, opacity: 0.9, depthWrite: false, depthTest: false }));
    this.ring.frustumCulled = false;
    this.group.add(this.ring);
    this.group.visible = false;
  }

  /** Round where they stand, throbbing as Inti's does; or nowhere. */
  show(at: { x: number; y: number } | null, dt: number): void {
    this.group.visible = !!at;
    if (!at) return;
    this.time += dt;
    this.ring.position.copy(ground(at.x, at.y, LIFT));
    (this.ring.material as THREE.LineBasicMaterial).opacity = 0.65 + 0.35 * Math.sin(this.time * 1000 / 120);
  }
}

/** A narrow decal draped over the terrain. The character and props occlude it. */
export class GroundGuide {
  private readonly canvas = document.createElement('canvas');
  private readonly texture = new THREE.CanvasTexture(this.canvas);
  private readonly geometry = new THREE.PlaneGeometry(1, 1, 48, 4);
  readonly mesh = new THREE.Mesh(this.geometry, new THREE.MeshBasicMaterial({
    map: this.texture, transparent: true, depthWrite: false, toneMapped: false,
  }));
  private lastReach = -1;
  private lastTarget = false;

  constructor() {
    this.canvas.width = 512;
    this.canvas.height = 40;
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.generateMipmaps = false;
    this.texture.minFilter = THREE.LinearFilter;
    this.mesh.material.color.setRGB(1.4, 1.4, 1.4);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  show(x: number, y: number, angle: number, scale: number, reach: number, target: boolean,
    paint: (canvas: HTMLCanvasElement, distance: number) => void): void {
    const distance = Math.round(reach);
    if (distance !== this.lastReach || target !== this.lastTarget) {
      // Reuse the GPU allocation while steering near an edge of the screen.
      if (distance + 40 > this.canvas.width) {
        this.texture.dispose();
        this.canvas.width = THREE.MathUtils.ceilPowerOfTwo(distance + 40);
      }
      this.texture.repeat.x = (distance + 40) / this.canvas.width;
      this.canvas.getContext('2d')!.clearRect(0, 0, this.canvas.width, this.canvas.height);
      paint(this.canvas, distance);
      this.texture.needsUpdate = true;
      this.lastReach = distance;
      this.lastTarget = target;
    }
    const u = Math.cos(angle), v = Math.sin(angle);
    const pos = this.geometry.getAttribute('position'), uv = this.geometry.getAttribute('uv');
    for (let i = 0; i < pos.count; i++) {
      const along = (uv.getX(i) * (distance + 40) - 20) * scale;
      const across = (0.5 - uv.getY(i)) * this.canvas.height * scale;
      const px = x + along * u - across * v, pz = y / ISO_Y + along * v + across * u;
      pos.setXYZ(i, px, heightAt(px, pz * ISO_Y) + 1, pz);
    }
    pos.needsUpdate = true;
    this.mesh.visible = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.geometry.dispose();
    this.mesh.material.dispose();
    this.texture.dispose();
  }
}
