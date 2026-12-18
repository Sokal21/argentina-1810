import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';

const origin = JSON.parse(readFileSync('mobile/channels.json')).beta;
const manifest = readFileSync(join(process.argv[2], 'manifest.json'));
const { files, version } = JSON.parse(JSON.parse(manifest).payload);
async function download(path) {
  const response = await fetch(origin + '/' + path, { redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(15000) });
  if (!response.ok || response.headers.get('access-control-allow-origin') !== '*') throw Error('HTTP/CORS: ' + path);
  return Buffer.from(await response.arrayBuffer());
}
for (let attempt = 1; ; attempt++) {
  try {
    if (!manifest.equals(await download('manifest.json'))) throw Error('CDN manifest differs from signed release');
    for (const sha of new Set(files.map(f => f.sha256))) {
      const data = await download('objects/' + sha + '.bin');
      if (createHash('sha256').update(data).digest('hex') !== sha) throw Error('Invalid CDN object: ' + sha);
    }
    console.log('Verified beta', version, 'files:', files.length);
    break;
  } catch (error) {
    if (attempt === 5) throw error;
    await wait(5000);
  }
}
