import { expect, it } from 'vitest';
import type { Place } from '../data/types';
import { buildIndex, search } from './search';

const place = (name: string, population: number) => ({ id: name, name, population }) as Place;
const index = buildIndex([
  place('Mödling', 20000), place('Moosburg', 4500), place('Großenzersdorf', 12000), place('Sankt Pölten', 58000),
  place('Wien, Favoriten', 210000), place('Neudörfl', 5000), place('Bad Mitterndorf', 5000), place('Mitterdorf', 900),
]);
const names = (q: string, limit?: number) => search(index, q, limit).map(p => p.name);

it('versteht Umlaute und ß in jeder Schreibweise', () => {
  for (const q of ['mödling', 'MOEDLING', 'modling', ' Mödl']) expect(names(q)).toEqual(['Mödling']);
  expect(names('grossenz')).toEqual(['Großenzersdorf']);
  expect(names('großenz')).toEqual(['Großenzersdorf']);
  expect(names('poelten')).toEqual(['Sankt Pölten']);
});

it('reiht Namensanfang vor Wortanfang vor Fundstelle, dann nach Größe', () => {
  expect(names('mitter')).toEqual(['Mitterdorf', 'Bad Mitterndorf']);
  expect(names('mo')).toEqual(['Mödling', 'Moosburg']);
  expect(names('favor')).toEqual(['Wien, Favoriten']);
});

it('zeigt ohne Eingabe die größten Orte und hält das Limit ein', () => {
  expect(names('', 2)).toEqual(['Wien, Favoriten', 'Sankt Pölten']);
  expect(names('xyz')).toEqual([]);
});
