const rad = Math.PI / 180;
export const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

/** Cabral's 15° margin prevents a sideways step switching gait every frame. */
export function steer(travel: number, aim: number, backing: boolean) {
  const across = Math.abs(wrap(travel - aim));
  const backwards = across > (backing ? 75 : 105) * rad;
  const feet = travel + (backwards ? Math.PI : 0);
  const give = Math.max(-8*rad, Math.min(8*rad, wrap(aim-feet)));
  return { backwards, feet:wrap(feet+give) };
}
