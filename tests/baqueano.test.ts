import { expect, it } from 'vitest';
import { Baqueano } from '../src/tropa/baqueano';

function encounter(walkable: (x: number, y: number) => boolean = () => true) {
  const actor = (x: number, y: number) => ({ x,y,alive:true,life:6 });
  const her = actor(0,0);
  const fight = new Baqueano(actor(0,-100),actor(-120,-85),actor(120,-85),walkable);
  const hits:number[] = [];
  let calls = 0;
  function run(frames:number) {
    for (let i=0;i<frames;i++) fight.update(1/60,her,n=>{hits.push(n);return true;},()=>calls++);
  }
  return { fight, her, hits, run, calls:()=>calls };
}

it('keeps attacking independently after the opening whistle',()=>{
  const {fight,her,run,calls} = encounter();
  const [left,right] = fight.dogs;
  left.nextBite = 10;
  run(365);
  expect(right.nextBite).toBeGreaterThan(5);
  expect(left.action).toBe('chase');
  right.nextBite = 12;
  left.nextBite = 0;
  run(30);
  expect(left.action).toBe('bite');
  expect(right.action).toBe('chase');
  her.x = 180;
  run(100);
  expect(left.at.x).toBeGreaterThan(80);
  expect(calls()).toBe(1);
});

it('releases Inti, cancels the projectile and calls surviving dogs home on defeat',()=>{
  const {fight,hits,run} = encounter();
  run(286);
  expect(fight.bola).toBeDefined();
  fight.dogs[0].at.alive = false;
  const before = hits.length;
  fight.chief.at.alive = false;
  run(1);
  expect(fight.speech).toContain('Andá nomás');
  expect(fight.bola).toBeUndefined();
  run(260);
  expect(fight.dogs.map(d=>d.action)).toEqual(['dead','lie']);
  expect(fight.chief.action).toBe('kneel');
  expect(fight.speech).toBeNull();
  expect(hits).toHaveLength(before);
});

it('strikes twice at close quarters',()=>{
  const {fight,her,hits,run} = encounter();
  for (const dog of fight.dogs) dog.at.alive = false;
  run(239);
  Object.assign(her, fight.chief.at);
  run(80);
  expect(hits).toEqual([1,1]);
});

it('pursues a running Inti and bites before the first throw lands', () => {
  const {fight,her,run,hits,calls} = encounter();
  for (let frame = 0; frame < 290; frame++) {
    her.x += .8;
    run(1);
    for (const d of fight.dogs) expect(['chase','bite']).toContain(d.action);
  }
  expect(calls()).toBe(1);
  expect(hits).toEqual([1]);
  expect(fight.dogs.every(d => Math.abs(d.at.x-her.x)<85)).toBe(true);
});

it('leads the throw but lets Inti reverse course after release', () => {
  const {fight, her, hits, run} = encounter();
  for (const d of fight.dogs) d.at.alive = false;
  run(239);
  her.y = fight.chief.at.y + 130;
  run(2);
  for (let i=0; i<34; i++) { her.x += 1.25; run(1); }
  const mark = fight.bola!.to.x;
  expect(mark).toBeGreaterThan(her.x+20);
  for (let i=0; i<18; i++) { her.x -= 1.8; run(1); }
  expect(fight.bola!.to.x).toBe(mark);
  run(10);
  expect(fight.bola).toBeUndefined();
  expect(hits).toEqual([]);
});

it('keeps the hounds apart at the edge of the clearing', () => {
  const {fight,her,run} = encounter(x => x <= 120);
  her.x = 120;
  run(210);
  const [a,b] = fight.dogs.map(d => d.at);
  expect(Math.max(a.x,b.x)).toBeLessThanOrEqual(120);
  expect(Math.hypot(a.x-b.x, a.y-b.y)).toBeGreaterThan(28);
});

it('matches stride to ground travel in both directions and stops at a blocked edge', () => {
  let blocked = false;
  const {fight, her, run} = encounter(() => !blocked);
  const chief = fight.chief;
  her.y = 50;
  run(45);
  expect(chief.speed).toBeCloseTo(91);
  run(265);
  her.y = chief.at.y + 40;
  run(1);
  expect(chief.speed).toBeCloseTo(-91);
  expect(Math.cos(chief.facing)).toBeCloseTo(1);
  blocked = true;
  run(1);
  expect(chief.speed).toBe(0);
  expect(fight.dogs.every(d => d.speed === 0)).toBe(true);
});

it('shares the attack and keeps the dogs separated when Inti reverses course', () => {
  const {fight,her,run} = encounter(x => Math.abs(x) <= 120);
  const [a,b] = fight.dogs;
  const bites = new Set<number>();
  let closest = Infinity;
  for (let frame = 0; frame < 1200; frame++) {
    her.x = 118 * Math.sin(frame / 54);
    her.y = 22 * Math.sin(frame / 29);
    run(1);
    const attacking = fight.dogs.filter(d => d.action === 'bite');
    expect(attacking.length).toBeLessThanOrEqual(1);
    if (attacking.length) bites.add(attacking[0].side);
    closest = Math.min(closest, Math.hypot(a.at.x-b.at.x, (a.at.y-b.at.y)*2));
  }
  expect(closest).toBeGreaterThan(44);
  expect(bites.size).toBe(2);
});

it('interrupts a bite on damage and leaves time to escape before the partner closes', () => {
  const {fight,run,hits} = encounter();
  const [dog,partner] = fight.dogs;
  for (let i=0; i<270 && dog.action !== 'bite'; i++) run(1);
  expect(dog.action).toBe('bite');
  fight.elapsed = 4.8; // Both dogs are eligible to attack.
  dog.at.life--;
  const before = {...dog.at};
  run(16);
  expect(dog.action).toBe('stagger');
  expect(partner.action).toBe('chase');
  expect(hits).toEqual([]);
  run(28);
  expect(dog.action).toBe('stagger');
  expect(dog.at).toEqual(before);
  run(5);
  expect(dog.action).toBe('chase');
  run(100);
  expect(dog.nextBite).toBeGreaterThan(6);
});

it('keeps the knife sheathed with either dog alive and closes in after the last one falls', () => {
  for (const survivor of [0,1]) {
    const {fight,her,run} = encounter();
    run(239);
    fight.dogs[1-survivor].at.alive = false;
    Object.assign(her, fight.chief.at);
    run(3);
    expect(fight.knifeDrawn).toBe(false);
    expect(fight.chief.action).toBe('throw');
    run(40);
    expect(fight.bola).toBeDefined();
    fight.dogs[survivor].at.alive = false;
    her.x += 110;
    run(1);
    expect(fight.bola).toBeDefined();
    expect(fight.chief.action).toBe('throw');
    run(35);
    expect(fight.chief.speed).toBeGreaterThan(0);
    expect(fight.knifeDrawn).toBe(true);
    run(60);
    expect(fight.chief.action).toBe('slash');
  }
});

it('throws when alone and walks up while the snare holds', () => {
  const {fight,her,run,hits} = encounter();
  for (const dog of fight.dogs) dog.at.alive = false;
  run(239);
  her.x = fight.chief.at.x + 260;
  her.y = fight.chief.at.y;
  run(40);
  expect(fight.bola).toBeDefined();
  her.y += 24;
  run(21);
  expect(hits).toEqual([1]);
  expect(fight.anchor).toEqual({x:her.x,y:her.y});
  run(67);
  expect(fight.chief.speed).toBeCloseTo(130);
  expect(fight.anchor).toBeDefined();
  run(16);
  expect(fight.anchor).toBeUndefined();
});

it.each([1,2])('only slows Inti with %i surviving dogs', count => {
  const {fight,run} = encounter();
  if (count === 1) fight.dogs[0].at.alive = false;
  run(301);
  expect(fight.bola).toBeDefined();
  run(10);
  expect(fight.tangled).toBeGreaterThan(1);
  expect(fight.anchor).toBeUndefined();
});

it('does not snare Inti when the hit is dodged', () => {
  const {fight,her,run} = encounter();
  for (const dog of fight.dogs) dog.at.alive = false;
  run(285);
  expect(fight.bola).toBeDefined();
  for (let i=0;i<20;i++) fight.update(1/60,her,()=>false,()=>{});
  expect(fight.bola).toBeUndefined();
  expect(fight.anchor).toBeUndefined();
});

it('commits to the marked cut so a lateral dodge still escapes', () => {
  const {fight,her,run,hits} = encounter();
  for (const dog of fight.dogs) dog.at.alive = false;
  run(239);
  her.x = fight.chief.at.x + 60;
  her.y = fight.chief.at.y;
  run(3);
  expect(fight.chief.action).toBe('slash');
  her.y += 60;
  run(22);
  expect(fight.chief.at.y).toBeCloseTo(her.y-60);
  expect(hits).toEqual([]);
});

it('spaces out throws while the dogs are chasing', () => {
  const {fight,run} = encounter();
  const starts: number[] = [];
  for (let frame=0; frame<840; frame++) {
    run(1);
    if (fight.chief.action === 'throw' && fight.chief.time === 0) starts.push(frame);
    expect(fight.chief.action).not.toBe('knife');
  }
  expect(starts).toHaveLength(3);
  expect(starts[1]-starts[0]).toBeGreaterThanOrEqual(270);
  expect(starts[2]-starts[1]).toBeGreaterThanOrEqual(270);
});

it.each(['hit','dodge','tree'])('commits to one straight knife throw after missing a throw: %s', outcome => {
  const {fight,her,run,hits} = encounter(x => outcome !== 'tree' || x <= 85);
  for (const dog of fight.dogs) dog.at.alive = false;
  run(239);
  const chief = fight.chief;
  her.x = 260;
  her.y = chief.at.y;
  run(40);
  expect(fight.bola).toBeDefined();
  her.x = 195;
  for (let i=0;i<70 && chief.action !== 'knife';i++) run(1);
  expect(chief.action).toBe('knife');
  const start = {...chief.at};
  run(25);
  if (outcome === 'dodge') her.y += 70;
  expect(chief.at).toEqual(start);
  run(65);
  expect(chief.action).toBe('idle');
  expect(chief.at.y).toBeCloseTo(start.y);
  expect(chief.at.x).toBe(start.x);
  expect(fight.blade).toBeUndefined();
  if (outcome === 'tree') expect(chief.at.x).toBeLessThanOrEqual(85);
  expect(hits).toEqual(outcome === 'hit' ? [1] : []);
});

it.each([0,138,221])('reaches Inti retreating at %i from the far end of knife range', speed => {
  const {fight,her,run,hits} = encounter();
  for (const dog of fight.dogs) dog.at.alive = false;
  run(239);
  const chief = fight.chief;
  her.x = 260;
  her.y = chief.at.y;
  run(40);
  her.x = 365;
  for (let i=0;i<75 && chief.action !== 'knife';i++) run(1);
  expect(chief.action).toBe('knife');
  expect(her.x-chief.at.x).toBeGreaterThan(300);
  for (let i=0;i<90;i++) {
    her.x += speed/60;
    run(1);
  }
  expect(hits).toEqual([1]);
});

it.each([[138,138], [-221,-221], [138,-138]])('leads lateral motion at %i and commits before Inti moves at %i', (speed,after) => {
  const {fight,her,run,hits} = encounter();
  for (const dog of fight.dogs) dog.at.alive = false;
  run(239);
  her.x = 260;
  her.y = fight.chief.at.y;
  run(40);
  her.x = 365;
  for (let i=0;i<75 && fight.chief.action !== 'knife';i++) run(1);
  expect(fight.chief.action).toBe('knife');
  const cross = () => { her.y += speed * .5 / 60; run(1); };
  for (let i=0;i<25;i++) cross();
  const reversed = speed !== after;
  speed = after;
  for (let i=0;i<7;i++) cross();
  const heading = fight.blade!.heading;
  for (let i=0;i<50;i++) {
    cross();
    if (fight.blade) expect(fight.blade.heading).toBe(heading);
  }
  expect(hits).toEqual(reversed ? [] : [1]);
});

it('circles Inti during the line, then gives her a second before combat starts automatically', () => {
  const {fight,run,hits} = encounter();
  const [left,right] = fight.dogs;
  run(115);
  expect(fight.speech).toContain('La hija de la Luna');
  expect(left.at.x).toBeLessThan(-70);
  expect(right.at.x).toBeGreaterThan(70);
  run(65);
  expect(left.at.y).toBeLessThan(-30);
  expect(right.at.y).toBeGreaterThan(30);
  run(59);
  expect(fight.speech).toBeNull();
  expect(left.at.x).toBeGreaterThan(55);
  expect(right.at.x).toBeLessThan(-55);
  expect(fight.dogs.every(d => d.action === 'chase')).toBe(true);
  expect(fight.chief.action).not.toBe('throw');
  expect(hits).toEqual([]);
  run(3);
  expect(fight.chief.action).toBe('throw');
});

it('keeps the dogs moving through the turn into the opening circle', () => {
  const {fight,run} = encounter();
  run(94);
  for (let i=0; i<50; i++) {
    const headings = fight.dogs.map(d => d.facing);
    run(1);
    fight.dogs.forEach((dog,j) => {
      expect(dog.speed).toBeGreaterThan(45);
      expect(Math.cos(dog.facing-headings[j])).toBeGreaterThan(.96);
    });
  }
});
