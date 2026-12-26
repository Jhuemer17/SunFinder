import { describe, expect, it } from 'vitest';
import type { Radius } from '../config';
import { at, places, summer, SUNNY, tomorrow, weather, type HourValues } from '../test/fixtures';
import { compare } from './comparison';
import { hourCells, isGoodAtHome, kindAt, kindFor, kindOfDay, outlook, thinOut, type Rated } from './rating';
import { arrivalAfter, situationAt } from './situation';
import { kindOfSymbol } from './symbols';
import { formatClock, HOUR, localHour, MINUTE } from './time';

const P = places();
const first = <T>(list: readonly T[]): T => {
  if (!list[0]) throw new Error('leer');
  return list[0];
};
const vienna = first(P.places);
const HOME = { place: vienna, coords: vienna };

const run = (now: number, values: HourValues[]) => compare(weather(now, values), P, HOME, situationAt(now, vienna));

describe('Modus und Zeitfenster', () => {
  it('wechselt eine Stunde vor Sonnenuntergang und um Mitternacht', () => {
    const { sunset } = situationAt(at('12:00'), vienna).sun;
    expect(situationAt(sunset - HOUR - 1, vienna).mode).toBe('tag');
    expect(situationAt(sunset - HOUR, vienna)).toMatchObject({ mode: 'abend', dark: true, to: at('00:00', '2026-12-27') });
    expect(situationAt(at('23:59'), vienna).mode).toBe('abend');
    expect(situationAt(at('00:00'), vienna)).toMatchObject({ mode: 'tag', dark: true });
  });

  it('beginnt vor Sonnenaufgang erst mit der Sonne und ist danach hell', () => {
    const early = situationAt(at('05:00'), vienna);
    expect(early.from).toBe(early.sun.sunrise);
    expect(situationAt(at('10:00'), vienna)).toMatchObject({ dark: false, from: at('10:00') });
  });

  it('ist am späten Abend zu spät dran', () => {
    expect(situationAt(at('22:59'), vienna).tooLate).toBe(false);
    expect(situationAt(at('23:01'), vienna).tooLate).toBe(true);
    expect(run(at('23:30'), [{ precipitation: 2 }, {}, SUNNY]).hits[100]).toEqual([]);
  });

  it('schätzt die Ankunft aus der Luftlinie', () => {
    expect(arrivalAfter(0, 60)).toBe(78 * MINUTE);
  });
});

describe('Ausblick', () => {
  it('zählt angebrochene Stunden anteilig', () => {
    const now = at('12:30');
    const s = situationAt(now, vienna);
    const o = outlook(weather(now, [{ sunshine: 1800, precipitation: 1 }]), 0, now, at('14:00'), s.sun);
    expect(o.sunHours).toBeCloseTo(0.75);
    expect(o.rain).toBeCloseTo(1.5);
  });

  it('kürzt in der Stunde des Sonnenuntergangs nicht doppelt', () => {
    const now = summer('19:59');
    const { sun } = situationAt(now, vienna);
    const lit = (sun.sunset - summer('20:00')) / 1000;
    const o = outlook(weather(now, [{ sunshine: lit }]), 0, summer('20:00'), sun.sunset, sun);
    expect(o.sunHours).toBeCloseTo(lit / 3600);
  });

  it('rechnet Böen in km/h um und liefert ohne Daten null statt NaN', () => {
    const now = at('12:00');
    const s = situationAt(now, vienna);
    const missing: HourValues = { temperature: null, cloudCover: null, sunshine: null, precipitation: null, gust: null, symbol: null };
    const w = weather(now, [{ gust: 10 }, missing]);
    expect(outlook(w, 0, now, s.to, s.sun).gust).toBeCloseTo(36);
    expect(outlook(w, 1, now, s.to, s.sun)).toEqual({ sunHours: null, cloud: null, rain: null, temperature: null, maxTemperature: null, gust: null });
    expect(kindAt(w, 1, now)).toBe('teils');
  });
});

describe('Bewertung am Tag', () => {
  it('zeigt Orte ab einer Stunde mehr Sonne, gerechnet ab Ankunft', () => {
    const { hits } = run(at('10:00'), [{}, SUNNY, { sunshine: 300 }]);
    expect(hits[100].map(h => h.place.name)).toEqual(['Gutenstein']);
    const hit = first(hits[100]);
    expect(hit.km).toBeGreaterThan(50);
    expect(hit.gain).toBeCloseTo((at('16:05') - (hit.arrival ?? 0)) / HOUR, 1);
    expect(hit).toMatchObject({ head: '+5 h', why: 'sonnig bis zuletzt' });
    expect(hits[50]).toEqual([]);
  });

  it('reiht windige Orte etwas tiefer', () => {
    const calm = first(run(at('10:00'), [{}, SUNNY]).hits[100]);
    const windy = first(run(at('10:00'), [{}, { ...SUNNY, gust: 20 }]).hits[100]);
    expect(windy.gain).toBe(calm.gain);
    expect(calm.rank - windy.rank).toBeCloseTo((72 - 35) * 0.02);
  });

  it('übergeht Orte ohne Daten und Orte, die man nicht mehr erreicht', () => {
    expect(run(at('10:00'), [{}, { sunshine: null }]).hits[100]).toEqual([]);
    expect(run(at('14:50'), [{}, SUNNY]).hits[100]).toEqual([]);
  });

  it('meldet fehlende Werte zu Hause', () => {
    expect(run(at('10:00'), [{ sunshine: null }, SUNNY])).toMatchObject({ usable: false, hits: { 100: [] } });
  });

  it('erkennt, ob es zu Hause wirklich schön ist', () => {
    expect(run(at('10:00'), [SUNNY]).goodAtHome).toBe(true);
    expect(run(at('14:00'), [SUNNY]).goodAtHome).toBe(true);
    expect(run(at('10:00'), [{ sunshine: 600 }]).goodAtHome).toBe(false);
  });
});

describe('Bewertung am Abend', () => {
  const evening = (home: HourValues, there: HourValues) => run(at('18:00'), [home, {}, there]).hits[25][0];

  it('stellt trocken über klar über mild', () => {
    expect(evening({ precipitation: 1 }, {})).toMatchObject({ head: 'trocken', why: 'bewölkt' });
    expect(evening({}, { cloudCover: 10 })).toMatchObject({ head: 'klarer', why: 'klarer Himmel' });
    expect(evening({}, { temperature: 12 })).toMatchObject({ head: 'milder', why: 'bewölkt, 7° milder' });
  });

  it('verlangt einen spürbaren Vorsprung und zieht Böen ab', () => {
    expect(evening({}, { temperature: 8 })).toBeUndefined();
    expect(evening({}, { cloudCover: 50, gust: 3 })).toBeDefined();
    expect(evening({}, { cloudCover: 50, gust: 15 })).toBeUndefined();
  });

  it('braucht alle drei Kriterien', () => {
    expect(evening({ precipitation: 1 }, { cloudCover: null })).toBeUndefined();
  });

  it('nennt den Abend zu Hause nur trocken und klar schön', () => {
    const s = situationAt(at('18:00'), vienna);
    const o = { sunHours: 0, cloud: 20, rain: 0, temperature: 3, maxTemperature: 3, gust: 5 };
    expect(isGoodAtHome(o, s)).toBe(true);
    expect(isGoodAtHome({ ...o, rain: 1 }, s)).toBe(false);
    expect(isGoodAtHome({ ...o, cloud: 80 }, s)).toBe(false);
  });
});

describe('Ausdünnen', () => {
  const hit = (id: number, km: number, rank: number) =>
    ({ place: { ...vienna, id: String(id), lat: 48 + km / 111.2, lon: 16 }, km, rank }) as Rated;

  it.each<Radius>([25, 50, 100])('lässt bei %i km Umkreis Nachbarn unter 4 km weg', radius => {
    expect(thinOut([hit(3, 4.5, 7), hit(2, 3.5, 8), hit(1, 0, 9)], radius).map(h => h.place.id)).toEqual(['1', '3']);
  });

  it('streut Treffer bei großem Umkreis weiter, solange es genug gibt', () => {
    const all = Array.from({ length: 200 }, (_, i) => hit(i, i * 2, 500 - i));
    const gaps = thinOut(all, 100).slice(1).map((h, i, list) => h.km - (list[i - 1]?.km ?? 0));
    expect(gaps.every(gap => gap >= 12)).toBe(true);
  });

  it('zeigt bei größerem Umkreis nie weniger Treffer', () => {
    const all = Array.from({ length: 24 }, (_, i) => hit(i, i * 1.5, 50 - i));
    expect(thinOut(all, 50).length).toBeGreaterThanOrEqual(thinOut(all, 25).length);
    expect(thinOut(all, 100).length).toBeGreaterThanOrEqual(thinOut(all, 50).length);
  });

  it('zeigt höchstens 15 Treffer, die besten zuerst', () => {
    const all = Array.from({ length: 40 }, (_, i) => hit(i, i * 20, i));
    const chosen = thinOut(all, 100);
    expect(chosen).toHaveLength(15);
    expect(chosen[0]?.rank).toBe(39);
  });
});

describe('Stundenband', () => {
  it('reicht von einem Feld bis zum langen Sommertag', () => {
    const cells = (now: number) => hourCells(weather(now, [SUNNY]), 0, situationAt(now, vienna));
    expect(cells(summer('01:00'))).toHaveLength(16);
    expect(cells(at('23:56'))).toHaveLength(1);
    expect(cells(at('18:00'))).toHaveLength(6);
    expect(cells(summer('12:00')).every(c => c.value === 1 && !c.missing)).toBe(true);
  });

  it('macht Stunden vor der Ankunft blass', () => {
    const now = at('10:00');
    const cells = hourCells(weather(now, [SUNNY]), 0, situationAt(now, vienna), at('11:40'));
    expect(cells.map(c => c.gone)).toEqual([true, true, false, false, false, false]);
  });
});

it('ordnet jedem Wettersymbol eine Landschaft zu', () => {
  for (let code = 1; code <= 32; code++) expect(kindOfSymbol(code), `Code ${code}`).not.toBeNull();
  expect([1, 3, 4, 5, 6, 9, 12, 15, 24, 27, 31].map(kindOfSymbol)).toEqual(['sonne', 'teils', 'wolkig', 'bedeckt', 'nebel', 'regen', 'schneeregen', 'schnee', 'schnee', 'gewitter', 'schneegewitter']);
  expect(kindOfSymbol(null)).toBeNull();
  expect(kindOfSymbol(99)).toBeNull();
});

describe('Morgen', () => {
  const runTomorrow = (now: number, values: HourValues[]) => compare(tomorrow(now, values), P, HOME, situationAt(now, vienna, 'morgen'));

  it('reicht von Sonnenaufgang bis Sonnenuntergang des nächsten Tages, zu jeder Tageszeit', () => {
    for (const time of ['00:05', '12:00', '23:50']) {
      const s = situationAt(at(time), vienna, 'morgen');
      expect(s).toMatchObject({ day: 'morgen', mode: 'tag', dark: false, tooLate: false });
      expect([formatClock(s.from), formatClock(s.to), localHour(s.skyAt)]).toEqual(['7:44', '16:06', 13]);
      expect(s.from).toBeGreaterThan(at('00:00', '2026-12-27'));
    }
  });

  it('stimmt im Sommer und vor beiden Zeitumstellungen', () => {
    const june = situationAt(summer('21:00'), vienna, 'morgen');
    expect((june.to - june.from) / HOUR).toBeGreaterThan(16);
    expect(hourCells(tomorrow(summer('21:00'), [SUNNY]), 0, june)).toHaveLength(16);
    // Vergleichswerte von timeanddate.com: 29.3. 6:39 bis 19:20, 25.10. 6:28 bis 16:47
    for (const [now, rise, set] of [[at('20:00', '2026-03-28'), 6.65, 19.33], [summer('20:00', '2026-10-24'), 6.47, 16.78]] as const) {
      const s = situationAt(now, vienna, 'morgen');
      expect(Math.abs(localHour(s.from) - rise)).toBeLessThan(0.05);
      expect(Math.abs(localHour(s.to) - set)).toBeLessThan(0.05);
      expect(localHour(s.skyAt)).toBe(13);
      expect(compare(tomorrow(now, [SUNNY]), P, HOME, s).homeOutlook.sunHours).toBeCloseTo((s.to - s.from) / HOUR);
    }
  });

  it('bewertet den ganzen Tag ohne Anfahrt, auch spät am Abend', () => {
    const { hits, situation } = runTomorrow(at('23:30'), [{}, SUNNY]);
    const hit = first(hits[100]);
    expect(hit).toMatchObject({ arrival: null, from: situation.from, why: 'sonnig bis zuletzt', head: '+8½ h' });
    expect(hit.gain).toBeCloseTo((situation.to - situation.from) / HOUR);
    expect(hourCells(tomorrow(at('23:30'), [SUNNY]), 0, situation).some(c => c.gone)).toBe(false);
  });

  it('lässt das Wetterbild zu den Sonnenstunden passen', () => {
    const now = at('18:00');
    const s = situationAt(now, vienna, 'morgen');
    const kind = (values: HourValues) => kindOfDay(tomorrow(now, [values]), 0, s);
    expect(kind({ symbol: 9 })).toBe('regen');
    expect(kind({ symbol: 15 })).toBe('schnee');
    expect(kind({ symbol: 6 })).toBe('nebel');
    expect(kind({ symbol: 5 })).toBe('bedeckt');
    expect(kind({ ...SUNNY, symbol: 17 })).toBe('sonne');
    expect(kind({ symbol: 5, sunshine: 1500 })).toBe('teils');
    expect(kind({ symbol: null })).toBe('bedeckt');
    expect(kind({ symbol: null, sunshine: null, cloudCover: null, precipitation: null })).toBe('teils');
    expect(kindFor(tomorrow(now, [{ symbol: 9 }]), 0, s, null)).toBe('regen');
  });
});
