import { clamp, TAU } from '../core/math';
import type { LandscapeType } from '../data/types';
import { hex, type Rgb } from './color';
import { hash, rng } from './random';

export interface Tree {
  x: number;
  scale: number;
  kind: 'pine' | 'round';
  phase: number;
}

export interface House {
  type: 'house';
  x: number;
  scale: number;
  width: number;
  height: number;
  wall: Rgb;
  roof: Rgb;
  smoke: boolean;
  phase: number;
}

export interface Tower {
  type: 'tower';
  x: number;
  width: number;
  height: number;
  color: Rgb;
  radius: number;
  seed: number;
  /** Fensterflächen, beim ersten Zeichnen angelegt */
  lit?: Path2D;
  unlit?: Path2D;
}

export type Item = House | Tower | { type: 'hut' | 'lake' | 'church' | 'dom' | 'wheel'; x: number };

/**
 * Feste, zum Ort gehörende Anordnung. Die Mitte liegt bei x = 0 bis 390, wo auch die
 * Wahrzeichen stehen. Breite Bildschirme zeigen links und rechts davon mehr.
 */
export interface Scene {
  id: string;
  land: LandscapeType;
  altitude: number;
  seed: number;
  peaks: { x: number; height: number; width: number }[];
  /** hintere und vordere Baumreihe */
  trees: [Tree[], Tree[]];
  back: Item[];
  front: Item[];
}

export interface SceneSource {
  id: string;
  land: LandscapeType;
  elevation: number;
  vienna: boolean;
}

/** Reicht auch auf sehr breiten Bildschirmen über den Rand hinaus, damit die Fahrt keine Lücken zeigt */
const FROM = -1700;
const TO = 1900;

const WALLS = ['#fff3dc', '#ffdcc4', '#f3f7fc', '#fffaf0', '#ffe59a'].map(hex);
const ROOFS = ['#e4532f', '#c63f2b', '#97412f', '#dc7230'].map(hex);
const TONES_BACK = ['#5c93dc', '#6fa5ea', '#8189e2', '#4aa8cf', '#8fb2ec'].map(hex);
const TONES_FRONT = ['#2b68c2', '#3c7ad6', '#5a62cc', '#1f8cb4', '#5a86dc'].map(hex);

export function createScene({ id, land, elevation, vienna }: SceneSource): Scene {
  const key = id + land;
  const base = rng(hash(key));
  const altitude = clamp((elevation - 180) / 750);
  const scene: Scene = { id, land, altitude, seed: base() * 100, peaks: [], trees: [[], []], back: [], front: [] };

  // Jede Reihe hat ihren eigenen Zufall und wächst von der Mitte nach außen
  const row = (name: string, gap: number, jitter: number, place: (x: number, r: () => number) => void) => {
    const right = rng(hash(`${key}/${name}/r`));
    for (let x = -200; x < TO; x += gap + right() * jitter) place(x, right);
    const left = rng(hash(`${key}/${name}/l`));
    for (let x = -200 - gap - left() * jitter; x > FROM; x -= gap + left() * jitter) place(x, left);
  };
  const pick = (list: Rgb[], r: () => number) => list[Math.floor(r() * list.length)] as Rgb;
  const tree = (line: 0 | 1, x: number, scale: number, kind: Tree['kind'], r: () => number) =>
    scene.trees[line].push({ x, scale, kind, phase: r() * TAU });

  row('peaks', 70, 50, (x, r) =>
    scene.peaks.push({ x, height: 24 + 34 * r() + altitude * (60 + 85 * r()), width: 46 + 34 * r() + altitude * 16 }),
  );

  if (land === 'natur') {
    row('wood', 13, 17, (x, r) => tree(0, x, 0.5 + r() * 0.35, 'pine', r));
    row('trees', 26, 46, (x, r) => {
      const scale = 0.95 + r() * 0.65;
      const kind = r() < 0.78 ? 'pine' : 'round';
      if ((x < 92 || x > 168) && (x < 205 || x > 335)) tree(1, x, scale, kind, r);
    });
    scene.front.push({ type: 'hut', x: 128 }, { type: 'lake', x: 272 });
  } else if (land === 'haeuser') {
    const house = (list: Item[], x: number, scale: number, r: () => number) =>
      list.push({
        type: 'house', x, scale, width: 38 + r() * 14, height: 24 + r() * 10,
        wall: pick(WALLS, r), roof: pick(ROOFS, r), smoke: r() < 0.45, phase: r() * 5,
      });
    row('houses0', 42, 24, (x, r) => Math.abs(x - 236) > 34 && house(scene.back, x, 0.68, r));
    row('houses1', 66, 36, (x, r) => house(scene.front, x, 1, r));
    scene.back.push({ type: 'church', x: 236 });
    row('trees0', 34, 44, (x, r) => tree(0, x, 0.5 + r() * 0.3, r() < 0.6 ? 'round' : 'pine', r));
    row('trees1', 60, 60, (x, r) => tree(1, x, 0.8 + r() * 0.4, 'round', r));
  } else {
    const tower = (list: Item[], tones: Rgb[], x: number, width: number, height: number, r: () => number) =>
      list.push({ type: 'tower', x, width, height, color: pick(tones, r), radius: 5 + r() * 9, seed: Math.floor(r() * 1000) });
    row('towers0', 27, 9, (x, r) => tower(scene.back, TONES_BACK, x, 24 + r() * 12, 46 + r() * 62, r));
    if (vienna) scene.back.push({ type: 'dom', x: 92 });
    row('towers1', 38, 16, (x, r) => {
      if (!vienna || Math.abs(x - 292) > 58) tower(scene.front, TONES_FRONT, x, 30 + r() * 14, 26 + r() * 44, r);
    });
    if (vienna) scene.front.push({ type: 'wheel', x: 294 });
    row('trees', 24, 30, (x, r) => tree(1, x, 0.5 + r() * 0.3, 'round', r));
  }
  return scene;
}

const scenes = new Map<string, Scene>();

export function sceneOf(source: SceneSource): Scene {
  let scene = scenes.get(source.id);
  if (!scene) scenes.set(source.id, (scene = createScene(source)));
  return scene;
}
