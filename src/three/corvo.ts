import * as THREE from 'three';
import { surface } from './weaponSurface';

// Local coordinates of Cabral's hand socket, in thousandths of a rig unit.
// The blade bends away from the cutting edge. Keep the point on the slash trail.
export const CORVO_TIP = new THREE.Vector3(.340, -.056, 0);

export function corvo() {
  const steel = surface(), brass = surface(), leather = surface();
  const edge = 0xfff9df, flat = 0xc3d4da, groove = 0x627e93, spine = 0x94abbc;
  // A broad polished edge, shallow fuller on both flats and a clipped point.
  steel.sweep([
    [29, 0, 14, 5.6], [49, 0, 14, 5.6], [105, -1, 13, 5.5],
    [160, -4, 12.5, 5.3], [206, -9, 12.5, 5], [246, -16, 13, 5],
    [279, -25, 14, 4.8], [304, -34, 13.5, 4.4], [323, -44, 8, 3],
    [CORVO_TIP.x * 1000, CORVO_TIP.y * 1000, .35, .25],
  ], [[1,0],[.51,1],[-.12,1],[-.42,.72],[-.68,1],[-1,.7],
      [-1,-.7],[-.68,-1],[-.42,-.72],[-.12,-1],[.51,-1]],
  [edge, flat, groove, groove, spine, spine, spine, groove, groove, flat, edge]);

  const hexagon = [[1,0],[.7,1],[-.7,1],[-1,0],[-.7,-1],[.7,-1]];
  const gold = [0xffdb81,0xd99b40,0x915221,0x915221,0xd99b40,0xffdb81];
  // Swept knuckle bow, turned quillon, ferrule and hooked pommel.
  brass.sweep([[-24,4,4,5],[-22,18,4,5],[-14,29,3.6,5],[0,34,3.5,5],
    [14,33,4,5],[23,25,5,6],[25,12,6,8],[25,-3,6,9],[24,-14,5,7],
    [20,-20,4,5],[14,-21,4,5]], hexagon, gold, true);
  brass.sweep([[28,0,15,8],[33,0,16,8],[39,0,14.5,6]], hexagon, gold);
  brass.sweep([[-35,7,4,5],[-31,4,9,9],[-24,1,11,10],[-20,0,9,8]], hexagon, gold);
  brass.sweep([[12,0,9,8],[19,0,9,8]], hexagon, gold);
  leather.sweep([[-22,0,8,7],[-11,-1,9,8],[14,0,8,7]], hexagon,
    [0x865437,0x482b21,0x281c1b,0x281c1b,0x482b21,0x865437]);
  return new Map([['acero',steel.finish()], ['bronce',brass.finish()], ['puño',leather.finish()]]);
}
