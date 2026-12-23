import { wrap } from './steering';

export const RIGHT = 'quite_derecha', LEFT = 'quite_izquierda';
export type Quite = typeof RIGHT | typeof LEFT;
export const QUITE_TIME = 19/24;

export function isQuite(name: string): name is Quite {
  return name === RIGHT || name === LEFT;
}

// In guemes_quite.py the boots are planted relative to this hip travel.
// Return body heights, with the left foot leading towards local +X.
export function travelAt(clip: Quite, time: number) {
  const t = Math.max(0, Math.min(1, (time*24 - 1)/11));
  return (clip === RIGHT ? -.92 : .92)*t*t*(3-2*t);
}

export function evading(time: number) {
  return time >= 1/24 && time < 10/24;
}

export function quite(aim: number, movement: { x: number; z: number }): { clip: Quite; facing: number } {
  const { x, z } = movement;
  // Without movement, slip to the sword side. With input, take the step
  // along it and choose the pivot that keeps the opponent in sight.
  const way = Math.hypot(x,z) < .1 ? aim-Math.PI/2 : Math.atan2(x,z);
  const clip = Math.sin(way-aim) > 0 ? LEFT : RIGHT;
  const facing = wrap(way + (clip === RIGHT ? Math.PI/2 : -Math.PI/2));
  return { clip, facing };
}
