// pnpm exec vite build --outDir .tmp/stall-final
// node tools/profileStalls.mjs [--verify [--overflow] | --waves]
// BUILD_DIR overrides the build to compare. --waves needs the prepared body queue.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { preview } from 'vite';

const waves = process.argv.includes('--waves');
const count = process.argv.includes('--overflow') ? 16 : 12;
const verify = process.argv.includes('--verify');
if (waves && (verify || count !== 12)) throw Error('Run --waves on its own');
const outDir = process.env.BUILD_DIR || '.tmp/stall-final';
const server = await preview({
  build: { outDir },
  preview: { host: '127.0.0.1', port: 0 },
});
let browser;
try {
  browser = await chromium.launch({
    channel: 'chromium',
    args: ['--enable-gpu', '--mute-audio', '--disable-frame-rate-limit', '--disable-gpu-vsync'],
  });
  for (const hero of ['inti', 'cabral']) {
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
    const data = await page.evaluate(async ({ verify, count, waves }) => {
      const game = window.game1810, scene = game.scene.getScene('game');
      const world = scene.three, view = world.view, renderer = view.renderer;
      const gl = renderer.getContext(), info = renderer.info;
      await new Promise(resolve => setTimeout(resolve, 1600));
      const frames = [], events = [], tasks = [];
      const now = () => performance.now();
      const start = now();
      const elapsed = () => Math.round(now() - start);
      const observer = new PerformanceObserver(list => {
        for (const e of list.getEntries()) tasks.push([Math.round(e.startTime - start), Math.round(e.duration)]);
      });
      observer.observe({ type: 'longtask' });
      let current, object = '', pass = '';
      function time(target, key, threshold = 5) {
        const fn = target[key];
        if (!fn) return;
        target[key] = function (...args) {
          const t = now();
          const result = fn.apply(this, args);
          const ms = now() - t;
          if (ms >= threshold) events.push([Math.round(t - start), +ms.toFixed(2), key, pass, object]);
          return result;
        };
      }
      const direct = renderer.renderBufferDirect;
      renderer.renderBufferDirect = function (...args) {
        const prev = object;
        const [, , geometry, material, mesh] = args;
        object = [mesh.name || mesh.type, geometry.type, material.type, material.id].join('/');
        try { return direct.apply(this, args); } finally { object = prev; }
      };
      for (const [i, stage] of view.composer.passes.entries()) {
        const render = stage.render;
        stage.render = function (...args) {
          pass = ['world', 'bloom', 'output', 'finish'][i];
          try { return render.apply(this, args); } finally { pass = ''; }
        };
        time(stage, 'render', 25);
      }
      for (const fn of ['linkProgram', 'compileShader', 'getProgramInfoLog', 'getShaderInfoLog',
        'getUniformLocation', 'getProgramParameter', 'getActiveUniform', 'getError', 'texImage2D',
        'texSubImage2D', 'bufferData', 'bufferSubData', 'drawArrays', 'drawElements',
        'drawArraysInstanced', 'drawElementsInstanced', 'useProgram', 'checkFramebufferStatus']) {
        time(gl, fn, fn === 'linkProgram' ? 0 : 3);
      }
      time(renderer, 'renderBufferDirect', 5);
      time(renderer.shadowMap, 'render', 20);
      let measured = false, spheres = 0, sphereMs = 0, created = 0;
      const update = world.royalists.update;
      world.royalists.update = function (...args) {
        const before = this.figures.size;
        const t = now();
        update.apply(this, args);
        if (this.figures.size <= before || measured) return;
        measured = true;
        created = this.figures.size - before;
        events.push([elapsed(), +(now() - t).toFixed(2), 'createSoldiers']);
        this.group.traverseVisible(mesh => {
          if (!mesh.isSkinnedMesh || mesh.boundingSphere) return;
          const compute = mesh.computeBoundingSphere;
          mesh.computeBoundingSphere = function () {
            const t = now();
            compute.call(this);
            sphereMs += now() - t;
            spheres++;
          };
        });
      };
      time(world, 'update');
      time(scene, 'update', 30);
      time(world, 'volley', 0);
      time(world.volleys, 'fire', 0);
      time(world.volleys, 'hit', 0);
      const twins = [], comparisons = [];
      function checkPose() {
        if (!twins.length) {
          world.royalists.group.traverseVisible(o => {
            if (!o.isSkinnedMesh || !o.userData.twin || !o.boundingSphere) return;
            const optimized = o.boundingSphere;
            o.boundingSphere = null;
            o.computeBoundingSphere();
            if (!optimized.equals(o.boundingSphere)) throw Error('Different first-pose sphere');
            twins.push({ o, optimized, original: o.boundingSphere });
          });
          if (twins.length < count) throw Error('Missing silhouettes');
          const template = world.royalists.shape;
          for (const actor of scene.realistas.slice(-count)) {
            const figure = world.royalists.figures.get(actor);
            const reference = new figure.motion.constructor(template);
            const distance = reference.reach('caminata_mixamo', 'L_Foot') * template.scale.x;
            if (!distance || figure.reach !== distance) throw Error('Different stride');
          }
        }
        const t = now(), zoom = view.camera.zoom;
        const read = key => {
          for (const twin of twins) twin.o.boundingSphere = twin[key];
          view.draw();
          const pixels = new Uint32Array(gl.drawingBufferWidth * gl.drawingBufferHeight);
          gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight,
            gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(pixels.buffer));
          if (gl.getError() || !pixels.some(p => p !== pixels[0])) throw Error('Invalid frame');
          return pixels;
        };
        performance.now = () => t;
        try {
          for (const z of [zoom, 1.15, 1.35]) {
            view.camera.zoom = z;
            view.camera.updateProjectionMatrix();
            read('original');
            const a = read('original');
            read('optimized');
            const b = read('optimized');
            comparisons.push(a.reduce((n, p, i) => n + (p !== b[i]), 0));
          }
        } finally {
          delete performance.now;
          view.camera.zoom = zoom;
          view.camera.updateProjectionMatrix();
        }
      }
      const draw = world.draw;
      world.draw = function (...args) {
        scene.vitals.life = scene.vitals.max;
        const t = now();
        if (current) current.dt = +(t - current.t).toFixed(2);
        info.autoReset = false;
        info.reset();
        draw.apply(this, args);
        current = { t, at: Math.round(t - start), draw: +(now() - t).toFixed(2),
          calls: info.render.calls, programs: info.programs.length, textures: info.memory.textures,
          geometry: info.memory.geometries, heap: Math.round(performance.memory.usedJSHeapSize / 1048576) };
        frames.push(current);
        if (verify && measured && comparisons.length < 18 && (!comparisons.length || frames.length % 5 === 0)) checkPose();
      };
      await new Promise(resolve => setTimeout(resolve, 500));
      const prepared = world.royalists.ready?.length ?? 0;
      const spawn = elapsed();
      const random = Math.random;
      let seed = 1810;
      try {
        Math.random = () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296;
        for (let i = 0; i < count; i++) scene.spawn('realista');
      } finally { Math.random = random; }
      if (waves) {
        // Same actors, same pose, alternating the order of both CPU paths.
        // Time only first use, and measure reserve replenishment separately.
        game.loop.sleep();
        const army = world.royalists;
        if (!army.ready) throw Error('Build with the prepared body queue before using --waves');
        const actors = scene.realistas.slice(-count);
        const step = members => update.call(army, 1 / 60, members);
        const samples = [];
        for (const ready of [false, true, true, false, true, false, false, true]) {
          step([]);
          const fill = [];
          while (army.ready.length < 12) {
            if (fill.length >= 12) throw Error('Reserve did not fill');
            const t = now();
            step([]);
            fill.push(now() - t);
          }
          const saved = ready ? [] : army.ready.splice(0);
          const t = now();
          step(actors);
          const createMs = now() - t;
          army.ready.push(...saved);
          army.group.updateMatrixWorld(true);
          const pairs = [];
          army.group.traverseVisible(o => {
            if (o.userData.twin && o.isSkinnedMesh) pairs.push([o.parent, o]);
          });
          if (pairs.length !== count) throw Error('Missing soldier poses');
          const measure = index => {
            const start = now();
            for (const pair of pairs) {
              const mesh = pair[index];
              mesh.boundingSphere = null;
              mesh.computeBoundingSphere();
            }
            return now() - start;
          };
          const first = measure(ready ? 1 : 0);
          const second = measure(ready ? 0 : 1);
          if (pairs.some(([a, b]) => !a.boundingSphere.equals(b.boundingSphere)))
            throw Error('Different sorting volume');
          samples.push({ ready, createMs, fill, original: ready ? first : second, optimized: ready ? second : first });
        }
        return { samples };
      }
      await new Promise(resolve => setTimeout(resolve, 6200));
      observer.disconnect();
      if (verify) return { prepared, created, twins: twins.length, comparisons };
      const sorted = frames.slice(0, -1).sort((a,b) => a.dt - b.dt);
      if (sorted.length < 10) throw Error('Too few frames');
      return { spawn, prepared, created, spheres, sphereMs: +sphereMs.toFixed(2), frames: frames.length, tasks, events,
        quantiles: [.5,.95,.99,1].map(q => sorted[Math.ceil(q * sorted.length) - 1].dt),
        slow: sorted.filter(f => f.dt >= 40 || f.draw >= 40).slice(-20),
        changes: frames.filter((f,i) => !i || f.programs !== frames[i-1].programs || f.textures !== frames[i-1].textures) };
    }, { verify, count, waves });
    if (!waves) assert.equal(data.created, count);
    if (verify) assert.deepEqual(data.comparisons, Array(18).fill(0));
    console.log(JSON.stringify({ hero, readyMs, ...data }));
    assert.deepEqual(errors, []);
    await page.close();
  }
} finally {
  await browser?.close();
  await server.close();
}
