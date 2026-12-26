import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';

class NoopObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

/** Cache-API im Speicher */
export const cacheStore = new Map<string, Response>();

beforeEach(() => {
  cacheStore.clear();
  localStorage.clear();
  history.replaceState(null, '', '/');
  // Bewegung reduziert: Übergänge sind sofort fertig
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduced-motion'), addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal('ResizeObserver', NoopObserver);
  vi.stubGlobal('Path2D', class { moveTo() {} lineTo() {} closePath() {} arc() {} roundRect() {} });
  vi.stubGlobal('caches', {
    open: async () => ({
      match: async (key: string) => cacheStore.get(key)?.clone(),
      put: async (key: string, response: Response) => void cacheStore.set(key, response),
    }),
  });
  vi.stubGlobal('isSecureContext', true);
  HTMLCanvasElement.prototype.getContext = (() => null) as never;
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
