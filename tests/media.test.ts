import { afterEach, expect, it, vi } from 'vitest';
import { cssMedia, mountMedia } from '../src/media';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it.each([
  ['https://example.org/?jugar=seleccion', 'https://example.org/'],
  ['https://example.org/1810/index.html', 'https://example.org/1810/'],
  ['capacitor://localhost/index.html', 'capacitor://localhost/'],
])('resolves menu backgrounds from %s even when CSS is served from assets/', (baseURI, root) => {
  vi.stubGlobal('document', { baseURI });
  expect(cssMedia('seleccion/inti.png')).toBe(`url("${root}seleccion/inti.png")`);
  expect(cssMedia('titulo/sol.png')).toBe(`url("${root}titulo/sol.png")`);
});

it('preserves absolute object URLs for installed images', () => {
  vi.stubGlobal('document', { baseURI: 'capacitor://localhost/' });
  const url = 'blob:capacitor://localhost/1234';
  vi.spyOn(URL, 'createObjectURL').mockReturnValue(url);
  mountMedia(new Map([['seleccion/guemes.png', new Blob()]]));
  expect(cssMedia('seleccion/guemes.png')).toBe(`url("${url}")`);
});
