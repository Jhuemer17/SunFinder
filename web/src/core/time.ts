/** Alle Zeitpunkte sind Millisekunden seit 1970 (UTC). Angezeigt und gerechnet wird immer in Wiener Zeit. */
export const HOUR = 3_600_000;
export const MINUTE = 60_000;

export interface LocalDate {
  year: number;
  month: number;
  day: number;
}

const FORMAT = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Vienna',
  hourCycle: 'h23',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
  second: 'numeric',
});

function parts(ms: number) {
  const p: Record<string, number> = {};
  for (const { type, value } of FORMAT.formatToParts(ms)) if (type !== 'literal') p[type] = Number(value);
  return p as Record<'year' | 'month' | 'day' | 'hour' | 'minute' | 'second', number>;
}

/** Abstand der Wiener Zeit zu UTC in Millisekunden */
export function viennaOffset(ms: number): number {
  const p = parts(ms);
  const local = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return local - Math.floor(ms / 1000) * 1000;
}

export function localDate(ms: number): LocalDate {
  const { year, month, day } = parts(ms);
  return { year, month, day };
}

/** Uhrzeit als Kommazahl, 15:30 ist 15.5 */
export function localHour(ms: number): number {
  const p = parts(ms);
  return p.hour + p.minute / 60 + p.second / 3600;
}

/** Zeitpunkt der lokalen Mitternacht, die `plusDays` Tage nach dem Tagesbeginn liegt */
export function localMidnight(ms: number, plusDays = 0): number {
  const { year, month, day } = localDate(ms);
  const asUtc = Date.UTC(year, month - 1, day + plusDays);
  // Umgestellt wird um 1 Uhr UTC, Mitternacht liegt also immer eindeutig davor oder danach.
  return asUtc - viennaOffset(asUtc - 2 * HOUR);
}

const pad = (n: number) => String(n).padStart(2, '0');

/** "15:05" */
export function formatClock(ms: number): string {
  const p = parts(ms);
  return `${p.hour}:${pad(p.minute)}`;
}

/** Auf 5 Minuten gerundet, für grobe Angaben wie die Ankunft */
export const formatRough = (ms: number) => formatClock(Math.round(ms / (5 * MINUTE)) * 5 * MINUTE);

export const isSameLocalDay = (a: number, b: number) => localMidnight(a) === localMidnight(b);

/** "16:00 Uhr", an anderen Tagen mit "gestern" oder Datum davor */
export function formatStamp(ms: number, now: number): string {
  const time = `${formatClock(ms)} Uhr`;
  if (isSameLocalDay(ms, now)) return time;
  if (localMidnight(ms) === localMidnight(now, -1)) return `gestern, ${time}`;
  const { day, month } = localDate(ms);
  return `${day}.${month}., ${time}`;
}
