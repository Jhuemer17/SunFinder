type Line = [lon: number, lat: number][];

export interface MapData {
  bbox: [number, number, number, number];
  austria: Line[];
  borders: Line[];
  states: Line[];
  rivers: { name: string; rank: number; line: Line }[];
  lakes: { name: string; rings: Line[] }[];
}

/** Ausschnitt, falls die Kartendatei fehlt */
export const DEFAULT_BBOX: MapData['bbox'] = [8.5, 45.8, 18.2, 49.6];

let loading: Promise<MapData> | null = null;

/** Lädt die Umrisse einmal; nach einem Fehler versucht es der nächste Aufruf neu */
export function loadMapData(): Promise<MapData> {
  loading ??= fetch('/map/austria.json')
    .then(async r => {
      const data = r.ok ? ((await r.json()) as MapData & { version: number }) : null;
      if (data?.version !== 1) throw new Error('Kartendaten unlesbar');
      return data;
    })
    .catch((e: unknown) => {
      loading = null;
      throw e;
    });
  return loading;
}
