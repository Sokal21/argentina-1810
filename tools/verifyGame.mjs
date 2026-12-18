import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { setTimeout as wait } from 'node:timers/promises';

const { origin } = JSON.parse(readFileSync('mobile/game.json', 'utf8'));
const raw = readFileSync('.tmp/game-site/manifest.json', 'utf8');
const { files, build } = JSON.parse(JSON.parse(raw).payload);
async function check(path, matches) {
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(origin + path, { redirect: 'error', signal: AbortSignal.timeout(20000) });
      if (!response.ok || response.headers.get('access-control-allow-origin') !== '*' ||
          !matches(Buffer.from(await response.arrayBuffer()))) throw Error('Invalid CDN response for ' + path);
      return;
    } catch (error) {
      if (attempt >= 5) throw error;
      await wait(1500 * (attempt + 1));
    }
  }
}
await check('/manifest.json', bytes => bytes.toString() === raw);
const queue = [...new Set(files.map(f => f.sha256))];
await Promise.all(Array.from({ length: 6 }, async () => {
  while (queue.length) {
    const hash = queue.pop();
    await check('/objects/' + hash + '.bin', bytes => createHash('sha256').update(bytes).digest('hex') === hash);
  }
}));
console.log('Verified', build, files.length, 'files');
