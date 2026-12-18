import * as THREE from 'three';
import { HUNT, type Baqueano } from '../tropa/baqueano';
import { flashes, model } from './figure';
import { ground } from './space';
import { AttackGlint } from './attackGlint';
import { Dust } from './dust';
import { MotionTrail } from './motionTrail';
import { Motion } from './motion';
import { Boleadoras, plantThrow, throwPose } from './boleadoras';
import { flat } from './paint';

// Ground speed during planted frames, measured at the toes of the
// 96 px Baqueano and the paws of each 43 px dog, before playback scaling.
const STRIDE = { forward: 130, back: 84, walk: 38, trot: 132, gallop: 155 };

// Keep the idle stance under a recoil, a low guarded pose and a shake to recover.
function addStagger(body: THREE.Group, side: number) {
  const idle = body.animations.find(clip => clip.name === 'Idle');
  if (!idle) return;
  const times = [0, .08, .19, .36, .56, .65, .74, .82, .91, 1];
  const nod = [0, -.32, .25, .56, .61, .42, .31, .16, .04, 0];
  const shake = [0, .18, .09, .04, .04, -.31, .29, -.19, .08, 0];
  const tracks = idle.tracks.map(track => {
    const [name,property] = track.name.split('.');
    if (property !== 'quaternion' || !['neck01','neck02','head'].includes(name)) return track;
    const parent = body.getObjectByName(name)?.parent;
    if (!parent) return track;
    const frame = parent.getWorldQuaternion(new THREE.Quaternion());
    const inverse = frame.clone().invert();
    const rest = new THREE.Quaternion().fromArray(track.values);
    const weight = name === 'head' ? .44 : .28;
    const values = times.flatMap((_,i) => {
      const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(
        nod[i]*weight, shake[i]*side*weight, shake[i]*side*weight*.65));
      return inverse.clone().multiply(turn).multiply(frame).multiply(rest).toArray();
    });
    return new THREE.QuaternionKeyframeTrack(track.name,times,values);
  });
  body.animations = [...body.animations,new THREE.AnimationClip('Stagger',1,tracks)];
}

const THROW_FLASH = .30;

export class BaqueanoFigure {
  readonly group = new THREE.Group();
  private readonly bola = new Boleadoras();
  private readonly dust = new Dust();
  private flight?: Baqueano['bola'];
  private landed = Infinity;
  private readonly throwGlint = new AttackGlint('amber');
  private readonly snare = new THREE.Group();
  private readonly knifeGlint = new AttackGlint();
  private readonly knife = new THREE.Group();
  private readonly releasePoint = new THREE.Vector3();
  private readonly knifeTrail = new MotionTrail(this.knife, 6, .16,
    new THREE.Color('#ffa457'), new THREE.Color('#fff5dc'), .88);
  private readonly stoneTrails = this.bola.stones.map(stone => new MotionTrail(stone, 4.5, .14,
    new THREE.Color('#ff7824'), new THREE.Color('#ffcb66'), .64));
  private readonly actors: { warning?: AttackGlint; head?: THREE.Object3D; side: number; body: THREE.Group; m: Motion; flash: (n:number)=>void }[] = [];
  private dropFrom?: THREE.Vector3;
  get ready() { return this.actors.length === 3; }

  constructor(fight: Baqueano) {
    this.dust.group.scale.setScalar(.58);
    this.group.add(this.dust.group,this.bola.group,this.throwGlint.group);
    this.bola.hide();
    const cord = new THREE.TorusGeometry(12,1.6,5,16);
    const leather = flat(0xffbf65);
    for (const side of [-1,1]) {
      const loop = new THREE.Mesh(cord,leather);
      loop.rotation.x = Math.PI/2 + side*.24;
      loop.position.y = 8 + side*2;
      this.snare.add(loop);
    }
    this.group.add(this.snare);
    this.snare.visible = false;
    const blade = new THREE.Mesh(new THREE.ConeGeometry(2.8,27,5),flat(0xeeeecc));
    blade.position.y = 14;
    const guard = new THREE.Mesh(new THREE.BoxGeometry(10,2,3),flat(0xc79247));
    this.knife.add(blade,guard);
    this.group.add(this.knife,this.knifeGlint.group,this.knifeTrail.mesh,...this.stoneTrails.map(t=>t.mesh));
    this.knife.visible = false;
    for (const h of [fight.chief,...fight.dogs]) {
      void model(h.side ? 'baqueano/3d/perro.glb' : 'baqueano/3d/baqueano_animado.glb', h.side ? 43 : 96).then(body => {
        body.visible = false;
        this.group.add(body);
        if (h.side) addStagger(body,h.side);
        const warning = h.side ? new AttackGlint() : undefined;
        if (warning) this.group.add(warning.group);
        this.actors.push({ side:h.side, body, warning, head: body.getObjectByName('head'), m:new Motion(body), flash:flashes(body) });
      });
    }
  }

  update(f: Baqueano, dt: number, hurt: number[]) {
    const c = f.chief;
    const aiming = c.action === 'throw' && c.time < HUNT.release;
    this.snare.visible = !!f.anchor;
    if (f.anchor) {
      this.snare.position.copy(ground(f.anchor.x,f.anchor.y));
      this.snare.scale.setScalar(Math.min(1,f.tangled/.14));
    }
    // Finish the arc even if the simulation stepped past contact between frames.
    this.landed += dt;
    if (this.flight && !f.bola && this.flight.progress >= 1) {
      const { to } = this.flight;
      this.bola.update(this.knife.position, c.facing, HUNT.release, { to, progress: 1 });
      this.landed = 0;
      this.dust.group.position.copy(ground(to.x,to.y));
      const centre = new THREE.Vector3();
      this.dust.cloud(centre);
      for (const stone of this.bola.stones) {
        const out = stone.position.clone().sub(this.dust.group.position).setY(0).normalize();
        this.dust.kick(out.clone().multiplyScalar(22 / this.dust.group.scale.x), out, 1.5);
      }
    }
    this.flight = f.bola;
    this.dust.group.visible = this.landed < 1.2;
    if (this.dust.group.visible) this.dust.update(dt);
    // Let the weights settle into the dirt under the expanding dust.
    if (this.landed < .18) this.bola.group.position.y = -11 * (this.landed / .18) ** 2;
    else {
      this.bola.group.position.y = 0;
      if (!aiming && !f.bola) this.bola.hide();
    }
    for (const {side,body,m,flash,warning,head} of this.actors) {
      const h = side ? f.dogs[side < 0 ? 0 : 1] : c;
      const t = h.time;
      body.position.copy(ground(h.at.x,h.at.y));
      if (side && h.action === 'chase' && f.elapsed > dt && f.elapsed < HUNT.combat + .3) {
        const turn = h.facing - body.rotation.y;
        body.rotation.y += Math.atan2(Math.sin(turn),Math.cos(turn)) * (1-Math.exp(-dt*16));
      } else body.rotation.set(0,h.facing,0);
      body.visible = true;
      flash(hurt[h.side+1]);
      switch(h.action) {
        case 'throw': plantThrow(body, t); m.hold('tiro',throwPose(t),{blend:.12}); break;
        case 'knife': {
          // Trimmed Throw Object: frame 16 of 54 is the forward snap of the wrist.
          const frame = t < HUNT.knifeRelease ? 16*t/HUNT.knifeRelease
            : 16 + 38*(t-HUNT.knifeRelease)/(HUNT.knifeTime-HUNT.knifeRelease);
          m.hold('arrojar',frame/54,{blend:.11});
          break;
        }
        case 'slash': m.hold('facon',t/HUNT.slashTime,{blend:.06}); break;
        case 'walk':
          if (Math.abs(h.speed) < 1) m.play('reposo_mixamo', { blend: .1 });
          else if (h.speed < 0) m.play('caminata_atras', { pace: -h.speed / STRIDE.back, blend: .1 });
          else m.play('caminata_mixamo', { pace: h.speed / STRIDE.forward, blend: .1 });
          break;
        case 'kneel': m.hold('rodillas', t<1.2 ? t/2.66 : .45+.55*((t-1.2)%1.5)/1.5,{blend:.28}); break;
        case 'chase': case 'return':
          if (h.speed < 1) m.play('Idle', { blend: .08 });
          else if (h.speed < 62) m.play('Walk', { pace: h.speed / STRIDE.walk, blend: .08 });
          else if (h.speed < 145) m.play('Trot', { pace: h.speed / STRIDE.trot, blend: .08 });
          else m.play('Gallop', { pace: h.speed / STRIDE.gallop, blend: .07 });
          break;
        case 'stagger':
          m.hold('Stagger',t/HUNT.stagger,{blend:.07});
          break;
        case 'bite': m.play('Bite',{once:true,lasts:HUNT.biteTime,blend:.05}); break;
        case 'dead': m.play('Death_Fast',{once:true,blend:.1}); break;
        case 'lie': if (t<1) m.play('Lie_Down',{once:true,lasts:1}); else m.play('Lie_Idle'); break;
        default: m.play(h.side?'Idle':'reposo_mixamo');
      }
      m.update(dt);
      if (warning) {
        const at = h.action === 'bite' && t < HUNT.biteHit
          ? (head ?? body).getWorldPosition(warning.group.position) : null;
        if (at) at.y += head ? 12 : 48;
        warning.show(at, t + .24, HUNT.biteHit + .24);
        continue;
      }
      const hand = body.getObjectByName('R_Hand');
      if (!hand) continue;
      hand.getWorldPosition(this.knife.position);
      this.knife.visible = f.knifeDrawn && body.visible && h.action !== 'throw';
      this.knife.rotation.set(0,h.facing,0);
      this.knife.rotateX(1.1);
      if (h.action === 'slash') this.knife.rotateZ(1.2*Math.cos(t/HUNT.slashTime*Math.PI));
      const throwing = h.action === 'knife';
      if (throwing && t < HUNT.knifeRelease) this.releasePoint.copy(this.knife.position);
      const width = f.blade ? 1.35 : 1;
      this.knife.scale.set(width,1,width);
      this.knifeGlint.show(throwing || h.action === 'slash' ? this.knife.position : null,t,throwing ? HUNT.knifeRelease : HUNT.slashHit);
      if (throwing && t >= HUNT.knifeRelease) {
        const blade = f.blade;
        this.knife.visible = !!blade;
        if (blade) {
          const k = Math.min(1,blade.travelled/74);
          this.knife.position.lerpVectors(this.releasePoint,ground(blade.at.x,blade.at.y,46),k);
          this.knife.rotation.set(0,blade.heading,0);
          this.knife.rotateX(1.1 + .47*k);
        }
      }
      const windup = t - (HUNT.release - THROW_FLASH);
      this.throwGlint.show(aiming && windup >= 0 ? this.knife.position : null, windup, THROW_FLASH);
      if (aiming || f.bola) this.bola.update(this.knife.position, c.facing, t, f.bola);
      if (f.fallen && f.knifeDrawn) {
        this.dropFrom ??= this.knife.position.clone();
        const k = Math.min(1, f.fallen / .42);
        this.knife.position.copy(this.dropFrom).lerp(ground(h.at.x+32,h.at.y+15,3),k);
        this.knife.position.y += 56*k*(1-k);
        this.knife.rotation.set(Math.PI/2,0,.8+Math.PI*2*k);
      }
    }
    if (f.blade) this.knife.updateWorldMatrix(true,false);
    this.knifeTrail.update(dt,!!f.blade);
    const spinning = !!f.bola || this.landed === 0;
    if (spinning) this.bola.group.updateWorldMatrix(true,true);
    for (const trail of this.stoneTrails) trail.update(dt,spinning);
  }
}
