import { createHash, createPrivateKey, createPublicKey, sign, verify } from 'node:crypto';
import { appendFileSync, realpathSync, copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { inventory } from './mobileInventory.mjs';

const hash = data => createHash('sha256').update(data).digest('hex');
const json = path => JSON.parse(readFileSync(path, 'utf8'));
const args = process.argv.slice(2);
const [channel = 'beta'] = args.filter(x => !x.startsWith('--'));
if (!['beta', 'production'].includes(channel) || args.some(a => ![channel, '--prepare', '--baseline', '--ci'].includes(a)))
  throw Error('Expected beta or production');
const note = 'novedades.txt';
const catalogPath = 'mobile/catalog.json';
if (args.includes('--baseline')) {
  // Only routes with an explicit runtime resolver are eligible for replacement.
  const catalog = { [note]: hash('') };
  for (const [path, item] of [...inventory('.tmp/mobile')].sort()) {
    if (/\.glb$|^music\/.+\.mp3$|^historia\/inti\/.+-intro\.mp4$|^titulo\/(plaza|logo|sol|\w+_(lejos|cerca))\.png$|^seleccion\/[^/]+\.png$/.test(path))
      catalog[path] = item.sha256;
  }
  writeFileSync(catalogPath, JSON.stringify(catalog, null, 2) + '\n', { flag: 'wx' });
  process.exit(0);
}
const catalog = json(catalogPath);
const base = hash(JSON.stringify(catalog));
const ci = args.includes('--ci');
if (ci && (channel !== 'beta' || !args.includes('--prepare') || process.env.GITHUB_REF !== 'refs/heads/main'))
  throw Error('CI can only prepare beta releases from main');
if (ci && !process.env.MOBILE_SIGNING_KEY) throw Error('Missing MOBILE_SIGNING_KEY');
const key = createPrivateKey(ci ? process.env.MOBILE_SIGNING_KEY : readFileSync(join(homedir(), '.config/1810/updates.pem')));
delete process.env.MOBILE_SIGNING_KEY;
const pub = createPublicKey(key).export({ format: 'jwk' }), pinned = json('mobile/public.json');
if (pub.x !== pinned.x || pub.y !== pinned.y) throw Error('Signing key mismatch');
const files = [], objects = new Map();
let total = 0;
for (const [path, initial] of Object.entries(catalog)) {
  const root = path === note ? 'mobile' : 'assets';
  if (path.includes('..') || path.includes('\\') || path.startsWith('/')) throw Error('Unsafe catalog path');
  const source = resolve(root, path);
  if (realpathSync(source) !== source) throw Error('Symlinks are not supported: ' + path);
  const bytes = readFileSync(source);
  const sha256 = hash(bytes);
  if (sha256 === initial) continue;
  total += bytes.length;
  if (!bytes.length || bytes.length > (path === note ? 512 : 8 * 1024 ** 2) || total > 24 * 1024 ** 2)
    throw Error('Content exceeds mobile limits: ' + path);
  files.push({ path, sha256, size: bytes.length });
  objects.set(sha256, bytes);
}
let version = Date.now();
if (ci) {
  // Compare against the live release, not just the last commit. This also catches skipped pushes.
  const response = await fetch(json('mobile/channels.json').beta + '/manifest.json', {
    redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw Error('Cannot verify current beta: ' + response.status);
  const live = await response.json();
  if (!verify('sha256', Buffer.from(live.payload), { key: createPublicKey(key), dsaEncoding: 'ieee-p1363' },
    Buffer.from(live.signature, 'base64'))) throw Error('Untrusted live manifest');
  const previous = JSON.parse(live.payload);
  if (previous.schema !== 1 || previous.base !== base || previous.channel !== channel || !Number.isSafeInteger(previous.version))
    throw Error('Incompatible beta baseline. Review native compatibility before changing the catalog.');
  if (process.env.GITHUB_EVENT_NAME === 'push' && JSON.stringify(previous.files) === JSON.stringify(files)) {
    console.log('No content changes since the last beta.');
    process.exit(0);
  }
  version = Math.max(version, previous.version + 1);
}
const payload = JSON.stringify({ schema: 1, channel, base, version, files });
const signature = sign('sha256', Buffer.from(payload), { key, dsaEncoding: 'ieee-p1363' }).toString('base64');
mkdirSync('.tmp', { recursive: true });
const dir = mkdtempSync(resolve('.tmp/updates-'));
mkdirSync(join(dir, 'objects'));
for (const [id, data] of objects) writeFileSync(join(dir, 'objects', id + '.bin'), data);
for (const file of ['404.html', '_headers']) copyFileSync('mobile/' + file, join(dir, file));
writeFileSync(join(dir, 'manifest.json'), JSON.stringify({ payload, signature }));
console.log({ channel, dir, total, files: files.map(f => f.path), version });
if (ci) appendFileSync(process.env.GITHUB_OUTPUT, 'directory=' + dir + '\n');
if (!args.includes('--prepare')) {
  const name = new URL(json('mobile/channels.json')[channel]).hostname.split('.')[0];
  if (name !== (channel === 'beta' ? '1810-updates-beta' : '1810-updates')) throw Error('Unexpected deployment target');
  execFileSync('pnpm', ['exec', 'wrangler', 'deploy', '--config', 'wrangler.updates.jsonc', '--name', name, '--assets', dir], { stdio: 'inherit' });
}
