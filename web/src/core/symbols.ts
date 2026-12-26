export type WeatherKind = 'sonne' | 'teils' | 'wolkig' | 'bedeckt' | 'nebel' | 'regen' | 'schneeregen' | 'gewitter' | 'schnee' | 'schneegewitter';

const between = (code: number, from: number, to: number) => code >= from && code <= to;

/** Wettersymbol der GeoSphere (docs/wettersymbole.md) zur Wetterart der Landschaft */
export function kindOfSymbol(code: number | null | undefined): WeatherKind | null {
  if (code == null) return null;
  if (code === 1 || code === 2) return 'sonne';
  if (code === 3) return 'teils';
  if (code === 4) return 'wolkig';
  if (code === 5 || code === 7) return 'bedeckt'; // Hochnebel sieht von unten wie eine Wolkendecke aus
  if (code === 6) return 'nebel';
  if (between(code, 8, 10) || between(code, 17, 19)) return 'regen';
  if (between(code, 11, 13) || between(code, 20, 22)) return 'schneeregen';
  if (between(code, 14, 16) || between(code, 23, 25)) return 'schnee';
  if (between(code, 26, 30)) return 'gewitter';
  if (code === 31 || code === 32) return 'schneegewitter';
  return null;
}

/** Ersatz, wenn das Symbol fehlt */
export function kindOfValues(cloud: number | null, rain: number | null): WeatherKind {
  if (rain !== null && rain > 0.05) return 'regen';
  if (cloud === null) return 'teils';
  return cloud > 80 ? 'bedeckt' : cloud > 28 ? 'teils' : 'sonne';
}
