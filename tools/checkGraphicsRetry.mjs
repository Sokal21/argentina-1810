import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { preview } from 'vite';

const server = await preview({ build: { outDir: '.tmp/mobile' }, preview: { host: '127.0.0.1', port: 0 } });
const browser = await chromium.launch({ channel: 'chromium', args: ['--enable-gpu', '--mute-audio'] });
try {
  const page = await browser.newPage({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  await page.addInitScript(() => {
    window.contexts = new Set();
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (...args) {
      const gl = original.apply(this, args);
      if (gl && args[0].includes('webgl')) window.contexts.add(gl);
      return gl;
    };
  });
  const active = () => page.evaluate(() => [...window.contexts].filter(gl => gl.canvas.isConnected && !gl.isContextLost()).map(gl => gl.canvas.parentElement?.id || 'offscreen'));
  const ready = async () => {
    await page.waitForSelector('#loading[hidden]', { state: 'attached', timeout: 60000 });
    await page.waitForSelector('#pad .page');
    await page.waitForTimeout(750);
    assert.equal(await page.locator('#fault').count(), 0);
  };
  const url = server.resolvedUrls.local[0];
  await page.goto(url + '?jugar=cabral&tactil=1');
  await ready();
  console.log('before loss', await active());
  await page.evaluate(() => {
    for (const gl of window.contexts) if (gl.canvas.isConnected) gl.getExtension('WEBGL_lose_context').loseContext();
  });
  const retry = page.locator('#graphics-recovery button');
  await retry.waitFor({ timeout: 15000 });
  const save = await page.evaluate(() => localStorage.getItem('1810.partida.cabral'));
  assert.ok(save);
  await Promise.all([page.waitForEvent('load'), retry.click()]);
  await ready();
  console.log('after retry', await active());
  assert.deepEqual(await active(), ['world']);
  assert.equal(await page.evaluate(() => localStorage.getItem('1810.partida.cabral')), save);
  assert.equal(await page.evaluate(() => !!document.querySelector('#game canvas').getContext('2d')), true);
  if (process.env.RETRY_CAPTURE) await page.screenshot({ path: process.env.RETRY_CAPTURE });
  await page.reload();
  await ready();
  assert.deepEqual((await active()).sort(), ['game', 'world', 'world']);
} finally {
  await browser.close();
  server.httpServer.close();
}
