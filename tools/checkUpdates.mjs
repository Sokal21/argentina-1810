// Run after pnpm mobile:beta. Sign local fixtures only; no requests leave localhost.
import { chromium } from 'playwright';
import { preview } from 'vite';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { createHash, sign } from 'node:crypto';
import assert from 'node:assert/strict';
const key = readFileSync(homedir() + '/.config/1810/updates.pem');
const hash = value => createHash('sha256').update(value).digest('hex');
const base = hash(JSON.stringify(JSON.parse(readFileSync('mobile/catalog.json'))));
const origin = JSON.parse(readFileSync('mobile/channels.json')).beta;
let version = 1, requests = [], problem = '';
const title = 'titulo/logo.png';
const server = await preview({ build: { outDir: '.tmp/mobile' }, preview: { host: '127.0.0.1', port: 0 } });
let browser;
try {
  browser = await chromium.launch({ channel: 'chromium', args: ['--mute-audio', '--enable-gpu'] });
  const page = await browser.newPage({ viewport: { width: 780, height: 360 }, hasTouch: true });
  page.on('pageerror', e => console.error(e.message));
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin === new URL(server.resolvedUrls.local[0]).origin) return route.continue();
    if (url.origin !== origin || problem === 'offline') return route.abort();
    const files = [], objects = new Map();
    for (const [path, data] of [[title, readFileSync('assets/' + title)], ['novedades.txt', Buffer.from('Beta ' + version)]]) {
      const sha256 = hash(data);
      files.push({ path, size: data.length, sha256 });
      objects.set('/objects/' + sha256 + '.bin', data);
    }
    const headers = { 'Access-Control-Allow-Origin': '*' };
    if (url.pathname === '/manifest.json') {
      const payload = JSON.stringify({ schema: 1, channel: 'beta', base, version, files });
      const signature = sign('sha256', Buffer.from(payload), { key, dsaEncoding: 'ieee-p1363' }).toString('base64');
      return route.fulfill({ headers, json: { payload: problem === 'tamper' ? payload + ' ' : payload, signature } });
    }
    requests.push(url.pathname);
    if (problem === 'interrupt') return route.abort();
    return route.fulfill({ headers, body: problem === 'corrupt' ? Buffer.from('broken') : objects.get(url.pathname) });
  });
  async function check(n, fault, expected, downloads) {
    version = n;
    problem = fault;
    requests = [];
    await page.goto(server.resolvedUrls.local[0], { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.querySelector('#loading')?.hidden, null, { timeout: 60000 });
    const actual = await page.locator('#update-note').textContent();
    console.log(n, fault || 'valid', actual, requests.length);
    assert.equal(actual, 'Beta ' + expected);
    assert.equal(requests.length, downloads);
  }
  await check(1, '', 1, 2);
  await check(2, 'tamper', 1, 0);
  await check(2, 'interrupt', 1, 1);
  await check(2, 'corrupt', 1, 1);
  await check(2, '', 2, 1);
  await check(2, 'offline', 2, 0);
  await page.evaluate(() => {
    const key = '1810.media.beta';
    localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key)), trial: true }));
  });
  await check(2, '', 1, 0);
  await check(3, '', 3, 1);
} finally {
  await browser?.close();
  server.httpServer.close();
}
