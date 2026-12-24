import { ISO_Y } from '../machi/data';
import { RealistaBrain } from '../realista/brain';
import { KINDS, TroopBrain, type Deed } from '../tropa/brain';
import { pushOut, type Footprint } from '../world/footprint';
import { vadoDeLasVizcachas as map } from '../world/maps/vado';
import { middle, walk } from '../world/zones';

export type Point = { x: number; y: number };
export const centre = middle([61,37]);
export const distance = (a: Point, b: Point) => Math.hypot(a.x-b.x, (a.y-b.y)/ISO_Y);
export const facing = (a: Point, b: Point) => Math.atan2(b.x-a.x, (b.y-a.y)/ISO_Y);
export const waves = [
  ['sableador', 'fusilero', 'sableador', 'fusilero'],
  ['fusilero', 'escaramuzador', 'sargento', 'sableador', 'fusilero'],
  ['escaramuzador', 'fusilero', 'sableador', 'sargento', 'fusilero', 'sableador', 'fusilero', 'escaramuzador'],
] as const;

// Use just the opening cut of the sableador's clip. Commit the approach
// before it lands, then leave him exposed instead of chaining a second cut.
const thrust = { near: 105, hit: KINDS.sableador.blow.hit, reach: 75, time: .84, rest: .66 };
const skirmisher = { ...KINDS.sableador, name: 'Escaramuzador', pace: 130, blow: thrust };

class Skirmisher extends TroopBrain {
  private sawSpin = false;
  private sidestep = Infinity;

  constructor(x: number, y: number, private side: number) {
    super(skirmisher, x, y);
  }

  override update(dt: number, player: Point | null, spinning = false): Deed {
    const x = this.x, y = this.y;
    const attack = this.mode === 'blow';
    // Feet drive the opening cut along the heading chosen at wind-up.
    if (attack && player && this.t < thrust.hit) {
      const travel = (t: number) => {
        const u = Math.max(0, Math.min(1, (t - .24) / (thrust.hit - .24)));
        return 64*u*u*(3-2*u);
      };
      const step = Math.min(travel(this.t+dt)-travel(this.t), Math.max(0, distance(this,player)-43));
      this.shove(this.dir.x*step, this.dir.y*step);
    }
    const deed = super.update(dt,player);
    if (attack && this.mode === 'stand') this.side *= -1;
    // React once to visible winding, never to the release, aim or projectile.
    // The whole sidestep plays out even if the player lets go or cancels.
    if (spinning && !this.sawSpin && this.mode === 'walk') this.sidestep = 0;
    this.sawSpin = spinning;
    this.sidestep += dt;
    if (!player || this.mode !== 'walk') return deed;

    const far = distance(this,player);
    const swerve = Math.max(0, Math.min(1, (this.sidestep-.16)/.5));
    const feint = Math.max(0, Math.min(1, (far-thrust.near)/96));
    const turn = this.side * (.38 - .68*Math.sin(feint*2*Math.PI) - 1.65*Math.sin(swerve*Math.PI));
    const dx = this.x-x, dz = (this.y-y)/ISO_Y;
    this.x = x + dx*Math.cos(turn) - dz*Math.sin(turn);
    this.y = y + (dx*Math.sin(turn) + dz*Math.cos(turn))*ISO_Y;
    return deed;
  }
}

type Rank = typeof waves[number][number];
export class Soldier {
  readonly mind: RealistaBrain | TroopBrain;
  readonly look3d: Exclude<Rank,'escaramuzador'>;
  hurt = 0;
  get hasted() { return this.mind instanceof TroopBrain ? this.mind.hurried : this.mind.quick > 0; }
  constructor(readonly rank: Rank, x: number, y: number, angle: number, side = 1) {
    this.look3d = rank === 'escaramuzador' ? 'sableador' : rank;
    const m = this.mind = rank === 'escaramuzador' ? new Skirmisher(x,y,side)
      : rank === 'fusilero' ? new RealistaBrain(x,y) : new TroopBrain(KINDS[rank],x,y);
    m.returns = false;
    m.relentless = true;
    m.dir = { x: -Math.sin(angle), y: -Math.cos(angle) };
  }
}

/** Keep the encounter on the open battlefield, including when retreating to the edge. */
export class Field {
  foes: Soldier[] = [];
  private readonly obstacles: Footprint[];
  constructor(feet: Footprint[]) {
    this.obstacles = feet.filter(box => distance(centre,box) < 850 + box.hw + box.hh/ISO_Y);
  }

  constrain(p: Point, from: Point) {
    const scale = Math.min(1, 640 / (distance(p, centre) || 1));
    p.x = centre.x + (p.x-centre.x)*scale;
    p.y = centre.y + (p.y-centre.y)*scale;
    for (const box of this.obstacles) {
      if (Math.abs(p.x-box.x) < box.hw+10 && Math.abs(p.y-box.y) < box.hh+5)
        Object.assign(p, pushOut({ x:p.x, y:p.y, hw:10, hh:5 }, box));
    }
    Object.assign(p, walk(map,from,p));
  }

  deploy(round: number, player: Point) {
    // Reinforcements come from the open side of the field.
    const bearing = distance(player, centre) > 225 ? facing(player,centre) : [1.88,-1.05,2.5][round];
    const ranks = waves[round];
    this.foes = ranks.map((rank,i) => {
      const angle = bearing + (i/(ranks.length-1)-.5)*(round === 0 ? 1.56 : 2.36);
      const reach = (round ? 280 : 155) + (rank === 'fusilero' ? 65 : 0);
      const foe = new Soldier(rank, player.x+reach*Math.sin(angle), player.y+reach*Math.cos(angle)*ISO_Y, angle, angle < bearing ? 1 : -1);
      this.constrain(foe.mind,player);
      return foe;
    });
  }

  step(dt: number, player: Point, attack: (who: Soldier, deed: Deed) => void, spinning = false) {
    for (const foe of this.foes) {
      const m = foe.mind, from = { x:m.x, y:m.y };
      foe.hurt = Math.max(0, foe.hurt-dt*6);
      const deed: Deed = m instanceof Skirmisher ? m.update(dt,player,spinning) : m.update(dt,player);
      if (!m.alive) continue;
      if (deed.rally) {
        for (const ally of this.foes) {
          if (ally === foe || !ally.mind.alive || distance(ally.mind,m) > deed.rally.reach) continue;
          if (ally.mind instanceof TroopBrain) ally.mind.hurry(deed.rally.lasts);
          else ally.mind.quick = Math.max(ally.mind.quick,deed.rally.lasts);
        }
      }
      if (deed.cut || deed.shot) attack(foe,deed);
      separate(m,player,38,1);
      for (const ally of this.foes) {
        if (ally !== foe && ally.mind.alive) separate(m,ally.mind,43,.48);
      }
      this.constrain(m,from);
    }
  }
}

function separate(mover: Point, other: Point, gap: number, share: number) {
  const d = distance(mover,other);
  if (d >= gap) return;
  const a = facing(other,mover);
  mover.x += Math.sin(a)*(gap-d)*share;
  mover.y += Math.cos(a)*(gap-d)*share*ISO_Y;
}

export function inArc(origin: Point, angle: number, target: Point, reach: number, halfArc: number) {
  return distance(origin,target) <= reach && Math.cos(facing(origin,target)-angle) >= Math.cos(halfArc);
}
