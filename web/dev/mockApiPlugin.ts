import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';
import type { Place } from '../src/data/types';
import { mockWeather, type MockCase } from './mockWeather.ts';

/**
 * Nur für `npm run dev:mock`: beantwortet /api im Dev-Server mit erfundenen Daten.
 * Im Browser stellt `?now=2026-06-21T14:00` die Uhr, `?mock=nebel|regen|schnee|sonnig|alt|leer|ohnemorgen` wählt das Wetter.
 */
export function mockApi(): Plugin {
  return {
    name: 'sunfinder-mock-api',
    apply: 'serve',
    configureServer(server) {
      const file = join(import.meta.dirname, '../../src/SunFinder.Api/Data/places.json');
      const places = JSON.parse(readFileSync(file, 'utf8')) as Place[];
      const version = 'mock';
      server.middlewares.use((req, res, next) => {
        const url = new URL(req.url ?? '/', 'http://localhost');
        const now = Number(url.searchParams.get('now')) || Date.now();
        const mode = url.searchParams.get('mock') ?? '';
        const send = (status: number, body: unknown) => {
          res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
          res.end(JSON.stringify(body));
        };
        if (url.pathname === '/api/places') send(200, { version, places });
        else if (url.pathname === '/api/weather' || url.pathname === '/api/weather/tomorrow') {
          const tomorrow = url.pathname.endsWith('/tomorrow');
          if (mode === 'leer' || (tomorrow && mode === 'ohnemorgen')) send(503, { title: 'No weather data available yet' });
          else send(200, mockWeather(places, version, now, mode as MockCase, tomorrow));
        } else next();
      });
    },
  };
}
