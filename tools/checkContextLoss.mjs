import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { preview } from 'vite';

const server = await preview({ build: { outDir: '.tmp/mobile' }, preview: { host: '127.0.0.1', port: 0 } });
const browser = await chromium.launch({ channel: 'chromium', args: ['--enable-gpu', '--mute-audio'] });
try {
  const page = await browser.newPage({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  await page.goto(server.resolvedUrls.local[0] + '?jugar=cabral&tactil=1');
  await page.waitForSelector('#loading[hidden]', { state: 'attached', timeout: 60000 });
  await page.waitForSelector('#pad .page');
  const lose = async selector => page.evaluate(selector => {
    window.lost = [...document.querySelectorAll(selector)].map(c => {
      const gl = c.getContext('webgl2') || c.getContext('webgl');
      return gl?.getExtension('WEBGL_lose_context');
    }).filter(Boolean);
    window.lost.forEach(ext => ext.loseContext());
    return window.lost.length;
  }, selector);
  const state = () => page.evaluate(() => ({
    fault: document.querySelector('#fault')?.textContent || '',
    recovery: !!document.querySelector('#graphics-recovery[open]'),
    controls: !!document.querySelector('#pad .page'),
  }));
  const restore = () => page.evaluate(() => window.lost.forEach(ext => ext.restoreContext()));
  const checkImage = async () => {
    const png = await page.screenshot({ clip: { x: 75, y: 180, width: 240, height: 330 } });
    const colors = await page.evaluate(async url => {
      const image = new Image();
      image.src = url;
      await image.decode();
      const ctx = document.createElement('canvas').getContext('2d');
      ctx.drawImage(image, 0, 0, 120, 140);
      return new Set(new Uint32Array(ctx.getImageData(0, 0, 120, 140).data.buffer)).size;
    }, 'data:image/png;base64,' + png.toString('base64'));
    console.log('world colors', colors);
    assert.ok(colors > 100, 'World still blank after restoration');
  };
  await checkImage();
  const count = await lose('#world canvas, #game canvas');
  await page.waitForTimeout(700);
  const during = await state();
  console.log(count, during);
  assert.ok(count >= 2);
  await page.evaluate(() => window.lost.pop().restoreContext());
  await page.waitForTimeout(450);
  assert.ok((await state()).recovery, 'Still missing the world');
  await restore();
  await page.waitForSelector('#graphics-recovery', { state: 'hidden', timeout: 15000 });
  await page.waitForTimeout(1200);
  const after = await state();
  console.log('restored', after);
  assert.ok(during.recovery && !during.fault);
  assert.ok(!after.recovery && !after.fault);
  await checkImage();
  assert.equal(await lose('#game canvas'), 1);
  await page.waitForSelector('#graphics-recovery button', { timeout: 14000 });
  console.log('single loss: manual restart available');
  await restore();
  await page.waitForSelector('#graphics-recovery', { state: 'hidden', timeout: 15000 });
  await checkImage();
  assert.equal((await state()).fault, '');
} finally {
  await browser.close();
  server.httpServer.close();
}
