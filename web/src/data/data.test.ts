import { describe, expect, it, vi } from 'vitest';
import { at, RAW_PLACES, rawTomorrow, rawWeather } from '../test/fixtures';
import { covers, fetchForecast, fetchPlaces, isTomorrow, NoDataError, parsePlaces, parseWeather, readCachedData } from './api';
import { locate } from './geolocation';
import { loadSettings, saveSettings } from './storage';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

describe('Einstellungen', () => {
  it('merkt sich nur Ort, Umkreis und Ansicht', () => {
    expect(loadSettings()).toEqual({ home: null, radius: 50, view: 'liste' });
    saveSettings({ home: 'gps', radius: 100, view: 'karte', lat: 48.1 } as never);
    expect(loadSettings()).toEqual({ home: 'gps', radius: 100, view: 'karte' });
    expect(JSON.stringify({ ...localStorage })).not.toContain('48.1');
  });

  it('übersteht kaputte Werte und gesperrten Speicher', () => {
    localStorage.setItem('sunfinder', '{"radius":7,"view":3,"home":5}');
    expect(loadSettings()).toEqual({ home: null, radius: 50, view: 'liste' });
    localStorage.setItem('sunfinder', 'kaputt');
    expect(loadSettings().radius).toBe(50);
    vi.stubGlobal('localStorage', { getItem() { throw new Error(); }, setItem() { throw new Error(); }, clear() {} });
    expect(loadSettings().radius).toBe(50);
    expect(() => saveSettings(loadSettings())).not.toThrow();
  });
});

describe('Standort', () => {
  const stub = (run: (ok: PositionCallback, fail: PositionErrorCallback) => void) =>
    vi.stubGlobal('navigator', { geolocation: { getCurrentPosition: run } });

  it('liefert Koordinaten', async () => {
    stub(ok => ok({ coords: { latitude: 48, longitude: 16 } } as GeolocationPosition));
    expect(await locate()).toEqual({ ok: true, coords: { lat: 48, lon: 16 } });
  });

  it.each([[1, 'denied'], [2, 'unavailable'], [3, 'timeout']])('übersetzt Fehler %i in %s', async (code, problem) => {
    stub((_, fail) => fail({ code } as GeolocationPositionError));
    expect(await locate()).toEqual({ ok: false, problem });
  });

  it('erkennt unsichere Verbindungen und Geräte ohne Standort', async () => {
    vi.stubGlobal('navigator', {});
    expect(await locate()).toEqual({ ok: false, problem: 'unavailable' });
    vi.stubGlobal('isSecureContext', false);
    expect(await locate()).toEqual({ ok: false, problem: 'insecure' });
  });
});

describe('API', () => {
  const now = at('10:20');

  it('rechnet das Stundenende in den Beginn um', () => {
    const w = parseWeather(rawWeather(now, []));
    expect(w.starts[0]).toBe(at('10:00'));
    expect(covers(w, now)).toBe(true);
    expect(covers(w, at('09:59'))).toBe(false);
    expect(covers(w, at('00:00', '2026-12-27'))).toBe(false);
  });

  it('erkennt am Datum, ob eine Prognose für morgen ist', () => {
    const w = parseWeather(rawTomorrow(now, []));
    expect(w.starts).toHaveLength(24);
    expect(isTomorrow(w, now)).toBe(true);
    expect(isTomorrow(w, at('23:59'))).toBe(true);
    expect(isTomorrow(w, at('00:00', '2026-12-27'))).toBe(false);
    expect(covers(w, at('00:00', '2026-12-27'))).toBe(true);
    expect(isTomorrow(parseWeather(rawWeather(now, [])), now)).toBe(false);
  });

  it('merkt sich morgen getrennt und verwirft, was nicht zur Ortsliste passt', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) =>
      json(url === '/api/places' ? { version: 'v1', places: RAW_PLACES } : url.endsWith('/tomorrow') ? rawTomorrow(now, []) : rawWeather(now, []))));
    const { places } = await fetchForecast(null, 'morgen');
    await vi.waitFor(async () => expect((await readCachedData()).morgen?.starts[0]).toBe(at('00:00', '2026-12-27')));
    expect((await readCachedData()).heute).toBeNull();
    vi.stubGlobal('fetch', vi.fn(async () => json(rawWeather(now, [], { placesVersion: 'v0' }))));
    await expect(fetchForecast(places)).rejects.toThrow();
    expect((await readCachedData()).heute).toBeNull();
  });

  it('leitet eine fehlende Landschaft ab', () => {
    const bare = [{ population: 500 }, { population: 5000 }, { population: 30000 }, { state: 'Wien' }].map((p, i) => ({ id: String(i), name: 'x', lat: 48, lon: 16, ...p }));
    expect(parsePlaces({ version: 'v', places: bare }).places.map(p => p.landscape)).toEqual(['natur', 'haeuser', 'stadt', 'stadt']);
  });

  it('lädt die Ortsliste am Cache vorbei neu, wenn die Version nicht passt', async () => {
    const versions = ['v0', 'v1'];
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) =>
      url === '/api/weather' ? json(rawWeather(now, [])) : json({ version: init?.cache === 'reload' ? versions[1] : versions[0], places: RAW_PLACES }));
    vi.stubGlobal('fetch', fetchMock);
    const { places } = await fetchForecast(await fetchPlaces());
    expect(places.version).toBe('v1');
    expect(fetchMock.mock.lastCall).toMatchObject(['/api/places', { cache: 'reload' }]);
    // Zweite Runde: passt schon, die Ortsliste bleibt
    fetchMock.mockClear();
    await fetchForecast(places);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    versions[1] = 'v2';
    await expect(fetchForecast(null)).rejects.toThrow('passen nicht');
  });

  it('meldet 503 als fehlende Daten und behält den Cache', async () => {
    expect(await readCachedData()).toEqual({ places: null, heute: null, morgen: null });
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (url === '/api/weather' ? json(rawWeather(now, [])) : json({ version: 'v1', places: RAW_PLACES }))));
    await fetchForecast(null);
    vi.stubGlobal('fetch', vi.fn(async () => json({}, 503)));
    await expect(fetchForecast(null)).rejects.toBeInstanceOf(NoDataError);
    await vi.waitFor(async () => expect((await readCachedData()).heute?.starts[0]).toBe(at('10:00')));
  });
});
