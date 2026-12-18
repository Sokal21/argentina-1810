import catalog from '../mobile/catalog.json';
import publicKey from '../mobile/public.json';

export interface Item { path: string; sha256: string; size: number }
export interface Manifest { schema: number; channel: string; base: string; version: number; files: Item[] }
export const note = 'novedades.txt';
const encode = (value: string) => new TextEncoder().encode(value);
export async function digest(data: ArrayBuffer | string) {
  const bytes = await crypto.subtle.digest('SHA-256', typeof data === 'string' ? encode(data) : data);
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
}
export async function signedPayload(raw: string, max: number, jwk: JsonWebKey): Promise<string> {
  if (raw.length > max) throw Error('Manifest too large');
  const { payload, signature } = JSON.parse(raw);
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  const sig = Uint8Array.from(atob(signature), c => c.charCodeAt(0));
  if (!await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, sig, encode(payload)))
    throw Error('Invalid signature');
  return payload;
}
export async function verify(raw: string, channel: string, jwk: JsonWebKey = publicKey): Promise<Manifest> {
  const m: Manifest = JSON.parse(await signedPayload(raw, 65536, jwk));
  if (m.schema !== 1 || m.channel !== channel || m.base !== await digest(JSON.stringify(catalog))
    || !Number.isSafeInteger(m.version) || m.version <= 0 || !Array.isArray(m.files)) throw Error('Incompatible manifest');
  const paths = new Set<string>();
  let total = 0;
  for (const f of m.files) {
    if (typeof f.path !== 'string' || !Object.hasOwn(catalog, f.path) || paths.has(f.path)
      || !/^[0-9a-f]{64}$/.test(f.sha256) || !Number.isSafeInteger(f.size) || f.size < 1
      || f.size > (f.path === note ? 512 : 8 * 1024 ** 2)) throw Error('Invalid replacement');
    paths.add(f.path);
    total += f.size;
  }
  if (total > 24 * 1024 ** 2) throw Error('Oversized update');
  return m;
}
