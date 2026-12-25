import * as THREE from 'three';
import { ISO_Y } from '../machi/data';
import { SHOT } from '../bolts';
import { vadoDeLasVizcachas as map } from '../world/maps/vado';
import { View } from '../three/view';
import { controls as preferences, fx } from '../fx/settings';
import { quality, STEPS } from '../quality';
import { seenThrough } from '../three/xray';
import { raiseCountry } from '../three/world';
import { roomLight } from '../three/house';
import { ground, onTheGround, UPRIGHT } from '../three/space';
import { sunCursor } from '../three/cursor';
import { flashes, model } from '../three/figure';
import { GuemesQuite } from '../three/guemesQuite';
import { evading, quite, travelAt, QUITE_TIME } from './quite';
import { wrap } from './steering';
import { GuemesWalk } from '../three/guemesWalk';
import { Motion } from '../three/motion';
import { Boleadoras } from '../three/boleadoras';
import { BoleoFigure } from '../three/guemes';
import { GuemesSlash } from '../three/guemesSlash';
import { clash } from '../three/guemesCounter';
import { chargeHits } from './charge';
import { GuemesCharge, CHARGE_TIME } from '../three/guemesCharge';
import { Impacts } from '../three/impact';
import { Royalists } from '../three/realista';
import { Shots } from '../three/shot';
import { Boleo } from './boleo';
import { controls, type Skill } from './controls';
import { alongGround, touch } from '../touch';
import { Temple } from './temple';
import { KINDS } from '../tropa/brain';
import { Tutorial } from '../tutorial';
import { practiceGains } from '../lessons';
import { centre, distance, facing, Field, inArc, Soldier, waves } from './battle';

const LIFE = 18;
const BLOCK = 10/24, RIPOSTE = 19/24;
const cooldowns = { slash:0, guard:2, dodge:1.35, throw:2.5, charge:0 };

function progress(percent: number, label: string) {
  const bar = document.getElementById('loading-track')!;
  bar.style.setProperty('--loaded', percent+'%');
  bar.setAttribute('aria-valuenow', String(percent));
  document.getElementById('loading-percent')!.textContent = percent+'%';
  document.getElementById('loading-label')!.textContent = label;
}

/** A standalone encounter. Never open a campaign save or write a victory into Cabral's story. */
export async function startBattle() {
  const training = new URLSearchParams(location.search).get('tutorial') === '1';
  let guide: Tutorial | undefined;
  while (!innerWidth || !innerHeight) await new Promise(next => requestAnimationFrame(next));
  progress(10, map.name);
  const root = document.getElementById('world')!;
  root.hidden = false;
  document.body.style.cursor = sunCursor();
  View.economise(STEPS[quality].economy);
  const view = new View(root);
  const base = view.look;
  function effectsChanged() {
    view.apply({ ...view.look,
      grain: fx.grain ? .14 : base.grain,
      light: fx.light ? base.light + .16 : base.light,
      scanlines: fx.crt ? .27 : base.scanlines,
      bulge: fx.crt ? .045 : base.bulge,
    });
  }
  const fit = () => view.apply({ ...view.look, far:Math.max(478*view.pixel/innerWidth, 382*view.pixel/innerHeight) });
  fit();
  window.addEventListener('resize',fit);
  const troops = new Royalists(['sableador','sargento']);
  const assets = Promise.all([
    model('guemes/3d/guemes_animado.glb',98),
    model('guemes/3d/sable.glb',1/UPRIGHT),
    GuemesCharge.load(), troops.loaded,
  ]);
  const country = raiseCountry(map);
  view.wind = country.wind;
  view.soil = country.soil;
  view.lamps = country.lamps;
  view.tallest = country.tallest;
  view.scene.add(country.group,roomLight(),troops.group);
  const field = new Field(country.feet);
  progress(48, 'Reuniendo a los Infernales');
  const [body,sable,charge] = await assets;
  const flash = flashes(body);
  const belt = new Boleadoras();
  belt.hang();
  belt.group.scale.setScalar(.0037);
  body.getObjectByName('Cinto')!.add(belt.group);
  body.getObjectByName('Empunadura')!.add(sable);
  // Draw the hero with the other figures, after their occlusion silhouettes.
  // Attach the transparent slash effects only after the opaque equipment.
  seenThrough(body);
  const slash = new GuemesSlash(body), counter = new GuemesSlash(body,'contraataque');
  const motion = new Motion(body);
  const walk = new GuemesWalk(body,motion);
  const quiteDust = new GuemesQuite(body,view.scene);
  let dodge: ReturnType<typeof quite>;
  const temple = new Temple(training ? practiceGains.temple : 1);
  const bolas = new Boleo(hit => {
    temple.boleo(hit);
    if (hit) guide?.record('first');
  });
  const thrower = new BoleoFigure(body,motion,belt.group);
  const impacts = new Impacts(view.camera, () => view.look);
  const sparks = clash();
  sparks.scale.setScalar(body.scale.x);
  const ray = new THREE.Raycaster();
  const player = { ...centre };
  const cooldown = { slash:0, guard:0, dodge:0, throw:0, charge:0 };
  let round = 0, life = LIFE, invulnerable = 0, clearTime = 0, started = false;
  let action: Skill | null = null, age = 0, blocked = -1, angle = 0;
  let queued: { skill: Skill; remaining: number } | undefined;
  const shots = new Shots(view.camera, (from,to) => {
    const x = to.x-from.x, z = (to.y-from.y)/ISO_Y;
    const k = THREE.MathUtils.clamp(((player.x-from.x)*x+(player.y-from.y)*z/ISO_Y)/(x*x+z*z || 1),0,1);
    const hit = { x:from.x+x*k, y:from.y+z*k*ISO_Y };
    if (distance(player,hit) > 16) return null;
    hurt(1);
    return hit;
  }, () => {}, false, SHOT);
  view.scene.add(body,thrower.scene,impacts.group,sparks,shots.group);
  const input = controls(use, cancelled => {
    if (queued?.skill === 'throw') queued = undefined;
    if (bolas.phase !== 'spin') return;
    if (cancelled) bolas.cancel();
    else if (touch.drags.first) bolas.aim(aim());
    if (!cancelled && bolas.release()) {
      cooldown.throw = cooldowns.throw;
      return;
    }
    thrower.reset();
    action = null;
  }, restart, cooldowns, effectsChanged, training);

  function finishCharge() {
    charge.stop(view);
    view.camera.zoom = 1;
    view.camera.updateProjectionMatrix();
  }

  function restart() {
    if (action === 'charge') finishCharge();
    action = null;
    started = false;
    queued = undefined;
    shots.update(3);
    impacts.update(3);
    round = age = invulnerable = clearTime = 0;
    life = LIFE;
    temple.reset();
    blocked = -1;
    angle = .58;
    walk.reset(angle);
    quiteDust.stop();
    for (const id of Object.keys(cooldown) as Skill[]) cooldown[id] = 0;
    bolas.phase = 'ready';
    thrower.reset();
    for (const foe of field.foes) troops.bury(foe);
    Object.assign(player, centre);
    player.x -= 65;
    if (training) {
      guide?.dispose();
      guide = new Tutorial('guemes');
      field.foes = [];
    } else field.deploy(round,player);
    motion.play('mando',{afresh:true,blend:0});
  }

  function aim() {
    const drag = action === 'throw' ? touch.drags.first : action === 'slash' ? touch.drags.attack : undefined;
    if (drag) {
      const direction = alongGround(drag);
      return Math.atan2(direction.x, direction.y);
    }
    const pointer = touch.on || !preferences.mouse ? null : input.pointer;
    let nearest = Infinity, direction = angle, best = Infinity, snapped: number | undefined;
    for (const {mind:m} of field.foes) {
      if (!m.alive) continue;
      const d = distance(player,m);
      if (d < nearest) { nearest = d; direction = facing(player,m); }
      if (!pointer) continue;
      // Clicking a hat or a jacket should aim at the soldier's feet.
      const foot = ground(m.x,m.y).project(view.camera);
      const scale = innerHeight/(view.camera.top-view.camera.bottom);
      const dx = ((foot.x+1)*innerWidth*.5-pointer.x)/scale;
      const dy = ((1-foot.y)*innerHeight*.5-pointer.y)/scale;
      const score = Math.hypot(dx,(dy-38)*.5);
      if (score < 28 && score < best) { best = score; snapped = facing(player,m); }
    }
    if (!pointer) return direction;
    if (snapped !== undefined) return snapped;
    ray.setFromCamera(view.pointAt(pointer.x,pointer.y),view.camera);
    const target = onTheGround(ray.ray);
    return target && distance(target,player) > 12 ? facing(player,target) : direction;
  }

  function use(skill: Skill) {
    if (life <= 0 || input.paused || cooldown[skill] > .2) return;
    if (skill === 'charge' && (!temple.ready || (guide && guide.step !== 'ultimate'))) return;
    // A queued wind-up only starts if the button is still held.
    if (action || cooldown[skill] > 0) {
      queued = { skill, remaining:.22 };
      return;
    }
    queued = undefined;
    started = true;
    angle = aim();
    action = skill;
    age = 0;
    blocked = -1;
    if (skill !== 'throw') cooldown[skill] = cooldowns[skill];
    walk.restore();
    if (skill !== 'slash') walk.reset(angle);
    if (skill === 'dodge') {
      guide?.record('dash');
      dodge = quite(angle,input.movement());
      motion.play(dodge.clip,{once:true,afresh:true,blend:.055,lasts:QUITE_TIME});
    }
    if (skill === 'slash') motion.play('sablazo',{once:true,afresh:true,blend:.06});
    if (skill === 'throw') bolas.press(angle);
    if (skill === 'charge') {
      guide?.record('ultimate');
      temple.reset();
      charge.start(view);
    }
  }

  function hurt(damage: number, source?: Soldier) {
    if (!started || life <= 0 || action === 'charge' || invulnerable > 0) return;
    if (action === 'dodge' && evading(age)) return;
    if (action === 'guard' && age < .95) {
      if (blocked < 0) {
        const perfect = temple.block(age);
        guide?.block(perfect);
        sparks.scale.setScalar(body.scale.x * (perfect ? 1.5 : 1));
        blocked = 0;
        if (source) angle = facing(player,source.mind);
        view.impact(perfect ? 4.3 : 3.1);
      }
      return;
    }
    if (action === 'guard' && blocked >= 0) return;
    life = Math.max(guide ? 1 : 0,life-damage);
    temple.hit();
    invulnerable = .55;
    view.impact(2.6);
  }

  function strike(foe: Soldier, damage: number) {
    if (action === 'slash') guide?.record('attack');
    const m = foe.mind;
    impacts.spawn(troops.chest(foe,player),ground(player.x,player.y,52));
    m.hit(m.x-player.x,m.y-player.y,damage);
    foe.hurt = 1;
    if (action !== 'charge') view.impact(damage >= 4 ? 3 : 1.4);
  }

  function cut(reach: number, halfArc: number, damage: number) {
    for (const foe of field.foes)
      if (foe.mind.alive && inArc(player,angle,foe.mind,reach,halfArc)) strike(foe,damage);
  }

  function advance(dt: number) {
    walk.restore();
    for (const id of Object.keys(cooldown) as Skill[]) cooldown[id] = Math.max(0,cooldown[id]-dt);
    invulnerable = Math.max(0,invulnerable-dt);
    if (queued) {
      queued.remaining -= dt;
      if (queued.remaining < 0) queued = undefined;
      else if (!action && !cooldown[queued.skill]) {
        use(queued.skill);
      }
    }
    if (!action && input.slashing) use('slash');
    const move = input.movement(), speed = Math.hypot(move.x,move.z);
    if (speed > .01) started = true;
    const moving = speed > .01 && (!action || action === 'slash');
    const pace = action === 'slash' ? 76 : 164;
    const from = { ...player };
    if (action === 'dodge') {
      const offset = (travelAt(dodge.clip,age+dt)-travelAt(dodge.clip,age))*body.scale.x;
      player.x += Math.cos(dodge.facing)*offset;
      player.y -= Math.sin(dodge.facing)*offset*ISO_Y;
      field.constrain(player,from);
    } else if (moving) {
      player.x += move.x*dt*pace;
      player.y += move.z*dt*pace*ISO_Y;
      field.constrain(player,from);
    }
    const travel = facing(from,player);
    if (guide) {
      const opponent = field.foes[0]?.mind;
      const untilHit = opponent?.mode === 'blow' ? KINDS.sableador.blow!.hit - opponent.t : Infinity;
      const incoming = untilHit > 0 && untilHit <= .4;
      guide.resources(temple.share);
      guide.update(dt, moving ? distance(from,player) : 0, incoming && !action && !cooldown.guard);
    }
    // Commit at the start of the visible sweep so mouse motion cannot
    // redirect damage away from the blade after contact.
    if (!action) {
      if (input.pointer && preferences.mouse && !touch.on) angle = aim();
      else if (moving) angle = travel;
    } else if (action === 'slash' && age < .26) angle = aim();
    const cutting = action === 'slash';
    body.position.copy(ground(player.x,player.y));
    body.rotation.y = angle;
    age += dt;
    slash.update(cutting ? age : 0);
    counter.update(0);
    sparks.visible = false;
    if (action === 'dodge') {
      const pivot = THREE.MathUtils.smoothstep(age,0,3/24)*(1-THREE.MathUtils.smoothstep(age,11/24,QUITE_TIME));
      body.rotation.y = angle + wrap(dodge.facing-angle)*pivot;
      motion.update(dt);
      quiteDust.update(dodge.clip,age,dt);
      if (age >= QUITE_TIME) action = null;
    } else if (action === 'charge') {
      charge.update(view,age,dt,angle,body,motion,true);
      for (const foe of field.foes) {
        const m = foe.mind;
        if (m.alive && chargeHits(m.x-player.x,(m.y-player.y)/ISO_Y,angle,age,dt)) strike(foe,m.life);
      }
      if (age >= CHARGE_TIME) { finishCharge(); action = null; }
    } else if (action === 'throw') {
      bolas.aim(aim());
      angle = bolas.angle;
      const targets = field.foes.filter(f => f.mind.alive).map(foe =>
        ({ foe, x:foe.mind.x, z:foe.mind.y/ISO_Y, radius:16 }));
      const hit = bolas.update(dt,body.position.x,body.position.z,targets);
      if (hit) strike(hit.foe,5);
      if (bolas.phase === 'ready') {
        thrower.reset();
        action = null;
      } else thrower.update(dt,bolas);
    } else {
      if (action === 'guard') {
        if (blocked >= 0) blocked += dt;
        const pose = blocked < 0 ? Math.min(age,BLOCK) : BLOCK+Math.max(0,blocked-.055);
        motion.hold('contraataque',pose/motion.seconds('contraataque'),{blend:.06});
        counter.update(pose);
        if (blocked >= 0 && blocked < .41) {
          sparks.visible = true;
          sparks.position.copy(body.localToWorld(new THREE.Vector3(-.028,.714,.366)));
          sparks.material.uniforms.age.value = blocked;
        }
        if (pose >= RIPOSTE && pose-dt < RIPOSTE) cut(137,1.95,8);
        if (blocked < 0 ? age >= .95 : pose >= motion.seconds('contraataque')) action = null;
      } else if (action === 'slash') {
        if (age >= .37 && age-dt < .37) cut(112,1.4,2);
        if (age >= motion.seconds('sablazo')) action = null;
      }
      if (cutting || !action) walk.update(dt,travel,distance(from,player),angle,cutting);
      else motion.update(dt);
      if (cutting) slash.followGrip();
    }
    if (action && action !== 'slash') walk.reset(angle);
    if (action !== 'charge') view.follow(ground(player.x,player.y,48),dt);
  }

  function step(dt: number) {
    if (guide && !guide.step) return;
    advance(dt);
    if (started) field.step(dt,player,(who,deed) => {
      if (deed.cut) hurt(who.look3d === 'sargento' ? 2 : 1, who);
      if (deed.shot) {
        const muzzle = troops.muzzle(who);
        if (muzzle) shots.fire(muzzle.tip, new THREE.Vector3(who.mind.dir.x,0,who.mind.dir.y));
      }
    }, bolas.phase === 'spin');
    shots.update(dt);
    flash(Math.max(0,(invulnerable-.36)/.19));
    troops.update(dt,field.foes);
    impacts.update(dt);
    country.wind.step(dt,body.position);
    const left = field.foes.filter(f => f.mind.alive).length;
    input.paint(life, LIFE, temple.share, round+1, waves.length, left, cooldown, dt, view.look);
    if (guide) {
      if (guide.fighting && !left && !guide.passed && (!field.foes.length || (clearTime += dt) >= 1.6)) {
        clearTime = 0;
        const angle = distance(centre,player) < 120 ? Math.PI/2 : facing(player,centre);
        const partner = new Soldier('sableador',player.x+145*Math.sin(angle),player.y+145*Math.cos(angle)*ISO_Y,angle);
        field.constrain(partner.mind,player);
        field.foes = [partner];
      }
      return;
    }
    if (!life) return input.finish(false);
    if (left) return;
    clearTime += dt;
    if (clearTime < 1.65 || action === 'charge') return;
    if (round === waves.length-1) return input.finish(true);
    clearTime = 0;
    field.deploy(++round, player);
  }

  progress(95, 'Preparando el campo');
  await input.loaded;
  restart();
  step(0);
  view.draw();
  progress(100, 'Listo');
  let last = performance.now(), due = last;
  function frame(now: number) {
    requestAnimationFrame(frame);
    const fps = STEPS[quality].fps;
    if (fps && now + .5 < due) return;
    due = fps ? Math.max(due + 1000 / fps, now) : now;
    const dt = THREE.MathUtils.clamp((now-last)/1000, 0, .06);
    last = now;
    if (!input.paused) {
      step(dt);
      view.draw();
      guide?.follow(view,player);
    }
  }
  requestAnimationFrame(frame);
  document.getElementById('loading')!.hidden = true;
  window.dispatchEvent(new Event('game-painted'));
}
