import endpoints from '../mobile/channels.json';
import { digest, note, verify, type Manifest } from './manifest';
import { mountMedia } from './media';
import { protectBeforeUpdate } from './save';

const types: Record<string, string> = { glb: 'model/gltf-binary', png: 'image/png', mp3: 'audio/mpeg', mp4: 'video/mp4', txt: 'text/plain' };
type State = { active?: string; previous?: string; trial?: boolean; highest: number };
const store = 'objects';
function openCache() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('1810.media', 1);
    req.onupgradeneeded = () => req.result.createObjectStore(store);
    req.onerror = req.onblocked = () => reject(Error('Cache unavailable'));
    req.onsuccess = () => resolve(req.result);
  });
}
function transaction<T>(db: IDBDatabase, mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const req = work(tx.objectStore(store));
    tx.oncomplete = () => resolve(req.result);
    tx.onabort = () => reject(tx.error);
  });
}

async function download(url: string, max: number, timeout: number) {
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

function show(percent: number, label: string) {
  document.getElementById('loading-label')!.textContent = label;
  document.getElementById('loading-percent')!.textContent = percent + '%';
  const bar = document.getElementById('loading-track')!;
  bar.style.setProperty('--loaded', percent + '%');
  bar.setAttribute('aria-valuenow', String(percent));
}

async function prepare(db: IDBDatabase, m: Manifest, origin?: string) {
  const blobs = new Map<string, Blob>(), deadline = performance.now() + 30000;
  let text = '', done = 0;
  const total = m.files.reduce((n, f) => n + f.size, 0);
  for (const f of m.files) {
    let data: ArrayBuffer | undefined = await transaction(db, 'readonly', s => s.get(f.sha256));
    if (!data || data.byteLength !== f.size || await digest(data) !== f.sha256) {
      if (!origin || performance.now() >= deadline) throw Error('Incomplete update');
      data = await download(origin + '/objects/' + f.sha256 + '.bin', f.size, Math.min(12000, deadline - performance.now()));
      if (data.byteLength !== f.size || await digest(data) !== f.sha256) throw Error('Damaged asset');
      await transaction(db, 'readwrite', s => s.put(data, f.sha256));
    }
    if (f.path === note) text = new TextDecoder('utf-8', { fatal: true }).decode(data).trim();
    else blobs.set(f.path, new Blob([data], { type: types[f.path.split('.').pop()!] }));
    done += f.size;
    if (origin) show(Math.floor(100 * done / total), 'Actualizando 1810');
  }
  return { blobs, text };
}

// One atomic pointer change after verification. An interrupted first boot rolls back
// on next launch. The high-water mark keeps a faulty release from being retried.
export async function update(channel: keyof typeof endpoints) {
  const origin = endpoints[channel];
  if (!origin || !crypto.subtle) return;
  const key = '1810.media.' + channel;
  let state: State = JSON.parse(localStorage.getItem(key) ?? '{"highest":0}');
  const save = (next: State) => { localStorage.setItem(key, JSON.stringify(next)); state = next; };
  const revert = () => save({ active: state.previous, highest: state.highest });
  if (state.trial) revert();
  const db = await openCache();
  try {
    let ready: Awaited<ReturnType<typeof prepare>> | undefined;
    let current: Manifest | undefined;
    if (navigator.onLine) {
      try {
        show(0, 'Buscando novedades');
        const raw = new TextDecoder().decode(await download(origin + '/manifest.json', 65536, 3000));
        const next = await verify(raw, channel);
        if (next.version > state.highest) {
          const staged = await prepare(db, next, origin);
          if (!protectBeforeUpdate('cabral') || !protectBeforeUpdate('inti')) throw Error('Backup unavailable');
          save({ active: raw, previous: state.active, trial: true, highest: next.version });
          ready = staged;
          current = next;
        }
      } catch { /* Offline, incomplete or incompatible: the current release stays selected. */ }
    }
    for (let attempt = 0; !ready && state.active && attempt < 2; attempt++) {
      try {
        current = await verify(state.active, channel);
        ready = await prepare(db, current);
      } catch { revert(); }
    }
    if (!ready || !current) return;
    const active = state.active;
    const rollback = () => {
      if (active !== state.active) return;
      revert();
      location.reload();
    };
    window.addEventListener('media-load-failed', rollback, { once: true });
    if (state.trial) {
      const timer = setTimeout(rollback, 45000);
      window.addEventListener('game-painted', () => {
        clearTimeout(timer);
        if (active === state.active) save({ ...state, trial: false });
      }, { once: true });
    }
    mountMedia(ready.blobs);
    const date = new Date(current.version).toISOString().slice(0, 16).replace('T', ' ');
    document.getElementById('release')!.append(' · ' + channel + ' ' + date + ' UTC');
    document.getElementById('update-note')!.textContent = ready.text;
    // Keep both working sets. Never evict the last good release during download.
    const keep = new Set(current.files.map(f => f.sha256));
    if (state.previous) for (const f of (await verify(state.previous, channel)).files) keep.add(f.sha256);
    const keys = await transaction(db, 'readonly', s => s.getAllKeys());
    for (const id of keys) if (!keep.has(String(id))) await transaction(db, 'readwrite', s => s.delete(id));
  } finally { db.close(); }
}
