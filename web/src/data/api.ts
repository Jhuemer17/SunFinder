import type { Day } from '../core/situation';
import { HOUR, localMidnight } from '../core/time';
import { apiUrl } from './clock';
import { PARAMETERS, type LandscapeType, type Place, type Places, type Weather } from './types';

/** Der Server hat (noch) keine Prognose für die aktuelle Stunde */
export class NoDataError extends Error {}

const CACHE = 'sunfinder-daten';
const PLACES = '/api/places';
const WEATHER: Record<Day, string> = { heute: '/api/weather', morgen: '/api/weather/tomorrow' };

const LANDSCAPES: readonly LandscapeType[] = ['natur', 'haeuser', 'stadt'];

function landscapeOf(p: Partial<Place>): LandscapeType {
  if (p.landscape && LANDSCAPES.includes(p.landscape)) return p.landscape;
  const population = p.population ?? 0;
  if (p.state === 'Wien' || population >= 20_000) return 'stadt';
  return population >= 2_000 ? 'haeuser' : 'natur';
}

export function parsePlaces(json: unknown): Places {
  const { version, places } = json as { version: string; places: Partial<Place>[] };
  if (typeof version !== 'string' || !Array.isArray(places) || !places.length) throw new Error('Ortsliste unlesbar');
  const list = places.map(p => ({ ...p, population: p.population ?? 0, elevation: p.elevation ?? 0, landscape: landscapeOf(p) }) as Place);
  return { version, places: list, indexOf: new Map(list.map((p, i) => [p.id, i])) };
}

export function parseWeather(json: unknown): Weather {
  const raw = json as { placesVersion: string; modelRun: string; fetchedAt: string; stale: boolean; hours: string[]; values: Weather['values'] };
  if (!Array.isArray(raw.hours) || !PARAMETERS.every(p => Array.isArray(raw.values?.[p]))) throw new Error('Wetterdaten unlesbar');
  return {
    placesVersion: raw.placesVersion,
    modelRun: Date.parse(raw.modelRun),
    fetchedAt: Date.parse(raw.fetchedAt),
    stale: raw.stale === true,
    starts: raw.hours.map(end => Date.parse(end) - HOUR),
    values: raw.values,
  };
}

/** Gilt die Prognose auch für die laufende Stunde? */
export const covers = (weather: Weather, now: number) => weather.starts.some(start => now >= start && now < start + HOUR);

/** Beginnt die Prognose genau um die nächste Mitternacht? Eine alte für "morgen" fällt so durch. */
export const isTomorrow = (weather: Weather, now: number) => weather.starts[0] === localMidnight(now, 1);

// Der Cache wird hier geführt statt im Service Worker: So sind die Daten schon nach dem ersten Besuch offline da.
async function readCache(path: string): Promise<unknown> {
  try {
    const hit = await (await caches.open(CACHE)).match(path);
    return hit ? await hit.json() : null;
  } catch {
    return null;
  }
}

async function writeCache(path: string, response: Response): Promise<void> {
  try {
    await (await caches.open(CACHE)).put(path, response);
  } catch {
    // Kein Cache verfügbar: Dann eben nur online.
  }
}

async function request(path: string, cache: RequestCache): Promise<unknown> {
  const response = await fetch(apiUrl(path), { cache, signal: AbortSignal.timeout(20_000) });
  if (response.status === 503) throw new NoDataError();
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const copy = response.clone();
  const json: unknown = await response.json();
  void writeCache(path, copy);
  return json;
}

export interface Forecast {
  places: Places;
  weather: Weather;
}

export type CachedData = { places: Places | null } & Record<Day, Weather | null>;

/** Letzter Stand vom Gerät für den sofortigen Start und für offline */
export async function readCachedData(): Promise<CachedData> {
  const read = async <T>(path: string, parse: (json: unknown) => T): Promise<T | null> => {
    try {
      return parse(await readCache(path));
    } catch {
      return null;
    }
  };
  const [places, heute, morgen] = await Promise.all([read(PLACES, parsePlaces), read(WEATHER.heute, parseWeather), read(WEATHER.morgen, parseWeather)]);
  const matching = (weather: Weather | null) => (places && weather?.placesVersion === places.version ? weather : null);
  return { places, heute: matching(heute), morgen: matching(morgen) };
}

export const fetchPlaces = async (cache: RequestCache = 'default') => parsePlaces(await request(PLACES, cache));

/** Lädt das Wetter und, falls sie nicht dazu passt, auch die Ortsliste neu */
export async function fetchForecast(known: Places | null, day: Day = 'heute'): Promise<Forecast> {
  const weather = parseWeather(await request(WEATHER[day], 'no-cache'));
  if (known?.version === weather.placesVersion) return { places: known, weather };
  let places = await fetchPlaces(known ? 'reload' : 'default');
  if (places.version !== weather.placesVersion) places = await fetchPlaces('reload');
  if (places.version !== weather.placesVersion) throw new Error('Ortsliste und Wetter passen nicht zusammen');
  return { places, weather };
}
