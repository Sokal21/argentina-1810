// Prepare local replacements against the installed bundle. Never publish from here.
import { inventory } from './mobileInventory.mjs';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [, , base = 'android/app/src/main/assets/public', target = '.tmp/mobile', out = '.tmp/media'] = process.argv;
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const previous = inventory(base), next = inventory(target);
const baseline = hash(JSON.stringify([...previous].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)));
const replacements = [], review = [];
const objects = new Map();
for (const path of [...new Set([...previous.keys(), ...next.keys()])].sort()) {
  const old = previous.get(path), file = next.get(path);
  if (old?.sha256 === file?.sha256) continue;
  // New paths, removals and application logic require a separate release review.
  if (!old || !file || !/\.(png|webp|gif|mp3|mp4|glb)$/i.test(path)) {
    review.push(path);
    continue;
  }
  replacements.push({ path, ...file });
  objects.set(file.sha256, path);
}
const manifest = JSON.stringify({ schema: 1, baseline, replacements });
const release = join(out, hash(manifest));
mkdirSync(join(release, 'objects'), { recursive: true });
let bytes = 0;
for (const [digest, path] of objects) {
  const data = readFileSync(join(target, path));
  if (hash(data) !== digest) throw Error('Changed during packaging: ' + path);
  writeFileSync(join(release, 'objects', digest), data);
  bytes += data.length;
}
writeFileSync(join(release, 'manifest.json'), manifest);
console.log(JSON.stringify({ release, replacements: replacements.length, objects: objects.size, bytes, review }));
