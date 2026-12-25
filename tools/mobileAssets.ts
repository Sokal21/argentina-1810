import { cpSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import type { Plugin } from 'vite';

// Local installs use the original GLBs. Their GPU data, materials and
// animations stay byte-identical to the source, without a second gzip copy.
export function mobileFile(path: string): boolean {
  if (/(^|\/)\./.test(path)) return false;
  if (/(^|\/)(concept|concepto|tripo|referencia|impresion)(\/|$)/.test(path)) return false;
  // The landing page's pictures. The game uses only the icons beside them.
  if (path.startsWith('prensa/') && !path.endsWith('.svg')) return false;
  // Architecture PNGs are turnaround sheets. The building GLBs embed their materials.
  if (/^edificios\/3d\/[^/]+\.png$/.test(path)) return false;
  if (path.includes('3d/') && /\/(vista_|vistas_|giro_|comparacion)[^/]*\.png$/.test(path)) return false;
  // PoseidoFigure loads two clips outside of the combined character GLB.
  if (path.includes('/anims/')) return /^apestado\/3d\/anims\/(agonia|salto)\.glb$/.test(path);
  return true;
}

export function mobileAssets(): Plugin {
  return {
    name: 'mobile-assets',
    apply: 'build',
    writeBundle({ dir }) {
      if (!dir) throw new Error('Expected a mobile output directory');
      cpSync('mobile/novedades.txt', resolve(dir, 'novedades.txt'));
      const root = resolve('assets');
      cpSync(root, dir, {
        recursive: true,
        filter: source => mobileFile(relative(root, source).replaceAll('\\', '/')),
      });
    },
  };
}
