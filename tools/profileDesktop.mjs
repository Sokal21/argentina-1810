// pnpm build:desktop-profile && node tools/profileDesktop.mjs [--visual | --compare [--reverse]]
// --combat or --live uses --mode combat-profile. Add --wind-only for --mode wind-profile.
// --lights builds its own temporary bundle to expose the Three shader chunks.
// Use --post, --trees, --passes, --skins or --solar with BUILD_DIR set to a normal Vite build.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { build, preview } from 'vite';

const sustained = process.argv.includes('--sustained');
const windOnly = process.argv.includes('--wind-only');
const live = process.argv.includes('--live');
const combat = live || process.argv.includes('--combat');
const darkLights = process.argv.includes('--dark-lights');
const lights = darkLights || process.argv.includes('--lights');
const splitPost = process.argv.includes('--split-post');
const odd = process.argv.includes('--odd');
const post = process.argv.includes('--post');
const trees = process.argv.includes('--trees');
const passes = process.argv.includes('--passes');
const solar = process.argv.includes('--solar');
const skins = process.argv.includes('--skins');
const visual = process.argv.includes('--visual');
const compare = process.argv.includes('--compare');
const reverse = process.argv.includes('--reverse');
const outDir = lights ? '.tmp/lighting-profile' : process.env.BUILD_DIR || '.tmp/desktop-profile';
if (lights) {
  await build({
    mode: 'lighting-profile',
    logLevel: 'error',
    build: { outDir },
    plugins: [{
      name: 'profile-lighting',
      transform(code, id) {
        if (id.endsWith('/src/three/pixels.ts'))
          return code + '\nObject.assign(window, { lightingChunks: THREE.ShaderChunk, toon: THREE.ShaderLib.toon });';
      },
    }],
  });
}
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
    const page = await browser.newPage({ viewport: darkLights ? { width: 755, height: 360 } : { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
    if (darkLights) await page.addInitScript(() => localStorage.setItem('1810.calidad', '4'));
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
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
    const data = await page.evaluate(
      async ({ visual, compare, reverse, skins, solar, trees, passes, post, odd, splitPost, lights, darkLights, combat, live, windOnly, sustained }) => {
        const game = window.game1810,
          world = game.scene.getScene('game').three,
          view = world.view;
        const renderer = view.renderer,
          info = renderer.info,
          gl = renderer.getContext(),
          ext = gl.getExtension('WEBGL_debug_renderer_info');
        const gpu = ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
        const meta = {
          gpu,
          viewport: [innerWidth, innerHeight],
          world: [gl.drawingBufferWidth, gl.drawingBufferHeight],
          level: Number(localStorage.getItem('1810.calidad')),
          fpsLimit: game.loop.fpsLimit,
        };
        await new Promise((resolve) => setTimeout(resolve, 1600));
        info.autoReset = false;

        const toggles = [];
        // Hook only the optimization under test, preserving all previous culling.
        const batches = world.forest.group.children.filter(
          (o) => o.isInstancedMesh && Object.hasOwn(o, 'onBeforeShadow'),
        );
        for (const mesh of batches) {
          const before = mesh.onBeforeShadow,
            after = mesh.onAfterShadow;
          toggles.push((on) => {
            if (on) {
              mesh.onBeforeShadow = before;
              mesh.onAfterShadow = after;
            } else {
              delete mesh.onBeforeShadow;
              delete mesh.onAfterShadow;
            }
          });
        }
        const meadow = view.scene.getObjectByName('meadow');
        if (!combat && !lights && !post && !trees && !skins && !solar && (visual || compare) && !meadow) throw Error('Run pnpm build:desktop-profile before comparing');
        if (meadow) {
          const prepare = meadow.onBeforeRender;
          // Disable just the row skip while computing the grid, never the actual projection.
          toggles.push((on) => {
            meadow.onBeforeRender = on
              ? prepare
              : function (renderer, scene, camera, ...args) {
                  const zoom = camera.zoom;
                  try {
                    camera.zoom = 0.99;
                    prepare.call(this, renderer, scene, camera, ...args);
                  } finally {
                    camera.zoom = zoom;
                  }
                };
          });
        }
        if (trees) {
          toggles.length = 0;
          for (const mesh of batches) {
            for (const key of ['onBeforeRender', 'onBeforeShadow']) {
              const original = mesh[key];
              toggles.push(on => { mesh[key] = on ? original : () => {}; });
            }
          }
        }
        if (solar) {
          toggles.length = 0;
          const casters = world.forest.casters;
          if (!casters) throw Error('Use a normal build with sun culling');
          toggles.push(on => { world.forest.casters = on ? casters : undefined; });
        }
        if (skins) {
          toggles.length = 0;
          view.scene.traverse(o => {
            if (o.isSkinnedMesh && Object.hasOwn(o, 'intersectsFrustum'))
              toggles.push(on => { o.frustumCulled = on; });
          });
          if (!toggles.length) throw Error('No bounded skins');
          meta.skins = toggles.length;
        }
        if ((post || lights) && odd) {
          view.cols = 853;
          view.rows = 481;
          renderer.setSize(view.cols, view.rows, false);
          view.composer.setSize(view.cols, view.rows);
          meta.world = [gl.drawingBufferWidth, gl.drawingBufferHeight];
        }
        if (post) {
          toggles.length = 0;
          const { composer, glow } = view;
          const targets = [composer.renderTarget1, composer.renderTarget2];
          const shared = glow.renderTargetsVertical[0];
          if (targets.some(t => t.depthBuffer) || glow.renderTargetBright !== shared)
            throw Error('Missing postprocessing optimizations');
          const separate = shared.clone();
          meta.post = { size: [shared.width, shared.height], bloomEnabled: glow.enabled };
          toggles.push(mode => {
            const depth = !mode || mode === 'bloom';
            for (const t of targets) {
              if (t.depthBuffer === depth) continue;
              t.dispose();
              t.depthBuffer = depth;
            }
            glow.renderTargetBright = mode && mode !== 'depth' ? shared : separate;
            if (glow.renderTargetBright === shared) separate.dispose();
          });
        }
        const modes = combat ? ['soldiers', 'wind'] : ['depth', 'bloom'];
        if (combat) {
          toggles.length = 0;
          const scene = game.scene.getScene('game');
          const random = Math.random;
          let seed = 1810;
          try {
            Math.random = () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296;
            for (let i = 0; i < 12; i++) scene.spawn('realista');
          } finally { Math.random = random; }
          await new Promise(resolve => setTimeout(resolve, 650));
          if (!live) game.loop.sleep();
          const meshes = [];
          world.royalists.group.traverseVisible(o => {
            if (o.isSkinnedMesh && Object.hasOwn(o, 'intersectsFrustum')) meshes.push(o);
          });
          const u = view.wind.uniforms;
          if (!u.nearbyBounds) throw Error('Use a combat-profile or wind-profile build');
          const bounds = u.nearbyBounds.value.clone();
          meta.combat = { windOnly, skins: meshes.length, nearby: u.nearbyCount.value, bounds: bounds.toArray() };
          if ((!windOnly && !meshes.length) || !meta.combat.nearby) throw Error(JSON.stringify(meta.combat));
          toggles.push(mode => {
            for (const mesh of meshes) mesh.frustumCulled = !windOnly && (mode === true || mode === 'soldiers');
            if (mode === true || mode === 'wind') u.nearbyBounds.value.copy(bounds);
            else u.nearbyBounds.value.set(-1e8, -1e8, 1e8, 1e8);
          });
          if (live) {
            const originalDraw = world.draw, frames = [];
            let last;
            const order = reverse ? [true, false, false, true] : [false, true, true, false];
            world.draw = function (...args) {
              // Keep the player alive through multiple attack cycles in this isolated page.
              if (sustained) scene.vitals.life = scene.vitals.max;
              const now = performance.now();
              if (last) last.dt = now - last.t;
              const enabled = order[Math.floor(frames.length / 12) % 4];
              bounds.copy(u.nearbyBounds.value);
              for (const set of toggles) set(enabled);
              info.reset();
              originalDraw.apply(this, args);
              u.nearbyBounds.value.copy(bounds);
              last = { t: now, enabled, draw: performance.now() - now, triangles: info.render.triangles };
              frames.push(last);
            };
            await new Promise(resolve => setTimeout(resolve, sustained ? 9600 : 2400));
            world.draw = originalDraw;
            // Only use complete, balanced cycles of consecutive game frames.
            const count = Math.floor((frames.length - 1) / 48) * 48;
            if (count < 48) throw Error('Insufficient live frames: ' + frames.length);
            const results = [false, true].map(enabled => {
              const rows = frames.slice(0, count).filter(row => row.enabled === enabled);
              const percentile = key => {
                const values = rows.map(row => row[key]).sort((a,b) => a - b);
                return [0.5, 0.95, 0.99].map(q => +values[Math.ceil(values.length * q) - 1].toFixed(2));
              };
              return { enabled, frames: rows.length, interval: percentile('dt'), draw: percentile('draw'),
                triangles: percentile('triangles'), over16ms: rows.filter(row => row.dt > 1000 / 60).length };
            });
            return { ...meta, sustained, results };
          }
          // Keep identical actor poses while the wind, flicker and mist animate.
          world.draw = () => view.draw();
          if (!visual) {
            const frame = () => { world.draw(); requestAnimationFrame(frame); };
            requestAnimationFrame(frame);
          }
        }
        if (lights) {
          toggles.length = 0;
          const chunks = window.lightingChunks;
          if (!chunks) throw Error('Missing lighting benchmark hook');
          if (darkLights) {
            const toon = window.toon;
            const optimized = toon.fragmentShader;
            const baseline = optimized.replace(/if \(pointLight.color != vec3\(0.0\)\) \{([\s\S]*?RE_Direct\( directLight,[^;]+;)\s*\}/, '$1');
            if (optimized === baseline) throw Error('Missing dark light guard');
            const keys = new Map();
            view.scene.traverse(o => {
              const m = o.material;
              if (m?.isMeshToonMaterial) keys.set(m, m.customProgramCacheKey());
            });
            toggles.push(on => {
              toon.fragmentShader = on ? optimized : baseline;
              for (const [m, key] of keys) {
                m.customProgramCacheKey = () => key + (on ? ':skipOff' : ':all');
                m.needsUpdate = true;
              }
            });
          } else {
            const baseline = chunks.lights_toon_pars_fragment;
            const start = baseline.indexOf('  vec3 halfDir =');
            if (start < 0) throw Error('Missing lighting baseline');
            const optimized = baseline.slice(0, start) + `  // Sheen needs strength >= 0.18 and glint is only read above 0.25.
  // Keep the diffuse gradient outside the branch for screen derivatives.
  if (strength >= 0.18 && facing >= 0.05) {
    vec3 halfDir = normalize(directLight.direction + geometryViewDir);
    float specular = dot(geometryNormal, halfDir);
    sheen = max(sheen, step(0.08, facing) * max(0.0, specular));
    glint = max(glint, strength * step(0.94, specular));
  }
` + baseline.slice(baseline.indexOf('#endif', start));
            const materials = new Set();
            view.scene.traverse(o => {
              if (o.material?.defines?.FIGURE) materials.add(o.material);
            });
            meta.figures = materials.size;
            if (!materials.size) throw Error('Missing figure materials');
            const keys = new Map([...materials].map(m => [m, m.customProgramCacheKey()]));
            toggles.push(on => {
              chunks.lights_toon_pars_fragment = on ? optimized : baseline;
              for (const m of materials) {
                m.customProgramCacheKey = () => keys.get(m) + (on ? ':fast' : ':original');
                m.needsUpdate = true;
              }
            });
          }
        }
        if (visual) {
          const origin = view.sun.target.position.clone(),
            now = performance.now(),
            pairs = [];
          const render = (enabled) => {
            for (const set of toggles) set(enabled);
            info.reset();
            view.draw();
            if (post && !(enabled in meta.post)) {
              const previous = renderer.getRenderTarget();
              const depthBits = [view.composer.renderTarget1, view.composer.renderTarget2].map(target => {
                renderer.setRenderTarget(target);
                return gl.getParameter(gl.DEPTH_BITS);
              });
              renderer.setRenderTarget(previous);
              meta.post[enabled] = { depthBits, textures: info.memory.textures };
            }
            const pixels = new Uint32Array(gl.drawingBufferWidth * gl.drawingBufferHeight);
            gl.readPixels(
              0,
              0,
              gl.drawingBufferWidth,
              gl.drawingBufferHeight,
              gl.RGBA,
              gl.UNSIGNED_BYTE,
              new Uint8Array(pixels.buffer),
            );
            if (gl.getError() !== gl.NO_ERROR || !pixels.some((v) => v !== pixels[0]))
              throw Error('Invalid readback');
            return { pixels, triangles: info.render.triangles, calls: info.render.calls };
          };
          for (const zoom of new Set([view.camera.zoom, 1, 1.35])) {
            view.camera.zoom = zoom;
            view.camera.updateProjectionMatrix();
            for (const [x, z] of [
              [0, 0],
              [-360, 0],
              [360, 0],
              [0, -400],
              [0, 400],
              [-850, 120],
              [850, 120],
              [-1200, 300],
              [1200, -300],
            ]) {
              performance.now = () => now + pairs.length * 350;
              const focus = origin.clone();
              focus.x += x;
              focus.z += z;
              view.follow(focus);
              if (post && odd) view.glow.enabled = pairs.length % 2 === 0;
              if (lights && odd) {
                // Probe the exact sheen and metal cutoffs with white sunlight.
                view.sun.color.setRGB(1, 1, 1);
                view.sun.intensity = [0, 0.179, 0.18, 0.181, 0.249, 0.25, 0.251, 1, 3][pairs.length % 9];
                view.look.lamps = pairs.length % 2 ? 1 : 0;
              }
              if (post || lights) view.fury = [0, 0.5, 1][pairs.length % 3];
              render(false);
              const a = render(false);
              // Water reuses the previous shadow map. Warm both paths equally.
              if (solar || trees || lights) render(true);
              const variants = {};
              if (post || combat) {
                for (const mode of windOnly ? [true] : [...modes, true]) {
                  render(mode);
                  const candidate = render(mode);
                  variants[mode] = a.pixels.reduce((n, p, i) => n + (p !== candidate.pixels[i]), 0);
                }
              }
              const b = render(true);
              let changed = 0, maxDelta = 0;
              a.pixels.forEach((p, i) => {
                if (p !== b.pixels[i]) {
                  changed++;
                  for (const shift of [0, 8, 16, 24]) {
                    maxDelta = Math.max(maxDelta, Math.abs(((p >>> shift) & 255) - ((b.pixels[i] >>> shift) & 255)));
                  }
                }
              });
              pairs.push({
                zoom,
                x,
                z,
                changed, maxDelta,
                ...((post || combat) && { variants, bloom: view.glow.enabled, fury: view.fury }),
                ...(lights && { sun: view.sun.intensity, lamps: view.look.lamps, fury: view.fury }),
                calls: [a.calls, b.calls],
                triangles: [a.triangles, b.triangles],
              });
            }
          }
          delete performance.now;
          return { ...meta, batches: batches.length, pairs };
        }
        const original = world.draw;
        const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
        if (passes) {
          if (!timer) throw Error('GPU timer unavailable');
          // Sample one stage per frame. WebGL elapsed queries cannot nest.
          const stages = [
            ['frame', world, 'draw'],
            ['sceneWithShadows', renderer, 'render'],
            ['shadows', renderer.shadowMap, 'render'],
            ['edges', view.pixels.quad, 'render'],
            ['bloom', view.glow, 'render'],
            ['output', view.composer.passes[2], 'render'],
            ['finish', view.finisher, 'render'],
          ].filter(([, obj]) => obj.enabled !== false);
          const samples = {}, restore = [], pending = [];
          let index = 0, target;
          for (const [name, obj, key] of stages) {
            samples[name] = [];
            const fn = obj[key];
            restore.push(() => { obj[key] = fn; });
            obj[key] = function (...args) {
              if (obj === world) target = stages[index++ % stages.length][0];
              if (name !== target || (obj === renderer && args[1] !== view.camera) ||
                  (obj === renderer.shadowMap && args[2] !== view.camera)) return fn.apply(this, args);
              target = null;
              const query = gl.createQuery();
              gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
              try {
                return fn.apply(this, args);
              } finally {
                gl.endQuery(timer.TIME_ELAPSED_EXT);
                pending.push([name, query]);
              }
            };
          }
          await new Promise(resolve => setTimeout(resolve, 4000));
          for (const reset of restore) reset();
          if (gl.getParameter(timer.GPU_DISJOINT_EXT)) throw Error('Disjoint GPU timer');
          for (const [name, query] of pending) {
            if (gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE))
              samples[name].push(gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6);
            gl.deleteQuery(query);
          }
          const gpuMs = {};
          for (const [name, times] of Object.entries(samples)) {
            if (!times.length) throw Error('Missing stage ' + name);
            times.sort((a, b) => a - b);
            gpuMs[name] = { n: times.length, median: times[Math.floor(times.length / 2)] };
          }
          return { ...meta, gpuMs };
        }
        const results = [];
        // Balanced order so each variant follows each other variant once within blocks.
        const [first, second] = modes;
        const sequence = (combat && !windOnly) || (post && splitPost) ? [
          false, first, true, second,
          first, second, false, true,
          second, true, first, false,
          true, false, second, first,
        ] : [false, true, true, false, true, false, false, true];
        if (reverse) sequence.reverse();
        for (const enabled of compare ? sequence : [true]) {
          if (compare) for (const set of toggles) set(enabled);
          await new Promise((resolve) => setTimeout(resolve, 350));
          const rows = [],
            pending = [],
            gpuMs = [];
          const collect = () => {
            if (!timer) return;
            const disjoint = gl.getParameter(timer.GPU_DISJOINT_EXT);
            while (
              pending.length &&
              (disjoint || gl.getQueryParameter(pending[0], gl.QUERY_RESULT_AVAILABLE))
            ) {
              const query = pending.shift();
              if (!disjoint) gpuMs.push(gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6);
              gl.deleteQuery(query);
            }
          };
          world.draw = function (...args) {
            info.reset();
            collect();
            const query = timer && pending.length < 8 && rows.length % 4 === 0 ? gl.createQuery() : null;
            if (query) gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
            const t = performance.now();
            original.apply(this, args);
            const draw = performance.now() - t;
            if (query) {
              gl.endQuery(timer.TIME_ELAPSED_EXT);
              pending.push(query);
            }
            rows.push({ t, draw, triangles: info.render.triangles, calls: info.render.calls });
          };
          await new Promise((resolve) => setTimeout(resolve, compare ? 1250 : 4000));
          world.draw = original;
          collect();
          for (const query of pending) gl.deleteQuery(query);
          if (rows.length < 5) throw Error('Not enough frames');
          const summary = (values) => {
            values.sort((a, b) => a - b);
            return [0.5, 0.95].map((q) => +values[Math.ceil(values.length * q) - 1].toFixed(2));
          };
          results.push({
            enabled,
            gpuMs: gpuMs.length ? summary(gpuMs) : null,
            frames: rows.length,
            rate: +((1000 * (rows.length - 1)) / (rows.at(-1).t - rows[0].t)).toFixed(1),
            interval: summary(rows.slice(1).map((r, i) => r.t - rows[i].t)),
            ...Object.fromEntries(
              ['draw', 'calls', 'triangles'].map((k) => [k, summary(rows.map((r) => r[k]))]),
            ),
          });
        }
        const groups = {},
          direct = renderer.renderBufferDirect;
        renderer.renderBufferDirect = function (...args) {
          const n = info.render.triangles;
          direct.apply(this, args);
          const [camera, , geometry, , obj] = args;
          const type =
            (camera === view.sun.shadow.camera
              ? 'sun'
              : camera === view.lamps?.hearth?.shadow.camera
                ? 'fire'
                : 'other') +
            '-' +
            (obj.parent === world.forest.group ? 'forest' : obj.isSkinnedMesh ? 'skin' : geometry.type);
          groups[type] = (groups[type] || 0) + info.render.triangles - n;
        };
        view.draw();
        renderer.renderBufferDirect = direct;
        return { ...meta, groups, results };
      },
      { visual, compare, reverse, skins, solar, trees, passes, post, odd, splitPost, lights, darkLights, combat, live, windOnly, sustained },
    );
    console.log(JSON.stringify({ hero, browser: browser.version(), ...data }));
    assert.deepEqual(errors, []);
    assert.equal(data.level, darkLights ? 4 : 0);
    if (visual) {
      if (!combat && !lights && !post && !solar && !skins && hero === 'inti') assert.ok(data.batches > 0);
      for (const p of data.pairs) {
        if (darkLights) {
          // Mobile shader branching can round an 8-bit channel by one unit.
          assert.ok(p.maxDelta <= 1 && p.changed <= data.world[0] * data.world[1] / 10000);
        } else assert.equal(p.changed, 0);
        if (post || combat) for (const count of Object.values(p.variants)) assert.equal(count, 0);
      }
    }
    await page.close();
  }
} finally {
  await browser?.close();
  await server.close();
}
