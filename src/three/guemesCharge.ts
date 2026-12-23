import { formation, ORDER, PACE, PASS } from '../guemes/charge';
import * as THREE from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { ISO_Y } from '../machi/data';
import { heightAt } from './space';
import { model } from './figure';
import type { Motion } from './motion';
import { groundDust } from './guemesDust';
import { MotionTrail } from './motionTrail';
import { star } from './realista';
import { unlitShader } from './pixels';
import type { View } from './view';

const { smoothstep, lerp } = THREE.MathUtils;
export const CHARGE = 'carga_infernal';
export const CHARGE_TIME = 4.8;
// prepare_horse.py packs the coat in the first nine swatches. Keep the
// original eyes, bridle, saddle, blanket and shoes, even on the grey.
function coat(original: THREE.MeshToonMaterial, colours: string[]) {
  const map = original.map!;
  const image = map.image as ImageBitmap;
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(image,0,0);
  colours.forEach((colour,i) => {
    ctx.fillStyle = '#' + colour;
    ctx.fillRect(i,0,1,1);
  });
  const material = original.clone();
  material.map = new THREE.CanvasTexture(canvas);
  material.map.colorSpace = map.colorSpace;
  material.map.minFilter = material.map.magFilter = THREE.NearestFilter;
  material.map.generateMipmaps = false;
  return material;
}

function riders(mount: THREE.Group) {
  const brown = (mount.getObjectByName('Western_Horse_Body') as THREE.Mesh).material as THREE.MeshToonMaterial;
  const coats = {
    brown,
    black: coat(brown,['100f14','15131b','1c1b23','26242c','32303a','40404b','595867','777786','aaa8ae']),
    white: coat(brown,['524950','837979','a49c99','bcb7b4','d5d1cc','e3ded4','f2eadc','fff4e2','fff9ed','aca29a']),
  };
  const gallop = THREE.AnimationClip.findByName(mount.animations,'Gallop')!;
  return formation.map(slot => {
    const body = clone(mount);
    (body.getObjectByName('Western_Horse_Body') as THREE.Mesh).material = coats[slot.coat];
    const mixer = new THREE.AnimationMixer(body);
    mixer.clipAction(gallop).play();
    const trail = new MotionTrail(body.getObjectByName('Ribbon0')!, 6.5, .28,
      new THREE.Color(1,.004,.001), new THREE.Color(2,.055,.002), 1);
    return { ...slot, body, mixer, trail };
  });
}

// The rear hooves plant near frames 0 and 2, the front pair at 11 and 15
// of a 22-frame stride. Each print stays on the ground as the troop passes.
function hoofbeats(clock: THREE.Uniform<number>) {
  const prints: number[] = [];
  for (const rider of formation) {
    for (let t = -rider.phase; t < CHARGE_TIME; t += .44) {
      for (const [frame, side, reach] of [[0,-10,-28],[2,10,-26],[11,-10,55],[15,10,41]]) {
        const at = t + frame/50;
        if (at < .65 || at > 4.15) continue;
        const z = PACE*(at-PASS)-rider.behind+reach;
        for (let i=0; i<7; i++) prints.push(rider.x+side, z, at, i);
      }
    }
  }
  return groundDust(clock, prints);
}

// A broken, expanding wave on the actual ground plane as the blade drops.
function signal(clock: THREE.Uniform<number>) {
  const wave = new THREE.Mesh(new THREE.PlaneGeometry(800,800),new THREE.ShaderMaterial({
    uniforms: { clock, order: { value: ORDER } },
    transparent:true, depthWrite:false, blending:THREE.AdditiveBlending,
    vertexShader: `
      varying vec2 ground;
      void main() {
        ground=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: unlitShader(`
      uniform float clock, order;
      varying vec2 ground;
      void main() {
        float t=clamp((clock-order+.055)/.82,0.,1.);
        float d=length(ground);
        float front=25.+285.*t*(2.-t);
        if (abs(d-front)>.2*front+58.) discard;
        // Broad lobes travel at different speeds. Keep the small ripples
        // attached to the advancing edge, including across the angle seam.
        float a=atan(ground.y,ground.x);
        float bend=sin(3.*a+1.6*t)+.65*cos(5.*a-2.*t);
        float curl=sin(9.*a+1.7*bend-3.*t);
        float ripple=sin(21.*a+2.4*curl+5.*t)+.5*cos(43.*a-4.*t+bend);
        float r=d-front*(1.+.060*bend+.042*curl+.018*ripple);
        float heat=smoothstep(-.85,.85,cos(7.*a+curl+3.*t)+.48*ripple);
        float width=(10.+24.*t)*(.78+.45*heat);
        float light=1.-smoothstep(0.,width,abs(r));
        float rim=1.-smoothstep(0.,2.+3.*t,abs(r));
        float wake=1.-smoothstep(0.,width*.42,abs(r+width*(.86+.35*curl)));
        float fade=(1.-smoothstep(.13,1.,t))*smoothstep(.0,.09,t);
        float pulse=fade*((.36+.64*heat)*light+heat*rim+.36*heat*wake);
        gl_FragColor=vec4(1.65,.016+rim*heat*.32,.004,pulse);
      }`),
  }));
  wave.rotation.x=-Math.PI/2;
  wave.position.y=1;
  return wave;
}

// One burst at the signal and a wake of glowing sparks behind each poncho.
function aura(clock: THREE.Uniform<number>) {
  const quad = new THREE.PlaneGeometry(2,2);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setIndex(quad.index);
  geometry.setAttribute('position',quad.attributes.position);
  const sources: number[] = [];
  for (let i=0; i<84; i++) sources.push(0,0,i);
  for (const slot of formation) for (let i=0; i<25; i++) sources.push(slot.x,slot.behind,i);
  geometry.setAttribute('source',new THREE.InstancedBufferAttribute(new Float32Array(sources),3));
  geometry.instanceCount = sources.length/3;
  const mesh = new THREE.Mesh(geometry,new THREE.ShaderMaterial({
    uniforms: { clock, order: { value: ORDER }, pass: { value: PASS }, pace: { value: PACE } },
    transparent:true, depthWrite:false, blending:THREE.AdditiveBlending,
    vertexShader: `
      uniform float clock, order, pass, pace;
      attribute vec3 source;
      varying vec2 local;
      varying float light, heat, halo, aroundHero;
      void main() {
        float i=float(gl_InstanceID);
        float seed=fract(sin(i*57.17)*3917.);
        float b=fract(sin(i*7.91)*817.31);
        float t=clock-order;
        vec3 p;
        vec2 size;
        halo = source.z<2. ? 1. : 0.;
        heat = b;
        aroundHero = source.x==0. ? 1. : 0.;
        if (aroundHero>.5) {
          float expand = 1.-pow(1.-clamp(t/1.05,0.,1.),3.);
          float angle = i*2.4+clock*(1.6+seed)+.6*b;
          float r = (26.+44.*b)*(1.-.56*smoothstep(0.,order,clock))+expand*(64.+215.*b);
          p = vec3(r*cos(angle), 5.+seed*(127.+t*112.), r*sin(angle));
          light = smoothstep(.02,.56,clock)*(1.-smoothstep(.06,.64+.75*seed,t));
          size = vec2(1.2+.85*seed)*sqrt(light);
          if (halo>0.) {
            p=vec3(0.,55.,-26.);
            size=vec2(102.+expand*160.);
            light=.34*smoothstep(.0,.7,clock)*(1.-smoothstep(.02,.59,t));
          }
        } else {
          float age = fract(clock*1.84+seed);
          p=vec3(source.x,88.,(clock-pass)*pace-source.y-20.);
          if (halo>0.) {
            p.y-=source.z*63.;
            size=vec2(97.,106.);
            light=.31+.04*sin(18.*clock+i);
          } else {
            p+=vec3(91.*(b-.5),fract(i*.81)*95.-48.+age*41.,-age*222.);
            size=vec2(1.5,3.+3.*seed);
            light=sin(age*3.14159);
          }
        }
        vec4 centre=modelViewMatrix*vec4(p,1.);
        local=position.xy;
        centre.xy+=local*size;
        gl_Position=projectionMatrix*centre;
      }`,
    fragmentShader: unlitShader(`
      varying vec2 local;
      varying float light, heat, halo, aroundHero;
      void main() {
        float a;
        if (halo>.5) a=pow(max(0.,1.-dot(local,local)),3.);
        else if (aroundHero>.5) a=1.-smoothstep(.18,1.,dot(local,local));
        else a=1.-smoothstep(.43,1.,abs(local.x)+abs(local.y));
        if (a*light<.005) discard;
        vec3 colour=halo>.5 ? vec3(1.,.002,.001) : vec3(2.,.005+.36*heat*heat,.003);
        gl_FragColor=vec4(colour,light*a);
      }`),
  }));
  mesh.frustumCulled=false;
  mesh.renderOrder=2;
  return mesh;
}

/** The gallery shot starts on the raised sabre, lets the two wings split
 * around Güemes, then travels with them before returning to the commander. */
export class GuemesCharge {
  private readonly group = new THREE.Group();
  private readonly clock = new THREE.Uniform(0);
  private readonly troop: ReturnType<typeof riders>;
  private readonly centre = new THREE.Vector3();
  private readonly glint = new THREE.Sprite(new THREE.SpriteMaterial({
    map: star(), color: new THREE.Color(3,1.3,.28), transparent: true,
    depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  private readonly wave = signal(this.clock);
  private readonly dust = hoofbeats(this.clock);
  private shadowZoom = 0;
  private readonly edges = document.createElement('div');
  private readonly credit = document.createElement('a');

  static async load() {
    return new GuemesCharge(await model('infernal/3d/montado.glb',111));
  }

  private constructor(mount: THREE.Group) {
    this.troop = riders(mount);
    for (const rider of this.troop) this.group.add(rider.body);
    this.group.add(this.dust,aura(this.clock),this.wave);
    this.edges.style.cssText = 'position:absolute;inset:0;pointer-events:none;opacity:0;background:radial-gradient(ellipse at center,transparent 32%,#8d001620 56%,#d00611a8 88%,#55000cda)';
    this.credit.textContent = 'Western Horse adaptado de vinish.dev (CC BY 4.0)';
    this.credit.href = 'https://vinish.dev/free-3d-models/horses';
    this.credit.target = '_blank';
    this.credit.rel = 'noopener';
    this.credit.style.cssText = 'position:absolute;right:8px;top:6px;color:#cdbfa3;font:11px monospace;text-shadow:0 1px #000';
  }

  start(view: View) {
    view.scene.add(this.group, this.glint, ...this.troop.map(r => r.trail.mesh));
    view.renderer.domElement.parentElement!.append(this.edges,this.credit);
  }

  stop(view: View) {
    this.glint.removeFromParent();
    this.shadowZoom = 0;
    view.fitShadows();
    this.group.removeFromParent();
    this.edges.remove();
    this.credit.remove();
    for (const r of this.troop) {
      r.trail.update(1,false);
      r.trail.mesh.removeFromParent();
    }
  }

  update(view: View, time: number, dt: number, turn: number, hero: THREE.Group, motion: Motion, battle = false) {
    this.clock.value = time;
    const angle = battle ? turn : turn-.54;
    this.group.position.copy(hero.position);
    this.group.rotation.y = angle;
    hero.rotation.y = angle;
    motion.hold('orden_carga',time/motion.seconds('orden_carga'));
    motion.update(dt);

    const gleam = smoothstep(time,.44,.56)*(1-smoothstep(time,.62,.76));
    this.glint.visible = gleam>0;
    if (this.glint.visible) {
      hero.getObjectByName('Empunadura')!.localToWorld(this.glint.position.set(.08,.491,0));
      this.glint.scale.setScalar(20*gleam);
      this.glint.material.rotation = time*3;
    }
    this.wave.visible = time > ORDER-.055 && time < ORDER+.77;
    this.dust.visible = time > .65;
    const advance = PACE*(time-PASS);
    const open = smoothstep(time,.78,1.48)*(1-smoothstep(time,3.55,CHARGE_TIME));
    const track = Math.max(0,advance+46)*smoothstep(time,1.86,2.34)*(1-smoothstep(time,2.75,4.36));
    const pulse = Math.exp(-Math.abs(time-ORDER)*9);
    const rumble = smoothstep(time,.95,1.91)*(1-smoothstep(time,2.93,3.77));
    this.edges.style.opacity = String(.42*open+.55*pulse+.32*rumble);
    this.credit.style.top = innerWidth < 650 ? '62px' : '6px';
    this.group.visible = time<4.3;
    for (const r of this.troop) {
      const z = advance-r.behind;
      r.body.visible = this.group.visible && Math.abs(z-track)<1300;
      if (r.body.visible) {
        const y = battle ? heightAt(hero.position.x + r.x*Math.cos(angle) + z*Math.sin(angle),
          (hero.position.z + z*Math.cos(angle) - r.x*Math.sin(angle))*ISO_Y) - hero.position.y : 0;
        r.body.position.set(r.x,y,z);
        r.mixer.setTime(time+r.phase);
        r.body.updateWorldMatrix(true,true);
      }
      r.trail.update(dt,r.body.visible);
    }
    const cam = view.camera;
    const width = cam.right-cam.left, height = cam.top-cam.bottom;
    // Keep the rear rank below the selector on short landscape screens.
    const short = innerHeight < 520 && innerWidth > innerHeight;
    const portrait = Math.min(width/290,height/(short ? 285 : 252));
    const close = battle ? lerp(1,portrait,smoothstep(time,0,.42)*(1-smoothstep(time,3,3.55))) : portrait;
    const scale = battle ? 1 : view.look.far/.6;
    const wide = Math.min(width/814,height/(short ? 558 : 510));
    // Fit once for the widest shot so the shadows don't end under the flanks.
    const shadowZoom = wide*scale;
    if (this.shadowZoom !== shadowZoom) {
      this.shadowZoom = shadowZoom;
      view.fitShadows(shadowZoom);
    }
    cam.zoom = scale/lerp(1/close,1/wide,open);
    cam.updateProjectionMatrix();
    const pixel = view.look.far/cam.zoom;
    const beat = time*2*Math.PI/.44;
    const shake = rumble*pixel;
    this.centre.set(Math.sin(angle)*track+shake*(1.7*Math.sin(3*beat)+.8*Math.sin(4.6*beat)),
      lerp(48,short ? 96 : 70,open)+shake*(3.2*Math.sin(2*beat)+1.55*Math.sin(3.5*beat)),Math.cos(angle)*track);
    if (time>=ORDER && time-dt<ORDER) view.impact(6);
    this.centre.add(hero.position);
    view.follow(this.centre,dt);
  }
}
