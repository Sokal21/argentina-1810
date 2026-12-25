import { describe, expect, it } from 'vitest';
import { BOLEO, Boleo, intercept } from '../src/guemes/boleo';

describe('Güemes · boleadoras', () => {
  it('holds indefinitely, locks the last aim on release and hits only the first target', () => {
    const b = new Boleo();
    const near = { x: 105, z: 20, radius: 5 }, far = { ...near, x: 135 };
    const step = (dt: number) => b.update(dt, 25, 20, [far, near]);
    b.press(0);
    step(15);
    expect(b.phase).toBe('spin');
    b.aim(Math.PI/2);
    b.release();
    b.aim(0);
    expect(step(BOLEO.release-.01)).toBeUndefined();
    expect(step(.31)).toBe(near);
    expect(step(.15)).toBeUndefined();
    expect(b.distance).toBeCloseTo(67);
    step(1);
    expect(b.phase).toBe('ready');
  });

  it('allows interrupted holds to cancel', () => {
    const b = new Boleo();
    b.press(0);
    b.cancel();
    expect(b.phase).toBe('ready');
  });

  it('cancels a tap or an incomplete turn without launching later', () => {
    let landings = 0;
    const b = new Boleo(() => landings++);
    for (const time of [0, .2, BOLEO.draw, BOLEO.draw + BOLEO.period / 2 - .01]) {
      b.press(0);
      b.update(time, 0, 0, []);
      expect(b.release()).toBe(false);
      expect(b.phase).toBe('ready');
      expect(b.winding).toBe(0);
      b.update(2, 0, 0, []);
      expect(b.distance).toBe(0);
    }
    expect(landings).toBe(0);
  });

  it('allows a throw after half a turn and only on release', () => {
    const b = new Boleo();
    b.press(0);
    for (let i=0; i<45; i++) b.update(1/60, 0, 0, []);
    expect(b.charged).toBe(true);
    expect(b.phase).toBe('spin');
    expect(b.release()).toBe(true);
    b.aim(Math.PI);
    b.update(.02, 0, 0, []);
    expect(b.phase).toBe('throw');
    expect(b.angle).toBe(0);
    expect(b.throwing).toBeCloseTo(.02);
    expect(b.distance).toBe(0);
    b.update(BOLEO.release, 0, 0, []);
    expect(b.distance).toBeCloseTo(.02 * BOLEO.speed);
  });

  it('misses targets outside the corridor, behind or beyond the swept segment', () => {
    expect(intercept([{x:20,z:50,radius:10},{x:0,z:-20,radius:2},{x:0,z:121,radius:10}],
      0, 0, 0, 0, 100)).toBeUndefined();
  });
});
