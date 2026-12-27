import { expect, it } from 'vitest';
import type { Place } from '../data/types';
import { glowGrid } from './glow';
import { Occupancy, townLabels } from './labels';
import { boundsOf, limit, project, zoomAt } from './projection';

const bounds = boundsOf([8.5, 45.8, 18.2, 49.6]);

it('bleibt beim Verschieben und Zoomen in den Kartengrenzen', () => {
  const far = limit({ x: 40, y: -90, scale: 1 }, bounds, 358, 372);
  expect(far.x + 179 / far.scale).toBeLessThanOrEqual(bounds.maxX + 1e-9);
  // Hochkant bleibt oben und unten Rand, die Karte liegt mittig
  expect(far.y).toBeCloseTo((bounds.minY + bounds.maxY) / 2);
  const near = limit({ x: 40, y: -90, scale: 200 }, bounds, 358, 372);
  expect(near.x + 179 / 200).toBeCloseTo(bounds.maxX);
  expect(near.y - 186 / 200).toBeCloseTo(bounds.minY);
  expect(limit({ x: 14, y: -54, scale: 1e9 }, bounds, 358, 372).scale).toBeLessThan(3000);
});

it('hält beim Zoomen den Punkt unter dem Finger fest', () => {
  const view = { ...project(48, 14), scale: 100 };
  const next = zoomAt(view, 250, 60, -40);
  expect(next.x + 60 / 250).toBeCloseTo(view.x + 60 / 100);
  expect(next.y - 40 / 250).toBeCloseTo(view.y - 40 / 100);
});

it('fasst Wien aus der Ferne zusammen', () => {
  const place = (name: string, state: string, population: number) => ({ name, state, population, lat: 48, lon: 16 }) as Place;
  const labels = townLabels([place('Wien, Neubau', 'Wien', 30000), place('Wien, Favoriten', 'Wien', 210000), place('Graz', 'Steiermark', 290000)]);
  expect(labels.map(l => l.name)).toEqual(['Graz', 'Wien', 'Favoriten', 'Neubau']);
  expect(labels[1]).toMatchObject({ population: 240000, from: 0, to: 5 });
});

it('erkennt belegte Flächen', () => {
  const o = new Occupancy();
  o.add({ x: 0, y: 0, w: 20, h: 10 });
  expect(o.isFree({ x: 15, y: 0, w: 20, h: 10 })).toBe(false);
  expect(o.isFree({ x: 25, y: 0, w: 20, h: 10 })).toBe(true);
});

it('leuchtet nur, wo es sonnig ist, und kommt mit Lücken zurecht', () => {
  const at = [{ lat: 48, lon: 16 }];
  expect(Math.max(...glowGrid(at, [1]))).toBeGreaterThan(0.8);
  expect(Math.max(...glowGrid(at, [0]))).toBe(0);
  expect(Math.max(...glowGrid(at, [null]))).toBe(0);
});
