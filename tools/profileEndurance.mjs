import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { preview } from 'vite';

const duration = Number(process.env.SECONDS_TO_RUN || 1200);
const hero = process.env.HERO || 'inti';
const outDir = process.env.BUILD_DIR || '.tmp/ready-check';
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
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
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
    if (process.argv.includes('--cycles')) {
      // Isolate GPU allocations from gameplay. Reuse the same simulation actors.
      const samples = await page.evaluate(() => {
        const game = window.game1810;
        game.loop.sleep();
        const scene = game.scene.getScene('game');
        const { royalists: army, view } = scene.three;
        const renderer = view.renderer;
        for (let i = 0; i < 12; i++) scene.spawn('realista');
        const actors = scene.realistas.slice(-12);
        // Freeze shader time only in this isolated test, never during live play.
        const now = performance.now();
        performance.now = () => now;
        const gl = renderer.getContext();
        const pixels = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4);
        let reference;
        const samples = [];
        for (let wave = 1; wave <= 25; wave++) {
          for (let i = 0; i < 12; i++) army.update(1 / 60, []);
          army.update(1 / 60, actors);
          view.draw();
          gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
          if (gl.getError() !== gl.NO_ERROR) throw Error('WebGL readback failed');
          reference ??= pixels.slice();
          let different = 0;
          for (let i = 0; i < pixels.length; i++) if (pixels[i] !== reference[i]) different++;
          const active = renderer.info.memory.textures;
          const bones = new Set();
          for (const figure of army.figures.values()) {
            figure.body.traverse(node => {
              if (node.skeleton?.boneTexture) bones.add(node.skeleton.boneTexture);
            });
          }
          let released = 0;
          for (const texture of bones) texture.addEventListener('dispose', () => released++);
          army.update(1 / 60, []);
          view.draw();
          samples.push({ wave, different, active, bones: bones.size, released, ...renderer.info.memory });
          if (renderer.getContext().isContextLost()) throw Error('Lost WebGL context');
        }
        return samples;
      });
      console.log(JSON.stringify({ hero, samples }));
      assert.deepEqual(errors, []);
      assert.ok(samples.every(s => s.bones > 0 && s.bones === s.released), 'Unreleased bone textures');
      assert.ok(samples.every(s => s.different === 0), "Wave rendering changed");
      assert.equal(samples.at(-1).textures, samples[1].textures);
    } else {
      await page.evaluate(() => {
        const scene = window.game1810.scene.getScene('game');
        const world = scene.three, view = world.view, renderer = view.renderer;
        const gl = renderer.getContext();
        const original = world.draw, volley = world.volley;
        let shots = 0, last, times = [], draws = [];
        world.volley = function (...args) { shots++; return volley.apply(this, args); };
        world.draw = function (...args) {
          scene.vitals.life = scene.vitals.max;
          const t = performance.now();
          if (last) times.push(t - last);
          last = t;
          original.apply(this, args);
          draws.push(performance.now() - t);
        };
        const random = Math.random;
        let seed = 1810;
        try {
          Math.random = () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296;
          for (let i = 0; i < 12; i++) scene.spawn('realista');
        } finally { Math.random = random; }
        const start = performance.now();
        window.sample1810 = () => {
          const summarize = a => {
            a.sort((x,y) => x - y);
            return [.5,.95,.99,1].map(q => a.length ? +a[Math.ceil(q*a.length)-1].toFixed(2) : null);
          };
          const sample = { seconds: +((performance.now()-start)/1000).toFixed(2),
            frames: draws.length, interval: summarize(times), draw: summarize(draws),
            over50: times.filter(t => t > 50).length, shots, actors: world.royalists.figures.size,
            heapMiB: +(performance.memory.usedJSHeapSize / 1048576).toFixed(2),
            ...renderer.info.memory, programs: renderer.info.programs.length,
            nodes: document.getElementsByTagName('*').length, lost: gl.isContextLost() };
          times = []; draws = []; shots = 0;
          return sample;
        };
      });
      console.log(JSON.stringify({ hero, readyMs, duration, browser: browser.version() }));
      for (;;) {
        await new Promise(resolve => setTimeout(resolve, Math.min(15000, duration * 1000)));
        const sample = await page.evaluate(() => window.sample1810());
        console.log(JSON.stringify(sample));
        assert.deepEqual(errors, []);
        assert.ok(sample.frames && !sample.lost);
        if (sample.seconds >= duration) break;
      }
    }
    await page.close();
  }
} finally {
  await browser?.close();
  await server.close();
}
