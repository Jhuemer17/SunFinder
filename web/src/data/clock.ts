/** Nur in der Entwicklung: `?now=2026-06-21T14:00` (Wiener Zeit) stellt die Uhr, `?mock=...` wählt einen Fall. */
const params = import.meta.env.DEV ? new URLSearchParams(location.search) : null;

function devOffset(): number {
  const wanted = params?.get('now');
  if (!wanted) return 0;
  const summer = /-(0[4-9]|10)-/.test(wanted) ? '+02:00' : '+01:00';
  const at = Date.parse(wanted + summer);
  return Number.isNaN(at) ? 0 : at - Date.now();
}

const offset = import.meta.env.DEV ? devOffset() : 0;

export const now = () => Date.now() + offset;

/** Hängt in der Entwicklung Uhrzeit und Testfall an API-Aufrufe, damit die Mock-Daten dazu passen */
export function apiUrl(path: string): string {
  if (!import.meta.env.DEV || !(offset || params?.has('mock'))) return path;
  return `${path}?now=${now()}&mock=${params?.get('mock') ?? ''}`;
}
