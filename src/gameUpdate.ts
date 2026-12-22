import { Capacitor } from '@capacitor/core';
import { release } from './release';
import { CapacitorUpdater as updater } from '@capgo/capacitor-updater';
import game from '../mobile/game.json';
import { gameManifest, maxManifest } from './gameManifest';
import { download, show } from './updateIO';
import { protectBeforeUpdate } from './save';

const highest = '1810.game.' + game.channel + '.' + game.native;

// Only run during cold boot. The previous release and its assets remain live until
// Capgo has materialized and verified the whole new directory.
export async function updateGame(): Promise<boolean> {
  window.addEventListener('game-painted', () => {
    void updater.notifyAppReady().catch(() => console.warn('Could not confirm game start'));
  }, { once: true });
  if (!navigator.onLine || !crypto.subtle) return false;
  const { bundle, native } = await updater.current();
  if (bundle.status === 'pending') return false;
  const url = game.origin + '/manifest.json';
  show(0, 'Buscando novedades');
  const raw = new TextDecoder().decode(await download(url, maxManifest, 3500));
  const next = await gameManifest(raw, native, undefined, Capacitor.getPlatform());
  if (next.build === release) return false;
  const version = String(next.version);
  if (bundle.version === version || next.version <= Number(localStorage.getItem(highest) || 0)) return false;
  if (!protectBeforeUpdate('cabral') || !protectBeforeUpdate('inti')) return false;
  const listener = await updater.addListener('download', event => show(event.percent, 'Actualizando 1810'));
  try {
    const manifest = next.files.map(f => ({
      file_name: f.path, file_hash: f.sha256, download_url: game.origin + '/objects/' + f.sha256 + '.bin',
    }));
    const installed = await updater.download({ version, url, manifest });
    if (installed.version !== version || installed.status === 'error') throw Error('Incomplete download');
    // Remember the attempt even if native startup rolls back, avoiding a reload loop.
    localStorage.setItem(highest, version);
    show(100, 'Iniciando 1810');
    await updater.set({ id: installed.id });
    return true;
  } finally { await listener.remove(); }
}
