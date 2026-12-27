import type { Coords } from '../core/geo';
import { clamp, lerp, TAU } from '../core/math';
import { glowImage } from './glow';
import { Occupancy, type TownLabel } from './labels';
import { DEFAULT_BBOX, type MapData } from './mapData';
import { boundsOf, kmPerUnit, limit, project, zoomAt, type MapView, type Point } from './projection';

export interface PinInfo extends Coords {
  text: string;
  selected: boolean;
  /** Positioniertes Element; darin liegt der Knopf mit dem Schild */
  element: HTMLElement;
}

interface Palette {
  outside: string;
  land: string;
  water: string;
  border: string;
  state: string;
  ink: string;
  text: string;
  halo: string;
}

const LIGHT: Palette = {
  outside: '#e3eaf3', land: '#f6f8fb', water: '#4fb0ff', border: 'rgba(8,24,47,.42)', state: 'rgba(8,24,47,.13)',
  ink: 'rgba(8,24,47,.4)', text: '#33435a', halo: 'rgba(246,248,251,.9)',
};
const DARK: Palette = {
  outside: '#111a37', land: '#1a2547', water: '#2f6fd0', border: 'rgba(205,220,255,.42)', state: 'rgba(205,220,255,.13)',
  ink: 'rgba(243,246,253,.42)', text: '#c9d5ee', halo: 'rgba(20,29,58,.9)',
};
const SUN = [255, 200, 58] as const;
const CLEAR = [230, 237, 250] as const;

type Animation =
  | { kind: 'zoom'; scale: number; dx: number; dy: number }
  | { kind: 'fly'; from: MapView; to: MapView; t: number }
  | { kind: 'glide'; vx: number; vy: number };

/** Je Rang: Strichstärke und ab welcher Vergrößerung (Pixel je km) */
const RIVERS = [{ width: 5, from: 0 }, { width: 2.6, from: 0 }, { width: 1.6, from: 1.2 }, { width: 1.2, from: 2.5 }];
const FLY_SECONDS = 0.7;
const KEY_STEP = 70;

/** Selbst gezeichnete Karte mit Gesten. Arbeitet ohne React direkt auf dem DOM. */
export class MapEngine {
  private readonly c: CanvasRenderingContext2D | null;
  private readonly abort = new AbortController();
  private readonly observer: ResizeObserver;
  private readonly reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  private view: MapView = { ...project(47.6, 14), scale: 100 };
  private bounds = boundsOf(DEFAULT_BBOX);
  private width = 0;
  private height = 0;
  private request = 0;
  private last = 0;
  private animation: Animation | null = null;

  private palette = LIGHT;
  private glow: ReturnType<typeof glowImage> = null;
  private shapes: { land: Path2D; borders: Path2D; states: Path2D; lakes: Path2D; rivers: Path2D[] } | null = null;
  private towns: readonly TownLabel[] = [];
  private pins: readonly PinInfo[] = [];
  private home: (Coords & { radius: number }) | null = null;
  private moved = false;

  private readonly pointers = new Map<number, Point>();
  private gesture: { moved: boolean; travelled: number; log: [number, number, number][] } = { moved: false, travelled: 0, log: [] };
  private lastTap: { time: number; x: number; y: number } | null = null;

  constructor(
    private readonly root: HTMLElement,
    private readonly canvas: HTMLCanvasElement,
    private readonly me: HTMLElement,
    /** Meldet, ob der Ausschnitt vom Ausgangsbild abweicht */
    private readonly onMoved: (moved: boolean) => void,
  ) {
    this.c = canvas.getContext('2d');
    const { signal } = this.abort;
    root.addEventListener('pointerdown', e => this.down(e), { signal });
    root.addEventListener('pointermove', e => this.move(e), { signal });
    root.addEventListener('pointerup', e => this.up(e), { signal });
    root.addEventListener('pointercancel', e => this.up(e), { signal });
    root.addEventListener('wheel', e => this.wheel(e), { passive: false, signal });
    root.addEventListener('keydown', e => this.key(e), { signal });
    root.addEventListener('click', e => {
      if (!this.gesture.moved) return;
      e.stopPropagation();
      e.preventDefault();
    }, { capture: true, signal });
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(root);
    this.resize();
  }

  destroy(): void {
    cancelAnimationFrame(this.request);
    this.observer.disconnect();
    this.abort.abort();
  }

  setData(data: MapData): void {
    const path = (lines: [number, number][][], close = false) => {
      const p = new Path2D();
      for (const line of lines) {
        line.forEach(([lon, lat], i) => {
          const { x, y } = project(lat, lon);
          if (i) p.lineTo(x, y);
          else p.moveTo(x, y);
        });
        if (close) p.closePath();
      }
      return p;
    };
    this.bounds = boundsOf(data.bbox);
    this.shapes = {
      land: path(data.austria, true),
      borders: path(data.borders),
      states: path(data.states),
      lakes: path(data.lakes.flatMap(l => l.rings), true),
      rivers: [1, 2, 3, 4].map(rank => path(data.rivers.filter(r => r.rank === rank).map(r => r.line))),
    };
    this.view = this.limited(this.view);
    this.draw();
  }

  setTheme(dark: boolean): void {
    this.palette = dark ? DARK : LIGHT;
    this.draw();
  }

  setGlow(grid: Float32Array, evening: boolean): void {
    this.glow = glowImage(grid, evening ? CLEAR : SUN);
    this.draw();
  }

  setTowns(towns: readonly TownLabel[]): void {
    this.towns = towns;
    this.draw();
  }

  setPins(pins: readonly PinInfo[]): void {
    this.pins = pins;
    this.draw();
  }

  /** Ausgangsbild: der ganze Umkreis um den eigenen Ort */
  setHome(home: Coords & { radius: number }): void {
    const before = this.home;
    this.home = home;
    if (before && before.lat === home.lat && before.lon === home.lon && before.radius === home.radius) return;
    const sameSpot = before && Math.abs(before.lat - home.lat) + Math.abs(before.lon - home.lon) < 0.3;
    this.recenter(!sameSpot);
  }

  private setMoved(moved: boolean): void {
    this.moved = moved;
    this.onMoved(moved);
  }

  recenter(jump = false): void {
    const to = this.homeView();
    if (!to) return;
    this.setMoved(false);
    if (jump || this.reduced.matches) {
      this.animation = null;
      this.view = to;
      this.draw();
    } else {
      this.animate({ kind: 'fly', from: this.view, to, t: 0 });
    }
  }

  zoomBy(factor: number, dx = 0, dy = 0): void {
    const current = this.animation?.kind === 'zoom' ? this.animation.scale : this.view.scale;
    // Schon hier begrenzen, sonst "sammelt" sich Zoom jenseits der Grenze an
    const { scale } = this.limited({ ...this.view, scale: current * factor });
    this.setMoved(true);
    if (this.reduced.matches) this.show(zoomAt(this.view, scale, dx, dy));
    else this.animate({ kind: 'zoom', scale, dx, dy });
  }

  private limited(view: MapView): MapView {
    return this.width ? limit(view, this.bounds, this.width, this.height) : view;
  }

  private homeView(): MapView | null {
    if (!this.home) return null;
    const { lat, lon, radius } = this.home;
    const scale = ((Math.min(this.width, this.height) / 2 - 16) / radius) * kmPerUnit(lat);
    return this.limited({ ...project(lat, lon), scale });
  }

  private resize(): void {
    const { clientWidth: w, clientHeight: h } = this.root;
    if (!w || !h) return;
    this.width = w;
    this.height = h;
    const density = Math.min(window.devicePixelRatio || 1, 3);
    this.canvas.width = Math.round(w * density);
    this.canvas.height = Math.round(h * density);
    // Das Ausgangsbild passt sich der neuen Größe an, ein selbst gewählter Ausschnitt bleibt
    const start = this.moved ? null : this.homeView();
    if (start) this.animation = null;
    this.view = start ?? this.limited(this.view);
    this.paint();
  }

  private show(view: MapView): void {
    this.view = this.limited(view);
    this.draw();
  }

  private animate(animation: Animation): void {
    this.animation = animation;
    this.draw();
  }

  private draw(): void {
    this.request ||= requestAnimationFrame(this.frame);
  }

  private readonly frame = (time: number) => {
    this.request = 0;
    const dt = this.last ? Math.min(0.05, (time - this.last) / 1000) : 0.016;
    this.last = time;
    this.step(dt);
    this.paint();
    if (this.animation) this.draw();
    else this.last = 0;
  };

  private step(dt: number): void {
    const a = this.animation;
    if (!a) return;
    if (a.kind === 'zoom') {
      const near = Math.abs(Math.log(a.scale / this.view.scale)) < 0.002;
      const scale = near ? a.scale : this.view.scale * (a.scale / this.view.scale) ** (1 - Math.exp(-dt * 14));
      this.view = this.limited(zoomAt(this.view, scale, a.dx, a.dy));
      if (near) this.animation = null;
    } else if (a.kind === 'fly') {
      a.t = Math.min(1, a.t + dt / FLY_SECONDS);
      const e = 1 - (1 - a.t) ** 4;
      this.view = this.limited({
        x: lerp(a.from.x, a.to.x, e),
        y: lerp(a.from.y, a.to.y, e),
        scale: a.from.scale * (a.to.scale / a.from.scale) ** e,
      });
      if (a.t === 1) this.animation = null;
    } else {
      this.view = this.limited({ ...this.view, x: this.view.x - (a.vx * dt) / this.view.scale, y: this.view.y - (a.vy * dt) / this.view.scale });
      const slow = Math.exp(-dt * 5);
      a.vx *= slow;
      a.vy *= slow;
      if (Math.hypot(a.vx, a.vy) < 8) this.animation = null;
    }
  }

  // ---------- Gesten ----------

  private at(e: { clientX: number; clientY: number }): Point {
    const box = this.root.getBoundingClientRect();
    return { x: e.clientX - box.left - this.width / 2, y: e.clientY - box.top - this.height / 2 };
  }

  private down(e: PointerEvent): void {
    if (e.button !== 0 || (e.target as Element).closest('.zoom')) return;
    this.pointers.set(e.pointerId, this.at(e));
    if (this.pointers.size === 1) this.gesture = { moved: false, travelled: 0, log: [] };
    this.animation = null;
  }

  private move(e: PointerEvent): void {
    const before = this.pointers.get(e.pointerId);
    if (!before) return;
    const now = this.at(e);
    const g = this.gesture;
    g.travelled += Math.hypot(now.x - before.x, now.y - before.y);
    if (!g.moved) {
      if (this.pointers.size === 1 && g.travelled < 5) return;
      g.moved = true;
      this.setMoved(true);
    }
    // Erst ab echter Bewegung fangen, sonst käme ein Tipp nie beim Schild an
    if (!this.root.hasPointerCapture(e.pointerId)) this.root.setPointerCapture(e.pointerId);

    const other = [...this.pointers].find(([id]) => id !== e.pointerId)?.[1];
    if (other) {
      const spread = Math.hypot(now.x - other.x, now.y - other.y) / Math.max(1, Math.hypot(before.x - other.x, before.y - other.y));
      const mid = { x: (now.x + other.x) / 2, y: (now.y + other.y) / 2 };
      const { scale } = this.limited({ ...this.view, scale: this.view.scale * spread });
      const zoomed = zoomAt(this.view, scale, mid.x, mid.y);
      this.show({ ...zoomed, x: zoomed.x - (now.x - before.x) / 2 / scale, y: zoomed.y - (now.y - before.y) / 2 / scale });
      g.log = [];
    } else {
      this.show({ ...this.view, x: this.view.x - (now.x - before.x) / this.view.scale, y: this.view.y - (now.y - before.y) / this.view.scale });
      g.log.push([performance.now(), now.x, now.y]);
      if (g.log.length > 5) g.log.shift();
    }
    this.pointers.set(e.pointerId, now);
  }

  private up(e: PointerEvent): void {
    if (!this.pointers.delete(e.pointerId) || this.pointers.size) return;
    const g = this.gesture;
    const time = performance.now();
    if (g.moved) {
      const first = g.log[0];
      const last = g.log[g.log.length - 1];
      if (first && last && time - last[0] < 60 && last[0] > first[0] && !this.reduced.matches) {
        const seconds = (last[0] - first[0]) / 1000;
        this.animate({ kind: 'glide', vx: (last[1] - first[1]) / seconds, vy: (last[2] - first[2]) / seconds });
      }
      // Der Klick nach dem Loslassen kommt sofort, danach zählt wieder jeder Tipp
      setTimeout(() => (g.moved = false), 60);
      return;
    }
    if (e.type === 'pointercancel' || (e.target as Element).closest('button')) return;
    const { x, y } = this.at(e);
    const tap = this.lastTap;
    if (tap && time - tap.time < 320 && Math.hypot(x - tap.x, y - tap.y) < 30) {
      this.lastTap = null;
      this.zoomBy(2, x, y);
    } else {
      this.lastTap = { time, x, y };
    }
  }

  private wheel(e: WheelEvent): void {
    e.preventDefault();
    const { x, y } = this.at(e);
    const lines = e.deltaMode === 1 ? 24 : 1;
    this.zoomBy(Math.exp(clamp(-e.deltaY * lines * (e.ctrlKey ? 0.01 : 0.002), -0.7, 0.7)), x, y);
  }

  private key(e: KeyboardEvent): void {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const pan = (dx: number, dy: number) => {
      this.animation = null;
      this.setMoved(true);
      this.show({ ...this.view, x: this.view.x + dx / this.view.scale, y: this.view.y + dy / this.view.scale });
    };
    const actions: Record<string, () => void> = {
      ArrowLeft: () => pan(-KEY_STEP, 0),
      ArrowRight: () => pan(KEY_STEP, 0),
      ArrowUp: () => pan(0, -KEY_STEP),
      ArrowDown: () => pan(0, KEY_STEP),
      '+': () => this.zoomBy(1.6),
      '=': () => this.zoomBy(1.6),
      '-': () => this.zoomBy(1 / 1.6),
      '0': () => this.recenter(),
      Home: () => this.recenter(),
    };
    const action = actions[e.key];
    if (!action) return;
    e.preventDefault();
    action();
  }

  // ---------- Zeichnen ----------

  private screen(p: Point): Point {
    return { x: (p.x - this.view.x) * this.view.scale + this.width / 2, y: (p.y - this.view.y) * this.view.scale + this.height / 2 };
  }

  private paint(): void {
    if (!this.width) return;
    const taken = this.placePins();
    const c = this.c;
    if (!c) return;
    const { palette, view, width, height } = this;
    const density = this.canvas.width / width;
    const reset = () => c.setTransform(density, 0, 0, density, 0, 0);
    reset();
    c.fillStyle = this.shapes ? palette.outside : palette.land;
    c.fillRect(0, 0, width, height);

    const s = view.scale;
    const pxPerKm = s / kmPerUnit(47.5);
    const world = () => c.setTransform(s * density, 0, 0, s * density, (width / 2 - view.x * s) * density, (height / 2 - view.y * s) * density);
    const stroke = (path: Path2D, color: string, px: number) => {
      c.strokeStyle = color;
      c.lineWidth = px / s;
      c.stroke(path);
    };
    world();
    c.lineCap = c.lineJoin = 'round';
    if (this.shapes) {
      c.fillStyle = palette.land;
      c.fill(this.shapes.land);
    }
    if (this.glow) {
      const { canvas, area } = this.glow;
      c.save();
      if (this.shapes) c.clip(this.shapes.land);
      c.imageSmoothingEnabled = true;
      c.imageSmoothingQuality = 'high';
      c.drawImage(canvas, area.minX, area.minY, area.maxX - area.minX, area.maxY - area.minY);
      c.restore();
    }
    if (this.shapes) {
      const { states, borders, rivers, lakes } = this.shapes;
      const grow = clamp(Math.sqrt(pxPerKm / 3), 0.6, 1.7);
      stroke(states, palette.state, 1.2);
      rivers.forEach((river, i) => {
        const style = RIVERS[i];
        if (style && pxPerKm > style.from) stroke(river, palette.water, style.width * grow);
      });
      c.fillStyle = palette.water;
      c.fill(lakes, 'evenodd');
      stroke(borders, palette.border, 1.6);
    }
    reset();
    this.paintRing(c);
    this.paintTowns(c, taken, pxPerKm);
  }

  private paintRing(c: CanvasRenderingContext2D): void {
    if (!this.home) return;
    const { lat, lon, radius } = this.home;
    const center = this.screen(project(lat, lon));
    c.strokeStyle = this.palette.ink;
    c.lineWidth = 1.5;
    c.setLineDash([1, 7]);
    c.beginPath();
    c.arc(center.x, center.y, (radius / kmPerUnit(lat)) * this.view.scale, 0, TAU);
    c.stroke();
    c.setLineDash([]);
  }

  private paintTowns(c: CanvasRenderingContext2D, taken: Occupancy, pxPerKm: number): void {
    const { palette, width, height } = this;
    c.font = `600 12px ${getComputedStyle(this.root).fontFamily}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineJoin = 'round';
    let drawn = 0;
    for (const town of this.towns) {
      if (drawn >= 36) break;
      if (pxPerKm < town.from || pxPerKm >= town.to) continue;
      const { x, y } = this.screen(town);
      if (x < 8 || y < 12 || x > width - 8 || y > height - 10) continue;
      const w = c.measureText(town.name).width;
      const spots = [{ x, y: y + 13 }, { x, y: y - 13 }, { x: x + w / 2 + 8, y }, { x: x - w / 2 - 8, y }];
      const dot = { x, y, w: 8, h: 8 };
      const spot = spots.find(p => {
        const inside = p.x - w / 2 > 4 && p.x + w / 2 < width - 4 && p.y < height - 10;
        return inside && taken.isFree(dot) && taken.isFree({ ...p, w: w + 8, h: 16 });
      });
      if (!spot) continue;
      taken.add(dot);
      taken.add({ ...spot, w: w + 8, h: 16 });
      drawn++;
      c.fillStyle = palette.text;
      c.beginPath();
      c.arc(x, y, 2.2, 0, TAU);
      c.fill();
      c.strokeStyle = palette.halo;
      c.lineWidth = 3.5;
      c.strokeText(town.name, spot.x, spot.y);
      c.fillText(town.name, spot.x, spot.y);
    }
  }

  /** Ein Schild gibt es nur, wenn es weder Punkte noch andere Schilder verdeckt */
  private placePins(): Occupancy {
    const { width: W, height: H } = this;
    const put = (element: HTMLElement, { x, y }: Point) => {
      element.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
      element.style.visibility = x < -12 || y < -12 || x > W + 12 || y > H + 12 ? 'hidden' : '';
    };
    const points = this.pins.map(pin => this.screen(project(pin.lat, pin.lon)));
    const taken = new Occupancy();
    const dots = new Occupancy();
    if (this.home) {
      const me = this.screen(project(this.home.lat, this.home.lon));
      put(this.me, me);
      dots.add({ ...me, w: 20, h: 20 });
      taken.add({ ...me, w: 20, h: 20 });
    }
    const order = this.pins.map((pin, i) => ({ pin, at: points[i] as Point })).sort((a, b) => Number(b.pin.selected) - Number(a.pin.selected));
    for (const { at } of order) dots.add({ ...at, w: 20, h: 20 });
    const chips = new Occupancy();
    // Unter den Knöpfen rechts und dem Quellenhinweis links stehen keine Ortsnamen
    taken.add({ x: W - 32, y: H - 100, w: 56, h: 160 });
    taken.add({ x: 88, y: H - 16, w: 168, h: 28 });
    for (const { pin, at } of order) {
      put(pin.element, at);
      taken.add({ ...at, w: 22, h: 22 });
      const w = pin.text.length * 8.4 + 22;
      const chip = { x: clamp(at.x, w / 2 + 6, Math.max(w / 2 + 6, W - w / 2 - 6)), y: at.y - 28, w, h: 30 };
      const free = pin.selected || (chips.isFree({ ...chip, w: w + 6, h: 34 }) && dots.isFree(chip));
      pin.element.style.setProperty('--dx', `${(chip.x - at.x).toFixed(1)}px`);
      pin.element.toggleAttribute('data-chip', free);
      if (!free) continue;
      chips.add(chip);
      taken.add(chip);
    }
    return taken;
  }
}
