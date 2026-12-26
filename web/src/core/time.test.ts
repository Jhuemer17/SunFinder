import { describe, expect, it } from 'vitest';
import { at, summer } from '../test/fixtures';
import { skyHour, sunTimes } from './sun';
import { formatClock, formatStamp, HOUR, localHour, localMidnight, MINUTE, viennaOffset } from './time';

const VIENNA = { lat: 48.2082, lon: 16.3738 };

describe('Wiener Zeit', () => {
  it('kennt Sommer- und Winterzeit, egal wo das Gerät steht', () => {
    expect(viennaOffset(Date.UTC(2026, 0, 10))).toBe(HOUR);
    expect(viennaOffset(Date.UTC(2026, 6, 10))).toBe(2 * HOUR);
    expect(formatClock(Date.UTC(2026, 6, 10, 12, 5))).toBe('14:05');
  });

  it('rechnet Tage mit 23 und 25 Stunden an der Zeitumstellung', () => {
    const spring = Date.UTC(2026, 2, 29, 12);
    expect(new Date(localMidnight(spring)).toISOString()).toBe('2026-03-28T23:00:00.000Z');
    expect(localMidnight(spring, 1) - localMidnight(spring)).toBe(23 * HOUR);
    const autumn = Date.UTC(2026, 9, 25, 12);
    expect(new Date(localMidnight(autumn)).toISOString()).toBe('2026-10-24T22:00:00.000Z');
    expect(localMidnight(autumn, 1) - localMidnight(autumn)).toBe(25 * HOUR);
  });

  it('findet Mitternacht auch direkt davor und danach', () => {
    const midnight = at('00:00');
    expect(localMidnight(midnight)).toBe(midnight);
    expect(localMidnight(midnight - 1)).toBe(midnight - 24 * HOUR);
    expect(localMidnight(at('23:59'), 1)).toBe(at('00:00', '2026-12-27'));
    expect(localHour(midnight)).toBe(0);
  });

  it('nennt den Datenstand', () => {
    expect(formatStamp(at('16:00'), at('19:00'))).toBe('16:00 Uhr');
    expect(formatStamp(at('22:00', '2026-12-25'), at('9:00'.padStart(5, '0')))).toBe('gestern, 22:00 Uhr');
    expect(formatStamp(at('22:00', '2026-12-20'), at('09:00'))).toBe('20.12., 22:00 Uhr');
  });
});

describe('Sonnenzeiten', () => {
  // Vergleichswerte von timeanddate.com, abgerufen am 26.12.2026
  it.each([
    ['2026-12-01', '+01:00', '07:23', '16:02'],
    ['2026-12-21', '+01:00', '07:42', '16:02'],
    ['2026-12-26', '+01:00', '07:44', '16:05'],
    ['2026-06-01', '+02:00', '04:58', '20:46'],
    ['2026-06-21', '+02:00', '04:53', '20:58'],
    ['2026-03-28', '+01:00', '05:41', '18:18'],
    ['2026-03-29', '+02:00', '06:39', '19:20'],
    ['2026-10-24', '+02:00', '07:27', '17:49'],
    ['2026-10-25', '+01:00', '06:28', '16:47'],
  ])('%s in Wien auf 2 Minuten genau', (date, zone, rise, set) => {
    for (const time of ['00:10', '12:00', '23:50']) {
      const { sunrise, sunset } = sunTimes(Date.parse(`${date}T${time}:00${date === '2026-03-29' && time === '00:10' ? '+01:00' : date === '2026-10-25' && time === '00:10' ? '+02:00' : zone}`), VIENNA.lat, VIENNA.lon);
      expect(Math.abs(sunrise - Date.parse(`${date}T${rise}:00${zone}`))).toBeLessThanOrEqual(2 * MINUTE);
      expect(Math.abs(sunset - Date.parse(`${date}T${set}:00${zone}`))).toBeLessThanOrEqual(2 * MINUTE);
    }
  });
});

describe('Himmelszeit', () => {
  const sun = sunTimes(summer('12:00'), VIENNA.lat, VIENNA.lon);
  it('legt Auf- und Untergang auf die Schlüsselbilder', () => {
    expect(skyHour(sun.sunrise, sun)).toBeCloseTo(7.75);
    expect(skyHour(sun.sunset, sun)).toBeCloseTo(16);
    expect(skyHour(sun.sunset - HOUR, sun)).toBeCloseTo(15);
  });

  it('läuft durch den ganzen Tag ohne Sprung vorwärts', () => {
    for (const day of [summer('00:00'), at('00:00')]) {
      const times = sunTimes(day + 12 * HOUR, VIENNA.lat, VIENNA.lon);
      let before = skyHour(day, times);
      for (let t = day; t < day + 24 * HOUR; t += 5 * MINUTE) {
        const hour = skyHour(t, times);
        const step = (hour - before + 24) % 24;
        expect(step).toBeLessThan(0.3);
        before = hour;
      }
    }
  });
});
