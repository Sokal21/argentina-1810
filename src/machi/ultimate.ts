import { ISO_Y } from './data';
import type { Vec } from './controller';

// Cover the foot of the orb and the visible glow above it, independent of its bobbing.
export function reachesOrb(orb: Vec, feet: Vec, scale = 1): boolean {
  const dy = feet.y - orb.y;
  const gap = dy < 0 ? Math.min(0, dy + 9) : dy;
  return Math.hypot(feet.x - orb.x, gap / ISO_Y) <= 28 * scale;
}

/** What a hero's greatest power takes to charge. */
export const ULTIMATE = 100;

/**
 * The charge of a hero's greatest power, with nothing drawn. It is earned in
 * each one's own way, never ebbs and survives a fall: Inti gathers the orbs
 * her kills leave behind, Cabral fills it with the fury his sabre earns
 * once he has no more room for it.
 */
export class Charge {
  value = 0;

  get ready(): boolean {
    return this.value >= ULTIMATE;
  }

  add(amount: number): void {
    this.value = Math.min(ULTIMATE, this.value + Math.max(0, amount));
  }

  /** Lets it all go, if it is full. Says whether it did. */
  spend(): boolean {
    if (!this.ready) return false;
    this.value = 0;
    return true;
  }
}
