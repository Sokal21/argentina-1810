import { describe, expect, it } from 'vitest';
import { centre, distance, Field, inArc, Soldier, waves } from '../src/guemes/battle';
import { evading, LEFT, QUITE_TIME, quite, RIGHT, travelAt } from '../src/guemes/quite';
import { chargeHits, ORDER, PASS, PACE } from '../src/guemes/charge';
import { vadoDeLasVizcachas } from '../src/world/maps/vado';
import { zoneAt } from '../src/world/zones';

describe('Güemes · El vado de las Vizcachas', () => {
  it('deploys only royalists on the battlefield and never brings back a casualty', () => {
    const field = new Field([]);
    for (const [round,ranks] of waves.entries()) {
      field.deploy(round,centre);
      expect(field.foes.map(f => f.rank)).toEqual(ranks);
      for (const {mind,look3d} of field.foes) {
        expect(['sableador','fusilero','sargento']).toContain(look3d);
        expect(zoneAt(vadoDeLasVizcachas,mind.x,mind.y)).toBe(zoneAt(vadoDeLasVizcachas,centre.x,centre.y));
        expect(mind.returns).toBe(false);
        expect(mind.relentless).toBe(true);
      }
      const first = field.foes[0].mind;
      first.hit(1,0,first.life);
      for (let i=0; i<600; i++) field.step(.05,centre,()=>{});
      expect(first.alive).toBe(false);
      expect(field.foes.some(f => f.mind.alive && distance(f.mind,centre) < 100)).toBe(true);
    }
  });

  it('introduces one skirmisher in wave two and two in wave three', () => {
    const field = new Field([]);
    expect(waves.map((_,i) => {
      field.deploy(i,centre);
      return field.foes.filter(f => f.rank === 'escaramuzador' && f.look3d === 'sableador').length;
    })).toEqual([0,1,2]);
  });

  it('reacts to visible winding after a delay and commits to the same sidestep on early release', () => {
    function approach(hold: number) {
      const field = new Field([]);
      const foe = new Soldier('escaramuzador',centre.x+235,centre.y,0);
      field.foes = [foe];
      const path = [];
      for (let i=0;i<40;i++) {
        field.step(.02,centre,()=>{},i*.02<hold);
        path.push({ x:foe.mind.x, y:foe.mind.y });
      }
      return path;
    }
    const normal = approach(0), held = approach(1);
    expect(held.slice(0,7)).toEqual(normal.slice(0,7));
    expect(distance(held[32],normal[32])).toBeGreaterThan(30);
    expect(approach(.5)).toEqual(held);
  });

  it('lunges, leaves an opening after the first cut and can be sidestepped', () => {
    for (const dt of [.016,.05]) {
      for (const evade of [false,true]) {
        const field = new Field([]);
        const foe = new Soldier('escaramuzador',centre.x+100,centre.y,0);
        field.foes = [foe];
        const player = { ...centre };
        let cuts = 0;
        for (let t=0;t<1.42;t+=dt) {
          if (evade && t>=.26) player.y = centre.y+60;
          field.step(dt,player,()=>cuts++);
        }
        expect(cuts).toBe(evade ? 0 : 1);
        expect(foe.mind.x).toBeLessThan(centre.x+60);
      }
    }
  });

  it('measures the slash on the ground and misses behind the saber', () => {
    const origin = { x:0, y:0 };
    expect(inArc(origin,0,{ x:0, y:54 },112,1.4)).toBe(true);
    expect(inArc(origin,0,{ x:0, y:58 },112,1.4)).toBe(false);
    expect(inArc(origin,0,{ x:0, y:-10 },112,1.4)).toBe(false);
  });

  it('lands the order once, then sweeps the advance at the speed of the mounted formation', () => {
    expect(chargeHits(10,30,0,ORDER,.04)).toBe(true);
    expect(chargeHits(10,30,0,ORDER+.08,.04)).toBe(false);
    expect(chargeHits(0,160,0,ORDER,.04)).toBe(false);
    const arrival = PASS+(250-92)/PACE;
    expect(chargeHits(-100,250,0,arrival-.01,.05)).toBe(false);
    expect(chargeHits(-100,250,0,arrival+.03,.05)).toBe(true);
    expect(chargeHits(250,100,Math.PI/2,arrival+.03,.05)).toBe(true);
    expect(chargeHits(500,250,0,arrival+.03,.05)).toBe(false);
    expect(chargeHits(-312,250,0,arrival+.03,.05)).toBe(false);
    expect(chargeHits(-312,250,0,arrival+129/PACE+.03,.05)).toBe(true);
  });
});

describe('Güemes · El quite', () => {
  it('steps to the sword side when stationary and keeps the original heading', () => {
    const dodge = quite(.6,{ x:0, z:0 });
    expect(dodge.clip).toBe(RIGHT);
    expect(dodge.facing).toBeCloseTo(.6);
  });

  it('moves in the requested direction regardless of aim or frame rate', () => {
    for (const aim of [-3, 0, 1.2, 3]) {
      for (let i=0; i<8; i++) {
        const movement = { x:Math.sin(i*Math.PI/4), z:Math.cos(i*Math.PI/4) };
        const { clip, facing } = quite(aim,movement);
        expect(Math.cos(facing-aim)).toBeGreaterThanOrEqual(-1e-8);
        for (const dt of [1/60, .052]) {
          let distance = 0;
          for (let t=0; t<QUITE_TIME; t+=dt) distance += travelAt(clip,t+dt)-travelAt(clip,t);
          expect(distance*Math.cos(facing)).toBeCloseTo(.92*movement.x);
          expect(-distance*Math.sin(facing)).toBeCloseTo(.92*movement.z);
        }
      }
    }
  });

  it('leaves the wind-up and the landing vulnerable', () => {
    expect(evading(0)).toBe(false);
    expect(evading(6/24)).toBe(true);
    expect(evading(10/24)).toBe(false);
    expect(travelAt(LEFT,1/24)).toBe(0);
    expect(travelAt(LEFT,12/24)).toBe(travelAt(LEFT,QUITE_TIME));
  });
});
