import * as THREE from 'three';
import type { Look } from './look';
import { Sparks } from './sparks';

// Where a blow lands: a thin ring that opens out quickly and fades, with a soft glow round it that
// adds light. It is turned to face whoever struck, so it is seen in perspective from wherever the
// blow came, and hidden by what stands in front of it; or, if the look says so, turned to the
// camera. Its numbers are the look's (the panel's "Impacto"), read as each ring is drawn.

export class Impacts {
  readonly group = new THREE.Group();
  private readonly rings: { mesh: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>; glow: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>; t: number; facing: THREE.Quaternion }[] = [];

  private readonly sparks = new Sparks();
  private readonly pool: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>[] = [];

  constructor(private readonly camera: THREE.Camera, private readonly look: () => Look) { this.group.add(this.sparks.mesh); }

  /** A ring opening at `at`, facing toward `from` (whoever struck). */
  spawn(at: THREE.Vector3, from: THREE.Vector3, straw = false): void {
    const look = this.look();
    if (look.combatFX) this.sparks.spawn(at, look.combatFX, straw);
    const ring = (band: number, colour: string, glow: boolean) => {
      const mesh = this.pool.pop() ?? new THREE.Mesh(new THREE.RingGeometry(1 - Math.min(0.95, band), 1, 28), new THREE.MeshBasicMaterial({
        color: colour, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending,
      }));
      const inner = 1 - Math.min(0.95, band);
      if (mesh.geometry.parameters.innerRadius !== inner) {
        mesh.geometry.dispose();
        mesh.geometry = new THREE.RingGeometry(inner, 1, 28);
      }
      mesh.material.forceSinglePass = true;
      mesh.material.color.set(colour);
      mesh.material.blending = glow ? THREE.AdditiveBlending : THREE.NormalBlending;
      mesh.material.opacity = 1;
      mesh.scale.setScalar(1);
      mesh.quaternion.identity();
      mesh.position.copy(at);
      mesh.renderOrder = glow ? 20 : 21;
      return mesh;
    };
    const glow = ring(look.impactGlowBand, look.impactGlowColour, true), mesh = ring(look.impactBand, look.impactColour, false);
    // A ring lies square to its +Z: turned so that points at whoever struck.
    const facing = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), from.clone().sub(at).normalize());
    this.group.add(glow, mesh);
    this.rings.push({ mesh, glow, t: 0, facing });
  }

  update(dt: number): void {
    const look = this.look();
    this.sparks.update(dt);
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const ring = this.rings[i];
      ring.t += dt;
      const k = Math.min(1, ring.t / look.impactLife);
      // Out fast, slowing as it goes; fading over the second half.
      const eased = 1 - (1 - k) * (1 - k);
      const size = look.impactFrom + (look.impactTo - look.impactFrom) * eased, fade = k < 0.5 ? 1 : 1 - (k - 0.5) * 2;
      const turn = look.impactFacesStriker ? ring.facing : this.camera.quaternion;
      ring.mesh.scale.setScalar(size);
      ring.glow.scale.setScalar(size * look.impactGlowWider);
      ring.mesh.quaternion.copy(turn);
      ring.glow.quaternion.copy(turn);
      (ring.mesh.material as THREE.MeshBasicMaterial).opacity = fade;
      (ring.glow.material as THREE.MeshBasicMaterial).opacity = fade * look.impactGlow;
      if (k === 1) {
        this.group.remove(ring.mesh, ring.glow);
        this.rings.splice(i, 1);
        if (this.pool.length < 24) this.pool.push(ring.mesh, ring.glow);
        else for (const piece of [ring.mesh, ring.glow]) {
          piece.geometry.dispose();
          piece.material.dispose();
        }
      }
    }
  }
}
