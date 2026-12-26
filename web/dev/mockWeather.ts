import type { Place } from '../src/data/types';
import { HOUR, localMidnight } from '../src/core/time.ts';
import { sunTimes } from '../src/core/sun.ts';

export type MockCase = '' | 'ohnemorgen' | 'nebel' | 'regen' | 'schnee' | 'sonnig' | 'alt';

const round = (v: number, digits = 0) => Math.round(v * 10 ** digits) / 10 ** digits;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** Weiches, ortsfestes Muster zwischen 0 und 1 */
function field(lat: number, lon: number, t: number): number {
  const v = Math.sin(lat * 5.1 + t * 0.21) + Math.sin(lon * 3.3 - t * 0.17 + 1.3) + 0.6 * Math.sin(lat * 13 + lon * 9 + t * 0.4);
  return clamp(0.5 + v / 4, 0, 1);
}

function symbolFor(cloud: number, rain: number, temperature: number, storm: boolean): number {
  if (rain > 0.1) return storm ? 26 : temperature < 0.5 ? (rain > 1 ? 15 : 14) : temperature < 2 ? 11 : rain > 1 ? 9 : 8;
  return cloud < 15 ? 1 : cloud < 35 ? 2 : cloud < 60 ? 3 : cloud < 85 ? 4 : 5;
}

/** Erfundene, aber plausible Antwort von /api/weather oder, mit `tomorrow`, /api/weather/tomorrow */
export function mockWeather(places: readonly Place[], placesVersion: string, now: number, mode: MockCase, tomorrow = false) {
  // Muster und Tageszeit zählen ab heute 0 Uhr, damit morgen nahtlos anschließt
  const today = localMidnight(now);
  const from = tomorrow ? localMidnight(now, 1) : Math.floor(now / HOUR) * HOUR;
  const until = localMidnight(now, tomorrow ? 2 : 1);
  const hours: number[] = [];
  for (let end = from + HOUR; end <= until; end += HOUR) hours.push(end);
  const month = new Date(now).getUTCMonth();
  const season = 9 - 11 * Math.cos(((month + 0.5) / 12) * 2 * Math.PI);
  const names = ['temperature', 'cloudCover', 'sunshine', 'precipitation', 'gust', 'symbol'] as const;
  const values = Object.fromEntries(names.map(n => [n, [] as (number | null)[][]])) as Record<(typeof names)[number], (number | null)[][]>;

  places.forEach((p, i) => {
    const sun = sunTimes(from, p.lat, p.lon);
    // Hochnebel im Flachland, Sonne am Berg: der typische Wintertag
    const valleyFog = mode === 'nebel' || mode === '' || mode === 'ohnemorgen' ? clamp((650 - p.elevation) / 350, 0, 1) * (mode === 'nebel' ? 1 : 0.55) : 0;
    const row = Object.fromEntries(names.map(n => [n, [] as (number | null)[]])) as Record<(typeof names)[number], (number | null)[]>;
    for (const end of hours) {
      const t = (end - today) / HOUR;
      const base = mode === 'sonnig' ? 0.05 : field(p.lat, p.lon, t);
      const cloud = clamp(base * 95 + valleyFog * 70 + (mode === 'regen' || mode === 'schnee' ? 35 : 0), 0, 100);
      const rain = mode === 'nebel' || mode === 'sonnig' ? 0 : Math.max(0, cloud - (mode === '' || mode === 'alt' || mode === 'ohnemorgen' ? 96 : 60)) / 25;
      const temperature = (mode === 'schnee' ? -2 : season) + 5 * Math.sin(((t - 9) / 24) * 2 * Math.PI) - (p.elevation - 200) * 0.0055;
      const lit = clamp((Math.min(end, sun.sunset) - Math.max(end - HOUR, sun.sunrise)) / 1000, 0, 3600);
      row.temperature.push(round(temperature, 1));
      row.cloudCover.push(round(cloud));
      row.sunshine.push(round(lit * clamp(1.25 - cloud / 70, 0, 1)));
      row.precipitation.push(round(rain, 1));
      row.gust.push(round(3 + 9 * field(p.lon, p.lat, t + 7) + p.elevation / 250, 1));
      row.symbol.push(symbolFor(cloud, rain, temperature, month > 3 && month < 9 && rain > 1.2));
    }
    // Ein paar Lücken, damit fehlende Werte beim Ansehen auffallen würden
    for (const n of names) values[n].push(i % 211 === 210 ? hours.map(() => null) : row[n]);
  });

  const iso = (ms: number) => new Date(ms).toISOString().replace('.000Z', 'Z');
  const run = Math.floor((now - (mode === 'alt' ? 20 : 4) * HOUR) / (3 * HOUR)) * 3 * HOUR;
  return { placesVersion, modelRun: iso(run), fetchedAt: iso(Math.floor(now / 1000) * 1000), stale: mode === 'alt', hours: hours.map(iso), values };
}
