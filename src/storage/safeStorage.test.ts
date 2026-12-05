import { afterEach, describe, expect, it, vi } from 'vitest';
import { readJSON, writeJSON } from './safeStorage';

function fakeStorage(over: Partial<Storage> = {}): Storage {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, String(v)),
    removeItem: (k) => void m.delete(k),
    clear: () => m.clear(),
    key: () => null,
    get length() {
      return m.size;
    },
    ...over,
  } as Storage;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('safeStorage', () => {
  it('round-trips JSON', () => {
    vi.stubGlobal('localStorage', fakeStorage());
    expect(writeJSON('filmstellar:v1:x', { a: [1, 2] })).toBe(true);
    expect(readJSON('filmstellar:v1:x', null)).toEqual({ a: [1, 2] });
  });

  it('safeStorage returns fallback when getItem throws / JSON is corrupt', () => {
    vi.stubGlobal('localStorage', fakeStorage({ getItem: () => { throw new Error('SecurityError'); } }));
    expect(readJSON('k', { ok: 1 })).toEqual({ ok: 1 });
    const s = fakeStorage();
    s.setItem('k', '{not json');
    vi.stubGlobal('localStorage', s);
    expect(readJSON('k', [])).toEqual([]);
  });

  it('returns fallback when localStorage itself is inaccessible', () => {
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, get: () => { throw new Error('blocked'); } });
    expect(readJSON('k', 7)).toBe(7);
    expect(writeJSON('k', 1)).toBe(false);
    delete (globalThis as { localStorage?: unknown }).localStorage;
  });

  it('writeJSON returns false when setItem throws', () => {
    vi.stubGlobal('localStorage', fakeStorage({ setItem: () => { throw new Error('QuotaExceeded'); } }));
    expect(writeJSON('k', { big: true })).toBe(false);
  });
});
