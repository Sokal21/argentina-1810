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
