import { generateKeyPairSync, sign } from 'node:crypto';
import { expect, it } from 'vitest';
import { digest, verify } from '../src/manifest';
import catalog from '../mobile/catalog.json';

const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const jwk = publicKey.export({ format: 'jwk' });
const item = { path: 'novedades.txt', size: 1, sha256: '0'.repeat(64) };
async function signed(overrides = {}) {
  const payload = JSON.stringify({
    schema: 1, base: await digest(JSON.stringify(catalog)), channel: 'beta', version: 1, files: [item], ...overrides,
  });
  return JSON.stringify({ payload, signature: sign('sha256', Buffer.from(payload), { key: privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64') });
}

it('requires the pinned signer, matching content baseline and channel', async () => {
  const raw = await signed();
  expect((await verify(raw, 'beta', jwk)).files).toEqual([item]);
  await expect(verify(raw, 'beta')).rejects.toThrow();
  await expect(verify(raw.replace('novedades', 'noticias'), 'beta', jwk)).rejects.toThrow();
  await expect(verify(raw, 'production', jwk)).rejects.toThrow();
  await expect(verify(await signed({ base: 'old' }), 'beta', jwk)).rejects.toThrow();
});

it('rejects signed scripts, traversal, duplicates and oversized replacements', async () => {
  for (const files of [[item, item], [{ ...item, size: 513 }], [{ ...item, path: '../titulo/logo.png' }],
    [{ ...item, path: 'index.html' }], [{ ...item, path: 'assets/main.js' }]]) {
    await expect(verify(await signed({ files }), 'beta', jwk)).rejects.toThrow();
  }
});

import { gameManifest } from '../src/gameManifest';
import game from '../mobile/game.json';
import { readFileSync } from 'node:fs';

it('authenticates an entire Android build for one native version', async () => {
  const files = ['index.html', 'assets/game.js', 'hero.png'].map(path => ({ ...item, path }));
  const release = { ...game, schema: 2, build: 'test', files };
  const raw = await signed(release);
  expect((await gameManifest(raw, game.native, jwk)).files).toEqual(files);
  await expect(gameManifest(raw, game.native, jwk, 'ios')).rejects.toThrow();
  await expect(gameManifest(await signed({ ...release, iosNative: '1.0' }), game.native, jwk, 'ios')).rejects.toThrow();
  const shared = await signed({ ...release, iosNative: game.native });
  for (const platform of ['ios', 'android'])
    expect((await gameManifest(shared, game.native, jwk, platform)).files).toEqual(files);
  await expect(gameManifest(raw, '0.0.1', jwk)).rejects.toThrow();
  await expect(gameManifest(raw.replace('hero', 'fake'), game.native, jwk)).rejects.toThrow();
  for (const bad of [files.slice(1), [files[0]], [...files, files[1]], [...files, { ...item, path: '../x.js' }]]) {
    await expect(gameManifest(await signed({ ...release, files: bad }), game.native, jwk)).rejects.toThrow();
  }
});

if (process.env.CHECK_GAME_SITE) it('accepts the actual signed build before deployment', async () => {
  for (const platform of ['ios', 'android'])
    await gameManifest(readFileSync('.tmp/game-site/manifest.json', 'utf8'), game.native, undefined, platform);
});
