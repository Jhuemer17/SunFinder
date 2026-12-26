import { useCallback, useEffect, useRef, useState } from 'react';
import { REFRESH_MINUTES } from '../config';
import { HOUR, MINUTE } from '../core/time';
import { cachedForecast, cachedPlaces, covers, fetchForecast, fetchPlaces, NoDataError } from '../data/api';
import { now } from '../data/clock';
import type { Places, Weather } from '../data/types';

export interface ForecastState {
  places: Places | null;
  weather: Weather | null;
  /** Ergebnis des letzten Abrufs; "loading" nur, solange es noch keines gibt */
  status: 'loading' | 'ok' | 'no-data' | 'failed';
  refreshing: boolean;
  /** Galt die Prognose schon beim Laden nicht für jetzt? Dann geht die Uhr des Geräts falsch. */
  clockOff: boolean;
}

export type CachedData = Pick<ForecastState, 'places' | 'weather'>;

/** Letzter Stand vom Gerät, wird vor dem ersten Rendern gelesen */
export const readCachedData = async (): Promise<CachedData> =>
  (await cachedForecast()) ?? { places: await cachedPlaces(), weather: null };

/** Hält Ortsliste und Wetter aktuell. Schlägt ein Abruf fehl, bleibt der letzte Stand sichtbar. */
export function useForecast(cached: CachedData): ForecastState & { refresh: () => Promise<void> } {
  const [state, setState] = useState<ForecastState>({ ...cached, status: 'loading', refreshing: true, clockOff: false });
  const places = useRef(cached.places);
  const running = useRef(false);

  const refresh = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    setState(s => ({ ...s, refreshing: true }));
    try {
      const forecast = await fetchForecast(places.current);
      places.current = forecast.places;
      setState({ ...forecast, status: 'ok', refreshing: false, clockOff: !covers(forecast.weather, now()) });
    } catch (error) {
      // Ohne Wetter soll wenigstens die Ortssuche gehen
      places.current ??= await fetchPlaces().catch(() => null);
      setState(s => ({
        places: s.places ?? places.current,
        weather: s.weather,
        status: error instanceof NoDataError ? 'no-data' : 'failed',
        refreshing: false,
        clockOff: s.clockOff,
      }));
    } finally {
      running.current = false;
    }
  }, []);

  useEffect(() => {
    void refresh();

    let hourTimer = 0;
    const atFullHour = () => {
      hourTimer = window.setTimeout(() => {
        void refresh();
        atFullHour();
      }, HOUR - (now() % HOUR) + 2000);
    };
    atFullHour();
    const whenVisible = () => {
      if (!document.hidden) void refresh();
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
  }, [refresh]);

  return { ...state, refresh };
}
