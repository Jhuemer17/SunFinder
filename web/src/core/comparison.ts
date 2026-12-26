import { RADII, type Radius } from '../config';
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
  /** Ausgedünnte Treffer je Umkreis, beste zuerst */
  hits: Record<Radius, Rated[]>;
}

export function compare(weather: Weather, places: Places, home: { place: Place; coords: Coords }, situation: Situation): Comparison {
  const { from, to, sun } = situation;
  const homeOutlook = outlook(weather, places.indexOf.get(home.place.id) ?? -1, from, to, sun);
  const usable = isUsable(homeOutlook, situation);
  const better: Rated[] = [];
  if (usable && !situation.tooLate) {
    const reach = Math.max(...RADII);
    places.places.forEach((place, index) => {
      if (place.id === home.place.id || distanceKm(home.coords, place) > reach) return;
      const rated = rate(weather, index, place, home.coords, homeOutlook, situation);
      if (rated?.ok) better.push(rated);
    });
  }
  const within = (radius: Radius) => thinOut(better.filter(r => r.km <= radius), radius);
  return {
    situation,
    homeOutlook,
    usable,
    goodAtHome: isGoodAtHome(homeOutlook, situation),
    hits: { 25: within(25), 50: within(50), 100: within(100) },
  };
}
