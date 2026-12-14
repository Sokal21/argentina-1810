import { afterEach, expect, it } from 'vitest';
import { AnimationClip, Group, NumberKeyframeTrack } from 'three';
import { Motion } from '../src/three/motion';

function animated() {
  const body = new Group();
  body.animations = ['walk', 'run'].map(name =>
    new AnimationClip(name, 2, [new NumberKeyframeTrack('.position[x]', [0, 2], [0, 2])]));
  const motion = new Motion(body);
  motion.play('walk');
  motion.update(0);
  return { motion, body };
}

afterEach(() => { Motion.poseFps = 0; });

it.each([12, 18, 24, 60, 0])('samples %i fps without slowing the clip', fps => {
  Motion.poseFps = fps;
  const { motion, body } = animated();
  let changes = 0;
  for (let i = 0; i < 120; i++) {
    const before = body.position.x;
    motion.update(1 / 120);
    if (before !== body.position.x) changes++;
  }
  expect(changes).toBe(fps || 120);
  expect(body.position.x).toBeCloseTo(1);
});

it('starts a new action immediately without counting the previous held time', () => {
  Motion.poseFps = 12;
  const { motion, body } = animated();
  motion.update(0.05);
  expect(body.position.x).toBe(0);
  motion.play('run', { blend: 0 });
  motion.update(0.01);
  expect(body.position.x).toBeCloseTo(0.01);
  motion.hold('run', 0.75);
  motion.update(0);
  expect(body.position.x).toBeCloseTo(1.5);
});
