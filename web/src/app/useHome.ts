import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MAX_DISTANCE_TO_PLACE } from '../config';
import { nearest, type Coords } from '../core/geo';
import { locate, locationPermission, type LocationProblem } from '../data/geolocation';
import type { Place, Places } from '../data/types';

export interface Home {
  place: Place;
  /** Tatsächliche Koordinaten: bei GPS der Standort, sonst der gewählte Ort */
  coords: Coords;
  gps: boolean;
}

export type HomeProblem = LocationProblem | 'outside';

const GPS = 'gps';
/** Nach so langer Pause wird der Standort beim Zurückkehren still aufgefrischt */
const REFRESH_AFTER = 5 * 60_000;

interface Options {
  /** Gespeicherte Wahl: Orts-Id, "gps" oder null */
  choice: string | null;
  places: Places | null;
  onChoice: (choice: string) => void;
  /** Der Standort fehlt: zur Ortsauswahl */
  onProblem: () => void;
}

/** Der eigene Ort. Koordinaten liegen nur hier im Arbeitsspeicher. */
export function useHome({ choice, places, onChoice, onProblem }: Options) {
  const [coords, setCoords] = useState<Coords | null>(null);
  const [locating, setLocating] = useState(choice === GPS);
  const [problem, setProblem] = useState<HomeProblem | null>(null);
  const attempt = useRef(0);
  const locatedAt = useRef(0);
  const onProblemRef = useRef(onProblem);
  useEffect(() => {
    onProblemRef.current = onProblem;
  });

  const fail = useCallback((reason: HomeProblem) => {
    setLocating(false);
    setProblem(reason);
    onProblemRef.current();
  }, []);

  const request = useCallback(async () => {
    const id = ++attempt.current;
    setLocating(true);
    setProblem(null);
    setCoords(null); // sonst gälte die alte Position schon als Ergebnis
    const result = await locate();
    if (id !== attempt.current) return;
    if (!result.ok) return fail(result.problem);
    // "locating" endet erst, wenn auch die Ortsliste da ist
    locatedAt.current = Date.now();
    setCoords(result.coords);
    onChoice(GPS);
  }, [onChoice, fail]);

  const cancel = useCallback(() => {
    attempt.current++;
    setLocating(false);
  }, []);

  const choose = useCallback((id: string) => {
    cancel();
    setProblem(null);
    onChoice(id);
  }, [cancel, onChoice]);

  // Wiederkehrende GPS-Nutzer: gleich orten, außer es ist gesperrt
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (choice !== GPS) return;
    void locationPermission().then(state => (state === 'denied' ? fail('denied') : request()));
  }, [choice, request, fail]);

  useEffect(() => {
    if (choice !== GPS) return;
    const onVisible = async () => {
      if (document.hidden || !locatedAt.current || Date.now() - locatedAt.current < REFRESH_AFTER) return;
      if ((await locationPermission()) === 'denied') return;
      const id = attempt.current;
      const result = await locate();
      if (!result.ok || id !== attempt.current) return;
      locatedAt.current = Date.now();
      setCoords(result.coords);
    };
    const listener = () => void onVisible();
    document.addEventListener('visibilitychange', listener);
    return () => document.removeEventListener('visibilitychange', listener);
  }, [choice]);

  const found = useMemo(() => (coords && places ? nearest(coords, places.places) : null), [coords, places]);
  const outside = found !== null && found.km > MAX_DISTANCE_TO_PLACE;

  useEffect(() => {
    if (!locating || !found || choice !== GPS) return;
    if (outside) fail('outside');
    else setLocating(false);
  }, [locating, found, outside, choice, fail]);

  const home = useMemo<Home | null>(() => {
    if (!places || !choice) return null;
    if (choice === GPS) return found && coords && !outside ? { place: found.place, coords, gps: true } : null;
    const place = places.places[places.indexOf.get(choice) ?? -1];
    return place ? { place, coords: place, gps: false } : null;
  }, [places, choice, found, coords, outside]);

  return { home, locating, problem, request, cancel, choose };
}
