import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import type { Plugin } from 'vite';

// Workers serves these as opaque binaries. Keep the public GLBs for older
// browsers and for clients still running a previous version of the game.
export function packedModels(): Plugin {
  const files = new Map<string, Buffer>();
  return {
    name: 'packed-models',
    apply: 'build',
    config() {
      const manifest: Record<string, string> = {};
      files.clear();
      for (const name of readdirSync('assets', { recursive: true, encoding: 'utf8' })) {
        const url = name.replaceAll('\\', '/');
        if (!url.endsWith('.glb') || !url.includes('3d/') || /\/(tripo|anims|impresion|referencia)\//.test(url)) continue;
        const original = readFileSync(join('assets', name));
        if (original.length < 65536) continue;
        const packed = gzipSync(original);
        if (packed.length > original.length * .92) continue;
        const hash = createHash('sha256').update(packed).digest('hex').slice(0, 20);
        const target = 'packed/' + hash + '.bin';
        files.set(target, packed);
        manifest[url] = target;
      }
      return { define: { __PACKED_MODELS__: JSON.stringify(manifest) } };
    },
    buildStart() {
      for (const [fileName, source] of files) this.emitFile({ type: 'asset', fileName, source });
    },
  };
}
