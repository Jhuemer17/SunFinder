import type { Place } from '../data/types';
import { project, type Point } from './projection';

export interface TownLabel extends Point {
  name: string;
  population: number;
  /** Erst ab bzw. nur bis zu dieser Vergrößerung (Pixel je km) */
  from: number;
  to: number;
}

const VIENNA_SPLIT = 5;

/** Ab welcher Vergrößerung ein Ort beschriftet wird */
function threshold(population: number): number {
  if (population >= 90_000) return 0;
  if (population >= 30_000) return 0.9;
  if (population >= 10_000) return 1.5;
  if (population >= 4_000) return 2.8;
  if (population >= 1_500) return 5;
  return 9;
}

/** Größte zuerst. Wien steht aus der Ferne als eine Stadt da, erst nah in Bezirken. */
export function townLabels(places: readonly Place[]): TownLabel[] {
  const labels: TownLabel[] = [];
  let vienna: TownLabel | null = null;
  for (const place of places) {
    const at = project(place.lat, place.lon);
    if (place.state === 'Wien') {
      labels.push({ ...at, name: place.name.replace(/^Wien,\s*/, ''), population: place.population, from: VIENNA_SPLIT, to: Infinity });
      vienna ??= { ...at, name: 'Wien', population: 0, from: 0, to: VIENNA_SPLIT };
      vienna.population += place.population;
    } else {
      labels.push({ ...at, name: place.name, population: place.population, from: threshold(place.population), to: Infinity });
    }
  }
  if (vienna) labels.push(vienna);
  return labels.sort((a, b) => b.population - a.population);
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Belegte Flächen; Rechtecke werden über ihre Mitte angegeben */
export class Occupancy {
  private readonly boxes: Box[] = [];

  add(box: Box): void {
    this.boxes.push(box);
  }

  isFree(box: Box): boolean {
    return this.boxes.every(b => Math.abs(b.x - box.x) >= (b.w + box.w) / 2 || Math.abs(b.y - box.y) >= (b.h + box.h) / 2);
  }
}
