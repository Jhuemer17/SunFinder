import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { goBack, goHome, navigate, useRoute } from '../app/router';
import { useForecast, weatherFor } from '../app/useForecast';
import { useHome } from '../app/useHome';
import { useNow } from '../app/useNow';
import { USUAL_RADIUS } from '../config';
import { compare, suggestRadius } from '../core/comparison';
import { hourCells, kindFor, outlook, rate, temperatureAt } from '../core/rating';
import { situationAt, type Day } from '../core/situation';
import { skyHour, sunTimes } from '../core/sun';
import { localMidnight } from '../core/time';
import type { CachedData } from '../data/api';
import { loadSettings, saveSettings, type Settings } from '../data/storage';
import { WEATHER } from '../landscape/environment';
import type { SheetKind } from '../stage/sheet';
import { Stage } from '../stage/stage';
import { DataProblem, problemTitle, type DataProblemKind } from './DataProblem';
import { DetailPage } from './DetailPage';
import { Hero, PlacePill, useLast, type HeroContent } from './Hero';
import { Icon, Logo } from './icons';
import { InfoPage, LegalPage } from './InfoPages';
import { ListPage } from './ListPage';
import { Page } from './Page';
import { DEFAULT_COORDS, defaultScene, sceneFor } from './sceneFor';
import { SearchPage } from './SearchPage';
import { StartPage, WaitPage } from './StartPages';
import { homeHeadline, stamp, targetHeadline } from './texts';

type View = 'start' | 'laden' | 'liste' | 'ort' | 'suche' | 'info' | 'impressum' | 'datenschutz';

const DEPTH: Record<View, number> = { start: 0, laden: 1, liste: 2, ort: 3, suche: 4, info: 4, impressum: 5, datenschutz: 5 };
const TITLES: Partial<Record<View, string>> = { suche: 'Ort wählen', info: 'Info', impressum: 'Impressum', datenschutz: 'Datenschutz' };
const KIND: Record<View, SheetKind> = {
  start: 'fit', laden: 'fit', liste: 'main', ort: 'main', suche: 'big', info: 'big', impressum: 'big', datenschutz: 'big',
};

const toSearch = () => navigate('/suche');

export function App({ cached }: { cached: CachedData }) {
  const route = useRoute();
  const now = useNow();
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const change = useCallback((next: Partial<Settings>) => setSettings(s => ({ ...s, ...next })), []);
  useEffect(() => saveSettings(settings), [settings]);

  const forecast = useForecast(cached);
  const { places, load } = forecast;
  const scroll = useRef(0);
  const [selected, setSelected] = useState<string | null>(null);
  /** Von Hand gewählter Umkreis; `null`: Die Automatik bestimmt ihn. Jede neue Suche beginnt wieder damit. */
  const [pickedRadius, setPickedRadius] = useState<number | null>(null);
  const onChoice = useCallback((home: string) => {
    scroll.current = 0;
    setSelected(null);
    setPickedRadius(null);
    change({ home });
  }, [change]);
  const { home, locating, problem, request, cancel, choose } = useHome({ choice: settings.home, places, onChoice, onProblem: toSearch });

  const locateNow = async () => {
    // Erst zurück, dann orten: Ein sofortiges Nein führt sonst auf die Seite, die gerade verschwindet
    if (route.name === 'suche') await goHome();
    await request();
  };
  const chooseManually = () => {
    cancel();
    toSearch();
  };

  // ---------- Wetter und Vergleich ----------
  // Gemerkt wird das Datum: Um Mitternacht wird aus "morgen" von selbst wieder "heute"
  const tomorrow = localMidnight(now, 1);
  const [pickedDate, setPickedDate] = useState<number | null>(null);
  const day: Day = home && pickedDate === tomorrow ? 'morgen' : 'heute';
  const pickDay = (next: Day) => setPickedDate(next === 'morgen' ? tomorrow : null);

  const { weather, status, refreshing, clockOff } = forecast[day];
  const usable = weatherFor(day, forecast, now);
  const outdated = weather !== null && weather !== usable;
  const missing = day === 'morgen' && !usable;
  // Hängt absichtlich nicht am Wetter selbst: Passt auch die neue Antwort nicht, reicht ein Versuch je Minute
  useEffect(() => {
    if (outdated || missing) void load(day);
  }, [outdated, missing, day, now, load]);

  const homeCoords = home?.coords ?? DEFAULT_COORDS;
  const situation = useMemo(() => situationAt(now, homeCoords, day), [now, homeCoords, day]);
  const comparison = useMemo(() => (usable && places && home ? compare(usable, places, home, situation) : null), [usable, places, home, situation]);
  // Lädt der andere Tag noch, bleibt der Regler stehen
  const suggested = useLast(useMemo(() => comparison && suggestRadius(comparison), [comparison]));
  const radius = pickedRadius ?? suggested ?? USUAL_RADIUS;

  const target = route.name === 'ort' ? (places?.places[places.indexOf.get(route.id) ?? -1] ?? null) : null;
  const invalidTarget = route.name === 'ort' && places !== null && (!target || target.id === home?.place.id);
  useEffect(() => {
    if (invalidTarget) navigate('/', { replace: true });
  }, [invalidTarget]);
  const rated = useMemo(
    () => (target && usable && places && home && comparison ? rate(usable, places.indexOf.get(target.id) ?? -1, target, home.coords, comparison.homeOutlook, situation) : null),
    [target, usable, places, home, comparison, situation],
  );

  // ---------- Welche Ansicht? ----------
  const failed = status === 'failed' || status === 'no-data';
  let dataProblem: DataProblemKind | null = null;
  if (!usable && failed) {
    if (status === 'no-data' && day === 'morgen') dataProblem = 'no-tomorrow';
    else if (weather && day === 'heute') dataProblem = 'expired';
    else dataProblem = status === 'no-data' ? 'no-data' : 'offline';
  } else if (!usable && weather && clockOff) dataProblem = 'clock';
  else if (comparison && !comparison.usable) dataProblem = 'no-home-data';

  let view: View;
  if (route.name !== 'home' && route.name !== 'ort') view = route.name;
  else if (locating && !(failed && !places)) view = 'laden';
  else if (route.name === 'ort') view = dataProblem || (usable && target) ? 'ort' : 'laden';
  else if (settings.home === null || (places && !home)) view = 'start';
  else view = dataProblem || comparison || day === 'morgen' ? 'liste' : 'laden';

  const viewKey = view === 'ort' && route.name === 'ort' ? `ort/${route.id}` : view;
  const previous = useRef<{ key: string; view: View } | null>(null);
  const direction = useRef(0);
  // Schon beim Rendern, weil die alte Seite ihre Richtung beim Entfernen braucht
  if (previous.current?.key !== viewKey) {
    direction.current = previous.current ? (DEPTH[view] >= DEPTH[previous.current.view] ? 1 : -1) : 0;
    previous.current = { key: viewKey, view };
  }

  const notice = usable && failed
    ? `${navigator.onLine ? 'Der Server ist gerade nicht erreichbar.' : 'Du bist offline.'} Du siehst die ${stamp(usable, now)}.`
    : null;

  // ---------- Bühne: Landschaft und Blatt ----------
  const canvas = useRef<HTMLCanvasElement>(null);
  const column = useRef<HTMLDivElement>(null);
  const hero = useRef<HTMLElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const grab = useRef<HTMLButtonElement>(null);
  const pages = useRef<HTMLDivElement>(null);
  const ghosts = useRef<HTMLDivElement>(null);
  const stage = useRef<Stage | null>(null);

  useLayoutEffect(() => {
    const created = new Stage(must(canvas), { column: must(column), sheet: must(sheet), pages: must(pages), hero: must(hero), grab: must(grab) }, goBack);
    stage.current = created;
    return () => created.destroy();
  }, []);

  const detent = view === 'liste' && settings.view === 'karte' && !dataProblem ? 'large' : 'mid';
  useLayoutEffect(() => stage.current?.show(KIND[view], detent), [viewKey, view, detent]);

  const shownPlace = view === 'ort' ? target : view === 'start' || view === 'laden' ? null : (home?.place ?? null);
  const at = (view === 'ort' && rated?.arrival) || now;
  const known = shownPlace && usable && places ? kindFor(usable, places.indexOf.get(shownPlace.id) ?? -1, situation, at) : null;
  // Lädt morgen noch, bleibt das Wetter stehen, statt kurz aufzuklaren
  const lastKind = useLast(known);
  // Vor der ersten Ortung kennen wir kein Wetter, dort zeigt die App ihre schönste Seite
  const kind = known ?? (day === 'morgen' && lastKind ? lastKind : 'sonne');
  const { skyAt } = situation;
  const painted = useRef<{ view: View; day: Day } | null>(null);
  useLayoutEffect(() => {
    const from = painted.current;
    painted.current = { view, day };
    const scene = shownPlace ? sceneFor(shownPlace) : defaultScene();
    const coords = shownPlace ?? homeCoords;
    const hour = skyHour(skyAt, sunTimes(skyAt, coords.lat, coords.lon));
    const direction = from === null ? 0 : from.view === 'ort' && view !== 'ort' ? -1 : 1;
    const turn = from === null || from.day === day ? 0 : day === 'morgen' ? 1 : -1;
    stage.current?.paint(scene, { hour, ...WEATHER[kind] }, direction, turn);
  }, [view, day, shownPlace, homeCoords, kind, skyAt]);

  const { dark } = situation;

  const title = view === 'ort' ? target?.name : TITLES[view];
  useEffect(() => {
    document.title = title ? `${title} – SunFinder` : 'SunFinder';
  }, [title]);

  // ---------- Inhalt ----------
  const main = view === 'liste' || view === 'ort';
  let heroContent: HeroContent | null = null;
  if (main && shownPlace && usable && places) {
    const index = places.indexOf.get(shownPlace.id) ?? -1;
    const own = view === 'liste';
    const { from, to, sun } = situation;
    const there = rated?.outlook ?? outlook(usable, index, from, to, sun);
    const headline = own && comparison
      ? homeHeadline(comparison.homeOutlook, situation, kind)
      : targetHeadline(there, situation, { reachable: !home || rated !== null, compared: home !== null });
    heroContent = { name: shownPlace.name, temperature: day === 'morgen' ? there.maxTemperature : temperatureAt(usable, index, at), headline, cells: hourCells(usable, index, situation), situation, own, gps: home?.gps ?? false };
  }
  const pill = heroContent ?? (main && shownPlace ? { name: shownPlace.name, own: view === 'liste', gps: home?.gps ?? false } : null);
  const fit = KIND[view] === 'fit';
  const canGoBack = view === 'ort' || KIND[view] === 'big';

  const page = () => {
    if (view === 'start') return <StartPage evening={situation.mode === 'abend'} onLocate={() => void locateNow()} />;
    if (view === 'laden') return <WaitPage reason={locating ? 'standort' : 'wetter'} onChoose={chooseManually} />;
    if (view === 'suche') return <SearchPage places={places} problem={problem} failed={failed} onLocate={() => void locateNow()} onRetry={() => void load('heute')} onChoose={id => { choose(id); void goHome(); }} />;
    if (view === 'info') return <InfoPage weather={usable} now={now} />;
    if (view === 'impressum' || view === 'datenschutz') return <LegalPage page={view} />;
    if (dataProblem && (view === 'ort' || !places || !home)) {
      return (
        <>
          <div className="head"><h2 tabIndex={-1}>{problemTitle(dataProblem)}</h2></div>
          <div className="body"><DataProblem kind={dataProblem} busy={refreshing} onRetry={() => void load(day)} /></div>
        </>
      );
    }
    if (view === 'ort' && target && usable && places) {
      return <DetailPage place={target} rated={rated} home={home} comparison={comparison} weather={usable} places={places} situation={situation} notice={notice} onLocate={() => void locateNow()} />;
    }
    if (!places || !home) return null;
    return (
      <ListPage
        day={day} comparison={comparison} weather={usable} places={places} home={home} notice={notice} scroll={scroll}
        problem={dataProblem} busy={refreshing} onRetry={() => void load(day)} onDay={pickDay}
        radius={radius} view={settings.view} selected={selected}
        onRadius={setPickedRadius} onView={next => change({ view: next })} onSelect={setSelected}
      />
    );
  };

  return (
    <div className={`app${dark ? ' dark' : ''}${situation.mode === 'abend' ? ' eve' : ''}`}>
      <canvas id="sky" ref={canvas} aria-hidden="true" />
      <div className="veil" />
      <div className="column" ref={column}>
        <Hero content={heroContent} element={hero} />
        <div className={fit ? 'brand' : 'brand off'}><Logo /><span>SunFinder</span></div>
        <nav className="top" aria-label="SunFinder">
          <button type="button" className={canGoBack ? 'orb back' : 'orb back off'} aria-label="Zurück" onClick={goBack}><Icon name="back" /></button>
          <PlacePill content={pill} onOpen={toSearch} />
          <span className="gap" />
          <button type="button" className={view === 'liste' ? 'orb' : 'orb off'} aria-label="Info" onClick={() => navigate('/info')}><Icon name="info" /></button>
        </nav>
        <main className="sheet" ref={sheet}>
          <button type="button" className="grab" ref={grab} aria-label="Ansicht vergrößern oder verkleinern" onClick={() => stage.current?.sheet.toggle()} />
          <div className="pages ghosts" ref={ghosts} aria-hidden="true" inert />
          <div className="pages" ref={pages}>
            <Page key={viewKey} fit={fit} direction={direction} ghosts={ghosts} onResize={() => stage.current?.sheet.settle()}>{page()}</Page>
          </div>
        </main>
      </div>
    </div>
  );
}

function must<T>(ref: RefObject<T | null>): T {
  if (!ref.current) throw new Error('Element fehlt');
  return ref.current;
}
