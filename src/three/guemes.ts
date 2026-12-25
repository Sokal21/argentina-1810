import * as THREE from 'three';
import { BOLEO, Boleo } from '../guemes/boleo';
import { Boleadoras } from './boleadoras';
import { MotionTrail } from './motionTrail';
import type { Motion } from './motion';
import { flat } from './paint';
import type { View } from './view';
import type { Dust } from './dust';

const { smoothstep } = THREE.MathUtils;
const TAU = Math.PI*2;
const height = 48;

/** The red bands sit on the aiming plane. Only the struck post recoils. */
function post(x: number) {
  const group = new THREE.Group();
  group.position.x = x;
  const wood = flat(0x915531), red = flat(0xb1281b);
  for (const [y, radius, length, material] of [
    [34, 9, 68, wood], [height, 10, 14, red], [12, 11, 8, wood],
    [38, 10, 3, flat(0xd3a966)], [58, 10, 3, flat(0xd3a966)],
  ] as const) {
    const part = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius+.7, length, 9), material);
    part.position.y = y;
    part.castShadow = true;
    group.add(part);
  }
  return { x, z: 0, radius: 10, group, red, age: 1 };
}

export class GuemesPractice {
  private readonly scene = new THREE.Group();
  private readonly figure: BoleoFigure;
  private readonly targets = [post(148), post(216)];
  private readonly centre = new THREE.Vector3(74, 52, 0);
  private readonly button = document.createElement('button');
  private readonly ray = new THREE.Raycaster();
  private readonly point = new THREE.Vector3();
  private readonly plane = new THREE.Plane(new THREE.Vector3(0,1,0), -height);
  private readonly shot = new Boleo();
  private pointer: number | null = null;
  private active = false;
  private previousFar = 0;
  constructor(private readonly view: View, private readonly body: THREE.Group, private readonly motion: Motion,
    private readonly belt: THREE.Object3D, private readonly dust: Dust) {
    this.figure = new BoleoFigure(body, motion, belt);
    this.scene.add(this.figure.scene, ...this.targets.map(t => t.group));
    this.button.className = 'boleo';
    document.getElementById('tools')!.prepend(this.button);
    this.button.hidden = true;
    const canvas = view.renderer.domElement;
    const angle = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      this.ray.setFromCamera(new THREE.Vector2(2*(e.clientX-r.left)/r.width-1, 1-2*(e.clientY-r.top)/r.height), view.camera);
      const hit = this.ray.ray.intersectPlane(this.plane, this.point);
      return hit ? Math.atan2(hit.x-body.position.x, hit.z-body.position.z) : this.shot.angle;
    };
    for (const el of [canvas, this.button] as HTMLElement[]) {
      el.addEventListener('pointerdown', e => {
        if (!this.active || e.button !== 0 || this.pointer !== null || this.shot.phase !== 'ready') return;
        e.preventDefault();
        el.setPointerCapture(e.pointerId);
        this.pointer = e.pointerId;
        this.shot.press(el === canvas ? angle(e) : this.shot.angle);
      });
      el.addEventListener('pointermove', e => {
        if (this.pointer === e.pointerId && el === canvas) this.shot.aim(angle(e));
      });
      el.addEventListener('pointerup', e => {
        if (this.pointer !== e.pointerId) return;
        if (el === canvas) this.shot.aim(angle(e));
        this.shot.release();
        this.pointer = null;
      });
      el.addEventListener('lostpointercapture', e => {
        if (this.pointer === e.pointerId) this.cancel();
      });
    }
    window.addEventListener('blur', () => this.cancel());
    window.addEventListener('resize', () => { if (this.active) this.frame(); });
    window.addEventListener('keydown', e => {
      if (this.active && e.code === 'Space' && this.pointer === null) {
        e.preventDefault();
        if (!e.repeat) this.shot.press(this.shot.angle);
      }
    });
    window.addEventListener('keyup', e => {
      if (this.active && e.code === 'Space' && this.pointer === null) this.shot.release();
    });
  }

  private cancel() {
    this.pointer = null;
    this.shot.cancel();
  }

  start() {
    this.active = true;
    this.button.hidden = false;
    this.view.renderer.domElement.style.touchAction = 'none';
    this.view.scene.add(this.scene);
    this.previousFar = this.view.look.far;
    this.frame();
    this.shot.angle = Math.PI/2;
    this.motion.hold('mando', 0);
  }

  private frame() {
    const far = Math.max(380*this.view.pixel/innerWidth, 266*this.view.pixel/innerHeight);
    this.view.apply({ ...this.view.look, far });
    this.view.follow(this.centre);
  }

  stop() {
    if (!this.active) return;
    this.active = false;
    this.cancel();
    this.shot.phase = 'ready';
    this.view.renderer.domElement.style.touchAction = '';
    this.button.hidden = true;
    this.belt.visible = true;
    this.view.scene.remove(this.scene);
    this.view.apply({ ...this.view.look, far: this.previousFar });
    this.view.follow(new THREE.Vector3(0,49,0));
    this.figure.reset();
  }

  turn(angle: number) {
    if (this.shot.phase === 'ready') this.shot.angle = angle;
    else this.shot.aim(angle);
  }

  update(dt: number) {
    const s = this.shot;
    const hit = s.update(dt, this.body.position.x, this.body.position.z, this.targets);
    if (hit) {
      hit.age = 0;
      this.view.impact(2.6);
      this.dust.kick(hit.group.position, new THREE.Vector3(Math.sin(s.angle),0,Math.cos(s.angle)), 4);
    }
    for (const t of this.targets) {
      t.age += dt;
      t.group.rotation.z = -.41*Math.sin(26*t.age)*Math.exp(-8*t.age);
      t.red.emissive.setHex(t.age < .105 ? 0xffaa43 : 0);
    }
    const ready = s.phase === 'ready', spin = s.phase === 'spin';
    const label = ready ? 'Mantener · boleadoras' : !spin ? 'Lanzando…' : s.charged ? 'Soltar para lanzar' : 'Cargando…';
    if (this.button.textContent !== label) this.button.textContent = label;
    this.button.classList.toggle('on', spin);
    this.figure.update(dt, s);
    this.view.follow(this.centre, dt);
  }
}

/** Shared throw, from the hand to the first body along the aiming line. */
export class BoleoFigure {
  readonly scene = new THREE.Group();
  private readonly bolas = new Boleadoras();
  private readonly trails = this.bolas.stones.slice(1).map(stone =>
    new MotionTrail(stone, 3, .105, new THREE.Color(0xe88733), new THREE.Color(0xffe6a2), .75));
  private readonly hand: THREE.Object3D;
  private readonly elbow: THREE.Object3D;
  private readonly grip = new THREE.Vector3();
  private readonly point = new THREE.Vector3();
  private readonly path = new THREE.Group();
  private readonly chalk = new THREE.MeshBasicMaterial({ color: 0xffda88, transparent: true });
  private landed = 0;

  constructor(private readonly body: THREE.Group, private readonly motion: Motion,
    private readonly belt: THREE.Object3D) {
    this.hand = body.getObjectByName('L_Hand')!;
    this.elbow = body.getObjectByName('L_Forearm')!;
    this.scene.add(this.bolas.group, ...this.trails.map(t => t.mesh), this.path);
    for (let z = 32; z < BOLEO.range; z += 16) {
      const dash = new THREE.Mesh(new THREE.BoxGeometry(1.5,.5,9), this.chalk);
      dash.position.set(0,1,z);
      this.path.add(dash);
    }
  }

  reset() {
    this.belt.visible = true;
    this.path.visible = false;
    this.bolas.hide();
    for (const trail of this.trails) trail.update(1, false);
  }

  update(dt: number, s: Boleo) {
    const ready = s.phase === 'ready', spin = s.phase === 'spin';
    this.path.position.copy(this.body.position);
    this.path.visible = spin;
    this.chalk.opacity = s.charged ? .9 : .4;
    this.path.rotation.y = this.body.rotation.y = s.angle;
    const cycle = Math.max(0, s.winding-BOLEO.draw)/BOLEO.period;
    if (ready) this.motion.hold('mando', 0);
    else if (spin) this.motion.hold('boleadoras', Math.min(BOLEO.draw,s.winding) + (cycle%1)*BOLEO.period);
    else this.motion.hold('soltar_boleadoras', s.throwing/BOLEO.recovery, { blend: .065 });
    this.motion.update(dt);
    const flight = s.throwing-BOLEO.release;
    this.belt.visible = ready || s.winding < .085;
    if (!s.stopped) this.landed = 0;
    else this.landed += dt;
    if (this.belt.visible || this.landed > .2) this.bolas.hide();
    else {
      if (flight < dt) {
        this.hand.getWorldPosition(this.grip);
        this.elbow.getWorldPosition(this.point);
        this.grip.addScaledVector(this.point.sub(this.grip).normalize(), -5);
      }
      const lift = smoothstep(s.winding, .21, BOLEO.draw);
      const open = smoothstep(flight, 0, .08);
      const detached = smoothstep(flight, 0, .125);
      const d = s.distance;
      this.point.set(this.body.position.x + Math.sin(s.angle)*d, this.body.position.y + height*(1-smoothstep(d, 195, BOLEO.range)),
        this.body.position.z + Math.cos(s.angle)*d);
      this.point.lerp(this.grip, 1-detached);
      if (flight > 0 && !s.stopped) {
        // The extended arm starts ahead of the feet. Never draw the knot
        // sliding backwards as the simulated path catches up with the hand.
        const dx = Math.sin(s.angle), dz = Math.cos(s.angle);
        const lead = (this.grip.x-this.body.position.x)*dx+(this.grip.z-this.body.position.z)*dz;
        const offset = Math.max(0, lead-d)*detached;
        this.point.x += dx*offset;
        this.point.z += dz*offset;
      }
      // Let the cords lag the wrist. Steer the last fraction of the orbit
      // toward a forward tangent without waiting for the next revolution.
      const start = TAU*cycle - .48;
      const releaseArc = Math.PI;
      const predicted = start + releaseArc;
      const correction = Math.atan2(-Math.sin(predicted), Math.cos(predicted));
      // Accelerate through the last half-turn. Limit braking so a late
      // release can't reverse the cords before the weights fan out.
      const phase = start + releaseArc*s.throwing/BOLEO.release
        + Math.max(-.65*releaseArc, correction)*smoothstep(s.throwing,0,BOLEO.release);
      this.bolas.group.scale.setScalar(1-smoothstep(this.landed,.05,.2));
      this.bolas.spin(this.point, s.angle, phase, lift, open);
      this.bolas.group.updateMatrixWorld(true);
    }
    for (const trail of this.trails) trail.update(dt, this.bolas.group.visible && s.winding>.32 && !s.stopped);
  }
}
