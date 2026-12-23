export const ORDER = 20/24, PASS = 1.96, PACE = 570;
export const formation = [
  { x: -100, behind: 0, phase: .15, coat: 'white' },
  { x: 95, behind: 18, phase: .47, coat: 'black' },
  { x: -202, behind: 50, phase: .72, coat: 'brown' },
  { x: 190, behind: 84, phase: .29, coat: 'white' },
  { x: -312, behind: 129, phase: .56, coat: 'black' },
  { x: 288, behind: 145, phase: .02, coat: 'brown' },
] as const;

/** Same stagger and speed as the visible lances. Coordinates relative to the order. */
export function chargeHits(x: number, z: number, angle: number, time: number, dt: number) {
  if (time >= ORDER && time-dt < ORDER && Math.hypot(x,z) <= 105) return true;
  const forward = x*Math.sin(angle) + z*Math.cos(angle);
  const side = x*Math.cos(angle) - z*Math.sin(angle);
  if (forward < -360 || forward > 700) return false;
  return formation.some(r => {
    const front = PACE*(time-PASS) - r.behind + 92;
    return Math.abs(side-r.x) <= (Math.abs(r.x) <= 100 ? 103 : 64)
      && forward <= front && forward >= front-PACE*dt-50;
  });
}
