import { describe, expect, it } from 'vitest';
import { MachiController, STEER } from '../src/machi/controller';
import { INTI_3D, ISO_Y, KITS } from '../src/machi/data';

// Steered by the pointer (the 3D game): he faces it and walks whichever way the keys say.
const walk = (dx: number, dy: number, steer = { x: 1, y: 0 }) => {
  const c = new MachiController(undefined, KITS.cabral);
  c.steer = steer;
  c.update(1, { dx, dy, attack: false });
  return c;
};

describe('steered walking', () => {
  const ahead = walk(1, 0).x;
  it('goes ahead at his full speed, facing the pointer', () => {
    const c = walk(1, 0);
    expect(c.x).toBeGreaterThan(0);
    expect(c.faces.x).toBeGreaterThan(0);
  });
  it('goes backwards slower, still facing the pointer', () => {
    const c = walk(-1, 0);
    expect(c.x).toBeCloseTo(-ahead * STEER.back);
    expect(c.faces.x).toBeGreaterThan(0);
    expect(c.isMoving).toBe(true);
  });
  it('goes to the side at the side share, foreshortened down the screen', () => {
    const c = walk(0, 1);
    expect(c.y).toBeCloseTo(ahead * STEER.side * ISO_Y);
    expect(c.faces.x).toBeGreaterThan(0);
  });
  it('rolls the way he walks, and the way he looks when standing', () => {
    const c = new MachiController(undefined, KITS.cabral);
    c.steer = { x: 0, y: -1 };
    c.update(0.01, { dx: 0, dy: 0, attack: false, dash: true });
    expect(c.isDashing).toBe(true);
    c.update(2, { dx: 0, dy: 0, attack: false });
    expect(c.y).toBeLessThan(0);
  });
});

describe('Inti in 3D', () => {
  it('slows down equally in every direction when casting', () => {
    for (const attack of [false, true]) {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [-1, 1]]) {
        const c = new MachiController(undefined, INTI_3D);
        c.steer = { x: 1, y: 0 };
        c.pace = 1.15;
        c.update(1 / 60, { dx, dy, attack });
        expect(Math.hypot(c.x, c.y / ISO_Y) * 60).toBeCloseTo(attack ? 158.7 * 0.75 : 158.7);
      }
    }
  });

  it('recovers full speed as soon as casting ends without pointer steering', () => {
    const c = new MachiController(undefined, INTI_3D);
    for (let i = 0; i < 120; i++) {
      const before = c.x;
      c.update(1 / 60, { dx: 1, dy: 0, attack: i < 60 });
      expect((c.x - before) * 60).toBeCloseTo(c.isAttacking ? 103.5 : 138);
    }
    expect(c.isAttacking).toBe(false);
  });

  it('reverses on the first frame even without pointer steering', () => {
    const c = new MachiController(undefined, INTI_3D);
    for (const dx of [1, -1, 1]) {
      const before = c.x;
      c.update(1 / 60, { dx, dy: 0, attack: false });
      expect(c.x - before).toBeCloseTo(dx * 138 / 60);
    }
  });
});
