import { RATING } from '../config';
import type { Coords } from './geo';
import { sunTimes, type SunTimes } from './sun';
import { HOUR, localHour, localMidnight } from './time';

/** Verglichen wird der Rest von heute oder der ganze morgige Tag */
export type Day = 'heute' | 'morgen';
export type Mode = 'tag' | 'abend';

/** Zeitliche Lage am eigenen Ort. Sie gilt für alle verglichenen Orte. */
export interface Situation {
  day: Day;
  now: number;
  mode: Mode;
  dark: boolean;
  sun: SunTimes;
  /** Zeitfenster zu Hause: ab jetzt (tagsüber frühestens Sonnenaufgang) bis Sonnenuntergang oder Mitternacht */
  from: number;
  to: number;
  /** Zeitpunkt, dessen Licht die Landschaft zeigt */
  skyAt: number;
  /** Abends kurz vor Mitternacht lohnt sich keine Fahrt mehr */
  tooLate: boolean;
}

/** Für morgen zählt die Sonne vom Aufgang bis zum Untergang, ohne Anfahrt und ohne Abend */
function tomorrowAt(now: number, home: Coords): Situation {
  const guess = localMidnight(now, 1) + 13 * HOUR;
  const skyAt = guess + (13 - localHour(guess)) * HOUR; // 13 Uhr, auch am Tag der Zeitumstellung
  const sun = sunTimes(skyAt, home.lat, home.lon);
  return { day: 'morgen', now, mode: 'tag', dark: false, sun, from: sun.sunrise, to: sun.sunset, skyAt, tooLate: false };
}

export function situationAt(now: number, home: Coords, day: Day = 'heute'): Situation {
  if (day === 'morgen') return tomorrowAt(now, home);
  const sun = sunTimes(now, home.lat, home.lon);
  const evening = now >= sun.sunset - RATING.eveningBeforeSunset * HOUR;
  const to = evening ? localMidnight(now, 1) : sun.sunset;
  return {
    day,
    now,
    mode: evening ? 'abend' : 'tag',
    dark: evening || now < sun.sunrise,
    sun,
    from: evening ? now : Math.max(now, sun.sunrise),
    to,
    skyAt: now,
    tooLate: evening && to - now < RATING.evening.tooLateHours * HOUR,
  };
}

export const arrivalAfter = (now: number, km: number) => now + ((km * RATING.detour) / RATING.speedKmh) * HOUR;
