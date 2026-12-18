// Run against a production build. A touch viewport is not a mobile GPU.
import assert from 'node:assert/strict';
import { NearestFilter } from 'three';
import { chromium } from 'playwright';
import { preview } from 'vite';

const server = await preview({
  build: { outDir: process.env.BUILD_DIR || 'dist' },
  preview: { host: '127.0.0.1', port: 0 },
});
let browser;
try {
  browser = await chromium.launch({ channel: 'chromium', args: ['--enable-gpu', '--mute-audio'] });
  const menu = process.argv.includes('--menu');
  const errors = [];
  const textures = process.argv.includes('--textures');
  const forest = process.argv.includes('--forest') || textures;
  const rooms = process.argv.includes('--rooms');
  const isolate = process.argv.includes('--passes');
  for (const hero of rooms ? ['inti'] : ['cabral', 'inti'])
    for (const level of (rooms ? '3' : isolate ? '2' : process.env.LEVELS || '0,1,2,3,4')
      .split(',')
      .map(Number)) {
      const page = await browser.newPage({
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        isMobile: true,
      });
      page.on('pageerror', (e) => {
        errors.push(e.message);
        console.error(hero, level, e.message);
      });
      page.on('response', (r) => {
        if (
          r.status() >= 400 ||
          (r.request().resourceType() !== 'document' &&
            r.headers()['content-type']?.includes('text/html') &&
            new URL(r.url()).origin === new URL(server.resolvedUrls.local[0]).origin)
        ) {
          errors.push(r.url());
          console.error(r.status(), r.url());
        }
      });
      await page.addInitScript((n) => localStorage.setItem('1810.calidad', String(n)), level);
      await page.goto(server.resolvedUrls.local[0] + (menu ? '' : '?jugar=' + hero), {
        waitUntil: 'domcontentloaded',
      });
      page.on('console', (msg) => {
        if (msg.type() === 'error') console.error(msg.text().slice(0, 180));
      });
      if (menu) {
        await page.waitForFunction(
          () => document.body.classList.contains('title') && document.querySelector('#loading')?.hidden,
        );
        await page.keyboard.press('Enter');
        await page.keyboard.press('Space');
        await page.waitForFunction(() =>
          window.Phaser?.Display.Canvas.CanvasPool.pool
            .flatMap(({ parent: p }) => [p, p?.game, p?.sys?.game, p?.scene?.sys?.game])
            .some((g) => g?.loop && g.scene?.isActive?.('select')),
        );
        await page.keyboard.press(hero === 'inti' ? 'ArrowLeft' : 'ArrowRight');
        await page.keyboard.press('Enter');
      }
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
      assert.equal(await page.evaluate(() => window.game1810.scene.getScene('game').hero), hero);
      assert.deepEqual(errors, []);
      if (rooms) {
        // Synthetic transitions only. This isolated page is discarded immediately afterwards.
        const result = await page.evaluate(() => {
          const scene = window.game1810.scene.getScene('game');
          const world = scene.physics.world;
          const snapshot = () => ({
            colliders: world.colliders.update().length,
            bodies: world.bodies.size,
            children: scene.children.length,
            birds: scene.chonchones.length,
          });
          const counts = [snapshot()];
          scene.journey = {
            boss: 'roca',
            rooms: Array.from({ length: 6 }, () => ({
              name: 'test',
              entry: scene.map.start,
              enemies: Array.from({ length: 4 }, (_, i) => ({
                kind: 'chonchon',
                x: scene.start.x + 80 * i,
                y: scene.start.y,
              })),
            })),
          };
          scene.roomIndex = -1;
          for (let i = 0; i < 6; i++) {
            scene.enterRoom();
            world.postUpdate();
            counts.push(snapshot());
          }
          return counts;
        });
        console.log(JSON.stringify(result));
        for (const sample of result.slice(2)) assert.deepEqual(sample, result[1]);
        await page.close();
        continue;
      }
      if (forest) {
        // Compare two renders of one simulation state. The readback synchronizes the
        // pipeline so this check must never double as a frame timing benchmark.
        const comparison = await page.evaluate(
          ({ textures, nearest }) => {
            const world = window.game1810.scene.getScene('game').three;
            const { view } = world;
            const { renderer } = view;
            const gl = renderer.getContext(),
              info = renderer.info;
            const trees = world.forest.group.children.filter(
              (m) => m.isInstancedMesh && Object.hasOwn(m, 'intersectsFrustum'),
            );
            // Compare identical hero materials with and without the unused mip chain.
            // Separate texture objects avoid resizing immutable GPU storage in place.
            const maps = new Map(),
              bindings = [];
            if (textures)
              world.hero.group.traverse((node) => {
                for (const mat of [node.material].flat())
                  for (const key of ['map', 'lightMap']) {
                    const image = mat?.[key];
                    if (!image || image.generateMipmaps || image.minFilter !== nearest) continue;
                    if (!maps.has(image)) {
                      const copy = image.clone();
                      copy.generateMipmaps = true;
                      copy.needsUpdate = true;
                      maps.set(image, copy);
                    }
                    bindings.push({ mat, key, image });
                  }
              });
            const tests = trees.map((m) => m.intersectsFrustum);
            const origin = view.sun.target.position.clone();
            const now = performance.now();
            const render = (optimized) => {
              for (const { mat, key, image } of bindings) mat[key] = optimized ? image : maps.get(image);
              if (!textures)
                trees.forEach((m, i) => {
                  if (optimized) m.intersectsFrustum = tests[i];
                  else delete m.intersectsFrustum;
                });
              info.reset();
              view.draw();
              const w = gl.drawingBufferWidth,
                h = gl.drawingBufferHeight;
              const pixels = new Uint32Array(w * h);
              gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(pixels.buffer));
              if (gl.getError() !== gl.NO_ERROR || !pixels.some((x) => x !== pixels[0]))
                throw Error('Invalid WebGL readback');
              return { pixels, calls: info.render.calls, triangles: info.render.triangles };
            };
            info.autoReset = false;
            const pairs = [];
            for (const [dx, dz] of [
              [0, 0],
              [-360, 0],
              [360, 0],
              [0, -400],
              [0, 400],
              [-850, 120],
              [850, 120],
            ]) {
              performance.now = () => now + pairs.length * 350;
              const target = origin.clone();
              target.x += dx;
              target.z += dz;
              view.follow(target);
              render(false);
              const before = render(false),
                after = render(true);
              let changed = 0;
              before.pixels.forEach((v, i) => {
                if (v !== after.pixels[i]) changed++;
              });
              pairs.push({
                dx,
                dz,
                changed,
                pixels: before.pixels.length,
                calls: [before.calls, after.calls],
                triangles: [before.triangles, after.triangles],
              });
            }
            delete performance.now;
            info.autoReset = true;
            for (const copy of maps.values()) copy.dispose();
            return { batches: trees.length, heroTextures: maps.size, pairs };
          },
          { textures, nearest: NearestFilter },
        );
        if (textures) assert.ok(comparison.heroTextures > 0);
        console.log(JSON.stringify({ hero, level, ...comparison }));
        if (hero === 'inti') assert.ok(comparison.batches > 0);
        for (const pair of comparison.pairs) assert.equal(pair.changed, 0);
        await page.close();
        continue;
      }
      const variants = isolate ? ['base', 'freezeFire', 'skipReflection', 'base'] : ['base'];
      for (const variant of variants) {
        const data = await page.evaluate(async (variant) => {
          const game = window.game1810,
            world = game.scene.getScene('game').three;
          const renderer = world.view.renderer,
            info = renderer.info,
            gl = renderer.getContext();
          const ext = gl.getExtension('WEBGL_debug_renderer_info');
          const gpu = ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
          const { lamps, soil } = world.view;
          const update = lamps?.update,
            reflect = soil?.reflections.draw;
          let skipped = 0;
          if (variant === 'freezeFire' && lamps?.hearth) {
            lamps.update = function (...args) {
              const outside = update.apply(this, args);
              if (this.hearth.shadow.needsUpdate) skipped++;
              this.hearth.shadow.needsUpdate = false;
              return outside;
            };
          }
          if (variant === 'skipReflection' && soil) {
            soil.reflections.draw = () => {
              skipped++;
            };
          }
          const rows = [],
            original = world.draw,
            reset = info.autoReset;
          const start = performance.now();
          info.autoReset = false;
          world.draw = function (...args) {
            info.reset();
            const t = performance.now();
            const result = original.apply(this, args);
            rows.push({
              t,
              drawMs: performance.now() - t,
              calls: info.render.calls,
              triangles: info.render.triangles,
              level: Number(localStorage.getItem('1810.calidad')),
              w: gl.drawingBufferWidth,
              h: gl.drawingBufferHeight,
            });
            return result;
          };
          await new Promise((resolve) => setTimeout(resolve, 6000));
          if (update) lamps.update = update;
          if (reflect) soil.reflections.draw = reflect;
          world.draw = original;
          info.autoReset = reset;
          const sample = rows.filter((r) => r.t > start + 2000);
          if (sample.length < 2) throw Error('Insufficient world frames ' + JSON.stringify(rows.slice(-1)));
          const summary = (values) => {
            values.sort((a, b) => a - b);
            return [0.5, 0.95].map((q) => +values[Math.ceil(values.length * q) - 1].toFixed(2));
          };
          const last = sample.at(-1);
          return {
            variant,
            skipped,
            gpu,
            readyMs: Math.round(start),
            frames: sample.length,
            levels: [...new Set(rows.map((r) => r.level))],
            resolution: [last.w, last.h],
            intervalMs: summary(sample.slice(1).map((r, i) => r.t - sample[i].t)),
            ...Object.fromEntries(
              ['drawMs', 'calls', 'triangles'].map((k) => [k, summary(sample.map((r) => r[k]))]),
            ),
            ...info.memory,
            programs: info.programs.length,
            resources: performance.getEntriesByType('resource').length,
          };
        }, variant);
        console.log(JSON.stringify({ browser: browser.version(), hero, level, ...data }));
      }
      await page.close();
    }
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  await server.close();
}
