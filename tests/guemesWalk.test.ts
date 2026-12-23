import { describe, expect, it } from 'vitest';
import { steer, wrap } from '../src/guemes/steering';

const rad = Math.PI/180;
describe('Güemes · apuntado independiente de la marcha', () => {
  it('retreats facing the target from any heading', () => {
    for (let i=0; i<360; i+=15) {
      const aim = i*rad;
      const {feet,backwards} = steer(aim+Math.PI,aim,false);
      expect(backwards).toBe(true);
      expect(wrap(feet-aim)).toBeCloseTo(0);
      expect(steer(aim,aim,true).backwards).toBe(false);
    }
  });

  it('holds the previous gait near a lateral step and limits spine twist', () => {
    for (const previous of [true,false]) {
      for (const sign of [-1,1]) {
        for (let i=0;i<=180;i++) {
          const travel = i*rad*sign;
          const result = steer(travel,0,previous);
          if (i>75 && i<105) expect(result.backwards).toBe(previous);
          expect(Math.abs(result.feet)).toBeLessThanOrEqual(98*rad);
        }
      }
    }
  });
});
