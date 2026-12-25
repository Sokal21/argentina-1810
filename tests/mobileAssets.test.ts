import { execFileSync } from 'node:child_process';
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
    'prensa',
    'prensa/instagram.svg',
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
    'prensa/infernales.jpg',
  ])
    expect(mobileFile(file)).toBe(false);
});

it('ships only the kinds of file the installed apps accept', () => {
  // As src/gameManifest.ts checks them. One .jpg of the landing page kept two releases from the phones.
  const accepted = /^(?:[a-zA-Z0-9_-][a-zA-Z0-9._-]*\/)*[a-zA-Z0-9_-][a-zA-Z0-9._-]*\.(?:html|js|css|png|webp|gif|svg|ttf|mp3|mp4|glb|txt|json)$/;
  const assets = execFileSync('git', ['ls-files', '-z', 'assets'], { encoding: 'utf8', maxBuffer: 1 << 26 }).split('\0').filter(Boolean);
  const shipped = assets.map(path => path.slice('assets/'.length)).filter(path => path !== '_headers' && mobileFile(path));
  expect(shipped.length).toBeGreaterThan(100);
  expect(shipped.filter(path => !accepted.test(path))).toEqual([]);
});
