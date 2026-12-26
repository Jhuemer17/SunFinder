import { lerp } from '../core/math';

export type Rgb = readonly [number, number, number];

export const hex = (h: string): Rgb => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)) as unknown as Rgb;
export const mix = (a: Rgb, b: Rgb, t: number): Rgb => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const css = (c: Rgb, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

export const WHITE: Rgb = [255, 255, 255];
export const NIGHT: Rgb = [16, 26, 66];
export const GOLD: Rgb = [255, 150, 96];
export const GREY: Rgb = [104, 130, 160];
export const LAMP: Rgb = [255, 208, 120];
