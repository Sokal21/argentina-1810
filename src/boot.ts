import { startRelease } from './release';

async function boot() {
  await startRelease();
  const channel = import.meta.env.VITE_UPDATE_CHANNEL;
  if (import.meta.env.MODE === 'mobile' && (channel === 'beta' || channel === 'production')) {
    try {
      const { update } = await import('./updates');
      await update(channel);
    } catch { /* An unavailable cache must never block the bundled game. */ }
  }
  await import('./main');
}
void boot();
