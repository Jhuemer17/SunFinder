import type { Place } from '../data/types';

/** Klein, ohne Akzente, ä/ae, ö/oe, ü/ue und ß/ss gleichgesetzt, Satzzeichen als Leerraum */
export function fold(text: string): string {
  return text
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Wer "Mödling" als "modling" tippt, soll den Ort auch finden */
const loose = (folded: string) => folded.replace(/([aou])e/g, '$1');

interface Entry {
  place: Place;
  name: string;
  loose: string;
}

export type SearchIndex = Entry[];

export const buildIndex = (places: readonly Place[]): SearchIndex =>
  places.map(place => {
    const name = fold(place.name);
    return { place, name, loose: loose(name) };
  });

/** 0: Name beginnt so, 1: ein Wort beginnt so, 2: kommt vor */
function rank(name: string, query: string): number {
  if (name.startsWith(query)) return 0;
  if (name.includes(` ${query}`)) return 1;
  return name.includes(query) ? 2 : Infinity;
}

export function search(index: SearchIndex, input: string, limit = 30): Place[] {
  const query = fold(input);
  const looseQuery = loose(query);
  return index
    .map(e => ({ place: e.place, rank: query ? Math.min(rank(e.name, query), rank(e.loose, looseQuery)) : 0 }))
    .filter(e => e.rank < Infinity)
    .sort((a, b) => a.rank - b.rank || b.place.population - a.place.population || a.place.name.localeCompare(b.place.name, 'de'))
    .slice(0, limit)
    .map(e => e.place);
}
