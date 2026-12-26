import { useSyncExternalStore } from 'react';

export type Route =
  | { name: 'home' | 'suche' | 'info' | 'impressum' | 'datenschutz' }
  | { name: 'ort'; id: string };

/** In der History steht nur, wie tief man in der App ist und woher man kam, nie ein Standort */
interface Entry {
  depth: number;
  from: string | null;
}

const PAGES = ['suche', 'info', 'impressum', 'datenschutz'] as const;

export function parseRoute(path: string): Route | null {
  const [first = '', second = '', ...rest] = path.replace(/^\/|\/$/g, '').split('/');
  if (!first) return { name: 'home' };
  if (rest.length) return null;
  if (first === 'ort') return /^[\w-]+$/.test(second) ? { name: 'ort', id: second } : null;
  const name = PAGES.find(p => p === first);
  return name && !second ? { name } : null;
}

const entry = (): Entry => {
  const state = history.state as Partial<Entry> | null;
  return { depth: state?.depth ?? 0, from: state?.from ?? null };
};

const listeners = new Set<() => void>();
const notify = () => listeners.forEach(l => l());

function subscribe(listener: () => void): () => void {
  if (!listeners.size) window.addEventListener('popstate', notify);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (!listeners.size) window.removeEventListener('popstate', notify);
  };
}

/** Parameter wie ?now= gibt es nur in der Entwicklung, dort sollen sie erhalten bleiben */
const keepQuery = () => (import.meta.env.DEV ? location.search : '');

export function navigate(path: string, { replace = false } = {}): void {
  const { depth, from } = entry();
  if (replace) history.replaceState({ depth, from } satisfies Entry, '', path + keepQuery());
  else if (path !== location.pathname) history.pushState({ depth: depth + 1, from: location.pathname } satisfies Entry, '', path + keepQuery());
  notify();
}

const PARENT: Record<Route['name'], string> = { home: '/', ort: '/', suche: '/', info: '/', impressum: '/info', datenschutz: '/info' };

/** Zurück wie im Browser; nach einem Direkteinstieg zur übergeordneten Seite */
export function goBack(): void {
  if (entry().depth > 0) history.back();
  else navigate(PARENT[parseRoute(location.pathname)?.name ?? 'home'], { replace: true });
}

/** Zur Startseite, ohne die Unterseite in der History zurückzulassen. Fertig, sobald der Wechsel da ist. */
export async function goHome(): Promise<void> {
  if (location.pathname === '/') return;
  const { depth, from } = entry();
  if (depth > 0 && from === '/') {
    await new Promise(done => {
      window.addEventListener('popstate', done, { once: true });
      history.back();
    });
  } else {
    navigate('/', { replace: true });
  }
}

export function useRoute(): Route {
  const path = useSyncExternalStore(subscribe, () => location.pathname);
  return parseRoute(path) ?? { name: 'home' };
}
