import type { Place } from '../data/types';

/** Link in die Karten-App. Er enthält nur das Ziel, nie den eigenen Standort. */
export function routeLink(place: Pick<Place, 'name' | 'lat' | 'lon'>, userAgent = navigator.userAgent): { href: string; newTab: boolean } {
  const target = `${place.lat},${place.lon}`;
  const label = encodeURIComponent(place.name);
  if (/Android/i.test(userAgent)) return { href: `geo:${target}?q=${target}(${label})`, newTab: false };
  if (/iPhone|iPad|iPod|Macintosh/.test(userAgent)) return { href: `https://maps.apple.com/?daddr=${target}&q=${label}`, newTab: true };
  return { href: `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(target)}`, newTab: true };
}
