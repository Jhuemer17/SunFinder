import { useCallback, useEffect, useRef, useState } from 'react';
import { REFRESH_MINUTES } from '../config';
import type { Day } from '../core/situation';
import { HOUR, MINUTE } from '../core/time';
import { covers, fetchForecast, fetchPlaces, isTomorrow, NoDataError, type CachedData } from '../data/api';
import { now } from '../data/clock';
import type { Places, Weather } from '../data/types';

export interface DayForecast {
  weather: Weather | null;
  /** Ergebnis des letzten Abrufs; "loading" nur, solange es noch keines gibt */
  status: 'loading' | 'ok' | 'no-data' | 'failed';
  refreshing: boolean;
  /** Passte die Prognose schon beim Laden nicht zur Uhrzeit? Dann geht die Uhr des Geräts falsch. */
  clockOff: boolean;
}

export type ForecastState = { places: Places | null } & Record<Day, DayForecast>;

const FITS: Record<Day, typeof covers> = { heute: covers, morgen: isTomorrow };

/**
 * Hält Ortsliste und Wetter für heute und morgen aktuell. Schlägt ein Abruf fehl, bleibt der
 * letzte Stand sichtbar, und der andere Tag merkt nichts davon.
 */
export function useForecast(cached: CachedData) {
  const [state, setState] = useState<ForecastState>(() => {
    const initial = (weather: Weather | null): DayForecast => ({ weather, status: 'loading', refreshing: true, clockOff: false });
    return { places: cached.places, heute: initial(cached.heute), morgen: initial(cached.morgen) };
  });
  const places = useRef(cached.places);
  const running = useRef<Record<Day, boolean>>({ heute: false, morgen: false });

  const load = useCallback(async (day: Day) => {
    if (running.current[day]) return;
    running.current[day] = true;
    setState(s => ({ ...s, [day]: { ...s[day], refreshing: true } }));
    try {
      const forecast = await fetchForecast(places.current, day);
      places.current = forecast.places;
      const { weather } = forecast;
      setState(s => ({ ...s, places: forecast.places, [day]: { weather, status: 'ok', refreshing: false, clockOff: !FITS[day](weather, now()) } }));
    } catch (error) {
      // Ohne Wetter soll wenigstens die Ortssuche gehen
      places.current ??= await fetchPlaces().catch(() => null);
      const status = error instanceof NoDataError ? 'no-data' : 'failed';
      setState(s => ({ ...s, places: s.places ?? places.current, [day]: { ...s[day], status, refreshing: false } }));
    } finally {
      running.current[day] = false;
    }
  }, []);

  useEffect(() => {
    // Morgen kommt nach, sobald heute da ist
    const refresh = () => void load('heute').then(() => load('morgen'));
    refresh();

    let hourTimer = 0;
    const atFullHour = () => {
      hourTimer = window.setTimeout(() => {
        refresh();
        atFullHour();
      }, HOUR - (now() % HOUR) + 2000);
    };
    atFullHour();
    const whenVisible = () => {
      if (!document.hidden) refresh();
    };
    const interval = window.setInterval(whenVisible, REFRESH_MINUTES * MINUTE);
    document.addEventListener('visibilitychange', whenVisible);
    window.addEventListener('online', whenVisible);
    return () => {
      clearTimeout(hourTimer);
      clearInterval(interval);
      document.removeEventListener('visibilitychange', whenVisible);
      window.removeEventListener('online', whenVisible);
    };
  }, [load]);

  return { ...state, load };
}

/** Prognose, die für den gewählten Tag wirklich gilt */
export function weatherFor(day: Day, { places, heute, morgen }: ForecastState, at: number): Weather | null {
  const valid = (weather: Weather | null, fits: typeof covers) =>
    weather && weather.placesVersion === places?.version && fits(weather, at) ? weather : null;
  if (day === 'morgen') return valid(morgen.weather, isTomorrow);
  // Nach Mitternacht ist das gestrige "morgen" der heutige Tag und überbrückt, bis neue Daten da sind
  return valid(heute.weather, covers) ?? valid(morgen.weather, covers);
}
