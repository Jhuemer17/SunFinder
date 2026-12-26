import type { Place } from '../data/types';
import { sceneOf, type Scene } from '../landscape/scene';

export const sceneFor = (place: Place): Scene =>
  sceneOf({ id: place.id, land: place.landscape, elevation: place.elevation, vienna: place.state === 'Wien' });

/** Bevor ein Ort bekannt ist, zeigt die App Wien */
export const defaultScene = (): Scene => sceneOf({ id: 'start', land: 'stadt', elevation: 236, vienna: true });
export const DEFAULT_COORDS = { lat: 48.2, lon: 16.37 };
