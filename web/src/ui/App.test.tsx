import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RADII } from '../config';
import { readCachedData } from '../data/api';
import { at, RAW_PLACES, rawTomorrow, rawWeather, SUNNY, type HourValues } from '../test/fixtures';
import { App } from './App';
import { ErrorBoundary } from './ErrorBoundary';

let respond: (url: string) => Response | Promise<Response>;
const requests: string[] = [];
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

const serve = (values: HourValues[], extra = {}, next: HourValues[] = []) => {
  respond = url => {
    if (url === '/api/places') return json({ version: 'v1', places: RAW_PLACES });
    if (url === '/api/weather') return json(rawWeather(Date.now(), values, extra));
    return url === '/api/weather/tomorrow' ? json(rawTomorrow(Date.now(), next, extra)) : json({}, 404);
  };
};
const clockAt = (time: string) => vi.useFakeTimers({ toFake: ['Date'], now: at(time) });
const position = (run: Geolocation['getCurrentPosition'], permission = 'granted') => {
  const own = { geolocation: { getCurrentPosition: run }, permissions: { query: async () => ({ state: permission }) }, onLine: true, userAgent: 'Test', maxTouchPoints: 0 };
  vi.stubGlobal('navigator', Object.create(window.navigator, Object.fromEntries(Object.entries(own).map(([k, value]) => [k, { value, configurable: true }]))));
};
const grant = (latitude: number, longitude: number) => position(ok => ok({ coords: { latitude, longitude } } as GeolocationPosition));
const start = async () => {
  const cached = await readCachedData();
  await act(async () => {
    render(<App cached={cached} />);
  });
};
const save = (settings: object) => localStorage.setItem('sunfinder', JSON.stringify(settings));
const slider = () => screen.getByRole<HTMLInputElement>('slider', { name: 'Umkreis' });
const radius = () => slider().getAttribute('aria-valuetext');
const setRadius = (km: number) => fireEvent.change(slider(), { target: { value: String(RADII.indexOf(km)) } });
const heading = (name: string | RegExp) => screen.findByRole('heading', { level: 2, name });

beforeEach(() => {
  requests.length = 0;
  vi.stubGlobal('fetch', async (url: string) => {
    requests.push(url);
    return respond(url);
  });
  clockAt('10:00');
  serve([{}, SUNNY, SUNNY]);
  grant(48.2, 16.4);
});

describe('Hauptweg', () => {
  it('Start, Standort, Liste, Detail und zurück', async () => {
    const user = userEvent.setup();
    await start();
    await heading('Wo scheint heute die Sonne?');
    await user.click(screen.getByRole('button', { name: 'Meinen Standort verwenden' }));
    await heading('1 Ort mit mehr Sonne');
    screen.getByRole('button', { name: 'Ort ändern, gewählt: Wien, Innere Stadt' });
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Heute kaum Sonne bei dir');

    await user.click(screen.getByRole('button', { name: /Mödling/ }));
    await heading(/6\sh mehr Sonne als bei dir/);
    expect(location.pathname).toBe('/ort/2');
    expect(document.title).toBe('Mödling – SunFinder');
    const link = screen.getByRole('link', { name: 'Route öffnen' });
    expect(link.getAttribute('href')).toBe('https://www.google.com/maps/dir/?api=1&destination=48.085%2C16.283');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');

    await user.click(screen.getByRole('button', { name: 'Zurück' }));
    const title = await heading('1 Ort mit mehr Sonne');
    expect(location.pathname).toBe('/');
    expect(document.activeElement).toBe(title);
  });

  it('verrät den Standort nirgends', async () => {
    grant(48.201234, 16.401234);
    const user = userEvent.setup();
    await start();
    await user.click(await screen.findByRole('button', { name: 'Meinen Standort verwenden' }));
    await heading(/mehr Sonne/);
    const traces = [...requests, location.href, JSON.stringify(history.state), JSON.stringify({ ...localStorage })].join(' ');
    expect(traces).not.toMatch(/48\.2|16\.4/);
    expect(JSON.parse(localStorage.getItem('sunfinder') ?? '')).toEqual({ home: 'gps', view: 'liste' });
  });

  it('ortet wiederkehrende Nutzer ohne Nachfrage', async () => {
    save({ home: 'gps' });
    await start();
    await heading('1 Ort mit mehr Sonne');
    setRadius(100);
    await heading('2 Orte mit mehr Sonne');
  });

  it('reiht die Liste nach Entfernung, auch wenn weiter weg mehr Sonne ist', async () => {
    serve([{}, SUNNY, { sunshine: 1800 }]);
    save({ home: '901' });
    await start();
    await heading('1 Ort mit mehr Sonne');
    setRadius(100);
    await heading('2 Orte mit mehr Sonne');
    expect([...document.querySelectorAll('.hit .name')].map(e => e.textContent)).toEqual(['Mödling', 'Gutenstein']);
    expect([...document.querySelectorAll('.gain')].map(e => parseFloat((e.textContent ?? '').slice(1)))).toEqual([3, 5]);
  });

  it('wechselt zwischen Liste und Karte und merkt sich die Ansicht', async () => {
    const user = userEvent.setup();
    save({ home: '901' });
    await start();
    await heading('1 Ort mit mehr Sonne');
    setRadius(100);
    await heading('2 Orte mit mehr Sonne');
    await user.click(screen.getByRole('button', { name: 'Karte' }));
    const map = screen.getByRole('group', { name: /^Karte mit 2 besseren Orten/ });
    await screen.findByText('Umrisse gerade nicht verfügbar');
    await user.click(within(map).getByRole('button', { name: /Gutenstein/ }));
    expect(within(map).getByRole('button', { name: /Gutenstein/ }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: /Gutenstein.*km/ })).toBeTruthy();
    fireEvent.keyDown(map, { key: '+' });
    setRadius(25);
    await heading('1 Ort mit mehr Sonne');
    expect(JSON.parse(localStorage.getItem('sunfinder') ?? '')).toEqual({ home: '901', view: 'karte' });
  });
});

describe('Ortsauswahl', () => {
  it('führt nach einer Ablehnung zur Suche und von dort zur Liste', async () => {
    position((_, fail) => fail?.({ code: 1 } as GeolocationPositionError));
    const user = userEvent.setup();
    await start();
    await user.click(await screen.findByRole('button', { name: 'Meinen Standort verwenden' }));
    await screen.findByText(/Standort ist für SunFinder gesperrt/);
    expect(screen.queryByRole('button', { name: 'Meinen Standort verwenden' })).toBeNull();
    await user.type(screen.getByRole('searchbox'), 'innere');
    await user.click(screen.getByRole('button', { name: /Innere Stadt/ }));
    await heading(/mehr Sonne/);
    expect(location.pathname).toBe('/');
  });

  it('bleibt auch dann bedienbar, wenn die Ablehnung aus der Suche heraus kommt', async () => {
    position((_, fail) => fail?.({ code: 3 } as GeolocationPositionError));
    const user = userEvent.setup();
    await start();
    await user.click(await screen.findByRole('button', { name: 'Ort selbst wählen' }));
    await user.click(await screen.findByRole('button', { name: 'Meinen Standort verwenden' }));
    await screen.findByText(/zu lange gedauert/);
    expect(location.pathname).toBe('/suche');
  });

  it('sagt außerhalb Österreichs freundlich Bescheid', async () => {
    grant(52.5, 13.4);
    const user = userEvent.setup();
    await start();
    await user.click(await screen.findByRole('button', { name: 'Meinen Standort verwenden' }));
    await screen.findByText(/kennt bisher nur Österreich/);
  });
});

describe('Zustände', () => {
  beforeEach(() => save({ home: '901' }));

  it('stellt den Umkreis so weit, dass es Treffer gibt, und bietet das nach dem Verkleinern wieder an', async () => {
    serve([{}, SUNNY]);
    const user = userEvent.setup();
    await start();
    await heading('1 Ort mit mehr Sonne');
    expect(radius()).toBe('55 km');
    setRadius(25);
    await heading('In der Nähe ist es auch nicht besser');
    await user.click(screen.getByRole('button', { name: 'Bis 55 km suchen (1 Ort)' }));
    await heading('1 Ort mit mehr Sonne');
  });

  it('eine neue Suche stellt den Umkreis wieder selbst ein', async () => {
    const user = userEvent.setup();
    await start();
    await heading('1 Ort mit mehr Sonne');
    setRadius(20);
    await user.click(screen.getByRole('button', { name: /^Ort ändern/ }));
    await user.type(screen.getByRole('searchbox'), 'gutenstein');
    await user.click(screen.getByRole('button', { name: /Gutenstein/ }));
    // Dort ist es selbst am sonnigsten: Die Automatik sucht bis ans Ende
    await waitFor(() => expect(radius()).toBe('600 km'));
  });

  it('zu Hause am schönsten', async () => {
    serve([SUNNY]);
    await start();
    await heading('Bei dir ist es gerade am schönsten');
  });

  it('später Abend ohne Umkreisvorschlag', async () => {
    clockAt('23:20');
    serve([{ precipitation: 3 }, {}, SUNNY]);
    await start();
    await heading('Heute lohnt sich keine Fahrt mehr');
    expect(screen.queryByRole('button', { name: /km suchen/ })).toBeNull();
  });

  it('Abendmodus ist dunkel und nennt den Vorteil', async () => {
    clockAt('18:00');
    serve([{ precipitation: 3 }]);
    await start();
    await heading('1 Ort für einen schöneren Abend');
    expect(document.querySelector('.app')?.classList.contains('dark')).toBe(true);
    screen.getByText('trocken');
  });

  it('veraltete Prognose', async () => {
    serve([{}, {}, SUNNY], { stale: true });
    await start();
    await screen.findByText(/älter als sonst/);
  });

  it('keine Daten, dann neuer Versuch', async () => {
    const working = respond;
    respond = url => (url === '/api/weather' ? json({}, 503) : working(url));
    const user = userEvent.setup();
    await start();
    await heading('Gerade fehlen die Wetterdaten');
    respond = working;
    await user.click(screen.getByRole('button', { name: 'Noch einmal versuchen' }));
    await heading('1 Ort mit mehr Sonne');
  });

  it('offline mit gespeicherten und mit abgelaufenen Werten', async () => {
    await start();
    await heading('1 Ort mit mehr Sonne');
    const cached = await waitFor(async () => {
      const data = await readCachedData();
      expect(data.heute).not.toBeNull();
      return data;
    });
    document.body.replaceChildren();
    respond = () => Promise.reject(new TypeError('offline'));
    Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });
    const view = render(<App cached={cached} />);
    await screen.findByText('Du bist offline. Du siehst die Prognose von 7:00 Uhr.');
    view.unmount();
    vi.setSystemTime(at('09:00', '2026-12-28'));
    render(<App cached={cached} />);
    await heading('Die Prognose ist abgelaufen');
  });

  it('falsch gestellte Geräteuhr', async () => {
    respond = url => (url === '/api/places' ? json({ version: 'v1', places: RAW_PLACES }) : json(rawWeather(at('10:00', '2026-12-24'), [])));
    await start();
    await heading('Die Uhrzeit passt nicht');
  });

  it('eigener Ort ohne Werte', async () => {
    serve([{ sunshine: null }, SUNNY, SUNNY]);
    await start();
    await screen.findByText(/Für deinen Ort gibt es im Moment keine Werte/);
  });
});

describe('Morgen', () => {
  beforeEach(() => {
    save({ home: '901' });
    serve([{}, {}, SUNNY], {}, [{ sunshine: 1800, temperature: 7 }, { ...SUNNY, temperature: 11 }]);
  });
  const pick = (name: string) => screen.getByRole('button', { name });
  const h1 = () => screen.getByRole('heading', { level: 1 }).textContent;
  const goOffline = () => {
    respond = () => Promise.reject(new TypeError('offline'));
    Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });
  };
  const cachedBoth = () => waitFor(async () => {
    const data = await readCachedData();
    expect(data.heute && data.morgen).not.toBeNull();
    return data;
  });

  it('Heute, Morgen, Detail, zurück und wieder Heute', async () => {
    clockAt('18:00');
    const user = userEvent.setup();
    await start();
    await heading('1 Ort für einen schöneren Abend');
    expect(pick('Heute').getAttribute('aria-pressed')).toBe('true');
    await user.click(pick('Morgen'));
    await heading('1 Ort mit mehr Sonne');
    await waitFor(() => expect(h1()).toMatch(/^Morgen 4½\sh Sonne bei dir$/));
    expect(document.querySelector('.app')?.classList.contains('dark')).toBe(false);
    expect(document.querySelector('.temp')?.textContent).toBe('7°');
    expect(document.querySelector('.mini')?.textContent).toBe('7:4416:06');
    expect(screen.queryByText(/noch unterwegs/)).toBeNull();
    expect(localStorage.getItem('sunfinder')).not.toContain('morgen');

    await user.click(screen.getByRole('button', { name: /Gutenstein/ }));
    await heading(/4\sh mehr Sonne als bei dir/);
    screen.getByText(/^\d+ km, Niederösterreich$/);
    screen.getByText(/^Werte für morgen/);
    expect(screen.queryByText(/Ankunft/)).toBeNull();
    await waitFor(() => expect(h1()).toMatch(/^Morgen 8½\sh Sonne$/));

    await user.click(pick('Zurück'));
    await heading('1 Ort mit mehr Sonne');
    expect(pick('Morgen').getAttribute('aria-pressed')).toBe('true');
    await user.click(pick('Karte'));
    screen.getByRole('button', { name: 'Gutenstein, +4 h' });
    await user.click(pick('Heute'));
    await heading('1 Ort für einen schöneren Abend');
  });

  it('springt um Mitternacht auf Heute zurück', async () => {
    clockAt('23:50');
    const user = userEvent.setup();
    await start();
    await heading('Heute lohnt sich keine Fahrt mehr');
    await user.click(pick('Morgen ansehen'));
    expect(document.activeElement).toBe(await heading('1 Ort mit mehr Sonne'));
    goOffline();
    vi.setSystemTime(at('00:01', '2026-12-27'));
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    await waitFor(() => expect(pick('Heute').getAttribute('aria-pressed')).toBe('true'));
    // Ohne Netz dient das gestrige Morgen als heutiger Tag
    await waitFor(() => expect(h1()).toMatch(/^Heute 4½\sh Sonne bei dir$/));
    await screen.findByText(/^Du bist offline/);
    await user.click(pick('Morgen'));
    await heading('Keine Verbindung');
    await user.click(pick('Heute'));
    await heading('1 Ort mit mehr Sonne');
  });

  it('startet nach Mitternacht offline mit dem gespeicherten Morgen', async () => {
    clockAt('20:00');
    await start();
    await cachedBoth();
    document.body.replaceChildren();
    goOffline();
    vi.setSystemTime(at('08:30', '2026-12-27'));
    await start();
    await heading('1 Ort mit mehr Sonne');
    await screen.findByText(/^Du bist offline/);
  });

  it('fehlt morgen, bleibt heute unberührt', async () => {
    const working = respond;
    respond = url => (url === '/api/weather/tomorrow' ? json({}, 503) : working(url));
    const user = userEvent.setup();
    await start();
    await heading('1 Ort mit mehr Sonne');
    await user.click(pick('Morgen'));
    await heading('Für morgen fehlt noch die Prognose');
    await user.click(pick('Heute'));
    await heading('1 Ort mit mehr Sonne');
    expect(screen.queryByText(/nicht erreichbar/)).toBeNull();
    await user.click(pick('Morgen'));
    respond = working;
    await user.click(await screen.findByRole('button', { name: 'Noch einmal versuchen' }));
    await waitFor(() => expect(h1()).toMatch(/^Morgen 4/));
  });

  it('zeigt das Laden nur im Ergebnisbereich', async () => {
    const working = respond;
    let release: () => void = () => undefined;
    const gate = new Promise<void>(done => (release = done));
    respond = async url => {
      if (url === '/api/weather/tomorrow') await gate;
      return working(url);
    };
    const user = userEvent.setup();
    await start();
    await heading('1 Ort mit mehr Sonne');
    await user.click(pick('Morgen'));
    await heading('Morgen wird geladen');
    screen.getByText('Wetter wird geladen');
    expect(radius()).toBe('50 km');
    release();
    await heading('1 Ort mit mehr Sonne');
  });

  it('nichts Besseres und am schönsten, ohne zu spät zu sein', async () => {
    clockAt('23:30');
    serve([{}], {}, [SUNNY]);
    const user = userEvent.setup();
    await start();
    await user.click(await screen.findByRole('button', { name: 'Morgen ansehen' }));
    await heading('Bei dir ist es morgen am schönsten');
  });
});

describe('Direkte Links', () => {
  it('Detailseite ohne eigenen Ort, Zurück führt zum Start', async () => {
    history.replaceState(null, '', '/ort/1');
    const user = userEvent.setup();
    await start();
    await heading(/^Heute noch 6\sh Sonne$/);
    screen.getByRole('button', { name: 'Mit meinem Standort vergleichen' });
    await user.click(screen.getByRole('button', { name: 'Zurück' }));
    await heading('Wo scheint heute die Sonne?');
  });

  it('unbekannter Ort und eigener Ort führen zur Übersicht', async () => {
    save({ home: '901' });
    history.replaceState(null, '', '/ort/901');
    await start();
    await heading(/mehr Sonne/);
    expect(location.pathname).toBe('/');
  });

  it.each([['/impressum', 'Impressum', /Medieninhaber/], ['/datenschutz', 'Datenschutz', /Dein Standort$/]])('%s zeigt den Text aus docs', async (path, name, section) => {
    history.replaceState(null, '', path);
    await start();
    await heading(name);
    screen.getByRole('heading', { level: 3, name: section });
    expect(screen.getByRole('link', { name: 'johanneshuemer.public@gmail.com' }).getAttribute('href')).toBe('mailto:johanneshuemer.public@gmail.com');
  });
});

it('fängt Abstürze ab', () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const Broken = () => {
    throw new Error('kaputt');
  };
  render(<ErrorBoundary><Broken /></ErrorBoundary>);
  screen.getByRole('button', { name: 'Neu laden' });
});
