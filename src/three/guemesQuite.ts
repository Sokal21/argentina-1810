import * as THREE from 'three';
import { LEFT, QUITE_TIME, type Quite } from '../guemes/quite';
import { groundDust } from './guemesDust';

const PUSH = 3, BRAKE = 11;
const DRAG_RATE = 3.45;

// The leading foot brakes in one spot. The other scuffs the ground for
// eight more frames. Keep all its drifting wisps in the same draw.
function bootPrint(braking: boolean) {
  const size = braking ? .46 : .36;
  const clock = new THREE.Uniform(0);
  const prints = [
    -2, 0, 0, 0,    3, -5, .035, 1,
     1, -12, .09, 0,   -3, -16, .14, 1,
     0, 0, 0, 2,    2, -2, .025, 3,    -2, -4, .05, 2,
  ];
  const first = prints.length/4;
  if (!braking) {
    for (let i = 1; i <= BRAKE-PUSH; i++) prints.push(0, 0, i*DRAG_RATE/24, 0);
  }
  const mesh = groundDust(clock, prints, size);
  const stamps = mesh.geometry.getAttribute('stamp') as THREE.InstancedBufferAttribute;
  if (!braking) stamps.setUsage(THREE.DynamicDrawUsage);
  mesh.scale.set(size, size*.59, size);
  mesh.visible = false;
  const start = (braking ? BRAKE : PUSH)/24;
  const rate = braking ? 1.3/(QUITE_TIME-start) : DRAG_RATE;
  return { start, rate, braking, mesh, clock, stamps, first, next:first };
}

export class GuemesQuite {
  private readonly prints = [bootPrint(false), bootPrint(true)];
  private readonly previous = new THREE.Vector3();
  private readonly current = new THREE.Vector3();
  private readonly leftFoot: THREE.Object3D;
  private readonly rightFoot: THREE.Object3D;

  constructor(private readonly body: THREE.Group, scene: THREE.Scene) {
    this.leftFoot = body.getObjectByName('L_Foot')!;
    this.rightFoot = body.getObjectByName('R_Foot')!;
    for (const print of this.prints) scene.add(print.mesh);
  }

  stop() {
    for (const print of this.prints) print.mesh.visible = false;
  }

  update(clip: Quite, time: number, dt: number) {
    for (const print of this.prints) {
      const { start, rate, braking, mesh, clock, stamps } = print;
      if (time < start || time >= QUITE_TIME) {
        mesh.visible = false;
        continue;
      }
      const left = (clip === LEFT) === braking;
      const foot = left ? this.leftFoot : this.rightFoot;
      const elapsed = time-start;
      clock.value = elapsed*rate;
      if (!mesh.visible) {
        mesh.visible = true;
        foot.getWorldPosition(mesh.position);
        mesh.position.y = this.body.position.y;
        mesh.rotation.y = this.body.rotation.y + (left ? -1 : 1)*Math.PI/2;
        print.next = print.first;
        if (!braking) this.previous.set(0,0,0);
      }
      if (braking || dt <= 0 || print.next >= stamps.count) continue;

      // Sample the real boot at animation-frame intervals, even on slower
      // devices. Each puff stays where it was laid down as the foot moves on.
      mesh.worldToLocal(foot.getWorldPosition(this.current));
      while (print.next < stamps.count && stamps.getZ(print.next) <= clock.value) {
        const i = print.next++;
        const t = THREE.MathUtils.clamp(1-(elapsed-stamps.getZ(i)/rate)/dt,0,1);
        stamps.setXY(i, THREE.MathUtils.lerp(this.previous.x,this.current.x,t),
          THREE.MathUtils.lerp(this.previous.z,this.current.z,t));
        stamps.needsUpdate = true;
      }
      this.previous.copy(this.current);
    }
  }
}
