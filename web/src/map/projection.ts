import { clamp } from '../core/math';

/** Kartenebene: Web-Mercator in Grad, y zeigt nach unten */
export interface Point {
  x: number;
  y: number;
}

export const project = (lat: number, lon: number): Point => ({
  x: lon,
  y: (-Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) * 180) / Math.PI,
});

/** Kilometer je Grad auf der Kartenebene, am Breitengrad `lat` */
export const kmPerUnit = (lat: number) => 111.32 * Math.cos((lat * Math.PI) / 180);

/** Kartenmitte und Pixel je Einheit */
export interface MapView extends Point {
  scale: number;
}

export interface Bounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export function boundsOf([west, south, east, north]: readonly [number, number, number, number]): Bounds {
  return { minX: west, maxX: east, minY: project(north, 0).y, maxY: project(south, 0).y };
}

/** Größte Vergrößerung: etwa 30 Pixel je Kilometer */
const MAX_SCALE = 30 * kmPerUnit(47.5);

/** Hält den Ausschnitt innerhalb der Kartengrenzen. Ganz herausgezoomt ist die ganze Karte zu sehen, was übrig bleibt, liegt mittig. */
export function limit(view: MapView, bounds: Bounds, width: number, height: number): MapView {
  const whole = Math.min(width / (bounds.maxX - bounds.minX), height / (bounds.maxY - bounds.minY));
  const scale = clamp(view.scale, whole, Math.max(whole, MAX_SCALE));
  const within = (at: number, min: number, max: number, half: number) => (max - min <= 2 * half ? (min + max) / 2 : clamp(at, min + half, max - half));
  return {
    scale,
    x: within(view.x, bounds.minX, bounds.maxX, width / 2 / scale),
    y: within(view.y, bounds.minY, bounds.maxY, height / 2 / scale),
  };
}

/** Vergrößert um einen Bildschirmpunkt (relativ zur Mitte), der dabei stehen bleibt */
export function zoomAt(view: MapView, scale: number, dx: number, dy: number): MapView {
  return { scale, x: view.x + dx / view.scale - dx / scale, y: view.y + dy / view.scale - dy / scale };
}
