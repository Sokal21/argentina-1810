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

  it('keeps the stance when reversing sideways mid-swing, even across the angle seam', () => {
    for (let i=0; i<360; i+=15) {
      const aim = i*rad;
      for (const side of [-1,1]) {
        const travel = aim+side*Math.PI/2;
        const first = steer(travel,aim,false);
        const reverse = steer(travel+Math.PI,aim,false,first.feet);
        expect(reverse.backwards).toBe(true);
        expect(wrap(reverse.feet-first.feet)).toBeCloseTo(0);
        const resume = steer(travel,aim,true,reverse.feet);
        expect(resume.backwards).toBe(false);
        expect(wrap(resume.feet-first.feet)).toBeCloseTo(0);
      }
    }
  });
});
