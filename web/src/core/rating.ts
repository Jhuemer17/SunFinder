import { RADII, RATING, SPACING } from '../config';
import type { Parameter, Place, Weather } from '../data/types';
import { formatHalfHours } from './format';
import { distanceKm, type Coords } from './geo';
import { arrivalAfter, type Situation } from './situation';
import { kindOfSymbol, kindOfValues, type WeatherKind } from './symbols';
import { formatClock, HOUR } from './time';

/** Wetter eines Ortes in einem Zeitfenster. `null` heißt: keine Daten. */
export interface Outlook {
  sunHours: number | null;
  /** Mittlere Bewölkung in Prozent */
  cloud: number | null;
  rain: number | null;
  temperature: number | null;
  maxTemperature: number | null;
  /** Stärkste Böe in km/h */
  gust: number | null;
}

export interface Rated {
  place: Place;
  km: number;
  /** `null` für morgen: Da zählt der ganze Tag, nicht die Anfahrt */
  arrival: number | null;
  /** Beginn des Zeitfensters an diesem Ort */
  from: number;
  outlook: Outlook;
  gain: number;
  ok: boolean;
  rank: number;
  /** Kurzer Vorteil für das Schild, z. B. "+3 h" oder "klarer" */
  head: string;
  why: string;
}

/** Kürzere Reste einer Stunde bekommen kein eigenes Feld im Stundenband */
const MIN_CELL = 1 / 6;

const value = (weather: Weather, parameter: Parameter, index: number, hour: number) =>
  weather.values[parameter][index]?.[hour] ?? null;

/** Anteil einer Stunde (in ms), der im Zeitfenster liegt */
const overlap = (start: number, from: number, to: number) => Math.max(0, Math.min(start + HOUR, to) - Math.max(start, from));

export function outlook(weather: Weather, index: number, from: number, to: number, sun: Situation['sun']): Outlook {
  let sunMs = 0;
  let sunSeen = false;
  let rain: number | null = null;
  let maxTemperature: number | null = null;
  let gust: number | null = null;
  const cloud = { sum: 0, weight: 0 };
  const temperature = { sum: 0, weight: 0 };

  for (const [h, start] of weather.starts.entries()) {
    const part = overlap(start, from, to);
    if (part <= 0) continue;

    const shine = value(weather, 'sunshine', index, h);
    if (shine !== null) {
      sunSeen = true;
      // Die Sonne kann nur im hellen Teil der Stunde geschienen haben
      const lit = overlap(start, sun.sunrise, sun.sunset);
      const litPart = overlap(start, Math.max(from, sun.sunrise), Math.min(to, sun.sunset));
      if (lit > 0) sunMs += Math.min(shine * 1000, lit) * (litPart / lit);
    }
    const mm = value(weather, 'precipitation', index, h);
    if (mm !== null) rain = (rain ?? 0) + mm * (part / HOUR);
    const clouds = value(weather, 'cloudCover', index, h);
    if (clouds !== null) {
      cloud.sum += clouds * part;
      cloud.weight += part;
    }
    const degrees = value(weather, 'temperature', index, h);
    if (degrees !== null) {
      temperature.sum += degrees * part;
      temperature.weight += part;
      maxTemperature = Math.max(maxTemperature ?? -Infinity, degrees);
    }
    const wind = value(weather, 'gust', index, h);
    if (wind !== null) gust = Math.max(gust ?? 0, wind * 3.6);
  }

  return {
    sunHours: sunSeen ? sunMs / HOUR : null,
    cloud: cloud.weight ? cloud.sum / cloud.weight : null,
    rain,
    temperature: temperature.weight ? temperature.sum / temperature.weight : null,
    maxTemperature,
    gust,
  };
}

/** Punkte der drei Abendkriterien; `null`, wenn eines davon fehlt */
function eveningScore(o: Outlook) {
  if (o.rain === null || o.cloud === null || o.temperature === null) return null;
  const { dry, perClearPercent, perDegree, gustFrom, gustPenalty, wetFrom } = RATING.evening;
  return {
    dry: o.rain > wetFrom ? 0 : dry,
    clear: (100 - o.cloud) * perClearPercent,
    mild: o.temperature * perDegree,
    calm: -Math.max(0, (o.gust ?? 0) - gustFrom) * gustPenalty,
  };
}

export const isWet = (o: Outlook) => (o.rain ?? 0) > RATING.evening.wetFrom;

/** Reichen die Daten des Ortes für den aktuellen Modus? */
export const isUsable = (o: Outlook, s: Situation) => (s.mode === 'abend' ? eveningScore(o) !== null : o.sunHours !== null);

function eveningAdvantage(home: Outlook, there: Outlook): string {
  const a = eveningScore(home);
  const b = eveningScore(there);
  if (!a || !b) return '';
  if (b.dry > a.dry) return 'trocken';
  const clear = b.clear - a.clear;
  const mild = b.mild - a.mild;
  if ((home.cloud ?? 0) - (there.cloud ?? 0) >= RATING.evening.clearerFrom) return 'klarer';
  if (clear <= 0 && mild <= 0) return 'ruhiger';
  return clear > mild ? 'klarer' : 'milder';
}

function eveningWhy(home: Outlook, there: Outlook): string {
  const cloud = there.cloud ?? 100;
  const diff = Math.round(there.temperature ?? 0) - Math.round(home.temperature ?? 0);
  const sky = cloud < 30 ? 'klarer Himmel' : cloud < 75 ? 'teils klar' : 'bewölkt';
  return sky + (diff >= 2 ? `, ${diff}° milder` : diff <= -2 ? `, ${-diff}° kälter` : '');
}

/** "sonnig bis 15:00" aus der letzten überwiegend sonnigen Stunde */
function dayWhy(weather: Weather, index: number, from: number, to: number, sun: Situation['sun']): string {
  let until: number | null = null;
  for (const [h, start] of weather.starts.entries()) {
    if (overlap(start, from, to) <= 0) continue;
    const lit = overlap(start, sun.sunrise, sun.sunset);
    if (((value(weather, 'sunshine', index, h) ?? 0) * 1000) / lit >= RATING.day.sunnyShare) until = start + HOUR;
  }
  if (until === null) return 'nur kurz sonnig';
  // Ein paar Minuten vor Sonnenuntergang zählen nicht als eigene Stunde
  return to - until <= MIN_CELL * HOUR ? 'sonnig bis zuletzt' : `sonnig bis ${formatClock(until)}`;
}

/** Vergleicht einen Ort mit zu Hause. `null`: nicht rechtzeitig erreichbar oder keine Daten. */
export function rate(weather: Weather, index: number, place: Place, home: Coords, homeOutlook: Outlook, s: Situation): Rated | null {
  const km = distanceKm(home, place);
  const arrival = s.day === 'heute' ? arrivalAfter(s.now, km) : null;
  const from = Math.max(arrival ?? s.from, s.from);
  if (from >= s.to) return null;

  const there = outlook(weather, index, from, s.to, s.sun);
  const base = { place, km, arrival, from, outlook: there };

  if (s.mode === 'abend') {
    const a = eveningScore(homeOutlook);
    const b = eveningScore(there);
    if (!a || !b) return null;
    const gain = b.dry + b.clear + b.mild + b.calm - (a.dry + a.clear + a.mild + a.calm);
    return { ...base, gain, ok: gain >= RATING.evening.minGain, rank: gain, head: eveningAdvantage(homeOutlook, there), why: eveningWhy(homeOutlook, there) };
  }

  if (there.sunHours === null || homeOutlook.sunHours === null) return null;
  const gain = there.sunHours - homeOutlook.sunHours;
  const { minGainHours, gustFrom, gustPenalty } = RATING.day;
  return {
    ...base,
    gain,
    ok: gain >= minGainHours,
    rank: gain - Math.max(0, (there.gust ?? 0) - gustFrom) * gustPenalty,
    head: `+${formatHalfHours(gain)} h`,
    why: dayWhy(weather, index, from, s.to, s.sun),
  };
}

/**
 * Dünnt Nachbarorte aus, beste zuerst. Gewählt wird Stufe für Stufe von nah nach fern, innerhalb
 * einer Stufe der beste zuerst. So hängt kein Treffer von weiter entfernten ab: Ein größerer Umkreis
 * bringt nur Orte dazu. Ist ein Ort um `margin` besser als seine Nachbarn, erscheint er trotzdem.
 */
export function thinOut(hits: readonly Rated[], margin: number): Rated[] {
  const byRank = (a: Rated, b: Rated) => b.rank - a.rank || a.km - b.km;
  const step = (hit: Rated) => RADII.findIndex(r => hit.km <= r);
  const steps = new Map(hits.map(hit => [hit, step(hit)]));
  const chosen: Rated[] = [];
  for (const hit of [...hits].sort((a, b) => (steps.get(a) ?? 0) - (steps.get(b) ?? 0) || byRank(a, b))) {
    const spacing = Math.max(SPACING.min, hit.km * SPACING.share);
    if (chosen.every(c => hit.rank - c.rank >= margin || distanceKm(c.place, hit.place) >= spacing)) chosen.push(hit);
  }
  return chosen.sort(byRank);
}

/** Ist es zu Hause wirklich schön, oder ist es nur anderswo nicht besser? */
export function isGoodAtHome(home: Outlook, s: Situation): boolean {
  if (s.mode === 'abend') return !isWet(home) && home.cloud !== null && home.cloud < RATING.evening.goodCloud;
  const { goodHours, goodShare } = RATING.day;
  const hours = home.sunHours ?? 0;
  return hours >= goodHours || (hours > 0 && hours >= (goodShare * (s.to - s.from)) / HOUR);
}

/** Index der Stunde, in der `at` liegt; -1, wenn die Daten sie nicht abdecken */
export const hourIndex = (weather: Weather, at: number) => weather.starts.findIndex(start => at >= start && at < start + HOUR);

const WET_KINDS: readonly WeatherKind[] = ['regen', 'schneeregen', 'schnee', 'gewitter', 'schneegewitter'];

export function kindAt(weather: Weather, index: number, at: number): WeatherKind {
  const h = hourIndex(weather, at);
  const kind =
    kindOfSymbol(value(weather, 'symbol', index, h)) ??
    kindOfValues(value(weather, 'cloudCover', index, h), value(weather, 'precipitation', index, h));
  // Schauer in einer überwiegend sonnigen Stunde: wie im Stundenband zählt die Sonne
  const sunny = ((value(weather, 'sunshine', index, h) ?? 0) * 1000) / HOUR >= RATING.day.sunnyShare;
  return sunny && WET_KINDS.includes(kind) ? 'teils' : kind;
}

export const temperatureAt = (weather: Weather, index: number, at: number) =>
  value(weather, 'temperature', index, hourIndex(weather, at));

/**
 * Wetterart eines ganzen Tages. Überwiegt Niederschlag und bleibt es trüb, zeigt sie den,
 * sonst entscheidet der Sonnenanteil. So passt das Bild immer zu den angezeigten Sonnenstunden.
 */
export function kindOfDay(weather: Weather, index: number, { from, to, sun }: Situation): WeatherKind {
  const hours = new Map<WeatherKind, number>();
  let known = 0;
  for (const [h, start] of weather.starts.entries()) {
    const part = overlap(start, from, to);
    const kind = kindOfSymbol(value(weather, 'symbol', index, h));
    if (part <= 0 || !kind) continue;
    hours.set(kind, (hours.get(kind) ?? 0) + part);
    known += part;
  }
  const most = (kinds: readonly WeatherKind[]) => kinds.reduce((a, b) => ((hours.get(b) ?? 0) > (hours.get(a) ?? 0) ? b : a));
  const { sunHours, cloud, rain } = outlook(weather, index, from, to, sun);
  const share = sunHours === null ? null : (sunHours * HOUR) / (to - from);
  const { wetDayShare, sunnyDay, mixedDay, cloudyDay } = RATING.look;

  const wet = WET_KINDS.reduce((sum, k) => sum + (hours.get(k) ?? 0), 0);
  if (known && wet / known >= wetDayShare && (share ?? 0) < mixedDay) return most(WET_KINDS);
  if (share === null) return known ? most([...hours.keys()]) : kindOfValues(cloud, rain);
  if (share >= sunnyDay) return 'sonne';
  if (share >= mixedDay) return 'teils';
  if (share >= cloudyDay) return 'wolkig';
  return most(['bedeckt', 'nebel']);
}

/** Wetterart für die Landschaft: heute zur Stunde `at`, morgen für den ganzen Tag */
export const kindFor = (weather: Weather, index: number, s: Situation, at: number | null) =>
  s.day === 'morgen' ? kindOfDay(weather, index, s) : kindAt(weather, index, at ?? s.now);

export interface Cell {
  start: number;
  /** Anteil einer vollen Stunde, bestimmt die Breite */
  share: number;
  /** Sonnenanteil oder klarer Himmel, 0 bis 1 */
  value: number;
  wet: boolean;
  missing: boolean;
  /** Vor der Ankunft */
  gone: boolean;
}

/** Felder des Stundenbands für das Zeitfenster zu Hause */
export function hourCells(weather: Weather, index: number, s: Situation, arrival = s.from): Cell[] {
  const cells: Cell[] = [];
  weather.starts.forEach((start, h) => {
    const part = overlap(start, s.from, s.to);
    if (part <= 0) return;
    const begin = Math.max(start, s.from);
    const mm = value(weather, 'precipitation', index, h) ?? 0;
    let raw: number | null;
    let wet: boolean;
    if (s.mode === 'abend') {
      const cloud = value(weather, 'cloudCover', index, h);
      raw = cloud === null ? null : 1 - cloud / 100;
      wet = mm > RATING.evening.wetFrom;
    } else {
      const shine = value(weather, 'sunshine', index, h);
      raw = shine === null ? null : Math.min(1, (shine * 1000) / overlap(start, s.sun.sunrise, s.sun.sunset));
      // Tagsüber zählt die Sonne: Regen zeigt sich nur in Stunden, die überwiegend trüb sind
      wet = mm > 0.1 && (raw ?? 0) < RATING.day.sunnyShare;
    }
    cells.push({ start: begin, share: part / HOUR, value: raw ?? 0, wet, missing: raw === null, gone: begin + part / 2 < arrival });
  });
  const wide = cells.filter(c => c.share >= MIN_CELL);
  return wide.length ? wide : cells;
}
