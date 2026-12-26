import { parsePlaces, parseWeather } from '../data/api';
import type { Parameter } from '../data/types';
import { HOUR, localMidnight } from '../core/time';

export const RAW_PLACES = [
  { id: '901', name: 'Wien, Innere Stadt', state: 'Wien', lat: 48.209, lon: 16.371, elevation: 171, population: 16000, landscape: 'stadt' },
  { id: '1', name: 'Gutenstein', state: 'Niederösterreich', lat: 47.876, lon: 15.889, elevation: 481, population: 1300, landscape: 'natur' },
  { id: '2', name: 'Mödling', state: 'Niederösterreich', lat: 48.085, lon: 16.283, elevation: 246, population: 20500, landscape: 'stadt' },
  { id: '3', name: 'Sankt Pölten', state: 'Niederösterreich', lat: 48.204, lon: 15.627, elevation: 267, population: 58800, landscape: 'stadt' },
  { id: '4', name: 'Bregenz', state: 'Vorarlberg', lat: 47.503, lon: 9.747, elevation: 427, population: 29500, landscape: 'stadt' },
];

export type HourValues = Partial<Record<Parameter, number | null>>;
const BASE: Record<Parameter, number | null> = { temperature: 5, cloudCover: 90, sunshine: 0, precipitation: 0, gust: 3, symbol: 5 };
export const SUNNY: HourValues = { cloudCover: 5, sunshine: 3600, symbol: 1 };

/** Antwort von /api/weather ab der laufenden Stunde bis Mitternacht; je Ort gelten die Werte den ganzen Tag */
export const rawWeather = (now: number, perPlace: HourValues[], extra?: Record<string, unknown>) =>
  response(Math.floor(now / HOUR) * HOUR, localMidnight(now, 1), perPlace, extra);
/** Antwort von /api/weather/tomorrow */
export const rawTomorrow = (now: number, perPlace: HourValues[], extra?: Record<string, unknown>) =>
  response(localMidnight(now, 1), localMidnight(now, 2), perPlace, extra);

function response(from: number, until: number, perPlace: HourValues[], extra: Record<string, unknown> = {}) {
  const hours: string[] = [];
  for (let end = from + HOUR; end <= until; end += HOUR) hours.push(new Date(end).toISOString());
  const values = Object.fromEntries(
    (Object.keys(BASE) as Parameter[]).map(p => [p, RAW_PLACES.map((_, i) => hours.map(() => ({ ...BASE, ...perPlace[i] })[p]))]),
  );
  return { placesVersion: 'v1', modelRun: '2026-12-26T06:00:00Z', fetchedAt: '2026-12-26T08:00:00Z', stale: false, hours, values, ...extra };
}

export const places = () => parsePlaces({ version: 'v1', places: RAW_PLACES });
export const weather = (now: number, perPlace: HourValues[]) => parseWeather(rawWeather(now, perPlace));
export const tomorrow = (now: number, perPlace: HourValues[]) => parseWeather(rawTomorrow(now, perPlace));
/** Wiener Winterzeit */
export const at = (time: string, date = '2026-12-26') => Date.parse(`${date}T${time}:00+01:00`);
export const summer = (time: string, date = '2026-06-21') => Date.parse(`${date}T${time}:00+02:00`);
