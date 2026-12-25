const rad = Math.PI / 180;
export const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

/** Inside the sideways dead band, keep the stance if the player reverses
 * travel. The same planted feet can lead a forward or a backward step. */
export function steer(travel: number, aim: number, backing: boolean, stance = aim) {
  const across = Math.abs(wrap(travel - aim));
  let backwards = across > 105*rad;
  if (across >= 75*rad && !backwards) {
    const pivot = Math.abs(wrap(travel - stance));
    backwards = pivot > (backing ? 75 : 105)*rad;
  }
  const feet = travel + (backwards ? Math.PI : 0);
  const give = Math.max(-8*rad, Math.min(8*rad, wrap(aim-feet)));
  return { backwards, feet:wrap(feet+give) };
}
