import { expect, it, vi } from 'vitest';
import type { WeatherKind } from '../core/symbols';
import { WEATHER } from './environment';
import { drawThumbnail, Landscape, viewportFor } from './landscape';
import { createScene } from './scene';

/** Zeichenfläche, die jeden Aufruf prüft: NaN oder Unendlich wäre im Browser ein leeres Bild */
function checkedCanvas(): { canvas: HTMLCanvasElement; calls: () => number } {
  let calls = 0;
  const canvas = document.createElement('canvas');
  const check = (name: string, args: unknown[]) => {
    calls++;
    for (const a of args.flat()) if (typeof a === 'number' && !Number.isFinite(a)) throw new Error(`${name}(${args.join()})`);
    if (name === 'addColorStop' && /NaN/.test(String(args[1]))) throw new Error(`Farbe ${String(args[1])}`);
    if (name.endsWith('Gradient')) return { addColorStop: (...stop: unknown[]) => check('addColorStop', stop) };
  };
  const context = new Proxy({ canvas } as Record<string, unknown>, {
    get: (t, name: string) => (name in t ? t[name] : (...args: unknown[]) => check(name, args)),
    set: (t, name: string, value) => {
      if (/NaN|undefined/.test(String(value))) throw new Error(`${name} = ${String(value)}`);
      t[name] = value;
      return true;
    },
  });
  HTMLCanvasElement.prototype.getContext = (() => context) as never;
  Object.defineProperties(canvas, { clientWidth: { value: 390 }, clientHeight: { value: 800 } });
  return { canvas, calls: () => calls };
}

const source = (id: string, land: 'natur' | 'haeuser' | 'stadt', elevation = 600) => ({ id, land, elevation, vienna: id === '901' });

it('zeichnet jedes Wetter zu jeder Tageszeit mit gültigen Werten', () => {
  const { canvas, calls } = checkedCanvas();
  for (const scene of [createScene(source('1', 'natur')), createScene(source('2', 'haeuser', 150)), createScene(source('901', 'stadt'))]) {
    for (const kind of Object.keys(WEATHER) as WeatherKind[]) {
      for (const hour of [0, 7.75, 12, 16, 20]) drawThumbnail(canvas, scene, { hour, ...WEATHER[kind] });
    }
  }
  expect(calls()).toBeGreaterThan(1000);
});

it('fährt in beide Richtungen und kommt an', () => {
  const { canvas } = checkedCanvas();
  const land = new Landscape(canvas);
  land.resize();
  land.go(createScene(source('1', 'natur')), 0);
  land.set({ hour: 12, ...WEATHER.sonne });
  for (const [id, direction] of [['901', 1], ['2', -1]] as const) {
    land.go(createScene(source(id, 'stadt')), direction);
    for (let i = 0; i < 60; i++) land.frame(1 / 30);
  }
  land.still = true;
  land.redraw();
  land.frame(0.016);
  expect(land.idle).toBe(true);
});

it('lässt die Uhr beim Tageswechsel vorwärts durch die Nacht laufen und zurück rückwärts', () => {
  const { canvas } = checkedCanvas();
  const land = new Landscape(canvas);
  const hour = () => (land as unknown as { env: { hour: number } }).env.hour;
  land.go(createScene(source('1', 'natur')), 0);
  land.set({ hour: 20, ...WEATHER.regen });
  land.set({ hour: 12.5, ...WEATHER.sonne }, 1);
  const seen: number[] = [];
  for (let i = 0; i < 150; i++) {
    if (i === 20) land.set({ hour: 12.5, ...WEATHER.teils }); // Neues Wetter unterwegs ändert die Richtung nicht
    land.frame(1 / 30);
    seen.push(hour());
  }
  expect(seen.every((h, i) => i === 0 || h >= (seen[i - 1] ?? 0))).toBe(true);
  expect(seen[0]).toBeLessThan(0);
  expect(hour()).toBeCloseTo(12.5);
  land.set({ hour: 20, ...WEATHER.regen }, -1);
  expect(hour()).toBeCloseTo(36.5);
  for (let i = 0; i < 150; i++) land.frame(1 / 30);
  expect(hour()).toBeCloseTo(20);
});

it('gibt jedem Ort immer dieselbe Szene, Wien mit Wahrzeichen', () => {
  expect(createScene(source('7', 'natur'))).toEqual(createScene(source('7', 'natur')));
  const vienna = createScene(source('901', 'stadt'));
  expect(vienna.back.some(i => i.type === 'dom')).toBe(true);
  expect(vienna.front.some(i => i.type === 'wheel')).toBe(true);
  expect(createScene(source('8', 'stadt')).back.some(i => i.type === 'dom')).toBe(false);
});

it('zeigt auf breiten Schirmen mehr statt größer', () => {
  expect(viewportFor(390, 844)).toMatchObject({ scale: 1, width: 390, origin: 0 });
  const wide = viewportFor(1920, 1080);
  expect(wide.scale).toBeLessThan(1.6);
  expect(wide.width).toBeGreaterThan(1200);
  expect(viewportFor(5120, 1440).width).toBeLessThanOrEqual(1700);
  vi.restoreAllMocks();
});
