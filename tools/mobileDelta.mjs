// Compare local content only. Capacitor supplies the native bridge on sync.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { gzipSync } from 'node:zlib';

function inventory(root) {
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

const [, , target = '.tmp/mobile', ...bases] = process.argv;
const next = inventory(target);
const totalBytes = [...next.values()].reduce((sum, file) => sum + file.bytes, 0);
for (const base of bases.length ? bases : ['android/app/src/main/assets/public', 'ios/App/App/public']) {
  const previous = inventory(base);
  const changed = [];
  let bytes = 0, compressedBytes = 0;
  for (const [name, file] of next) {
    if (previous.get(name)?.sha256 === file.sha256) continue;
    changed.push(name);
    bytes += file.bytes;
    compressedBytes += Math.min(file.bytes, gzipSync(readFileSync(join(target, name))).length);
  }
  const removed = [...previous.keys()].filter(name => !next.has(name));
  console.log(JSON.stringify({ base, target, files: next.size, totalBytes, bytes, compressedBytes, changed, removed }));
}
