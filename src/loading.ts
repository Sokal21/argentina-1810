import type Phaser from 'phaser';

// Phaser first loads the sheets. Scene creation then starts a batch of models.
// Count finished jobs within each stage, reserving the last step for rendering.
let batch: { total: number; done: number; percent: number; painting: boolean; failed: boolean } | undefined;

function progress(percent: number, label: string) {
  if (!batch) return;
  batch.percent = Math.max(batch.percent, Math.floor(percent));
  const bar = document.getElementById('loading-track')!;
  bar.style.setProperty('--loaded', batch.percent + '%');
  bar.setAttribute('aria-valuenow', String(batch.percent));
  document.getElementById('loading-percent')!.textContent = batch.percent + '%';
  document.getElementById('loading-label')!.textContent = batch.failed ? 'Error de carga' : label;
}

export function beginLoading(scene: Phaser.Scene) {
  const splash = document.getElementById('loading');
  if (!splash) return;
  batch = { total: 0, done: 0, percent: 0, painting: false, failed: false };
  splash.hidden = false;
  window.dispatchEvent(new Event('loading-start'));
  const current = batch;
  const fail = () => {
    current.failed = true;
    window.dispatchEvent(new Event('media-load-failed'));
    document.getElementById('loading-help')!.hidden = false;
  };
  const images = (share: number) => progress(5 + 40 * share, 'Cargando imágenes');
  scene.load.on('loaderror', fail);
  images(0);
  scene.load.on('progress', images);
  scene.load.once('complete', () => {
    scene.load.off('progress', images);
    scene.load.off('loaderror', fail);
    progress(45, 'Preparando el escenario');
  });
}

// Return one completion callback per job, scoped to this load only.
export function loadingJob() {
  const current = batch;
  if (!current) return () => {};
  current.total++;
  return (failed = false) => {
    if (current !== batch) return;
    current.done++;
    current.failed ||= failed;
    if (failed) window.dispatchEvent(new Event('media-load-failed'));
    progress(45 + 50 * current.done / current.total, 'Preparando el escenario');
  };
}

export function loading() { return !!batch; }

export function waitingForScene(scene: Phaser.Scene) {
  const current = batch;
  if (!current) return false;
  if (current.failed) document.getElementById('loading-help')!.hidden = false;
  if (current.failed || current.done < current.total) return true;
  if (!current.painting) {
    current.painting = true;
    progress(97, 'Preparando la partida');
    scene.game.events.once('postrender', () => {
      if (current !== batch) return;
      current.painting = false;
      if (current.done < current.total || current.failed) return;
      progress(100, 'Listo');
      requestAnimationFrame(() => {
        if (current !== batch || current.done < current.total || current.failed) return;
        document.getElementById('loading')!.hidden = true;
        window.dispatchEvent(new Event('game-painted'));
        batch = undefined;
      });
    });
  }
  return false;
}
