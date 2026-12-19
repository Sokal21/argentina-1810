import type Phaser from 'phaser';

const retryKey = '1810.graphics.retry';
// Only the explicitly requested restart. Don't change the saved quality setting.
export const graphicsRetry = (() => {
  try {
    const retry = sessionStorage.getItem(retryKey) === '1';
    sessionStorage.removeItem(retryKey);
    return retry;
  } catch { return false; }
})();

// Phaser and Three rebuild their own GL state. Keep the simulation stopped until
// every affected canvas has finished restoring, including both layers in #world.
export function graphicsRecovery(game: Phaser.Game, checkpoint: () => void) {
  const dialog = document.querySelector<HTMLDialogElement>('#graphics-recovery')!;
  const message = dialog.querySelector('p')!;
  const retry = dialog.querySelector('button')!;
  const lost = new Set<HTMLCanvasElement>();
  let timeout: number;
  let resume = false;

  dialog.oncancel = event => event.preventDefault();
  retry.onclick = () => {
    try { sessionStorage.setItem(retryKey, '1'); } catch { /* Storage may be unavailable. */ }
    location.reload();
  };

  window.addEventListener('webglcontextlost', event => {
    const canvas = event.target;
    if (!(canvas instanceof HTMLCanvasElement) || !canvas.closest('#world, #game')) return;
    event.preventDefault();
    lost.add(canvas);
    if (dialog.open) return;
    message.textContent = 'Recuperando la imagen…';
    retry.hidden = true;
    dialog.showModal();
    timeout = window.setTimeout(() => {
      message.textContent = 'Podés esperar o reiniciar con interfaz 2D y mundo 3D. Se perderá el progreso sin guardar.';
      retry.hidden = false;
    }, 8000);
    resume = !game.isPaused;
    if (resume) game.pause();
    checkpoint();
  }, true);

  // Wait a frame for the renderers' own canvas handlers, even when another canvas
  // was lost in the same GPU reset. WebGL restoration events don't bubble.
  window.addEventListener('webglcontextrestored', event => {
    const canvas = event.target;
    if (!(canvas instanceof HTMLCanvasElement) || !lost.has(canvas)) return;
    requestAnimationFrame(() => {
      const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
      if (!gl || gl.isContextLost() || !lost.delete(canvas) || lost.size) return;
      clearTimeout(timeout);
      if (resume) game.resume();
      dialog.close();
    });
  }, true);
}
