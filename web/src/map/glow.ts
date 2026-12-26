import type { Coords } from '../core/geo';
import { smooth } from '../core/math';
import { boundsOf, project, type Bounds } from './projection';

const AREA = boundsOf([9.3, 46.2, 17.4, 49.2]);
const COLUMNS = 200;
const ROWS = Math.round((COLUMNS * (AREA.maxY - AREA.minY)) / (AREA.maxX - AREA.minX));
/** Einflussbereich eines Ortes in Zellen (eine Zelle ist rund 3 km breit) */
const REACH = 5;

/**
 * Weicher Schein, wo es sonnig (abends: klar) ist. Die Ortswerte werden zu einem groben Raster
 * gemittelt, das beim Zeichnen weich vergrößert wird.
 */
export function glowGrid(places: readonly Coords[], values: readonly (number | null)[]): Float32Array {
  const sum = new Float32Array(COLUMNS * ROWS);
  const weight = new Float32Array(COLUMNS * ROWS);
  places.forEach((place, i) => {
    const value = values[i];
    if (value == null) return;
    const at = project(place.lat, place.lon);
    const cx = ((at.x - AREA.minX) / (AREA.maxX - AREA.minX)) * COLUMNS - 0.5;
    const cy = ((at.y - AREA.minY) / (AREA.maxY - AREA.minY)) * ROWS - 0.5;
    for (let y = Math.max(0, Math.ceil(cy - REACH)); y <= Math.min(ROWS - 1, cy + REACH); y++) {
      for (let x = Math.max(0, Math.ceil(cx - REACH)); x <= Math.min(COLUMNS - 1, cx + REACH); x++) {
        const w = Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / 5);
        const cell = y * COLUMNS + x;
        sum[cell] = (sum[cell] ?? 0) + value * w;
        weight[cell] = (weight[cell] ?? 0) + w;
      }
    }
  });
  return sum.map((s, i) => {
    const w = weight[i] ?? 0;
    if (w < 1e-3) return 0;
    const v = s / w;
    return v * smooth(0.08, 0.3, v) * Math.min(1, w * 6);
  });
}

export function glowImage(grid: Float32Array, color: readonly [number, number, number]): { canvas: HTMLCanvasElement; area: Bounds } | null {
  const canvas = document.createElement('canvas');
  canvas.width = COLUMNS;
  canvas.height = ROWS;
  const c = canvas.getContext('2d');
  if (!c) return null;
  const image = c.createImageData(COLUMNS, ROWS);
  grid.forEach((v, i) => image.data.set([...color, v * 0.72 * 255], i * 4));
  c.putImageData(image, 0, 0);
  return { canvas, area: AREA };
}
