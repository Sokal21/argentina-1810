// Run after pnpm build with node tools/checkSavedQuality.mjs [deployed URL].
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { preview } from 'vite';

const server = process.argv[2] ? null : await preview({ preview: { host: '127.0.0.1', port: 0 } });
const url = process.argv[2] ?? server.resolvedUrls.local[0];
let browser;
try {
  browser = await chromium.launch();
  const page = await browser.newPage({
    viewport: { width: 402, height: 690 }, isMobile: true, hasTouch: true,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 27_2_1 like Mac OS X) AppleWebKit/605.1.15 CriOS/159.0.8154.57 Mobile/15E148 Safari/604.1',
  });
  // Seed once per navigation from the previous visit, then verify a real reload.
  for (const level of [4, 3]) {
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.evaluate(n => localStorage.setItem('1810.calidad', String(n)), level);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.querySelector('#loading')?.hidden &&
      document.body.classList.contains('title'), null, { timeout: 15000 });
    const state = await page.evaluate(() => ({
      quality: localStorage.getItem('1810.calidad'),
      percent: document.querySelector('#loading-percent').textContent,
      fpsLimit: window.Phaser.Display.Canvas.CanvasPool.pool.find(p => p.parent?.loop).parent.loop.fpsLimit,
    }));
    console.log(state);
    assert.deepEqual(state, { quality: String(level), percent: '100%', fpsLimit: level === 4 ? 30 : 0 });
  }
} finally {
  await browser?.close();
  await server?.close();
}
