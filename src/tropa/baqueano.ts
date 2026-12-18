import type { Vec } from '../machi/controller';
import { ISO_Y } from '../machi/data';

export const HUNT = { reading: 3, combat: 4, bolaRadius: 43, soloRadius: 53, biteRadius: 48, release: .55, flight: .52, soloFlight: .39, throwTime: 1.1, slashHit: .34, slashTime: .59, biteHit: .14, biteTime: .44, stagger: .75, rootTime: 1.35,
  throwCooldown: 4.5, knifeCooldown: 5.5, knifeLock: .38, knifeRelease: .5, knifeTime: 1.49, knifeSpeed: 790, knifeRange: 760, knifeRadius: 28 };

type Body = Vec & { alive: boolean; life: number };
type Action = 'idle' | 'walk' | 'throw' | 'slash' | 'knife' | 'chase' | 'bite' | 'stagger' | 'return' | 'lie' | 'dead' | 'kneel';
const distance = (a: Vec, b: Vec) => Math.hypot(a.x-b.x, (a.y-b.y)/ISO_Y);
const spot = (p: Vec) => ({ x: p.x, y: p.y });

export class Hunter {
  action: Action = 'idle';
  time = 0;
  facing = 0;
  /** Ground units per second actually covered, negative when backing away. */
  speed = 0;
  nextBite = 0;
  lastLife: number;
  readonly spawn: Vec;
  constructor(readonly at: Body, readonly side: number) { this.lastLife = at.life; this.spawn = spot(at); }
  act(next: Action) {
    if (next !== this.action) { this.time = 0; this.action = next; }
  }
  face(p: Vec) {
    if (distance(p, this.at) > 1) this.facing = Math.atan2(p.x-this.at.x, (p.y-this.at.y)/ISO_Y);
  }
}

export class Baqueano {
  readonly chief: Hunter;
  readonly dogs: Hunter[];
  elapsed = 0;
  fallen = 0;
  knifeDrawn = false;
  tangled = 0;
  bola?: { to: Vec; progress: number };
  private next = 0;
  private strikes = 0;
  private throwAfter = 0;
  private knifeAfter = 0;
  blade?: { at: Vec; heading: number; travelled: number };
  anchor?: Vec;
  // Keep the throw that was announced even if the last dog falls mid-flight.
  private soloThrow = false;
  private recoverUntil = 0;
  private attacker?: Hunter;
  private approachUntil = 0;
  private sounded = false;
  private previous?: Vec;
  private knifeVelocity = { x: 0, y: 0 };
  private velocity = { x: 0, y: 0 };

  // Estimate her escape route while winding up. A dash cannot drag the
  // aim point across the clearing, and the projectile never homes after release.
  private anticipate(her: Vec, dt: number) {
    if (this.previous && dt > 0) {
      const dx = (her.x - this.previous.x) / dt, dy = (her.y - this.previous.y) / dt;
      const blend = 1 - Math.exp(-dt * 14);
      const speed = Math.hypot(dx, dy / ISO_Y);
      const scale = 1 / Math.max(1, speed / 150);
      // Track a full sprint for the knife, but don't extrapolate a dash.
      const sprint = 1 / Math.max(1, speed / 221);
      this.knifeVelocity.x += (dx * sprint - this.knifeVelocity.x) * blend;
      this.knifeVelocity.y += (dy * sprint - this.knifeVelocity.y) * blend;
      this.velocity.x += (dx * scale - this.velocity.x) * blend;
      this.velocity.y += (dy * scale - this.velocity.y) * blend;
    }
    this.previous = spot(her);
    for (let lead = .37; lead > .04; lead *= .5) {
      const x = her.x + this.velocity.x * lead, y = her.y + this.velocity.y * lead;
      if (this.walkable(x, y)) return { x, y };
    }
    return spot(her);
  }

  constructor(chief: Body, left: Body, right: Body, private walkable: (x: number, y: number) => boolean) {
    this.chief = new Hunter(chief, 0);
    this.dogs = [new Hunter(left,-1), new Hunter(right,1)];
  }

  get reading() { return this.elapsed < HUNT.reading; }

  get speech() {
    if (this.fallen) return this.fallen < 3.6 ? 'Andá nomás… Ojalá tengas más suerte que yo.' : null;
    return this.reading ? 'Mirá vos… La hija de la Luna. Pensé que eras cuento de fogón.' : null;
  }

  private move(h: Hunter, to: Vec, pace: number, dt: number, avoid?: Vec) {
    if (dt <= 0) return;
    const step = pace * dt;
    const p = h.at, k = Math.min(1, step / Math.max(.01, distance(p,to)));
    const ox = p.x, oy = p.y;
    const x = p.x + (to.x-p.x)*k, y = p.y + (to.y-p.y)*k;
    let nx = this.walkable(x,p.y) ? x : p.x;
    let ny = this.walkable(nx,y) ? y : p.y;
    // A tree can block just one component of the sidestep.
    if (avoid && distance({x:nx,y:ny},avoid) < Math.min(50,distance(p,avoid))) {
      if (Math.abs(nx-avoid.x) < Math.abs(p.x-avoid.x)) nx = p.x;
      if (Math.abs(ny-avoid.y) < Math.abs(p.y-avoid.y) || !this.walkable(nx,ny)) ny = p.y;
    }
    p.x = nx;
    p.y = ny;
    const dx = p.x - ox, dz = (p.y - oy) / ISO_Y;
    const forward = dx * Math.sin(h.facing) + dz * Math.cos(h.facing);
    const sign = !h.side && forward < 0 ? -1 : 1;
    h.speed = sign * Math.hypot(dx, dz) / dt;
    // At a tree line the hunter may only be able to move along one axis.
    if (h.speed) h.facing = Math.atan2(sign * dx, sign * dz);
  }

  // Join the orbit along its tangent. The left dog swings wide first,
  // while the right dog can come straight down from the trees.
  private circle(d: Hunter, her: Vec, dt: number) {
    const left = d.side < 0;
    const join = left ? 1.96 : 1.76;
    const radius = left ? 104 : 96;
    const omega = Math.PI / (HUNT.combat - join);
    let x: number, z: number;
    if (this.elapsed < join) {
      const u = this.elapsed/join, v = 1-u;
      const sx = d.spawn.x-her.x, sz = (d.spawn.y-her.y)/ISO_Y;
      const end = d.side*radius;
      const tangent = radius*omega*join/3;
      const bend = left ? 145 : sz*.85;
      x = sx*v**3 + 3*(sx*.68+end*.32)*v*v*u + end*u*u*(3*v+u);
      z = sz*v**3 + 3*bend*v*v*u - 3*d.side*tangent*v*u*u;
    } else {
      const k = (this.elapsed-join)/(HUNT.combat-join);
      const angle = Math.PI*k;
      const r = radius - (radius-78)*k*k;
      x = d.side*r*Math.cos(angle);
      z = d.side*r*Math.sin(angle);
    }
    for (const scale of [1,.85,.7,.55,.4]) {
      const to = {x:her.x+x*scale, y:her.y+z*scale*ISO_Y};
      if (!this.walkable(to.x,to.y)) continue;
      this.pursue(d,to,285,dt);
      break;
    }
  }

  // Commit to one approach so crossing paths cannot swap roles every frame.
  private pickAttacker(her: Vec) {
    const ready = (d: Hunter) => d.at.alive && this.elapsed >= Math.max(d.nextBite, HUNT.combat + (d.side < 0 ? 0 : .75));
    const active = this.attacker;
    if (active?.at.alive && active.action === 'bite') return active;
    if (active && ready(active) && this.elapsed < this.approachUntil) return active;
    const candidates = this.dogs.filter(ready);
    this.attacker = candidates.sort((a,b) => distance(a.at,her) - distance(b.at,her))[0];
    this.approachUntil = this.elapsed + .8;
    return this.attacker;
  }

  // Steer around the other dog rather than pushing either model after it moves.
  private pursue(d: Hunter, to: Vec, speed: number, dt: number) {
    const other = this.dogs[d.side < 0 ? 1 : 0];
    const gap = distance(d.at,other.at);
    if (other.at.alive && gap < 58) {
      const x = gap ? (d.at.x-other.at.x)/gap : d.side;
      const z = gap ? (d.at.y-other.at.y)/ISO_Y/gap : 0;
      const len = Math.max(1,distance(d.at,to));
      const ux = (to.x-d.at.x)/len, uz = (to.y-d.at.y)/ISO_Y/len;
      const inward = -(ux*x + uz*z);
      if (inward > 0 || gap < 48) {
        const turn = ux*z - uz*x >= 0 ? 1 : -1;
        const away = (50-gap)/12;
        to = {x:d.at.x + 30*(x*away + z*turn), y:d.at.y + 30*ISO_Y*(z*away - x*turn)};
      }
    }
    d.face(to);
    this.move(d,to,speed,dt,other.at.alive ? other.at : undefined);
  }

  update(dt: number, her: Vec, hurt: (n: number) => boolean, whistle: () => void) {
    const c = this.chief, p = c.at;
    this.elapsed += dt;
    this.tangled = Math.max(0,this.tangled-dt);
    if (!this.tangled || !p.alive) this.anchor = undefined;
    for (const h of [c,...this.dogs]) { h.time += dt; h.speed = 0; }
    if (!p.alive) {
      this.fallen += dt;
      this.bola = undefined;
      this.blade = undefined;
      this.tangled = 0;
      c.act('kneel');
      for (const d of this.dogs) {
        if (!d.at.alive) { d.act('dead'); continue; }
        if (d.action === 'lie') continue;
        d.act('return');
        const to = {x:p.x + d.side*47, y:p.y + 10};
        d.face(to);
        this.move(d, to, 136, dt);
        if (distance(d.at,to)<5 || d.time>4) { d.act('lie'); d.face(p); }
      }
      return;
    }
    if (!this.sounded) { whistle(); this.sounded = true; }
    if (this.bola) {
      this.bola.progress += dt / (this.soloThrow ? HUNT.soloFlight : HUNT.flight);
      if (this.bola.progress >= 1) {
        if (distance(this.bola.to,her) < (this.soloThrow ? HUNT.soloRadius : HUNT.bolaRadius) && hurt(1)) {
          this.tangled = this.soloThrow ? HUNT.rootTime : 1.2;
          if (this.soloThrow) this.anchor = spot(her);
        }
        this.bola = undefined;
      }
    }
    if (!this.knifeDrawn && this.dogs.every(d => !d.at.alive)) this.knifeDrawn = true;
    const aim = this.anticipate(her, dt);
    const far = distance(p,her);
    this.next -= dt;
    if (c.action === 'throw') {
      if (c.time - dt < HUNT.release) {
        c.face(aim);
        if (c.time >= HUNT.release) this.bola = { to: aim, progress: 0 };
      }
      if (c.time >= HUNT.throwTime) {
        c.act('idle');
        this.next = this.knifeDrawn ? .45 : 1.22;
      }
    } else if (c.action === 'knife') {
      if (c.time <= HUNT.knifeLock) {
        // Cover the remaining windup plus the flight to the predicted position.
        const target = spot(her);
        for (let i = 0; i < 3; i++) {
          const lead = HUNT.knifeRelease - c.time + distance(p,target)/HUNT.knifeSpeed;
          target.x = her.x + this.knifeVelocity.x * lead;
          target.y = her.y + this.knifeVelocity.y * lead;
        }
        c.face(this.walkable(target.x,target.y) ? target : her);
      }
      if (c.time >= HUNT.knifeRelease && c.time-dt < HUNT.knifeRelease) {
        this.blade = {at:spot(p),heading:c.facing,travelled:0};
      }
      if (c.time >= HUNT.knifeTime) {
        c.act('idle');
        this.next = .55;
      }
    } else if (c.action === 'slash') {
      // Step into the cut along the telegraphed heading, never tracking a sidestep.
      const step = Math.max(0, Math.min(c.time,HUNT.slashHit) - Math.max(c.time-dt,.10));
      const heading = c.facing, dx = Math.sin(heading), dz = Math.cos(heading);
      const ahead = () => (her.x-p.x)*dx + (her.y-p.y)*dz/ISO_Y;
      if (step > 0 && ahead() > 32) {
        const reach = ahead()-32;
        this.move(c, {x:p.x+dx*reach, y:p.y+dz*reach*ISO_Y}, 195, step);
        c.facing = heading;
      }
      if (c.time >= HUNT.slashHit && c.time-dt < HUNT.slashHit && distance(p,her)<80 && ahead() >= -12) hurt(1);
      if (c.time >= HUNT.slashTime) {
        if (++this.strikes < 2) { c.time = 0; c.face(her); }
        else {
          c.act('idle');
          this.recoverUntil = this.elapsed + .42;
          this.next = .94;
        }
      }
    } else {
      c.face(her);
      const ready = this.elapsed > HUNT.combat && this.next <= 0;
      if (ready && this.knifeDrawn && far < 65) {
        c.act('slash');
        this.strikes = 0;
      } else if (ready && this.elapsed >= this.throwAfter && far < (this.knifeDrawn ? 470 : 330) && !this.anchor && (!this.knifeDrawn || far > 145)) {
        this.soloThrow = this.knifeDrawn;
        this.throwAfter = this.elapsed + HUNT.throwCooldown;
        c.act('throw');
      } else if (ready && this.knifeDrawn && !this.anchor && far > 105 && far < 410 && this.elapsed >= this.knifeAfter) {
        this.knifeAfter = this.elapsed + HUNT.knifeCooldown;
        c.act('knife');
      } else {
        // Without the pack he closes the gap, including after a throw.
        const back = !this.knifeDrawn && far < 135 && this.elapsed > HUNT.combat;
        const closing = this.knifeDrawn && this.elapsed > HUNT.combat;
        const walk = this.elapsed > .55 && this.elapsed >= this.recoverUntil && (back || far > (closing ? 55 : 207));
        c.act(walk ? 'walk' : 'idle');
        if (walk) this.move(c, back ? {x:2*p.x-her.x,y:2*p.y-her.y} : her, closing ? 130 : 91, dt);
      }
    }

    // Sweep the blade in short steps so even low frame rates respect trees and dodges.
    const blade = this.blade;
    if (blade) {
      const flight = Math.min(dt, Math.max(0,c.time-HUNT.knifeRelease));
      let travel = HUNT.knifeSpeed * flight;
      while (travel > 0 && this.blade) {
        const step = Math.min(6,travel);
        travel -= step;
        blade.travelled += step;
        blade.at.x += Math.sin(blade.heading)*step;
        blade.at.y += Math.cos(blade.heading)*step*ISO_Y;
        if (blade.travelled >= HUNT.knifeRange || !this.walkable(blade.at.x,blade.at.y)) {
          this.blade = undefined;
        } else if (distance(blade.at,her) < HUNT.knifeRadius) {
          hurt(1);
          this.blade = undefined;
        }
      }
    }

    // Resolve hits before selecting the attacker or applying a pending bite.
    for (const d of this.dogs) {
      if (d.at.alive && d.at.life < d.lastLife) {
        if (this.attacker === d) {
          this.attacker = undefined;
          // Give Inti a short opening before the partner can take over.
          for (const other of this.dogs) other.nextBite = Math.max(other.nextBite,this.elapsed + .32);
        }
        d.act('stagger');
        d.time = 0;
        d.nextBite = Math.max(d.nextBite,this.elapsed + HUNT.stagger + .3);
      }
      d.lastLife = d.at.life;
    }
    const attacker = this.pickAttacker(her);
    for (const d of this.dogs) {
      if (!d.at.alive) { d.act('dead'); continue; }
      if (d.action === 'stagger' && d.time < HUNT.stagger) continue;
      if (d.action === 'bite') {
        if (d.time >= HUNT.biteHit && d.time-dt < HUNT.biteHit && distance(d.at,her) < HUNT.biteRadius) {
          hurt(1);
        }
        if (d.time >= HUNT.biteTime) {
          d.nextBite = this.elapsed + (d.side < 0 ? 1.05 : 1.25);
          d.act('chase');
        }
      } else {
        d.act('chase');
        if (this.elapsed < HUNT.combat) {
          this.circle(d,her,dt);
          continue;
        }
        if (d === attacker) {
          if (distance(d.at,her) > 40) this.pursue(d,her,195,dt);
          if (distance(d.at,her) <= 40) {
            d.face(her);
            d.act('bite');
          }
          continue;
        }
        const radius = 66;
        // Cover the escape route on the far side of Inti while the partner closes.
        const centre = attacker ? aim : her;
        const arc = attacker
          ? Math.atan2((her.y-attacker.at.y)/ISO_Y,her.x-attacker.at.x) + d.side*.38
          : (d.side > 0 ? Math.PI : 0) + Math.sin(this.elapsed * (d.side < 0 ? 3.3 : 2.9)) * 1.05;
        // Near the tree line, rotate the approach instead of piling both
        // dogs onto Inti's exact position when their usual flank is blocked.
        let to = her;
        for (const turn of [0, -1, 1, -2, 2]) {
          const angle = arc + turn * Math.PI / 3;
          const x = centre.x + radius * Math.cos(angle);
          const y = centre.y + radius * Math.sin(angle) * ISO_Y;
          if (this.walkable(x, y)) { to = { x, y }; break; }
        }
        this.pursue(d,to,162,dt);
      }
    }
  }
}
