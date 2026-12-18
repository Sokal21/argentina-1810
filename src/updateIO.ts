export async function download(url: string, max: number, timeout: number) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(url, { cache: 'no-store', credentials: 'omit', redirect: 'error', signal: controller.signal });
    if (!response.ok || !response.body) throw Error('Update unavailable');
    const reader = response.body.getReader(), data = new Uint8Array(max);
    let offset = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return offset === max ? data.buffer : data.buffer.slice(0, offset);
      if (value.length > max - offset) throw Error('Unexpected size');
      data.set(value, offset);
      offset += value.length;
    }
  } finally { clearTimeout(timer); controller.abort(); }
}

export function show(percent: number, label: string) {
  document.getElementById('loading-label')!.textContent = label;
  document.getElementById('loading-percent')!.textContent = percent + '%';
  const bar = document.getElementById('loading-track')!;
  bar.style.setProperty('--loaded', percent + '%');
  bar.setAttribute('aria-valuenow', String(percent));
}
