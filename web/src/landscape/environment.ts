import { clamp, lerp, smooth } from '../core/math';
import type { WeatherKind } from '../core/symbols';
import { hex, mix, type Rgb } from './color';

/** Alles, was die Stimmung der Landschaft bestimmt. Jeder Wert lässt sich weich überblenden. */
export interface Environment {
  /** Stunde im Sinn der Himmelsbilder, siehe skyHour() */
  hour: number;
  cloud: number;
  rain: number;
  snow: number;
  fog: number;
  storm: number;
  /** Schneedecke */
  cover: number;
  wind: number;
}

type Weather = Omit<Environment, 'hour'>;

export const WEATHER: Record<WeatherKind, Weather> = {
  sonne: { cloud: 0.14, rain: 0, snow: 0, fog: 0, storm: 0, cover: 0, wind: 0.35 },
  teils: { cloud: 0.5, rain: 0, snow: 0, fog: 0, storm: 0, cover: 0, wind: 0.5 },
  wolkig: { cloud: 0.72, rain: 0, snow: 0, fog: 0.05, storm: 0, cover: 0, wind: 0.5 },
  bedeckt: { cloud: 0.92, rain: 0, snow: 0, fog: 0.22, storm: 0, cover: 0, wind: 0.45 },
  nebel: { cloud: 0.86, rain: 0, snow: 0, fog: 1, storm: 0, cover: 0, wind: 0.15 },
  regen: { cloud: 1, rain: 0.75, snow: 0, fog: 0.25, storm: 0, cover: 0, wind: 0.8 },
  schneeregen: { cloud: 1, rain: 0.4, snow: 0.45, fog: 0.25, storm: 0, cover: 0.25, wind: 0.6 },
  gewitter: { cloud: 1, rain: 1, snow: 0, fog: 0.1, storm: 1, cover: 0, wind: 1 },
  schnee: { cloud: 0.88, rain: 0, snow: 1, fog: 0.2, storm: 0, cover: 1, wind: 0.3 },
  schneegewitter: { cloud: 1, rain: 0, snow: 1, fog: 0.2, storm: 1, cover: 1, wind: 0.8 },
};

type SkyKey = [hour: number, top: Rgb, mid: Rgb, bottom: Rgb, night: number, gold: number];

// Stunde, Himmel oben/mitte/unten, Nachtanteil, Goldanteil (Wintertag: Aufgang 7:45, Untergang 16:00)
const SKY = (
  [
    [0, '#081036', '#182a78', '#3d5bb8', 1, 0],
    [6.3, '#081036', '#182a78', '#3d5bb8', 1, 0],
    [7.3, '#27389a', '#9a62b8', '#ff9877', 0.5, 0.7],
    [8.2, '#2468cc', '#7db4f5', '#ffd79a', 0.08, 0.5],
    [10, '#0d5bd0', '#3b96f6', '#b8e0ff', 0, 0],
    [14, '#0d5bd0', '#3f9af7', '#c2e4ff', 0, 0.05],
    [15.3, '#275cc4', '#b384d2', '#ffbb66', 0.05, 0.6],
    [16.1, '#2f3fa8', '#e85c86', '#ffa04a', 0.3, 1],
    [17, '#171e66', '#5c3f9c', '#d9608a', 0.72, 0.5],
    [18.3, '#081036', '#182a78', '#3d5bb8', 1, 0],
    [24, '#081036', '#182a78', '#3d5bb8', 1, 0],
  ] as [number, string, string, string, number, number][]
).map<SkyKey>(k => [k[0], hex(k[1]), hex(k[2]), hex(k[3]), k[4], k[5]]);

const GREY_DAY: [Rgb, Rgb, Rgb] = [hex('#3f5d80'), hex('#6786a8'), hex('#b3c9de')];
const GREY_NIGHT: [Rgb, Rgb, Rgb] = [hex('#101a36'), hex('#223460'), hex('#456096')];

export interface Sky {
  top: Rgb;
  mid: Rgb;
  bottom: Rgb;
  night: number;
  gold: number;
  grey: number;
  hour: number;
}

export function skyOf(env: Environment): Sky {
  const hour = ((env.hour % 24) + 24) % 24;
  let i = 1;
  while (i < SKY.length - 1 && hour > (SKY[i] as SkyKey)[0]) i++;
  const a = SKY[i - 1] as SkyKey;
  const b = SKY[i] as SkyKey;
  const t = clamp((hour - a[0]) / (b[0] - a[0]));
  const night = lerp(a[4], b[4], t);
  const gold = lerp(a[5], b[5], t);
  const grey = smooth(0.45, 1, env.cloud) * 0.92;
  const dark = 1 - 0.16 * env.rain;
  const color = (j: 0 | 1 | 2) => {
    const at = (j + 1) as 1 | 2 | 3;
    const c = mix(mix(a[at], b[at], t), mix(GREY_DAY[j], GREY_NIGHT[j], night), grey);
    return [c[0] * dark, c[1] * dark, c[2] * dark] as const;
  };
  return { top: color(0), mid: color(1), bottom: color(2), night, gold: gold * (1 - grey), grey, hour };
}
