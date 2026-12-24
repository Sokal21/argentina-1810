// Written by tools/build_plant_atlas.py: where each drawing is on campo/3d/plantas.png (left, top,
// width, height), and how many of its pixels make one of the drawing's own.
export const SHEET = { width: 1024, height: 462 };
export const DRAWINGS: Record<string, { scale: number; drawings: [number, number, number, number][] }> = {
  cortadera: { scale: 1, drawings: [[370, 286, 104, 88], [476, 286, 62, 88], [540, 286, 104, 88]] },
  cardo: { scale: 1, drawings: [[848, 2, 62, 108], [912, 2, 64, 108], [2, 286, 62, 108]] },
  tuna: { scale: 1, drawings: [[800, 286, 94, 64], [896, 286, 98, 64], [2, 396, 94, 64]] },
  maiz: { scale: 1, drawings: [[66, 286, 100, 104], [168, 286, 98, 104], [268, 286, 100, 104]] },
  junco: { scale: 1, drawings: [[646, 286, 52, 80], [700, 286, 44, 80], [746, 286, 52, 80]] },
  tala: { scale: 2, drawings: [[476, 2, 370, 224], [2, 2, 472, 282]] },
};
