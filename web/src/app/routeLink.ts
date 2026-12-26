import type { Place } from '../data/types';

/**
 * Route in Google Maps. Am Handy öffnet derselbe Link die App, falls sie installiert ist.
 * Er enthält nur das Ziel, nie den eigenen Standort.
 */
export function routeLink({ lat, lon }: Pick<Place, 'lat' | 'lon'>): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${lat},${lon}`)}`;
}
