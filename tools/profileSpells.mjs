import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { preview } from 'vite';

// Run after pnpm build:mobile. Use --baseline on an earlier build or --visual for readback.
const hero = 'inti';
const outDir = process.env.BUILD_DIR || '.tmp/mobile';
const server = await preview({
  build: { outDir },
  preview: { host: '127.0.0.1', port: 0 },
});
let browser;
try {
  browser = await chromium.launch({
    channel: 'chromium',
    args: ['--enable-gpu', '--mute-audio', '--enable-precise-memory-info'],
  });
  {
    const page = await browser.newPage({ viewport: { width: 755, height: 360 }, deviceScaleFactor: 1 });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(() => localStorage.setItem('1810.calidad', '4'));
    const started = Date.now();
    await page.goto(server.resolvedUrls.local[0] + '?jugar=' + hero, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(
      () => {
        window.game1810 = window.Phaser?.Display.Canvas.CanvasPool.pool
          .flatMap(({ parent: p }) => [p, p?.game, p?.sys?.game, p?.scene?.sys?.game])
          .find((g) => g?.loop && g?.scene?.getScene);
        return (
          window.game1810?.scene.getScene('game')?.three?.view?.renderer &&
          document.querySelector('#loading')?.hidden
        );
      },
      null,
      { timeout: 60000 },
    );
    const readyMs = Date.now() - started;
    const results = await page.evaluate(async visual => {
      const game = window.game1810;
      game.loop.sleep();
      const s = game.scene.getScene('game'), w = s.three, v = w.view;
      const gl = v.renderer.getContext(), events = [];
      const link = gl.linkProgram;
      let phase;
      gl.linkProgram = function (...args) {
        events.push(phase);
        return link.apply(this, args);
      };
      let seed = 1810;
      Math.random = () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296;
      const { x, y } = s.machi, near = w.hero.position;
      const samples = [], comparisons = [];
      function compare(label, objects) {
        if (!visual) return;
        const now = performance.now();
        performance.now = () => now;
        const pixels = () => {
          v.draw();
          const data = new Uint32Array(gl.drawingBufferWidth * gl.drawingBufferHeight);
          gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(data.buffer));
          if (!data.some(x => x !== data[0])) throw Error('Empty image');
          return data;
        };
        // Same pose, camera and time. Compare warmed materials with fresh copies.
        pixels();
        const a = pixels();
        if (label === 'leave' || label === 'orb' || label === 'bolt') {
          if (w.arrayan.art.visible || w.arrayan.rootLight.intensity || w.arrayan.moon.intensity) throw Error('Tree still lit');
          w.arrayan.group.visible = false;
          pixels();
          const b = pixels();
          w.arrayan.group.visible = true;
          comparisons.push([label, a.reduce((n, value, i) => n + (value !== b[i]), 0)]);
          delete performance.now;
          return;
        }
        const saved = objects.map(o => o.material);
        const copies = new Map();
        const copy = m => {
          if (!copies.has(m)) copies.set(m, m.clone());
          return copies.get(m);
        };
        for (const o of objects) o.material = Array.isArray(o.material) ? o.material.map(copy) : copy(o.material);
        const b = pixels();
        comparisons.push([label, a.reduce((n, value, i) => n + (value !== b[i]), 0)]);
        objects.forEach((o, i) => { o.material = saved[i]; });
        for (const m of copies.values()) m.dispose();
        delete performance.now;
      }
      const frame = label => {
        phase = label;
        const t = performance.now();
        v.renderer.info.autoReset = false;
        v.renderer.info.reset();
        v.draw();
        samples.push({ label, calls: v.renderer.info.render.calls, ms: +(performance.now() - t).toFixed(2), programs: v.renderer.info.programs.length });
      };
      frame('rest');
      for (const kind of ['realista', 'chonchon', 'chonchon']) s.spawn(kind);
      const soldiers = s.realistas.slice(-1);
      w.royalists.update(1 / 60, soldiers);
      w.chonchones(1 / 60, s.chonchones);
      await Promise.all([...w.flying.values()].map(b => b.loaded));
      w.chonchones(1 / 60, s.chonchones);
      frame('spawn');
      w.arrayan.update(.016, { x: x + 1400, y });
      frame('leave');
      compare('leave');
      w.volley(soldiers[0]);
      frame('shot');
      w.enemyLife('inti-foe0', { x, y }, 65, .5);
      frame('wound');
      const bar = w.bars.get('inti-foe0');
      compare('wound', [bar.back, bar.fill]);
      const tree = w.forest.edgeTrees.keys().next().value;
      const centre = v.sun.target.position.clone();
      if (!tree) throw Error('No cuttable trees');
      w.forest.cut(tree);
      v.follow(w.forest.falling[0].pivot);
      w.forest.fall(.15, .016);
      frame('cut');
      compare('cut', w.forest.stumps.children);
      w.forest.resetCut();
      v.follow(centre);
      for (let i = 0; i < 6; i++) {
        w.orbs.update(.016, [{ id: i, x, y, z: 30 }], [], near);
        frame('orb');
        if (!i) compare('orb');
        w.orbs.update(.016, [], [], near);
        w.orbs.update(5, [], [], near);
        w.lightning.strike(x + 32, y, 80, v.camera);
        w.lightning.update(.016, []);
        frame('bolt');
        if (!i) compare('bolt');
        w.lightning.update(10, []);
        frame('rest');
      }
      if (gl.getError() !== gl.NO_ERROR) throw Error('WebGL error');
      return { events, comparisons, samples };
    }, process.argv.includes('--visual'));
    console.log(JSON.stringify({ readyMs, ...results }));
    assert.deepEqual(errors, []);
    for (const [label, changed] of results.comparisons) assert.equal(changed, 0, label);
    if (!process.argv.includes('--baseline') && !process.argv.includes('--visual')) assert.deepEqual(results.events, []);
  }
} finally {
  await browser?.close();
  await server.close();
}
