import { media } from '../media';
const OPENINGS = {
  wekufe: { file: 'la-ultima-esperanza-cielo-bruma', label: 'La última esperanza. Inti deja el pueblo rumbo al Wekufe.' },
  roca: { file: 'la-columna-sol', label: 'La columna. Inti observa el avance del ejército en la estepa.' },
};

// The game is paused behind the opaque room curtain until the film fades out.
export function showIntiIntro(path: keyof typeof OPENINGS, curtain: HTMLElement, done: () => void): () => void {
  const { file, label } = OPENINGS[path];
  const art = 'historia/inti/' + file;
  const video = document.createElement('video');
  video.muted = true;
  video.dataset.opening = path;
  video.playsInline = true;
  video.poster = art + '.png';
  video.src = media(art + '-intro.mp4');
  video.style.cssText = 'width:100%;height:100%;object-fit:contain;display:block;opacity:0;transition:opacity 420ms;pointer-events:auto;background:#0c100e';
  video.setAttribute('aria-label', label);
  curtain.appendChild(video);
  const fadeIn = requestAnimationFrame(() => { video.style.opacity = '1'; });
  let closing = false;
  // Four seconds including the fade, even when only the poster can be shown.
  let timer = window.setTimeout(finish, 4000 - 430);
  function skip(e: KeyboardEvent) {
    if (e.repeat || !['Enter', 'Space', 'Escape'].includes(e.code)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    finish();
  }
  function remove() {
    closing = true;
    clearTimeout(timer);
    cancelAnimationFrame(fadeIn);
    window.removeEventListener('keydown', skip, true);
    video.pause();
    video.remove();
  }
  function finish() {
    if (closing) return;
    closing = true;
    clearTimeout(timer);
    cancelAnimationFrame(fadeIn);
    video.style.opacity = '0';
    timer = window.setTimeout(() => { remove(); done(); }, 430);
  }
  video.onended = finish;
  video.onclick = finish;
  window.addEventListener('keydown', skip, true);
  void video.play().catch(() => { /* Keep the poster until the same timeout. */ });
  return remove;
}
