export interface Coords {
  lat: number;
  lon: number;
}

const RAD = Math.PI / 180;

/** Luftlinie in km (Haversine) */
export function distanceKm(a: Coords, b: Coords): number {
  const x =
    Math.sin(((b.lat - a.lat) * RAD) / 2) ** 2 +
    Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(((b.lon - a.lon) * RAD) / 2) ** 2;
  return 12_742 * Math.asin(Math.sqrt(x));
}

export function nearest<T extends Coords>(from: Coords, places: readonly T[]): { place: T; km: number } | null {
  let best: { place: T; km: number } | null = null;
  for (const place of places) {
    const km = distanceKm(from, place);
    if (!best || km < best.km) best = { place, km };
  }
  return best;
}
