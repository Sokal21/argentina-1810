import { media } from '../media';
import { loadingJob } from '../loading';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

declare const __PACKED_MODELS__: Record<string, string> | undefined;
const packed = typeof __PACKED_MODELS__ === 'undefined' ? {} : __PACKED_MODELS__;

// Share downloads, never animated scenes. Each caller gets its own skeleton.
const pending = new Map<string, Promise<ArrayBuffer>>();
async function unpack(path: string) {
  const response = await fetch(path);
  if (!response.ok || !response.body) throw new Error('Missing model: ' + path);
  return new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}

export function loadModel(url: string) {
  const finish = loadingJob();
  const result = fetchModel(url);
  result.then(() => finish(), () => finish(true));
  return result;
}

async function fetchModel(url: string) {
  const loader = new GLTFLoader();
  const path = packed[url];
  if (path && typeof DecompressionStream !== 'undefined') {
    try {
      let bytes = pending.get(path);
      if (!bytes) {
        bytes = unpack(path).finally(() => pending.delete(path));
        pending.set(path, bytes);
      }
      return await loader.parseAsync(await bytes, url.slice(0, url.lastIndexOf('/') + 1));
    } catch (error) {
      console.warn('Retrying with original GLB', url, error);
    }
  }
  return loader.loadAsync(media(url));
}
