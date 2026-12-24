import { surface } from './weaponSurface';

// The butt, grip and muzzle stay on props.py's original rig, in thousandths of a unit.
export function musket(withBayonet: boolean) {
  const wood = surface(), metal = surface(), brass = surface();
  const six = [[1,0],[.66,1],[-.66,1],[-1,0],[-.66,-1],[.66,-1]];
  const walnut = [0xb76832,0x874120,0x482319,0x482319,0x874120,0xb76832];
  const gold = [0xffde84,0xd99d4b,0x865225,0x865225,0xd99d4b,0xffde84];
  const iron = [0xb6c3c9,0x60697b,0x33313b,0x33313b,0x60697b,0xb6c3c9];

  // Sloped comb, narrow wrist, fore-end and butt plate.
  wood.sweep([
    [4,-12,29,12],[33,-10,26,12],[70,-6,21,11],[98,-8,13,9],[123,-2,13,10],
    [148,2,17,12],[188,2,16,11],[215,3,12,10],[493,6,9,8],
  ], six, walnut);
  brass.sweep([[0,-12,30,12.5],[6,-12,30,12.5],[10,-12,28,12]], six, gold);
  metal.sweep([[119,20,9,9],[180,20,9,9],[230,20,8,8],[590,20,7.5,7.5],
    [612,20,8.5,8.5],[620,20,8.5,8.5]], six, iron);
  for (const x of [213,351,477]) brass.sweep([[x-5,12,17,11],[x+5,12,17,11]], six, gold);

  // Lock plate, cock, pan and frizzen.
  metal.sweep([[122,4,4,13],[136,5,10,14],[168,6,10,14],[181,7,5,12]], six, iron);
  metal.sweep([[139,4,5,16],[144,18,4,16],[136,31,4,15],[140,39,5,15],[153,40,5,15]], six, iron, true);
  brass.sweep([[152,20,4,12],[167,20,4,12]], six, gold);
  metal.sweep([[169,22,3,11],[162,33,3,11],[163,40,2,11]], six, iron, true);

  // Trigger guard and ramrod with its pipes.
  brass.sweep([[119,-12,3,4],[124,-22,3,4],[133,-25,3,4],[153,-24,3,4],
    [164,-19,3,4],[167,-11,3,4]], six, gold, true);
  metal.sweep([[140,-10,3,3],[138,-16,2,3],[132,-19,1,3]], six, iron, true);
  metal.sweep([[239,-8,2,2],[509,-6,2,2],[513,-6,3,3]], six, iron);
  for (const x of [260,405,480]) brass.sweep([[x-6,-5,5,4],[x+6,-5,5,4]], six, gold);

  const parts = new Map([['madera',wood.finish()],['hierro',metal.finish()],['bronce',brass.finish()]]);
  if (withBayonet) {
    const steel = surface();
    // Socket behind the muzzle. Offset the elbow and triangular blade to clear the bore.
    steel.sweep([[581,20,10,10],[586,20,12,12],[591,20,10,10],
      [606,20,10,10],[609,20,12,12],[614,20,12,12]], six, iron);
    steel.sweep([[597,16,6,5],[604,5,6,5],[615,1,5,5],[633,1,5,5]], six, iron, true, -8);
    steel.sweep([[624,1,6,5],[636,2,10,7],[654,2,9,6],[762,5,5,4],[800,8,.3,.3]],
      [[1,0],[-.55,1],[-1,0],[-.55,-1]], [0xb6d2df,0xfff8da,0xfff8da,0x819caf], false, -8);
    parts.set('acero', steel.finish());
  }
  return parts;
}
