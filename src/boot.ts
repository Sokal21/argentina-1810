import { Capacitor } from '@capacitor/core';
import { startRelease } from './release';

async function boot() {
  await startRelease();
  const channel = import.meta.env.VITE_UPDATE_CHANNEL;
  if (import.meta.env.MODE === 'mobile' && (channel === 'beta' || channel === 'production')) {
    try {
      if (channel === 'beta' && Capacitor.isNativePlatform()) {
        const { updateGame } = await import('./gameUpdate');
        if (await updateGame()) return;
      } else {
        const { update } = await import('./updates');
        await update(channel);
      }
    } catch (error) { console.warn('Conservando la versión instalada', error); }
  }
  if (import.meta.env.MODE === 'mobile' && channel === 'beta' && Capacitor.isNativePlatform()) {
    void fetch('./novedades.txt').then(async response => {
      if (!response.ok) return;
      const text = (await response.text()).trim();
      if (!text || text.length > 512) return;
      const details = document.createElement('details');
      const title = document.createElement('summary');
      title.textContent = 'Novedades de la Patria';
      details.addEventListener('toggle', () => {
        title.textContent = details.open ? 'Ocultar novedades' : 'Novedades de la Patria';
      });
      details.append(title, text);
      document.getElementById('update-note')!.append(details);
    }).catch(() => {});
  }
  const query = new URLSearchParams(location.search);
  if (query.has('guemes') || query.get('jugar') === 'guemes') {
    try {
      const { startBattle } = await import('./guemes/demo');
      await startBattle();
    } catch (error) {
      console.error(error);
      document.getElementById('loading-label')!.textContent = 'Error de carga';
      document.getElementById('loading-help')!.hidden = false;
      window.dispatchEvent(new Event('media-load-failed'));
    }
  } else await import('./main');
}
void boot();
