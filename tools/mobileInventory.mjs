// Compare local content only. Capacitor supplies the native bridge on sync.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

export function inventory(root) {
  const files = new Map();
  for (const entry of readdirSync(root, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const path = join(entry.parentPath, entry.name);
    const key = relative(root, path).split(sep).join('/');
    if (['cordova.js', 'cordova_plugins.js'].includes(key)) continue;
    const bytes = readFileSync(path);
    files.set(key, { sha256: createHash('sha256').update(bytes).digest('hex'), bytes: bytes.length });
  }
  if (!files.has('index.html')) throw Error('Missing index.html in ' + root);
  return files;
}
