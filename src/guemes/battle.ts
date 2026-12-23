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
  ['fusilero', 'sableador', 'sargento', 'sableador', 'fusilero'],
  ['sableador', 'fusilero', 'sableador', 'sargento', 'fusilero', 'sableador', 'fusilero', 'sableador'],
] as const;

type Rank = typeof waves[number][number];
export class Soldier {
  readonly mind: RealistaBrain | TroopBrain;
  hurt = 0;
  get hasted() { return this.mind instanceof TroopBrain ? this.mind.hurried : this.mind.quick > 0; }
  constructor(readonly look3d: Rank, x: number, y: number, angle: number) {
    const m = this.mind = look3d === 'fusilero' ? new RealistaBrain(x,y) : new TroopBrain(KINDS[look3d],x,y);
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
      const foe = new Soldier(rank, player.x+reach*Math.sin(angle), player.y+reach*Math.cos(angle)*ISO_Y, angle);
      this.constrain(foe.mind,player);
      return foe;
    });
  }

  step(dt: number, player: Point, attack: (who: Soldier, deed: Deed) => void) {
    for (const foe of this.foes) {
      const m = foe.mind, from = { x:m.x, y:m.y };
      foe.hurt = Math.max(0, foe.hurt-dt*6);
      const deed: Deed = m.update(dt,player);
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
