import type { Environment } from '../landscape/environment';
import { Landscape } from '../landscape/landscape';
import type { Scene } from '../landscape/scene';
import { FrameBudget } from './physics';
import { Sheet, type Detent, type SheetElements, type SheetKind } from './sheet';

/** Verbindet Landschaft und Blatt mit einer gemeinsamen Zeitschleife. Sie ruht, wenn sich nichts bewegt. */
export class Stage {
  readonly landscape: Landscape;
  readonly sheet: Sheet;
  private readonly budget = new FrameBudget();
  private readonly reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  private readonly abort = new AbortController();
  private readonly observer: ResizeObserver;
  private request = 0;
  private last = 0;
  private skipped = 0;

  constructor(canvas: HTMLCanvasElement, elements: SheetElements, onDismiss: () => void) {
    this.landscape = new Landscape(canvas);
    this.sheet = new Sheet(elements, { wake: () => this.wake(), dismiss: onDismiss });
    const { signal } = this.abort;
    this.applyMotionPreference();
    this.reduced.addEventListener('change', () => this.applyMotionPreference(), { signal });
    document.addEventListener('visibilitychange', () => (document.hidden ? this.sleep() : this.wake()), { signal });
    this.observer = new ResizeObserver(() => {
      this.landscape.resize();
      this.landscape.frame(0); // sofort neu zeichnen, sonst blitzt eine leere Fläche auf
      this.sheet.settle();
    });
    this.observer.observe(canvas);
    this.observer.observe(elements.column);
    this.landscape.resize();
  }

  destroy(): void {
    this.sleep();
    this.observer.disconnect();
    this.abort.abort();
    this.sheet.destroy();
  }

  show(kind: SheetKind, detent: Detent): void {
    this.sheet.show(kind, detent);
  }

  paint(scene: Scene, env: Environment, direction: number, turn = 0): void {
    this.landscape.go(scene, direction);
    this.landscape.set(env, turn);
    this.wake();
  }

  private applyMotionPreference(): void {
    this.landscape.still = this.sheet.still = this.reduced.matches;
    this.landscape.redraw();
    this.wake();
  }

  private sleep(): void {
    cancelAnimationFrame(this.request);
    this.request = 0;
    this.last = 0;
  }

  wake(): void {
    if (this.request || document.hidden) return;
    this.request = requestAnimationFrame(this.loop);
  }

  private readonly loop = (time: number) => {
    const elapsed = this.last ? (time - this.last) / 1000 : 0.016;
    const dt = Math.min(0.1, Math.max(0, elapsed));
    this.last = time;
    if (this.budget.sample(elapsed)) {
      this.landscape.quality = this.budget.quality;
      this.landscape.resize();
    }

    this.sheet.frame(dt);
    if (this.landscape.lift !== this.sheet.openness) {
      this.landscape.lift = this.sheet.openness;
      if (this.landscape.still) this.landscape.redraw();
    }
    // Bei ganz offenem Blatt reicht der Landschaft die halbe Bildrate
    this.skipped += dt;
    if (!this.sheet.covering || this.skipped > 0.03) {
      this.landscape.frame(this.skipped);
      this.skipped = 0;
    }

    this.request = 0;
    if (this.landscape.idle && !this.sheet.moving) this.last = 0;
    else this.wake();
  };
}
