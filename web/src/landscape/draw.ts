import { lerp, smooth, TAU } from '../core/math';
import type { LandscapeType } from '../data/types';
import { css, hex, mix, WHITE, type Rgb } from './color';
import type { Environment } from './environment';
import { paintBirds, paintClouds, paintPrecipitation, paintSky } from './heaven';
import { paintItem, treePainter } from './objects';
import { Painter, type Viewport } from './painter';
import type { Item, Scene } from './scene';

/** Fahrt von Szene `from` nach `to`; bei progress 1 steht die Landschaft */
export interface Journey {
  from: Scene;
  to: Scene;
  progress: number;
  direction: number;
  camera: number;
}

/** Zwischenspeicher für die fernen Ebenen, solange sich das Licht nicht ändert */
export class FarCache {
  private readonly slots: { canvas: HTMLCanvasElement; valid: boolean }[] = [];
  scale = 1;

  invalidate(): void {
    for (const slot of this.slots) slot.valid = false;
  }

  paint(index: number, p: Painter, paintLayer: () => void): void {
    const slot = (this.slots[index] ??= { canvas: document.createElement('canvas'), valid: false });
    const { canvas } = slot;
    const main = p.c;
    if (!slot.valid) {
      if (canvas.width !== main.canvas.width || canvas.height !== main.canvas.height) {
        canvas.width = main.canvas.width;
        canvas.height = main.canvas.height;
      }
      const layer = canvas.getContext('2d');
      if (!layer) return paintLayer();
      layer.setTransform(1, 0, 0, 1, 0, 0);
      layer.clearRect(0, 0, canvas.width, canvas.height);
      layer.setTransform(this.scale, 0, 0, this.scale, 0, 0);
      p.c = layer;
      paintLayer();
      p.c = main;
      slot.valid = true;
    }
    const h = Math.min(canvas.height, Math.ceil((p.horizon + 60) * this.scale));
    main.drawImage(canvas, 0, 0, canvas.width, h, 0, 0, canvas.width / this.scale, h / this.scale);
  }
}

const GREEN: Record<LandscapeType, [Rgb, Rgb, Rgb, Rgb]> = {
  natur: [hex('#62c152'), hex('#3fa83f'), hex('#36a03c'), hex('#187a30')],
  haeuser: [hex('#8ed04a'), hex('#5fb83a'), hex('#55b038'), hex('#2a8a30')],
  stadt: [hex('#7cc95c'), hex('#54b246'), hex('#48aa42'), hex('#268637')],
};

const wave = (x: number, k: number, f: number) => Math.sin(x * f + k) + 0.45 * Math.sin(x * f * 2.2 + k * 1.7);
/** So weit ragen Dinge höchstens über ihren Mittelpunkt hinaus */
const OVERHANG = 80;

type PaintPart = (scene: Scene, from: number, to: number, edge: (x: number) => number, visible: (o: { x: number }) => boolean) => void;

export function draw(c: CanvasRenderingContext2D, view: Viewport, env: Environment, journey: Journey, time: number, far: FarCache | null): void {
  const p = new Painter(c, view, env, time);
  const { sky, horizon: G } = p;
  const { from: A, to: B, progress: e, direction, camera } = journey;
  const { width: W, height: H, origin } = view;

  paintSky(p);
  paintClouds(p, camera);
  paintBirds(p);

  // Jede Ebene fährt unterschiedlich weit: vorne schneller, hinten langsamer.
  // Beide Szenen treffen sich an einer Naht außerhalb des Bildes, dort läuft das Gelände flach zusammen.
  const layer = (distance: number, paint: PaintPart) => {
    const part = (scene: Scene, shift: number, min: number, max: number, edge: (x: number) => number) => {
      const from = Math.max(min, Math.floor((-origin - shift - OVERHANG) / 8) * 8);
      const to = Math.min(max, W - origin - shift + OVERHANG);
      if (to <= from) return;
      p.c.save();
      p.c.translate(origin + shift, 0);
      paint(scene, from, to, edge, o => o.x > from && o.x < to);
      p.c.restore();
    };
    if (e >= 1) return part(B, 0, -Infinity, Infinity, () => 1);
    const travel = W * distance * direction;
    const half = (W * (distance - 1)) / 2;
    const right = W + half - origin;
    const left = -half - origin;
    const seam = (x0: number) => (x: number) => smooth(0, 120, Math.abs(x - x0));
    if (direction > 0) {
      part(A, -e * travel, -Infinity, right, seam(right));
      part(B, (1 - e) * travel, left, Infinity, seam(left));
    } else {
      part(A, -e * travel, left, Infinity, seam(left));
      part(B, (1 - e) * travel, -Infinity, right, seam(right));
    }
  };

  const ground = (height: (x: number) => number, from: number, to: number, fill: CanvasGradient) => {
    const ctx = p.c;
    ctx.beginPath();
    ctx.moveTo(from - 0.6, H + 90);
    ctx.lineTo(from - 0.6, height(from));
    for (let x = from + 8; x < to; x += 8) ctx.lineTo(x, height(x));
    ctx.lineTo(to + 0.6, height(to));
    ctx.lineTo(to + 0.6, H + 90);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  };

  const mist = (y: number, h: number, alpha: number, k: number) => {
    if (alpha < 0.01) return;
    const color = mix(mix(sky.bottom, WHITE, 0.35 * (1 - sky.night)), sky.mid, 0.15);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, css(color, alpha));
    g.addColorStop(0.55, css(color, alpha * 0.55));
    g.addColorStop(1, css(color, 0));
    const banks = Math.max(3, Math.ceil(W / 150) + 1);
    for (let i = 0; i < banks; i++) {
      c.save();
      c.translate(W / 2 + Math.sin(time * 0.09 + i * 2 + k) * 120 + (i - (banks - 1) / 2) * 150, y);
      c.scale(260, h);
      c.fillStyle = g;
      c.beginPath();
      c.arc(0, 0, 1, 0, TAU);
      c.fill();
      c.restore();
    }
  };

  const tone = (i: 0 | 1 | 2 | 3) => mix(GREEN[A.land][i], GREEN[B.land][i], e);
  const cached = (index: number, paint: () => void) => (far ? far.paint(index, p, paint) : paint());

  cached(0, () => layer(1, (scene, from, to, edge) => {
    const base = G - 6;
    const near = scene.peaks.filter(peak => peak.x > from - 260 && peak.x < to + 260);
    const height = (x: number) => {
      let sum = 0;
      for (const peak of near) sum += (peak.height * Math.exp(-(((x - peak.x) / peak.width) ** 2))) ** 4;
      return base - sum ** 0.25 * edge(x);
    };
    const altitude = lerp(A.altitude, B.altitude, e);
    const rock = mix([104, 152, 222], [70, 112, 190], altitude);
    const top = base - 34 - altitude * 130;
    ground(height, from, to, p.vertical(top, base, css(p.tint(rock, 0.12, 0.8)), css(p.tint(rock, 0.4, 0.5))));
    if (scene.altitude > 0.3) {
      const snow = smooth(0.3, 0.8, scene.altitude) * (1 - sky.night * 0.45);
      const white = p.tint(WHITE, 0.05);
      ground(height, from, to, p.vertical(top, top + 74, css(white, snow), css(white, 0)));
    }
  }));
  mist(G - 34, 62, env.fog * 0.8, 0);

  cached(1, () => layer(1.25, (scene, from, to, edge, visible) => {
    const height = (x: number) => G - 12 + wave(x, scene.seed, 0.011) * 7 * edge(x);
    for (const item of scene.back) if (visible(item)) paintItem(p, item, height(item.x), 0.14);
    ground(height, from, to, p.vertical(G - 24, G + 50, css(p.tint(tone(0), 0.1, 0.9)), css(p.tint(tone(1), 0.05, 0.8))));
    const tree = treePainter(p, 0.1);
    for (const t of scene.trees[0]) if (visible(t)) tree(t, height(t.x) + 3);
  }));
  mist(G + 2, 44, env.fog * 0.7, 3);

  layer(1.75, (scene, from, to, edge, visible) => {
    const height = (x: number) => G + 20 + wave(x, scene.seed + 9, 0.009) * 5 * edge(x);
    const items = scene.front.filter(visible);
    const city = scene.land === 'stadt';
    const put = (item: Item, dy: number, haze: number) => paintItem(p, item, height(item.x) + dy, haze);
    // In der Stadt stehen die Häuser hinter der Wiese, sonst darauf
    if (city) for (const item of items) put(item, 0, 0.02);
    ground(height, from, to, p.vertical(G + 8, G + 190, css(p.tint(tone(2), 0, 0.95)), css(p.tint(tone(3), 0, 0.75))));
    if (!city) {
      for (const item of items) if (item.type === 'lake') put(item, 1, 0);
      for (const item of items) if (item.type !== 'lake') put(item, 1, 0);
    }
    const tree = treePainter(p, 0);
    for (const t of scene.trees[1]) if (visible(t)) tree(t, height(t.x) + (city ? 7 : 5));
  });
  mist(G + 48, 60, env.fog * 0.75, 6);

  paintPrecipitation(p, camera);
}
