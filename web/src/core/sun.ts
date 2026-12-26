import { HOUR, localDate, MINUTE } from './time.ts';

export interface SunTimes {
  sunrise: number;
  sunset: number;
}

const rad = (deg: number) => (deg * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

/** Sonnenstand nach den NOAA-Formeln: Deklination in Grad und Zeitgleichung in Minuten */
function solar(ms: number) {
  const t = (ms / 86_400_000 + 2_440_587.5 - 2_451_545) / 36_525;
  const meanLong = (280.46646 + t * (36_000.76983 + t * 0.0003032)) % 360;
  const anomaly = 357.52911 + t * (35_999.05029 - 0.0001537 * t);
  const ecc = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);
  const center =
    Math.sin(rad(anomaly)) * (1.914602 - t * (0.004817 + 0.000014 * t)) +
    Math.sin(rad(2 * anomaly)) * (0.019993 - 0.000101 * t) +
    Math.sin(rad(3 * anomaly)) * 0.000289;
  const node = 125.04 - 1934.136 * t;
  const apparentLong = meanLong + center - 0.00569 - 0.00478 * Math.sin(rad(node));
  const obliquity = 23 + (26 + (21.448 - t * (46.815 + t * 0.00059)) / 60) / 60 + 0.00256 * Math.cos(rad(node));
  const declination = deg(Math.asin(Math.sin(rad(obliquity)) * Math.sin(rad(apparentLong))));
  const y = Math.tan(rad(obliquity / 2)) ** 2;
  const equation =
    4 *
    deg(
      y * Math.sin(2 * rad(meanLong)) -
        2 * ecc * Math.sin(rad(anomaly)) +
        4 * ecc * y * Math.sin(rad(anomaly)) * Math.cos(2 * rad(meanLong)) -
        0.5 * y * y * Math.sin(4 * rad(meanLong)) -
        1.25 * ecc * ecc * Math.sin(2 * rad(anomaly)),
    );
  return { declination, equation };
}

/** Auf- und Untergang am lokalen Kalendertag von `ms` (90,833° Zenit: Refraktion und Sonnenradius) */
export function sunTimes(ms: number, lat: number, lon: number): SunTimes {
  const { year, month, day } = localDate(ms);
  const utcMidnight = Date.UTC(year, month - 1, day);

  const event = (sign: 1 | -1) => {
    let at = utcMidnight + 12 * HOUR;
    // Zwei Durchgänge, damit der Sonnenstand zum Ereignis selbst passt
    for (let i = 0; i < 2; i++) {
      const { declination, equation } = solar(at);
      const cos =
        Math.cos(rad(90.833)) / (Math.cos(rad(lat)) * Math.cos(rad(declination))) -
        Math.tan(rad(lat)) * Math.tan(rad(declination));
      const hourAngle = deg(Math.acos(Math.max(-1, Math.min(1, cos))));
      at = utcMidnight + (720 - 4 * (lon + sign * hourAngle) - equation) * MINUTE;
    }
    return at;
  };
  return { sunrise: event(1), sunset: event(-1) };
}

/** Tageslicht-Schlüsselbilder der Landschaft: Aufgang 7:45, Untergang 16:00 */
const KEY_SUNRISE = 7.75;
const KEY_SUNSET = 16;

/**
 * Rechnet die echte Zeit in die Stunde der gezeichneten Himmelsbilder um. Rund um Auf- und
 * Untergang läuft die Zeit echt, dazwischen wird Tag oder Nacht gedehnt.
 */
export function skyHour(now: number, { sunrise, sunset }: SunTimes): number {
  const stretch = (from: number, to: number, keyFrom: number, keyTo: number) =>
    keyFrom + ((now - from) / (to - from)) * (keyTo - keyFrom);
  const afterRise = sunrise + 2.25 * HOUR; // Bild 10:00
  const beforeSet = sunset - 2 * HOUR; // Bild 14:00
  const beforeRise = sunrise - 1.5 * HOUR; // Bild 6:15
  const afterSet = sunset + 2.5 * HOUR; // Bild 18:30
  const DAY = 24 * HOUR;

  if (now < beforeRise) return stretch(afterSet - DAY, beforeRise, 18.5, 30.25) % 24;
  if (now < afterRise) return KEY_SUNRISE + (now - sunrise) / HOUR;
  if (now < beforeSet) return stretch(afterRise, beforeSet, 10, 14);
  if (now < afterSet) return KEY_SUNSET + (now - sunset) / HOUR;
  return stretch(afterSet, beforeRise + DAY, 18.5, 30.25) % 24;
}

