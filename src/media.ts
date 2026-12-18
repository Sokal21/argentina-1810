// The set is installed once, before the game imports any asset loaders.
const urls = new Map<string, string>();
export const media = (path: string) => urls.get(path.replace(/^\//, '')) ?? path;
export function mountMedia(files: Map<string, Blob>) {
  for (const [path, blob] of files) urls.set(path, URL.createObjectURL(blob));
}
