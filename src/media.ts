// The set is installed once, before the game imports any asset loaders.
const urls = new Map<string, string>();
export const media = (path: string) => urls.get(path.replace(/^\//, '')) ?? path;

// In production a relative url() in a CSS variable resolves against the
// consuming stylesheet in assets/. Anchor it to the game page instead.
export function cssMedia(path: string) {
  return `url("${new URL(media(path), document.baseURI).href}")`;
}

export function mountMedia(files: Map<string, Blob>) {
  for (const [path, blob] of files) urls.set(path, URL.createObjectURL(blob));
}
