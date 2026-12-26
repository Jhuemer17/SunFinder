import type { Coords } from '../core/geo';

export type LocationProblem = 'denied' | 'unavailable' | 'timeout' | 'insecure';
export type LocationResult = { ok: true; coords: Coords } | { ok: false; problem: LocationProblem };

const OPTIONS: PositionOptions = { enableHighAccuracy: false, timeout: 10_000, maximumAge: 5 * 60_000 };

/** Fragt den Standort ab. Die Koordinaten bleiben im Arbeitsspeicher und verlassen das Gerät nie. */
export function locate(): Promise<LocationResult> {
  if (!window.isSecureContext) return Promise.resolve({ ok: false, problem: 'insecure' });
  if (!('geolocation' in navigator)) return Promise.resolve({ ok: false, problem: 'unavailable' });
  return new Promise(resolve => {
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ ok: true, coords: { lat: coords.latitude, lon: coords.longitude } }),
      error => resolve({ ok: false, problem: error.code === 1 ? 'denied' : error.code === 3 ? 'timeout' : 'unavailable' }),
      OPTIONS,
    );
  });
}

/** Safari kennt die Abfrage teils nicht, dann bleibt der Stand "unknown" */
export async function locationPermission(): Promise<PermissionState | 'unknown'> {
  try {
    return (await navigator.permissions.query({ name: 'geolocation' })).state;
  } catch {
    return 'unknown';
  }
}
