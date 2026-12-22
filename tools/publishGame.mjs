import { sign } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { inventory } from './mobileInventory.mjs';

const { channel, native } = JSON.parse(readFileSync('mobile/game.json', 'utf8'));
const build = process.env.VITE_BUILD_ID;
if (!build || !readFileSync('android/app/build.gradle', 'utf8').includes('versionName "' + native + '"'))
  throw Error('Check Android version and build ID');
const ios = readFileSync('ios/App/App.xcodeproj/project.pbxproj', 'utf8');
if (!ios.includes('MARKETING_VERSION = ' + native + ';')) throw Error('Check iOS version');
const root = '.tmp/mobile';
const site = '.tmp/game-site';
rmSync(site, { recursive: true, force: true });
mkdirSync(site + '/objects', { recursive: true });
const files = [];
for (const [path, { sha256, bytes }] of inventory(root)) {
  if (path === '_headers' || path.startsWith('wekufe/3d/alma_tripo/') && path.endsWith('.json')) continue;
  files.push({ path, sha256, size: bytes });
  copyFileSync(root + '/' + path, site + '/objects/' + sha256 + '.bin');
}
const payload = JSON.stringify({ schema: 2, channel, native, iosNative: native, version: Date.now(), build, files });
const signature = sign('sha256', Buffer.from(payload), {
  key: process.env.MOBILE_SIGNING_KEY, dsaEncoding: 'ieee-p1363',
}).toString('base64');
writeFileSync(site + '/manifest.json', JSON.stringify({ payload, signature }));
for (const name of ['404.html', '_headers']) copyFileSync('mobile/' + name, site + '/' + name);
console.log(build, files.length, 'files');
