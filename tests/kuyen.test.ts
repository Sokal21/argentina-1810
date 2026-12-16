import { afterEach, expect, it, vi } from 'vitest';
import { beginReturn, nextReturn, restartAtTree } from '../src/story/kuyen';

afterEach(() => { vi.unstubAllGlobals(); });

it('plays the long return once per tab and consumes each pending return once', () => {
  const state = new Map<string, string>();
  vi.stubGlobal('sessionStorage', { getItem: state.get.bind(state), setItem: state.set.bind(state) });
  const replace = vi.fn();
  vi.stubGlobal('location', { href: 'https://example.org/?sound=off', replace });
  expect(beginReturn()).toBeUndefined();
  for (const length of ['long', 'short', 'short']) {
    expect(nextReturn()).toBe(length);
    restartAtTree(nextReturn());
    expect(replace).toHaveBeenCalledWith('https://example.org/?sound=off&jugar=inti');
    expect(beginReturn()).toBe(length);
    expect(beginReturn()).toBeUndefined();
    expect([...state.values()]).toEqual(['seen']);
  }
});

it('still resets the run when storage is unavailable', () => {
  vi.stubGlobal('sessionStorage', undefined);
  const replace = vi.fn();
  vi.stubGlobal('location', { href: 'https://example.org/', replace });
  restartAtTree(nextReturn());
  expect(replace).toHaveBeenCalledOnce();
  expect(beginReturn()).toBeUndefined();
});
