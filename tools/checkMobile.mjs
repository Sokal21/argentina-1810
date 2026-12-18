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
    await page.addInitScript(other => {
      localStorage.setItem('1810.calidad', '4');
      localStorage.setItem('1810.version', 'old');
      localStorage.setItem('1810.partida.' + other, JSON.stringify({
        v: 1, at: { x: 7, y: 9 }, pack: { gold: 17, bag: {}, worn: {}, owned: [] },
        flask: 1, happened: [], reached: {}, talks: {},
      }));
    }, hero === 'cabral' ? 'inti' : 'cabral');
    await page.goto(server.resolvedUrls.local[0] + '?jugar=' + hero, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#loading[hidden]', { state: 'attached', timeout: 60000 });
    const back = async () => assert.equal(await page.evaluate(() =>
      dispatchEvent(new Event('1810-back', { cancelable: true }))), false);
    const visible = selector => page.waitForSelector(selector, { timeout: 15000 });
    await visible('#pad .page');
    assert.equal(await page.evaluate(other => {
      const key = '1810.partida.' + other;
      return localStorage.getItem('1810.version') !== 'old'
        && localStorage.getItem(key + '.actualizacion') === localStorage.getItem(key);
    }, hero === 'cabral' ? 'inti' : 'cabral'), true);
    const shadow = await page.evaluate(() => {
      const game = window.Phaser.Display.Canvas.CanvasPool.pool
        .flatMap(({ parent: p }) => [p, p?.game, p?.sys?.game, p?.scene?.sys?.game])
        .find(g => g?.loop && g.scene?.getScene);
      window.game1810 = game;
      const sun = game.scene.getScene('game').three.view.sun;
      return [sun.castShadow, sun.shadow.mapSize.x];
    });
    assert.deepEqual(shadow, [hero === 'cabral', 1024]);
    // Real concurrent pointers: walk right, aim the first power left and attack upwards.
    const session = await page.context().newCDPSession(page);
    const send = (type, ...touchPoints) => session.send('Input.dispatchTouchEvent', { type, touchPoints });
    const finger = async (name, id) => {
      const box = await page.locator('#pad .' + name).boundingBox();
      return { id, x: box.x + box.width / 2, y: box.y + box.height / 2 };
    };
    const move = { id: 1, x: 110, y: height - 60 };
    const first = await finger('first', 2), attack = await finger('attack', 3);
    await send('touchStart', move, first, attack);
    await send('touchMove', { ...move, x: move.x + 52 }, { ...first, x: first.x - 60 }, { ...attack, y: attack.y - 60 });
    const result = await page.evaluate(() => {
      const scene = window.game1810.scene.getScene('game');
      const input = scene.byTouch({ attack: true });
      return [input.move?.x, input.aim?.y, scene.pointing(100).x - scene.machi.x];
    });
    assert.deepEqual(result, [1, -1, -100]);
    await page.waitForFunction(() => {
      const scene = window.game1810.scene.getScene('game');
      return scene.playing === 'inti' ? !!scene.abilities.aim : scene.armWas.musket;
    });
    await send('touchCancel');
    await page.waitForFunction(() => !document.querySelector('#pad .held'));
    await page.waitForFunction(() => !window.game1810.scene.getScene('game').keys.aiming);
    await page.waitForFunction(() => {
      const scene = window.game1810.scene.getScene('game');
      return !scene.abilities.aim && !scene.armWas.musket;
    });
    assert.equal(await page.evaluate(() => {
      const scene = window.game1810.scene.getScene('game');
      return !!(scene.loosing || scene.abilities.waits.strike);
    }), false);
    const dash = await finger('dash', 4);
    await send('touchStart', move, dash);
    await send('touchEnd');
    await page.tap('#pad .page');
    await visible('#sheet');
    await page.waitForSelector('#pad[hidden]', { state: 'attached' });
    await back();
    await visible('#pad .stop');
    await back();
    await visible('#resume');
    assert.match(await page.locator('#release').innerText(), /1810 Argentina · .+/i);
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
