import { RADII, type Radius } from '../config';

/**
 * Einstellungen im localStorage. GPS-Koordinaten gehören hier ausdrücklich nicht hinein,
 * gespeichert wird nur, dass der Standort benutzt wird ("gps").
 */
export type View = 'liste' | 'karte';

export interface Settings {
  /** Orts-Id, "gps" oder null beim ersten Start */
  home: string | null;
  radius: Radius;
  view: View;
}

const KEY = 'sunfinder';
const DEFAULTS: Settings = { home: null, radius: 50, view: 'liste' };

export function loadSettings(): Settings {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    if (typeof raw !== 'object' || raw === null) return DEFAULTS;
    const { home, radius, view } = raw as Partial<Record<keyof Settings, unknown>>;
    return {
      home: typeof home === 'string' && home ? home : DEFAULTS.home,
      radius: RADII.find(r => r === radius) ?? DEFAULTS.radius,
      view: view === 'karte' ? 'karte' : DEFAULTS.view,
    };
  } catch {
    return DEFAULTS;
  }
}

export function saveSettings({ home, radius, view }: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ home, radius, view }));
  } catch {
    // Speicher gesperrt oder voll: Die App läuft auch ohne.
  }
}
