import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { preview } from 'vite';

const server = await preview({ build: { outDir: '.tmp/mobile' }, preview: { host: '127.0.0.1', port: 0 } });
let browser;
try {
  browser = await chromium.launch({ channel: 'chromium', args: ['--enable-gpu', '--mute-audio'] });
  for (const [hero, width, height] of [['cabral', 740, 360], ['inti', 844, 390]]) {
    const page = await browser.newPage({ hasTouch: true, isMobile: true, viewport: { width, height } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(() => localStorage.setItem('1810.calidad', '4'));
    await page.goto(server.resolvedUrls.local[0] + '?jugar=' + hero, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#loading[hidden]', { state: 'attached', timeout: 60000 });
    const back = async () => assert.equal(await page.evaluate(() =>
      dispatchEvent(new Event('1810-back', { cancelable: true }))), false);
    const visible = selector => page.waitForSelector(selector, { timeout: 15000 });
    await visible('#pad .page');
    const shadow = await page.evaluate(() => {
      const game = window.Phaser.Display.Canvas.CanvasPool.pool
        .flatMap(({ parent: p }) => [p, p?.game, p?.sys?.game, p?.scene?.sys?.game])
        .find(g => g?.loop && g.scene?.getScene);
      window.game1810 = game;
      const sun = game.scene.getScene('game').three.view.sun;
      return [sun.castShadow, sun.shadow.mapSize.x];
    });
    assert.deepEqual(shadow, [hero === 'cabral', 1024]);
    await page.tap('#pad .page');
    await visible('#sheet');
    await page.waitForSelector('#pad[hidden]', { state: 'attached' });
    await back();
    await visible('#pad .stop');
    await back();
    await visible('#resume');
    await page.evaluate(() => document.querySelector('#pause .panel').scrollTop = 1000);
    await back();
    await visible('#pad .stop');
    // Simulate two hide notifications followed by a return.
    await page.evaluate(() => {
      for (const hidden of [true, true, false]) {
        Object.defineProperty(document, 'hidden', { configurable: true, value: hidden });
        document.dispatchEvent(new Event('visibilitychange'));
      }
      delete document.hidden;
    });
    await visible('#resume');
    assert.equal(await page.locator('#pause .panel').evaluate(el => el.scrollTop), 0);
    await page.tap('#resume');
    await visible('#pad .stop');
    if (hero === 'cabral') {
      // Use a test merchant and count purchases without spending any gold.
      await page.evaluate(() => {
        const scene = window.game1810.scene.getScene('game');
        Object.defineProperty(scene, 'seller', { value: { name: 'Pulpero', sells: ['venda'] } });
        window.purchases = 0;
        scene.buy = () => ++window.purchases;
      });
      await page.keyboard.press('t');
      await visible('#shop .cell.full');
      for (const count of [0, 1, 1]) {
        await page.tap('#shop .cell.full');
        assert.equal(await page.evaluate(() => window.purchases), count);
      }
      await page.tap('#shop .leave');
      await visible('#pad .page');
    }
    await page.evaluate(() => {
      document.querySelector('#dialog').hidden = false;
      document.querySelector('#dialog-text').textContent = 'Nos esperan junto al río. '.repeat(60);
    });
    const exit = page.locator('#dialog-leave');
    await exit.scrollIntoViewIfNeeded({ timeout: 5000 });
    const box = await exit.boundingBox();
    assert.ok(box.y >= 0 && box.y + box.height <= height);
    assert.deepEqual(errors, []);
    console.log(hero, width, height, 'OK');
    await page.close();
  }
} finally {
  await browser?.close();
  server.httpServer.close();
}
