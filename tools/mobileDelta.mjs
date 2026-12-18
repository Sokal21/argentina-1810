import { inventory } from './mobileInventory.mjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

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
