import { protectBeforeUpdate } from './save';

export const release = import.meta.env.VITE_BUILD_ID as string;

export async function startRelease(): Promise<void> {
  document.getElementById('release')!.textContent = '1810 Argentina · ' + release;
  const dsn = import.meta.env.VITE_SENTRY_DSN;
  if (dsn && import.meta.env.MODE === 'mobile') {
    try {
      const Sentry = await import('@sentry/capacitor');
      Sentry.init({
        dsn, release: '1810@' + release, sendDefaultPii: false, maxBreadcrumbs: 0,
        enableNative: true, enableNativeCrashHandling: true,
        beforeSend(event) {
          delete event.user;
          delete event.request;
          delete event.extra;
          delete event.breadcrumbs;
          return event;
        },
      });
    } catch { console.warn('No se pudo iniciar el diagnóstico.'); }
  }
  if (import.meta.env.MODE !== 'mobile') return;
  try {
    const key = '1810.version';
    if (localStorage.getItem(key) === release) return;
    const heroes = ['cabral', 'inti'] as const;
    const existing = heroes.filter(hero => localStorage.getItem('1810.partida.' + hero) !== null);
    if (existing.length) {
      const label = document.getElementById('loading-label')!;
      const frame = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
      label.textContent = 'Protegiendo partidas';
      await frame();
      for (const [i, hero] of existing.entries()) {
        await frame();
        if (!protectBeforeUpdate(hero)) return;
        const percent = Math.round(100 * (i + 1) / existing.length);
        const bar = document.getElementById('loading-track')!;
        bar.style.setProperty('--loaded', percent + '%');
        bar.setAttribute('aria-valuenow', String(percent));
        document.getElementById('loading-percent')!.textContent = percent + '%';
      }
      label.textContent = 'Versión ' + release;
      await frame();
    }
    localStorage.setItem(key, release);
  } catch { /* Storage may be unavailable. The save layer reports it to the player. */ }
}
