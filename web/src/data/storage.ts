/**
 * Einstellungen im localStorage. GPS-Koordinaten gehören hier ausdrücklich nicht hinein,
 * gespeichert wird nur, dass der Standort benutzt wird ("gps").
 */
export type View = 'liste' | 'karte';

export interface Settings {
  /** Orts-Id, "gps" oder null beim ersten Start */
  home: string | null;
  view: View;
}

const KEY = 'sunfinder';
const DEFAULTS: Settings = { home: null, view: 'liste' };

export function loadSettings(): Settings {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    if (typeof raw !== 'object' || raw === null) return DEFAULTS;
    const { home, view } = raw as Partial<Record<keyof Settings, unknown>>;
    return {
      home: typeof home === 'string' && home ? home : DEFAULTS.home,
      view: view === 'karte' ? 'karte' : DEFAULTS.view,
    };
  } catch {
    return DEFAULTS;
  }
}

export function saveSettings({ home, view }: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ home, view }));
  } catch {
    // Speicher gesperrt oder voll: Die App läuft auch ohne.
  }
}
