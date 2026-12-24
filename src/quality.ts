import { View } from './three/view';

export const STEPS: { name: string; short: number; economy: number; fps: number }[] = [
  { name: 'alta', short: 560, economy: 0, fps: 0 },
  { name: 'liviana', short: 440, economy: 1, fps: 0 },
  { name: 'liviana, sin brillo', short: 440, economy: 2, fps: 0 },
  { name: 'liviana, sin sombras', short: 440, economy: 3, fps: 0 },
  { name: 'liviana, sin sombras, a 30 cuadros', short: 440, economy: 3, fps: 30 },
];
export const LOWEST = STEPS.length - 1;
const QUALITY = '1810.calidad';
export let quality = (() => { try { return Math.min(LOWEST, Math.max(0, Number(localStorage.getItem(QUALITY)) || 0)); } catch { return 0; } })();
export const qualityName = (cabral: boolean) => {
  const step = STEPS[quality];
  if (step.economy !== 3 || !cabral) return step.name;
  return step.fps ? 'liviana, con sombras, 30 FPS' : 'liviana, con sombras';
};
// Cabral keeps the sun, so the uncapped third economy duplicates the second.
// Still accept saved level 3 from previous installs.
export const nextQuality = (cabral: boolean) => quality === 2 && cabral ? LOWEST : (quality + 1) % STEPS.length;
export function setQuality(level: number) {
  quality = level;
  try { localStorage.setItem(QUALITY, String(level)); } catch { /* this sitting only */ }
  View.economise(STEPS[level].economy);
}
