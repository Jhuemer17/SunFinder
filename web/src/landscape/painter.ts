import { smooth } from '../core/math';
import { css, GOLD, GREY, LAMP, mix, NIGHT, WHITE, type Rgb } from './color';
import { skyOf, type Environment, type Sky } from './environment';

/** Sichtbarer Ausschnitt in Zeicheneinheiten. Am Handy ist er 390 breit, auf großen Bildschirmen mehr. */
export interface Viewport {
  width: number;
  height: number;
  /** Verschiebung der Szene, damit die Wahrzeichen auf breiten Bildschirmen neben dem Blatt stehen */
  origin: number;
  /** Lage des Horizonts als Anteil der Höhe: am Handy über dem Blatt, auf breiten Schirmen tiefer */
  horizon: number;
}

/** Gemeinsamer Zustand eines gezeichneten Bildes */
export class Painter {
  readonly sky: Sky;
  readonly horizon: number;
  /** Bezugshöhe für alles am Himmel, damit es mit dem Horizont mitwandert */
  readonly skyHeight: number;
  /** Wie stark Fenster leuchten */
  readonly glow: number;

  constructor(
    public c: CanvasRenderingContext2D,
    readonly view: Viewport,
    readonly env: Environment,
    readonly time: number,
  ) {
    this.sky = skyOf(env);
    this.horizon = view.height * view.horizon;
    this.skyHeight = this.horizon * 2;
    this.glow = smooth(0.25, 0.8, Math.max(this.sky.night, this.sky.grey * 0.42));
  }

  /** Farbe im aktuellen Licht: Schnee, Dunst, Grau, Abendgold und Nacht */
  tint(color: Rgb, haze: number, snow = 0): Rgb {
    const { bottom, grey, gold, night } = this.sky;
    return mix(mix(mix(mix(mix(color, WHITE, snow * this.env.cover), bottom, haze), GREY, grey * 0.16), GOLD, gold * 0.15), NIGHT, night * 0.6);
  }

  vertical(y0: number, y1: number, from: string, to: string): CanvasGradient {
    const g = this.c.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, from);
    g.addColorStop(1, to);
    return g;
  }

  roundRect(x: number, y: number, w: number, h: number, radius: number | number[]): void {
    this.c.beginPath();
    this.c.roundRect(x, y, w, h, radius);
    this.c.fill();
  }

  circle(x: number, y: number, r: number): void {
    this.c.beginPath();
    this.c.arc(x, y, r, 0, Math.PI * 2);
    this.c.fill();
  }

  /** Fenster, das bei Dunkelheit leuchtet */
  window(x: number, y: number, w: number, h: number, on: number, wall: Rgb): void {
    this.c.fillStyle = css(mix(mix(wall, [70, 100, 140], 0.42), LAMP, on * this.glow));
    this.roundRect(x, y, w, h, 2);
  }
}
