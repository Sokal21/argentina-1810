import { expect, it } from 'vitest';
import { mobileFile } from '../tools/mobileAssets';

it('keeps game assets and the separate possessed enemy clips', () => {
  for (const file of [
    'machi/giro_lado_frente.png',
    'machi/3d/inti.glb',
    'apestado/3d/anims/agonia.glb',
    'apestado/3d/anims/salto.glb',
    'apestado/3d/anims',
    'edificios/3d/cabildo.glb',
    'titulo/logo.png',
  ])
    expect(mobileFile(file)).toBe(true);
});

it('excludes authoring data and print assets from local installs', () => {
  for (const file of [
    'cabral/3d/impresion/cabral.stl',
    'machi/3d/anims/base.glb',
    'pulpero/3d/giro_a.png',
    'machi/3d/tripo/id.json',
    'edificios/3d/fragua_piedra_a.png',
    'tropa/capitan3d/anims/paso.glb',
    'gente/3d/remedios/tripo/model.glb',
    'bosque/concept/pasto_b.png',
    'chonchon/3d/referencia/ref.glb',
    '.assetsignore',
  ])
    expect(mobileFile(file)).toBe(false);
});
