export type LandscapeType = 'natur' | 'haeuser' | 'stadt';

export interface Place {
  id: string;
  name: string;
  state: string;
  lat: number;
  lon: number;
  elevation: number;
  population: number;
  landscape: LandscapeType;
}

export interface Places {
  version: string;
  places: Place[];
  /** Position eines Ortes in den Wetterwerten */
  indexOf: Map<string, number>;
}

export type Parameter = 'temperature' | 'cloudCover' | 'sunshine' | 'precipitation' | 'gust' | 'symbol';
export const PARAMETERS: readonly Parameter[] = ['temperature', 'cloudCover', 'sunshine', 'precipitation', 'gust', 'symbol'];

export interface Weather {
  placesVersion: string;
  modelRun: number;
  fetchedAt: number;
  stale: boolean;
  /** Beginn jeder Stunde. Die API nennt das Ende, umgerechnet wird beim Einlesen. */
  starts: number[];
  values: Record<Parameter, (number | null)[][]>;
}
