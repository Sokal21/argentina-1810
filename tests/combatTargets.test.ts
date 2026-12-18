import { expect, it } from 'vitest';
import { musketSweep } from '../src/scenes/combatTargets';
import { overlaps } from '../src/world/footprint';

it('matches the old ordered search, including removal of escorts between hits', () => {
  function run(optimized: boolean) {
    const foes = Array.from({ length: 24 }, (_, id) => ({
      id, body: { x: 100, y: 0, hw: 1, hh: 1 },
    }));
    let copies = 0;
    const roster = () => { copies++; return [...foes]; };
    type Target = typeof foes[number];
    const exposed = (f: Target) => f.id !== 0;
    const hits: number[] = [];
    function hit(f: Target) {
      hits.push(f.id);
      foes.splice(1, 3);
    }
    const sweep = optimized ? musketSweep(roster, exposed, 1, hit) : (x: number, y: number) => {
      const struck = roster().find(f => exposed(f) && overlaps({ x, y, hw: 1, hh: 1 }, f.body));
      if (struck) hit(struck);
      return !!struck;
    };
    expect(copies).toBe(0);
    for (let bullet = 0; bullet < 2; bullet++) {
      for (let x = 4; x <= 100; x += 4) if (sweep(x, 0)) break;
    }
    return { hits, copies };
  }
  expect(run(false)).toEqual({ hits: [1, 4], copies: 50 });
  expect(run(true)).toEqual({ hits: [1, 4], copies: 2 });
});
