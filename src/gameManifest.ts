import game from '../mobile/game.json';
import pinned from '../mobile/public.json';
import { signedPayload, type Item } from './manifest';

export const maxManifest = 1024 * 1024;
export interface GameRelease {
  schema: 2;
  channel: string;
  native: string;
  iosNative?: string;
  version: number;
  build: string;
  files: Item[];
}

export async function gameManifest(raw: string, native: string, key: JsonWebKey = pinned, platform = 'android'): Promise<GameRelease> {
  const m: GameRelease = JSON.parse(await signedPayload(raw, maxManifest, key));
  if (m.schema !== 2 || m.channel !== game.channel || m.native !== game.native || native !== game.native
    || (platform === 'ios' ? m.iosNative !== native : platform !== 'android')
    || !Number.isSafeInteger(m.version) || m.version <= 0 || typeof m.build !== 'string'
    || !/^[a-zA-Z0-9.+_-]{1,80}$/.test(m.build) || !Array.isArray(m.files) || m.files.length > 4000)
    throw Error('Incompatible game release');
  const seen = new Set<string>();
  let total = 0;
  for (const f of m.files) {
    if (typeof f.path !== 'string' || f.path.length > 240
      || !/^(?:[a-zA-Z0-9_-][a-zA-Z0-9._-]*\/)*[a-zA-Z0-9_-][a-zA-Z0-9._-]*\.(?:html|js|css|png|webp|gif|svg|ttf|mp3|mp4|glb|txt|json)$/.test(f.path)
      || f.path.includes('..') || seen.has(f.path.toLowerCase())
      || typeof f.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(f.sha256)
      || !Number.isSafeInteger(f.size) || f.size <= 0 || f.size > 25 * 1024 ** 2)
      throw Error('Invalid game file');
    seen.add(f.path.toLowerCase());
    total += f.size;
  }
  if (!m.files.some(f => f.path === 'index.html') || !m.files.some(f => f.path.endsWith('.js'))
    || total > 256 * 1024 ** 2) throw Error('Incomplete or oversized game');
  return m;
}
