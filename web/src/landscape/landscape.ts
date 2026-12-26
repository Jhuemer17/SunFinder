import { lerp } from '../core/math';
import { draw, FarCache } from './draw';
import { WEATHER, type Environment } from './environment';
import { MAX_WIDTH, PHONE_WIDTH } from './heaven';
import type { Viewport } from './painter';
import type { Scene } from './scene';

/** So hoch wird die Landschaft auf breiten Schirmen gezeichnet; was breiter ist, zeigt mehr Umgebung */
const WIDE_HEIGHT = 700;
const TRAVEL_SECONDS = 1.7;

/** Zeicheneinheiten für eine Fläche in CSS-Pixeln */
export function viewportFor(width: number, height: number): Viewport & { scale: number } {
  const scale = Math.max(Math.min(width / PHONE_WIDTH, height / WIDE_HEIGHT), width / MAX_WIDTH);
  const units = width / scale;
  return { scale, width: units, height: height / scale, origin: (units - PHONE_WIDTH) * 0.6, horizon: units > 520 ? 0.74 : 0.5 };
}

/** Bewegte Landschaft für den Hintergrund, ohne eigene Zeitschleife */
export class Landscape {
  private readonly c: CanvasRenderingContext2D | null;
  private env: Environment = { hour: 10, ...WEATHER.sonne };
  private goal: Environment = { ...this.env };
  private view: Viewport = { width: PHONE_WIDTH, height: 800, origin: 0, horizon: 0.5 };
  /** Gerätepixel je Zeicheneinheit */
  private scale = 1;
  private from?: Scene;
  private to?: Scene;
  private progress = 1;
  private elapsed = 1;
  private direction = 1;
  private camera = 0;
  private time = 40;
  private calm = false;
  private dirty = true;
  private first = true;
  private readonly far = new FarCache();

  /** Auflösung, sinkt auf schwachen Geräten */
  quality = 1;
  /** Wie weit die Landschaft mit dem Blatt nach oben rückt, als Anteil von 0 bis 1 */
  lift = 0;
  /** Bewegung reduzieren: Bild nur bei Änderungen neu zeichnen */
  still = false;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.c = canvas.getContext('2d', { alpha: false });
  }

  resize(): void {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h) return;
    const density = Math.min(window.devicePixelRatio || 1, 2) * this.quality;
    this.canvas.width = Math.round(w * density);
    this.canvas.height = Math.round(h * density);
    const { scale, ...view } = viewportFor(w, h);
    this.view = view;
    this.scale = scale * density;
    this.dirty = true;
  }

  /**
   * Neues Ziel für Licht und Wetter. `turn` bestimmt, wie die Uhrzeit läuft: 1 vorwärts (über Nacht
   * zum nächsten Tag), -1 zurück, 0 auf dem kurzen Weg.
   */
  set(goal: Environment, turn = 0): void {
    // Kleine Änderungen lassen einen laufenden Tageswechsel in Ruhe
    if (turn || Math.abs(goal.hour - this.goal.hour) > 1) {
      this.env.hour = ((this.env.hour % 24) + 24) % 24;
      const gap = goal.hour - this.env.hour;
      if (turn > 0 ? gap < 0 : turn === 0 && gap < -12) this.env.hour -= 24;
      else if (turn < 0 ? gap > 0 : turn === 0 && gap > 12) this.env.hour += 24;
    }
    this.goal = { ...goal };
    if (this.first) this.env = { ...goal };
    this.first = false;
    this.dirty = true;
  }

  /** Fährt zu einer Szene; Richtung 0 wechselt ohne Fahrt */
  go(scene: Scene, direction: number): void {
    if (this.to && this.to.id === scene.id && this.to.land === scene.land) return;
    if (!this.to || !this.from || this.still || !direction) {
      this.from = this.to = scene;
      this.progress = 1;
    } else {
      this.from = this.progress < 0.5 ? this.from : this.to;
      this.to = scene;
      this.progress = 0;
      this.elapsed = 0;
      this.direction = Math.sign(direction);
    }
    this.dirty = true;
  }

  redraw(): void {
    this.dirty = true;
  }

  /** Steht das Bild still und ist nichts mehr zu tun? */
  get idle(): boolean {
    return !this.to || (this.still && !this.dirty);
  }

  frame(dt: number): void {
    if (!this.to || !this.from || this.idle) return;
    const ease = this.still ? 1 : 1 - Math.exp(-dt * 2.4);
    let calm = true;
    for (const key of Object.keys(this.goal) as (keyof Environment)[]) {
      this.env[key] = lerp(this.env[key], this.goal[key], ease);
      if (Math.abs(this.goal[key] - this.env[key]) >= 0.002) calm = false;
    }
    if (this.still) this.progress = 1;
    if (this.progress < 1) {
      calm = false;
      this.elapsed = Math.min(1, this.elapsed + dt / TRAVEL_SECONDS);
      const before = this.progress;
      const p = this.elapsed;
      this.progress = p < 0.5 ? 8 * p ** 4 : 1 - 8 * (1 - p) ** 4;
      this.camera += (this.progress - before) * this.view.width * this.direction;
    }
    if (!calm || this.dirty || !this.calm) this.far.invalidate();
    this.calm = calm;
    this.dirty = false;
    if (!this.still) this.time += dt;
    if (!this.c) return;

    this.far.scale = this.scale;
    this.c.setTransform(this.scale, 0, 0, this.scale, 0, -this.lift * 46 * (this.view.height / 800) * this.scale);
    const journey = { from: this.from, to: this.to, progress: this.progress, direction: this.direction, camera: this.camera };
    draw(this.c, this.view, this.env, journey, this.time, calm ? this.far : null);
  }
}

/** Kleines Standbild für die Trefferliste: Ausschnitt rund um den Horizont */
export function drawThumbnail(canvas: HTMLCanvasElement, scene: Scene, env: Environment): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  const scale = canvas.width / 190;
  c.setTransform(scale, 0, 0, scale, -scale * 150, -scale * 262);
  const journey = { from: scene, to: scene, progress: 1, direction: 1, camera: 0 };
  draw(c, { width: PHONE_WIDTH, height: 800, origin: 0, horizon: 0.5 }, env, journey, 43, null);
}
