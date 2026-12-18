import { ISO_Y } from './data';
import type { Vec } from './controller';

export const MANA = 100;
export const REGEN = 4;   // mana back per second (6 until the user found it came back too fast; 3 too slow, 27/10/2026)

/** Lightning called down on a patch of ground, a moment after it is marked. */
export const STRIKE = {
  cost: 35,
  cooldown: 3,  // seconds (4 until the user asked for it a little shorter, 27/10/2026)
  range: 240,   // how far from her the patch can be, along the ground (160 until the user asked for half as far again)
  radius: 68,   // of the patch (45 until the user asked for it half as wide again, 27/10/2026)
  delay: 0.8,   // seconds between marking it and the bolt
  damage: 2,
};

/** A ritual that gives her life back once she has stood through it: no blow breaks it (the user, 27/10/2026). */
export const HEAL = {
  cost: 45,
  cooldown: 8,
  time: 1,      // seconds she stands rooted
  amount: 2,    // of her life (2, then 1 when the user found it healed too much; 2 again, 28/10/2026: too little)
};

export type Ability = 'strike' | 'heal';
const SPEC = { strike: STRIKE, heal: HEAL };

export interface AbilityInput {
  /** The strike's key is down: she is choosing where it falls. */
  strike: boolean;
  /** The heal's key was pressed this step. */
  heal: boolean;
  /** Where the pointer is in the world. */
  pointer: Vec;
  /** Where she stands. */
  at: Vec;
  /** She is on her feet and not mid-dash. */
  free: boolean;
  /** She has life to win back. */
  hurt: boolean;
  /**
   * With the gamepad the strike is loosed as the musket and the grenade are: held to aim, and let go
   * with the trigger (this, pressed this step); its key let up without it puts it away. Unsaid, it is
   * loosed as its key is let up.
   */
  confirm?: boolean;
}

/** What happened during a step, for whoever draws it and applies it. */
export interface AbilityEvents {
  /** Patches of ground the lightning reached this step. */
  struck: Vec[];
  /** She began the healing ritual. */
  healing: boolean;
  /** She finished it. */
  healed: boolean;
  /** The patch she marked for the lightning this step, if she did. */
  cast: Vec | null;
}

/**
 * Her mana and the abilities that spend it, with nothing drawn. Positions are
 * spots on the ground in the same units as hers: vertical distances on
 * screen are half what they are on the ground.
 */
export class Abilities {
  mana = MANA;
  /** While she is choosing: where the strike would fall. */
  aim: Vec | null = null;
  /** Marked patches, and how long each has waited for its bolt. */
  pending: { x: number; y: number; t: number }[] = [];

  private waits: Record<Ability, number> = { strike: 0, heal: 0 };
  /** Seconds into the healing ritual, or null. */
  private ritual: number | null = null;

  get isHealing(): boolean {
    return this.ritual !== null;
  }

  /** How far into the healing ritual she is, 0 to 1, while she is in it. */
  get healShare(): number | null {
    return this.ritual === null ? null : Math.min(1, this.ritual / HEAL.time);
  }

  /** It could be used right now: off cooldown and paid for. */
  ready(ability: Ability): boolean {
    return this.waits[ability] === 0 && this.mana >= SPEC[ability].cost && this.ritual === null;
  }

  /** How much of its cooldown is left, from 1 (just used) to 0. */
  cooldown(ability: Ability): number {
    return this.waits[ability] / SPEC[ability].cooldown;
  }

  update(dt: number, input: AbilityInput, regenScale = 1): AbilityEvents {
    const events: AbilityEvents = { struck: [], healing: false, healed: false, cast: null };
    this.mana = Math.min(MANA, this.mana + REGEN * regenScale * dt);
    this.waits.strike = Math.max(0, this.waits.strike - dt);
    this.waits.heal = Math.max(0, this.waits.heal - dt);

    for (const patch of this.pending) patch.t += dt;
    events.struck = this.pending.filter(p => p.t >= STRIKE.delay).map(({ x, y }) => ({ x, y }));
    this.pending = this.pending.filter(p => p.t < STRIKE.delay);

    if (this.ritual !== null) {
      this.ritual += dt;
      if (this.ritual >= HEAL.time) {
        this.ritual = null;
        events.healed = true;
      }
    }

    // Holding the key shows where it would fall; letting go casts it there.
    const was = this.aim;
    this.aim = input.strike && input.free ? reach(input.at, input.pointer) : null;
    const loosed = input.confirm === undefined ? was && !input.strike : was && input.confirm;
    if (was && loosed && input.free && this.ready('strike')) {
      this.spend('strike');
      this.pending.push({ ...was, t: 0 });
      events.cast = { ...was };
    }

    if (input.heal && input.free && input.hurt && this.ready('heal')) {
      this.spend('heal');
      this.ritual = 0;
      this.aim = null;
      events.healing = true;
    }
    return events;
  }

  /** She fell: nothing she had under way survives it. */
  reset(): void {
    this.ritual = null;
    this.aim = null;
    this.pending = [];
  }

  private spend(ability: Ability): void {
    this.mana -= SPEC[ability].cost;
    this.waits[ability] = SPEC[ability].cooldown;
  }
}

/** Ground distance between two spots. */
export function ground(a: Vec, b: Vec): number {
  return Math.hypot(b.x - a.x, (b.y - a.y) / ISO_Y);
}

/** The Guardian's collision width includes its arms. Aim at the base of the trunk. */
export function inStrike(patch: Vec, spot: Vec, radius: number, girth: number, guardian: boolean): boolean {
  return ground(patch, spot) <= radius + (guardian ? 0 : girth);
}

// The pointer's spot, pulled in to the strike's range if it is beyond it.
function reach(from: Vec, pointer: Vec): Vec {
  const far = ground(from, pointer);
  if (far <= STRIKE.range) return { x: pointer.x, y: pointer.y };
  const k = STRIKE.range / far;
  return { x: from.x + (pointer.x - from.x) * k, y: from.y + (pointer.y - from.y) * k };
}
