// Everything measured and tuned for the machi's sprites: which sheet holds
// which animation, how each frame is anchored, and how one view turns into
// another. No engine code here, so it can be read by tools and tests alike.

/** The five drawn views. Sideways and diagonal ones are mirrored for the right. */
export type View = 'south' | 'down' | 'front' | 'back' | 'north';

export interface Sheet {
  /** Path under assets/. One row of frames, FRAME tall. */
  src: string;
  frames: number;
  /** Width of a frame, for sheets wider than FRAME: a sabre at full stretch needs the room. */
  w?: number;
  /** Height of a frame, for sheets taller than FRAME: a sabre raised overhead needs the room. */
  h?: number;
  /** Horizontal direction the art looks at; the other is drawn mirrored. 0 = never mirrored. */
  faces: -1 | 0 | 1;
  /** Leading frames left out of the loop because they repeat the standing pose. */
  skip: number;
  /**
   * X of the body's centre inside a frame, one value or one per frame. Frames
   * are centred on the whole figure including the drum, so the body sits at a
   * different x in each sheet and would slide on every change without this.
   */
  ax: number | number[];
  /**
   * Vertical shift in sprite pixels, positive is down. Her standing height is
   * the same everywhere, but each trot was generated with its own bounce, so
   * without this her head changes height with the view.
   */
  ay?: number;
  /** Hold this single frame (views with no idle sheet of their own). */
  still?: number;
  /**
   * Frames in the order they are shown, spread evenly over the action, for a
   * sheet that is not simply played from first to last.
   */
  order?: number[];
  /** Attack sheets: first frame after the light has left the branch. */
  cast?: number;
  /**
   * Attack sheets: where the light sits on the branch tip in the last lit
   * frame, as [x from the body's centre in the unmirrored art, height above
   * her feet]. The bolt starts there.
   */
  muzzle?: [number, number];
}

export interface Turn {
  sheet: string;
  frames: number[];
  fps?: number;
  /**
   * The turn reverses the direction of travel: she coasts to a stop and
   * picks up speed again while it plays instead of flipping her velocity.
   */
  pivot?: boolean;
}

export const FRAME = 94; // every sheet uses square frames of this size
export const FPS = 8;
export const TURN_FPS = 12;

export const SPEED = 70;        // sprite pixels per second, horizontally
export const ISO_Y = 0.5;       // vertical foreshortening of the ground plane
export const ATTACK_SLOW = 0.33; // share of her speed she keeps while attacking
export const ATTACK_TIME = 8 / FPS; // one full cast, in seconds
export const ATTACK_UNWIND = 1.5;   // speed of the backwards return when the key is released
export const IDLE_REST = 2.5;   // seconds standing still between two plays of the idle gesture
export const PIVOT_DRIFT = 0.5; // share of her speed she keeps when a pivot starts
export const PIVOT_STOP = 0.25; // fraction of a pivot spent slowing down before she moves the new way
export const COAST_GRACE = 0.15; // a stop shorter than this still counts as "was moving"
// With a free direction (the pointer) she is drawn in the nearest of her
// eight views. She keeps the current one this many radians past its sector's
// edge, so a direction resting on the boundary does not flicker.
export const SNAP_STICK = 0.14;
// Casting while walking more against the aim than with it, she backs away
// instead of striding forwards. This is how far against: the cosine of the
// angle between where she walks and where she aims.
export const RETREAT_BELOW = -0.3;

export const DASH_DISTANCE = 84;  // sprite pixels a dash covers along the ground
export const DASH_TIME = 0.32;    // seconds it lasts
export const SHOULDER_TIME = 0.25; // seconds to bring a musket up to the shoulder
export const SHOT_TIME = 0.45;     // seconds from the shot until the musket is slung again
export const DEATH_FPS = 8;        // frames per second of her death
export const DASH_COOLDOWN = 0.12; // seconds after one ends before the next can start (0.45 until the user asked to chain them, 26/10/2026)
export const DASH_CHAIN = 0.7;     // how far through a dash (a share of it) another can be started straight from it
export const DASH_BUFFER = 0.3;    // seconds a press is kept, if it cannot dash yet, to dash as soon as it can

export const BOLT_SPEED = 380;  // sprite pixels per second along the ground (230 until the user asked for quicker, 25/10/2026)
export const BOLT_RANGE = 390;  // ground distance it covers before fizzling out (260 until the user asked half as far again, 25/10/2026)

export const SHEETS: Record<string, Sheet> = {
  idle_front:  { src: 'machi/idle/idle_sheet.png',   frames: 8, faces: -1, skip: 0, ax: 55.6 },
  trot_front:  { src: 'machi/trote/trote_sheet.png', frames: 8, faces: -1, skip: 1, ax: 55.6, ay: -2 },

  // Down diagonal. Its base pose is frame 3 of the south-to-front turn.
  idle_down:   { src: 'machi/diag_abajo/idle_sheet.png',  frames: 8, faces: -1, skip: 0, ax: 50.7 },
  trot_down:   { src: 'machi/diag_abajo/trote_sheet.png', frames: 8, faces: -1, skip: 0, ax: 51.8 },

  idle_back:   { src: 'machi/idle_espalda/idle_espalda_sheet.png',   frames: 8, faces: -1, skip: 0, ax: 50.6 },
  trot_back:   { src: 'machi/trote_espalda/trote_espalda_sheet.png', frames: 8, faces: -1, skip: 1, ax: 50.6, ay: 1 },

  // The straight views have no idle of their own: they hold the trot's standing frame.
  idle_south:  { src: 'machi/trote_abajo/trote_abajo_sheet.png',   frames: 8, faces: 0, skip: 0, ax: 48, still: 0 },
  trot_south:  { src: 'machi/trote_abajo/trote_abajo_sheet.png',   frames: 8, faces: 0, skip: 1, ax: 48, ay: 1 },
  idle_north:  { src: 'machi/trote_arriba/trote_arriba_sheet.png', frames: 8, faces: 0, skip: 0, ax: 45.1, still: 0 },
  trot_north:  { src: 'machi/trote_arriba/trote_arriba_sheet.png', frames: 8, faces: 0, skip: 1, ax: 45.1, ay: 1 },

  // Slow walk while casting with the branch.
  attack_front: { src: 'machi/ataque_caminata/ataque_caminata_sheet.png', frames: 8, faces: -1, skip: 0, ax: 55.6, ay: -1, cast: 6, muzzle: [-34, 52] },
  attack_down:  { src: 'machi/diag_abajo/ataque_sheet.png',               frames: 8, faces: -1, skip: 0, ax: 51.3, cast: 5, muzzle: [-36, 29] },
  attack_back:  { src: 'machi/ataque_caminata_espalda/sheet.png',         frames: 8, faces: -1, skip: 0, ax: 50.3, cast: 6, muzzle: [-40, 72] },
  attack_south: { src: 'machi/ataque_caminata_abajo/sheet.png',           frames: 8, faces: 0, skip: 0, ax: 47.8, ay: -1, cast: 6, muzzle: [3, 26] },
  attack_north: { src: 'machi/ataque_caminata_arriba/sheet.png',          frames: 8, faces: 0, skip: 0, ax: 45.1, ay: -1, cast: 6, muzzle: [-16, 86] },

  // The same casts with her feet planted, for attacking while standing still.
  // Built by tools/build_attack_standing.py from the walking sheets above.
  attack_still_front: { src: 'machi/ataque_caminata/ataque_de_pie_sheet.png', frames: 8, faces: -1, skip: 0, ax: 55.6, ay: -1, cast: 6, muzzle: [-34, 52] },
  attack_still_down:  { src: 'machi/diag_abajo/ataque_de_pie_sheet.png',               frames: 8, faces: -1, skip: 0, ax: 51.3, cast: 5, muzzle: [-36, 29] },
  attack_still_back:  { src: 'machi/ataque_caminata_espalda/de_pie_sheet.png',         frames: 8, faces: -1, skip: 0, ax: 50.3, cast: 6, muzzle: [-40, 72] },
  attack_still_south: { src: 'machi/ataque_caminata_abajo/de_pie_sheet.png',           frames: 8, faces: 0, skip: 0, ax: 47.8, ay: -1, cast: 6, muzzle: [3, 26] },
  attack_still_north: { src: 'machi/ataque_caminata_arriba/de_pie_sheet.png',          frames: 8, faces: 0, skip: 0, ax: 45.1, ay: -1, cast: 6, muzzle: [-16, 86] },

  turn_front_back:  { src: 'machi/giro_frente_espalda/giro_sheet.png', frames: 6, faces: -1, skip: 0,
                      ax: [55.8, 55.2, 54.7, 52.6, 50.7, 48.0] },
  turn_south_front: { src: 'machi/giro_abajo_frente/giro_sheet.png',   frames: 6, faces: -1, skip: 0,
                      ax: [48.0, 48.1, 48.1, 48.1, 48.9, 48.6] },
  // Built by tools/build_turn_north_south.py and build_turn_north_back.py, already centred on the body.
  turn_north_south: { src: 'machi/giro_arriba_abajo/giro_sheet_ajustado.png',   frames: 5, faces: 0, skip: 0, ax: 47, ay: -1 },
  turn_north_back:  { src: 'machi/giro_arriba_espalda/giro_sheet_ajustado.png', frames: 2, faces: -1, skip: 0, ax: 47, ay: 2 },
  // Built by tools/build_turn_side_flip.py: facing left -> facing right,
  // never mirrored, already centred on the body.
  flip_front: { src: 'machi/giro_lado_frente.png',   frames: 5, faces: 0, skip: 0, ax: 47 },
  flip_down:  { src: 'machi/giro_lado_diagonal.png', frames: 5, faces: 0, skip: 0, ax: 47 },
  flip_back:  { src: 'machi/giro_lado_espalda.png',  frames: 5, faces: 0, skip: 0, ax: 47 },
};

// Turning on the spot: the same turns generated with her feet planted, for
// when she follows the aim without walking.
Object.assign(SHEETS, {
  pivot_south_front: { src: 'machi/giros_de_pie/abajo_frente.png',   frames: 6, faces: -1, skip: 0,
                       ax: [48.0, 47.9, 47.9, 47.9, 48.2, 48.3] },
  pivot_front_back:  { src: 'machi/giros_de_pie/frente_espalda.png', frames: 6, faces: -1, skip: 0,
                       ax: [55.8, 55.3, 54.4, 51.6, 49.2, 47.3] },
  pivot_north_back:  { src: 'machi/giros_de_pie/arriba_espalda.png', frames: 6, faces: -1, skip: 0,
                       ax: [45.0, 45.7, 45.8, 46.2, 46.5, 46.6] },
  // Built by tools/build_turn_side_flip.py, already centred on the body.
  pivot_flip_front:  { src: 'machi/giros_de_pie/lado_frente.png',   frames: 5, faces: 0, skip: 0, ax: 47 },
  pivot_flip_down:   { src: 'machi/giros_de_pie/lado_diagonal.png', frames: 5, faces: 0, skip: 0, ax: 47 },
  pivot_flip_back:   { src: 'machi/giros_de_pie/lado_espalda.png',  frames: 5, faces: 0, skip: 0, ax: 47 },
} satisfies Record<string, Sheet>);

// Backing away while casting: aiming one way and walking the other. Each
// starts from its walking cast's numbers and overrides what was measured to
// differ: the light leaves the branch on another frame and from another spot.
const RETREATS: Record<View, Partial<Sheet> & { src: string }> = {
  front: { src: 'machi/ataque_retroceso/frente_pies_atras.png',   ax: 56,   cast: 6, muzzle: [-47, 52] },
  down:  { src: 'machi/ataque_retroceso/diagonal_pies_atras.png', ax: 52,   cast: 6, muzzle: [-40, 26] },
  back:  { src: 'machi/ataque_retroceso/espalda_pies_atras.png',  ax: 50.5, cast: 5, muzzle: [-37, 69] },
  south: { src: 'machi/ataque_retroceso/abajo_pies_atras.png',    ax: 47.8, cast: 6, muzzle: [1, 20] },
  north: { src: 'machi/ataque_retroceso/arriba_pies_atras.png',   ax: 45,   cast: 6, muzzle: [-14, 88] },
};
for (const [view, measured] of Object.entries(RETREATS)) {
  SHEETS[`retreat_${view}`] = { ...SHEETS[`attack_${view}`], ...measured };
}

// The dash: a sideways skid. The sheets go from standing down into the
// longest, lowest point of the slide and stop there, so they are played out
// fast, held, and partly back: she is at full stretch while she is quickest
// and has started to rise by the time she stops. The anchor stays on her
// standing spot, so the lunge reaches forward from it.
const DASH_ORDER = [1, 3, 4, 5, 5, 5, 4, 3, 2];
Object.assign(SHEETS, {
  dash_front: { src: 'machi/dash/frente.png',   frames: 6, faces: -1, skip: 0, ax: 55.6, order: DASH_ORDER },
  dash_down:  { src: 'machi/dash/diagonal.png', frames: 6, faces: -1, skip: 0, ax: 51.1, order: DASH_ORDER },
  dash_back:  { src: 'machi/dash/espalda.png',  frames: 6, faces: -1, skip: 0, ax: 50.4, order: DASH_ORDER },
  dash_south: { src: 'machi/dash/abajo.png',    frames: 6, faces: 0, skip: 0, ax: 48, order: DASH_ORDER },
  dash_north: { src: 'machi/dash/arriba.png',   frames: 6, faces: 0, skip: 0, ax: 45.8, order: DASH_ORDER },
  // The healing ritual, drawn facing the viewer only.
  heal: { src: 'machi/curacion/sheet.png', frames: 8, faces: 0, skip: 0, ax: 48 },
  // Beating her kultrún to call the nahuel.
  call: { src: 'machi/invocacion/sheet.png', frames: 8, faces: 0, skip: 0, ax: 48 },
  // A draught from her gourd.
  drink: { src: 'machi/trago/sheet.png', frames: 8, faces: 0, skip: 0, ax: 48 },
  // Her death: she drops what she holds, falls to her knees and then on her face.
  death_front: { src: 'machi/muerte/frente.png', frames: 12, faces: -1, skip: 0, ax: 55.6 },
} satisfies Record<string, Sheet>);

/**
 * Views in turning order, from facing the camera to facing away. A change
 * between two views that are not neighbours chains the turns in between.
 */
export const VIEW_ORDER: View[] = ['south', 'down', 'front', 'back', 'north'];

/**
 * In-between frames played when the view changes. Keys are `from>to`, or
 * `view:side>view:side` for a change of side within one view (-1 left, 1
 * right). The first and last frames of a turn sheet are left out because they
 * duplicate the views it connects; the opposite turn plays the same frames
 * backwards.
 */
export const TURNS: Record<string, Turn> = {
  // The down diagonal is frame 3 of this same turn sheet, so the turn splits
  // into the half before it and the half after it.
  'south>down': { sheet: 'turn_south_front', frames: [1, 2], fps: 14 },
  'down>south': { sheet: 'turn_south_front', frames: [2, 1], fps: 14 },
  'down>front': { sheet: 'turn_south_front', frames: [4, 5], fps: 14 },
  'front>down': { sheet: 'turn_south_front', frames: [5, 4], fps: 14 },
  'front>back': { sheet: 'turn_front_back', frames: [2, 3, 4] },
  'back>front': { sheet: 'turn_front_back', frames: [4, 3, 2] },
  'north>back': { sheet: 'turn_north_back', frames: [0, 1] },
  'back>north': { sheet: 'turn_north_back', frames: [1, 0] },
  'north>south': { sheet: 'turn_north_south', frames: [0, 1, 2, 3, 4], fps: 14, pivot: true },
  'south>north': { sheet: 'turn_north_south', frames: [4, 3, 2, 1, 0], fps: 14, pivot: true },
  'front:-1>front:1': { sheet: 'flip_front', frames: [0, 1, 2, 3, 4], fps: 14, pivot: true },
  'front:1>front:-1': { sheet: 'flip_front', frames: [4, 3, 2, 1, 0], fps: 14, pivot: true },
  'down:-1>down:1':   { sheet: 'flip_down',  frames: [0, 1, 2, 3, 4], fps: 14, pivot: true },
  'down:1>down:-1':   { sheet: 'flip_down',  frames: [4, 3, 2, 1, 0], fps: 14, pivot: true },
  'back:-1>back:1':   { sheet: 'flip_back',  frames: [0, 1, 2, 3, 4], fps: 14, pivot: true },
  'back:1>back:-1':   { sheet: 'flip_back',  frames: [4, 3, 2, 1, 0], fps: 14, pivot: true },
};

/**
 * The turns used while she stands. There is no dedicated about-turn: facing
 * the opposite way chains the turns through every view in between.
 */
export const STANDING_TURNS: Record<string, Turn> = {
  'south>down': { sheet: 'pivot_south_front', frames: [1, 2], fps: 14 },
  'down>south': { sheet: 'pivot_south_front', frames: [2, 1], fps: 14 },
  'down>front': { sheet: 'pivot_south_front', frames: [3, 4], fps: 14 },
  'front>down': { sheet: 'pivot_south_front', frames: [4, 3], fps: 14 },
  'front>back': { sheet: 'pivot_front_back', frames: [1, 2, 3, 4], fps: 14 },
  'back>front': { sheet: 'pivot_front_back', frames: [4, 3, 2, 1], fps: 14 },
  'north>back': { sheet: 'pivot_north_back', frames: [2, 4], fps: 14 },
  'back>north': { sheet: 'pivot_north_back', frames: [4, 2], fps: 14 },
  'front:-1>front:1': { sheet: 'pivot_flip_front', frames: [0, 1, 2, 3, 4], fps: 14 },
  'front:1>front:-1': { sheet: 'pivot_flip_front', frames: [4, 3, 2, 1, 0], fps: 14 },
  'down:-1>down:1':   { sheet: 'pivot_flip_down',  frames: [0, 1, 2, 3, 4], fps: 14 },
  'down:1>down:-1':   { sheet: 'pivot_flip_down',  frames: [4, 3, 2, 1, 0], fps: 14 },
  'back:-1>back:1':   { sheet: 'pivot_flip_back',  frames: [0, 1, 2, 3, 4], fps: 14 },
  'back:1>back:-1':   { sheet: 'pivot_flip_back',  frames: [4, 3, 2, 1, 0], fps: 14 },
};

/** One character's art: the sheets to pose from and the turns between views. */
export interface Kit {
  sheets: Record<string, Sheet>;
  turns: Record<string, Turn>;
  /** Turns made on the spot. */
  pivots: Record<string, Turn>;
  /** Set for a character whose attack is a blow at arm's length, not a spell. */
  melee?: Melee;
  /** Set for a character who does not walk at SPEED: sprite pixels per second. */
  speed?: number;
  /** Movement is independent of aim and visual pivots, including while sprinting. */
  freeMovement?: boolean;
  /** Set for a character who keeps another share of their speed than ATTACK_SLOW while attacking. */
  attackSlow?: number;
  /** Set for a character whose dash is not the usual length: seconds it lasts and ground it covers. */
  dash?: { time: number; distance: number };
  /** Set for a character who brings a musket up slower or quicker than the usual: seconds it takes. */
  shoulder?: number;
  /** And for one whose shot takes longer to come back from: seconds from the shot till it is slung. */
  shot?: number;
  /**
   * Both for the musket alone, where it is slower than a grenade (Cabral takes it from his back and
   * puts it back there); and `putBack`, the end of `shot` spent putting it back, which is also how
   * long he takes to put it away unfired.
   */
  musketTimes?: { shoulder: number; shot: number; putBack?: number };
}

/** A blow struck standing still, which lands on everything in a cone in front. */
export interface Melee {
  /** Seconds the whole swing takes, during which they do not walk. */
  time: number;
  /** Seconds into it at which the blow lands. */
  hit: number;
  /** How far along the ground it reaches. */
  reach: number;
  /** Half the cone's width, in radians. */
  arc: number;
  damage: number;
}

export const INTI: Kit = { sheets: SHEETS, turns: TURNS, pivots: STANDING_TURNS };

// Cabral, the grenadier. Standing still he squares his shoulders and sets
// his shako straight now and then. He has a turn for every change of view, walking; standing
// he uses the same ones.
const cabralTrot = (file: string, faces: Sheet['faces'], ax: number, frames = 8): Sheet =>
  ({ src: `cabral/trote_${file}.png`, frames, faces, skip: 0, ax });
const CABRAL_TROTS: Record<View, Sheet> = {
  south: cabralTrot('sur', 0, 47),
  // Unlike Inti's, his front views are drawn heading right.
  // Its last two frames repeat the first two, which made him take the same
  // step twice running: the cycle is the first six.
  down: cabralTrot('diagonal', 1, 45, 6),
  front: cabralTrot('frente', 1, 47),
  back: cabralTrot('espalda', 1, 44),
  north: cabralTrot('norte', 0, 44),
};
// Played fast: at Inti's pace they felt stiff, since he has few frames to
// spare for easing in and out.
const CABRAL_TURN_FPS = 20;
const cabralTurn = (sheet: string, frames: number[], pivot = false): Turn =>
  ({ sheet, frames, fps: CABRAL_TURN_FPS, ...(pivot && { pivot }) });
const forth = (n: number) => [...Array(n).keys()];
const back = (n: number) => forth(n).reverse();
const CABRAL_TURNS: Record<string, Turn> = {
  // Straight on to three-quarters, drawn in twelve small steps. It reaches
  // the down diagonal on its fourth frame and three-quarters by its sixth,
  // then overshoots into a profile; the frames between those poses are used.
  // The short ones also show the frame nearest the view they are reaching:
  // one frame alone lasts a twentieth of a second and cannot be seen.
  'south>down': cabralTurn('turn_south_front', [2, 3]),
  'down>south': cabralTurn('turn_south_front', [2, 1]),
  'down>front': cabralTurn('turn_south_front', [4, 5]),
  'front>down': cabralTurn('turn_south_front', [4, 3]),
  'south>front': cabralTurn('turn_south_front', [2, 3, 4]),
  'front>south': cabralTurn('turn_south_front', [4, 3, 2]),
  // From his chest to his back, through a profile. Only the two frames
  // either side of the profile: with all four in between it was drawn in
  // more detail than his other turns, and stood out from them.
  'front>back': cabralTurn('turn_front_back', [2, 3]),
  'back>front': cabralTurn('turn_front_back', [3, 2]),
  // A small one, squaring his back to the viewer. Its first frame is the
  // three-quarter view itself, without his sabre.
  'back>north': cabralTurn('turn_back_north', [1, 2, 3]),
  'north>back': cabralTurn('turn_back_north', [3, 2, 1]),
  // Turning right round, and changing side: assembled from the turns above
  // by tools/build_cabral_turns.py. He slows to a stop and sets off again
  // while they play, instead of sliding the new way with his back to it.
  'north>south': cabralTurn('about_turn', forth(8), true),
  'south>north': cabralTurn('about_turn', back(8), true),
  'front:-1>front:1': cabralTurn('flip_front', forth(7), true),
  'front:1>front:-1': cabralTurn('flip_front', back(7), true),
  'down:-1>down:1': cabralTurn('flip_down', forth(3), true),
  'down:1>down:-1': cabralTurn('flip_down', back(3), true),
  'back:-1>back:1': cabralTurn('flip_back', forth(7), true),
  'back:1>back:-1': cabralTurn('flip_back', back(7), true),
};
const ROLL = [1, 2, 3, 4, 5];
const cabralSheet = (file: string, frames: number, faces: Sheet['faces'], ax: number): Sheet =>
  ({ src: `cabral/${file}.png`, frames, faces, skip: 0, ax });
// His rest. The gesture ends with his hand still up at his hat, so it is
// played out and then back again to bring him to where he started.
const REST = [0, 1, 2, 3, 4, 5, 6, 7, 7, 6, 5, 4, 3, 2, 1];
const cabralRest = (file: string, faces: Sheet['faces'], ax: number): Sheet =>
  ({ ...cabralSheet(`reposo_${file}`, 8, faces, ax), order: REST });
const CABRAL_RESTS: Record<View, Sheet> = {
  south: cabralRest('sur', 0, 47),
  down: cabralRest('diagonal', 1, 45),
  front: cabralRest('frente', 1, 47),
  back: cabralRest('espalda', 1, 33.5),
  north: cabralRest('norte', 0, 36.3),
};
export const CABRAL: Kit = {
  sheets: {
    ...Object.fromEntries(VIEW_ORDER.flatMap(view => [
      [`idle_${view}`, CABRAL_RESTS[view]],
      [`trot_${view}`, CABRAL_TROTS[view]],
    ])),
    // His cut. Its frames are wider than the rest, to fit him lunging with
    // the blade at full stretch.
    slash_south: { ...cabralSheet('tajo_sur', 8, 0, 63), w: 126 },
    slash_down: { ...cabralSheet('tajo_diagonal', 8, 1, 61), w: 126 },
    slash_front: { ...cabralSheet('tajo_frente', 8, 1, 63), w: 126 },
    slash_back: { ...cabralSheet('tajo_espalda', 8, 1, 50), w: 126 },
    slash_north: { ...cabralSheet('tajo_norte', 8, 0, 52), w: 126 },
    // His musket: eight frames of standing, bringing it up, holding it
    // level, the shot, and slinging it again.
    // Seen from the front its third frame swings the barrel out sideways
    // on the way up, which reads as aiming the wrong way: it is skipped.
    musket_south: { ...cabralSheet('mosquete_sur', 8, 0, 63), w: 126, order: [0, 1, 3, 3, 4, 5, 6, 7] },
    musket_down: { ...cabralSheet('mosquete_diagonal', 8, 1, 61), w: 126 },
    musket_front: { ...cabralSheet('mosquete_frente', 8, 1, 63), w: 126 },
    musket_back: { ...cabralSheet('mosquete_espalda', 8, 1, 50), w: 126 },
    musket_north: { ...cabralSheet('mosquete_norte', 8, 0, 52), w: 126 },
    // His grenade, in the same eight steps as the musket: standing, drawing
    // his arm back, held ready, the throw, and straightening up. From the
    // side he is still wound up on the fifth frame, so the throw skips it.
    grenade_south: { ...cabralSheet('granada_sur', 8, 0, 63), w: 126 },
    grenade_down: { ...cabralSheet('granada_diagonal', 8, 1, 61), w: 126 },
    grenade_front: { ...cabralSheet('granada_frente', 8, 1, 63), w: 126, order: [0, 1, 2, 3, 5, 5, 6, 7] },
    grenade_back: { ...cabralSheet('granada_espalda', 8, 1, 50), w: 126 },
    grenade_north: { ...cabralSheet('granada_norte', 8, 0, 52), w: 126 },
    // His death, drawn from the front only: he drops his sabre, clutches his
    // belly, falls to his knees and folds over them.
    death_front: cabralSheet('muerte', 12, 1, 47),
    // His war cry, sabre raised: drawn in a taller frame, so anchored lower.
    roar: { ...cabralSheet('grito', 8, 0, 63), w: 126, h: 126, ay: FRAME - 126 },
    // A draught from his horn flask.
    drink: cabralSheet('trago', 8, 0, 46),
    // His dash: he dives, rolls over his shoulder and comes up crouching.
    // The first frame of each is him standing, which a dash has no time for.
    dash_south: { ...cabralSheet('rodada_sur', 6, 0, 63), w: 126, order: ROLL },
    dash_down: { ...cabralSheet('rodada_diagonal', 6, 1, 61), w: 126, order: ROLL },
    dash_front: { ...cabralSheet('rodada_frente', 6, 1, 63), w: 126, order: ROLL },
    dash_back: { ...cabralSheet('rodada_espalda', 6, 1, 50), w: 126, order: ROLL },
    dash_north: { ...cabralSheet('rodada_norte', 6, 0, 52), w: 126, order: ROLL },
    turn_south_front: cabralSheet('giro_sur_frente_fino', 12, 1, 46),
    turn_front_back: cabralSheet('giro_frente_espalda', 6, 1, 47),
    turn_back_north: cabralSheet('giro_espalda_norte', 6, 1, 45),
    // Assembled, never mirrored, already centred on his body.
    about_turn: cabralSheet('giro_norte_sur', 8, 0, 47),
    flip_front: cabralSheet('giro_lado_frente', 7, 0, 47),
    flip_down: cabralSheet('giro_lado_diagonal', 3, 0, 47),
    flip_back: cabralSheet('giro_lado_espalda', 7, 0, 47),
  },
  turns: CABRAL_TURNS,
  pivots: CABRAL_TURNS,
  // His sabre: a lunging cut that lands as he comes down on his front leg,
  // the fifth of its eight frames.
  melee: { time: 0.5, hit: 0.26, reach: 84, arc: Math.PI * 5 / 12, damage: 2 },
  // A roll takes longer than Inti's slide: at her pace its five frames went
  // by too fast to read. It covers a little more ground for it.
  dash: { time: 0.5, distance: 96 },
  // He has to close with what he fights, so he covers ground faster than Inti.
  speed: 84,
};

export const INTI_3D: Kit = {
  ...INTI, speed: 138, freeMovement: true, attackSlow: 0.75,
  dash: { time: 1, distance: 200 },
};
export const KITS = { inti: INTI, cabral: CABRAL };
export type Hero = keyof typeof KITS;
