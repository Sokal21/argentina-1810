import * as THREE from 'three';
import { flashes, model } from './figure';
import { GuemesSlash } from './guemesSlash';
import { Motion } from './motion';
import { unoutlinedShader } from './pixels';
import { LOOKS } from './realista';
import type { View } from './view';

const { smoothstep } = THREE.MathUtils;
const BLOCK = 10, STRIKE = 19;
const STOP = .055;

// Both blades stop together for a beat. The sparks keep running on the gallery clock.
function poseTime(time: number) {
  return time - THREE.MathUtils.clamp(time - BLOCK/24, 0, STOP);
}

/** Two crossing glints and a spray of hot metal, drawn in one pass.
 * The streaks face the camera but follow the projected velocity of each spark. */
export function clash() {
  const quad = new THREE.PlaneGeometry(2, 2);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setIndex(quad.index);
  geometry.setAttribute('position', quad.attributes.position);
  geometry.instanceCount = 36;
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { age: { value: 0 } },
    vertexShader: `
      uniform float age;
      varying vec2 local;
      varying float heat;
      void main() {
        float i = float(gl_InstanceID);
        vec4 p = modelViewMatrix * vec4(0.,0.,0.,1.);
        float size = length(modelViewMatrix[0].xyz);
        local = position.xy;
        vec2 axis, span;
        if (i < 2.) {
          float a = .43 + i*1.571;
          axis = vec2(cos(a),sin(a));
          heat = 1. - smoothstep(.015,.125,age);
          span = vec2(.22-.065*i,.019) * heat;
          p.z += .025*size;
        } else {
          float a = i*2.4 + .35*sin(i*17.);
          float speed = .65 + 1.65*fract(i*.723);
          float t = min(1.,age/(.20+.21*fract(i*.413)));
          vec3 v = vec3(.52*sin(i*4.),sin(a)+.35,cos(a))*speed;
          vec3 travel = v*age*(1.-age) - vec3(0.,1.75*age*age,0.);
          p.xyz += mat3(modelViewMatrix)*travel;
          vec3 velocity = v*(1.-2.*age) - vec3(0.,3.5*age,0.);
          axis = normalize((mat3(modelViewMatrix)*velocity).xy);
          heat = 1.-t;
          span = vec2(.014+.033*speed*heat,.005+.005*fract(i*.31)) * sqrt(heat);
        }
        p.xy += mat2(axis,vec2(-axis.y,axis.x))*(local*span)*size;
        gl_Position = projectionMatrix*p;
      }`,
    fragmentShader: unoutlinedShader(`
      varying vec2 local;
      varying float heat;
      void main() {
        float edge = abs(local.x)+abs(local.y);
        if (edge >= 1.) discard;
        float core = sqrt(heat)*(1.-.62*edge);
        vec3 gold = mix(vec3(1.,.13,.008),vec3(1.5,.85,.22),core);
        vec3 colour = mix(gold, vec3(2.,1.8,1.),smoothstep(.55,.92,core));
        gl_FragColor = vec4(colour,smoothstep(0.,.37,heat));
      }`),
  }));
  mesh.frustumCulled = false;
  return mesh;
}

/** Gallery sparring partner. Coordinates measured in Güemes heights, +Z ahead.
 * At frame 10 the incoming blade (tajo 17.75) meets his guard at 16% of the edge. */
export class GuemesCounter {
  private readonly group = new THREE.Group();
  private readonly trail: GuemesSlash;
  private readonly enemy: Motion;
  private readonly flash: (strength: number) => void;
  private readonly centre = new THREE.Vector3();
  private readonly sparks = clash();

  static async load(hero: THREE.Group) {
    const opponent = await model(LOOKS.sableador.url, 93);
    return new GuemesCounter(hero, opponent);
  }

  private constructor(private readonly hero: THREE.Group, private readonly opponent: THREE.Group) {
    this.trail = new GuemesSlash(hero, 'contraataque');
    this.enemy = new Motion(opponent);
    this.flash = flashes(opponent);
    this.group.add(opponent, this.sparks);
    this.sparks.position.set(-.028,.714,.366).multiplyScalar(hero.scale.x);
    this.sparks.scale.setScalar(hero.scale.x);
  }

  start(view: View) {
    view.scene.add(this.group);
    view.camera.zoom = .55;
    view.camera.updateProjectionMatrix();
  }

  stop() {
    this.group.removeFromParent();
    this.trail.update(0);
  }

  update(view: View, time: number, dt: number, turn: number, motion: Motion) {
    const pose = poseTime(time), f = pose*24, size = this.hero.scale.x;
    motion.hold('contraataque', pose/motion.seconds('contraataque'));
    const angle = turn - Math.PI*.38;
    this.hero.rotation.y = this.group.rotation.y = angle;
    this.group.position.copy(this.hero.position);
    this.centre.set(0,.61,.48).multiplyScalar(size).applyAxisAngle(THREE.Object3D.DEFAULT_UP,angle);
    // Stop the attack at contact, knock the attacking arm back, then use
    // only the initial stagger from the soldier's fall for the riposte.
    const repel = smoothstep(f, BLOCK+.5, 16);
    const stagger = smoothstep(f, STRIKE, 24);
    const recover = smoothstep(f, 26, 38);
    if (f >= STRIKE && f < 29) {
      this.enemy.hold('muerte', (2+4.3*stagger-2*recover)/49, { blend: .12 });
    } else {
      const cut = 6+11.75*Math.min(1,f/BLOCK)-5.5*repel-6.25*recover;
      this.enemy.hold('tajo',cut/52,{blend:.2});
    }
    this.enemy.update(dt);
    this.opponent.rotation.y = Math.PI + .24*stagger*(1-recover);
    this.opponent.position.set(-.09,0,.927+.085*(1-smoothstep(f,0,9))+.14*stagger-.055*recover).multiplyScalar(size);
    this.flash(f < STRIKE ? 0 : .95*(1-smoothstep(f,STRIKE,STRIKE+4)));
    this.trail.update(pose);
    // A summed frame clock can land a fraction below contact at 24/48 fps.
    const age = time - BLOCK/24 + 1e-7;
    this.sparks.visible = age >= 0 && age < .41;
    this.sparks.material.uniforms.age.value = age;
    if (age >= 0 && age < dt) view.impact(3.1);
    if (f >= STRIKE && poseTime(time-dt)*24 < STRIKE) view.impact(2.8);
    view.follow(this.centre,dt);
  }
}
