type Path = 'roca' | 'wekufe';
const key = 'inti.kuyen';
export type ReturnLength = 'long' | 'short';

// Only the presentation survives a reload. Never store the route or inventory.
export function beginReturn(): ReturnLength | undefined {
  try {
    const pending = sessionStorage.getItem(key);
    if (pending === 'long' || pending === 'short') {
      sessionStorage.setItem(key, 'seen');
      return pending;
    }
  } catch { /* Storage may be disabled. */ }
}

export function nextReturn(): ReturnLength {
  try { if (sessionStorage.getItem(key) === 'seen') return 'short'; } catch { /* First viewing. */ }
  return 'long';
}

export function restartAtTree(length: ReturnLength) {
  try { sessionStorage.setItem(key, length); } catch { /* Still restart the run. */ }
  const url = new URL(location.href);
  url.searchParams.set('jugar', 'inti');
  location.replace(url.href);
}

export function preloadKuyen(path: Path) {
  const art = new Image();
  art.src = 'historia/inti/kuyen-' + path + '.png';
  return art;
}

export function moonrise(curtain: HTMLElement, path: Path, length: ReturnLength) {
  const fire = path === 'roca';
  const sky = preloadKuyen(path);
  sky.style.cssText = 'width:100%;height:100%;object-fit:contain;display:block;background:#080a16;transform-origin:55% 70%';
  const words = document.createElement('div');
  words.style.cssText = 'position:absolute;top:39%;width:90%;left:5%;text-align:center;color:#e5f5ff;font:small-caps bold clamp(16px,2.3vw,32px) Georgia,serif;letter-spacing:.06em;text-shadow:0 2px 3px black,0 0 8px black,0 0 14px black';
  curtain.style.overflow = 'hidden';
  curtain.replaceChildren(sky, words);
  // Count reading time only after both the text and the curtain are fully visible.
  const readableAt = length === 'long' ? 3.8 + .4 : .55 + .85;
  const fadeAt = readableAt + 4.5;
  const end = fadeAt + .85;
  return (t: number) => {
    const clamp = (x: number) => Math.max(0, Math.min(1,x));
    curtain.style.opacity = String(clamp((t-.55)/.85));
    const light = clamp((t-fadeAt)/.85);
    curtain.style.background = '#e1f3ff';
    sky.style.opacity = String(1-light);
    sky.style.transform = 'scale(' + (1+t*.004) + ')';
    const promise = '«Mientras vuelva la luna, aún habrá tiempo.»';
    if (length === 'long') {
      words.textContent = t < 3.8 ? (fire ? 'La columna avanzó. El pueblo ardió.' : 'La plaga se llevó al pueblo.')
        : promise;
      words.style.opacity = String(clamp(Math.min(t-1.25, Math.abs(t-3.8), fadeAt+.4-t)*2.5));
    } else {
      words.textContent = promise;
      words.style.opacity = String(clamp((fadeAt + .4 - t) * 2.5));
    }
    return t >= end;
  };
}
