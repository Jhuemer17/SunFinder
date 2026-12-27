import { MAX_RADIUS, RADII, RATING, USUAL_RADIUS } from '../config';
import type { Place, Places, Weather } from '../data/types';
import type { Coords } from './geo';
import { distanceKm } from './geo';
import { isGoodAtHome, isUsable, outlook, rate, thinOut, type Outlook, type Rated } from './rating';
import type { Situation } from './situation';

export interface Comparison {
  situation: Situation;
  homeOutlook: Outlook;
  /** Hat der eigene Ort Werte für den Rest des Tages? */
  usable: boolean;
  goodAtHome: boolean;
  /** Ausgedünnte Treffer im größten Umkreis, beste zuerst */
  hits: Rated[];
}

export function compare(weather: Weather, places: Places, home: { place: Place; coords: Coords }, situation: Situation): Comparison {
  const { from, to, sun } = situation;
  const homeOutlook = outlook(weather, places.indexOf.get(home.place.id) ?? -1, from, to, sun);
  const usable = isUsable(homeOutlook, situation);
  const better: Rated[] = [];
  if (usable && !situation.tooLate) {
    places.places.forEach((place, index) => {
      if (place.id === home.place.id || distanceKm(home.coords, place) > MAX_RADIUS) return;
      const rated = rate(weather, index, place, home.coords, homeOutlook, situation);
      if (rated?.ok) better.push(rated);
    });
  }
  return {
    situation,
    homeOutlook,
    usable,
    goodAtHome: isGoodAtHome(homeOutlook, situation),
    hits: thinOut(better, situation.mode === 'abend' ? RATING.evening.minGain : RATING.day.minGainHours),
  };
}

/** Treffer im Umkreis, beste zuerst */
export const hitsWithin = ({ hits }: Pick<Comparison, 'hits'>, radius: number): Rated[] => hits.filter(r => r.km <= radius);

/** Der übliche Umkreis oder, wenn dort nichts besser ist, der kleinste mit Treffern. Ohne Treffer der größte. */
export function suggestRadius({ hits, situation }: Pick<Comparison, 'hits' | 'situation'>): number {
  if (situation.tooLate) return USUAL_RADIUS;
  const nearest = Math.min(...hits.map(r => r.km));
  return RADII.find(r => r >= USUAL_RADIUS && r >= nearest) ?? MAX_RADIUS;
}
