import { clamp } from '../core/math';
import { rubber, spring, type Motion } from './physics';

/** fit: so hoch wie der Inhalt. main: zwei Raststufen. big: Unterseite, nach unten wegziehbar. */
export type SheetKind = 'fit' | 'main' | 'big';
export type Detent = 'mid' | 'large';

export interface SheetElements {
  column: HTMLElement;
  sheet: HTMLElement;
  pages: HTMLElement;
  hero: HTMLElement;
  grab: HTMLElement;
}

interface Drag {
  startY: number;
  sheetY: number;
  target: Element;
  active: boolean;
  log: [time: number, y: number][];
}

const GRAB_HEIGHT = 24;
/** Querformat am Handy: Das Blatt steht fest neben dem Kopfbereich (gleiche Bedingung wie im CSS) */
const DOCKED = '(min-width: 600px) and (max-height: 519px)';
/** Bedienelemente mit eigenen Gesten bewegen das Blatt nicht */
const OWN_GESTURES = 'input, .map';

/** Das Blatt mit Federphysik. Schreibt direkt ins DOM, React rendert dabei nichts. */
export class Sheet {
  private motion: Motion = { y: 0, v: 0 };
  private goal = 0;
  private kind: SheetKind = 'fit';
  private detent: Detent = 'mid';
  private drag: Drag | null = null;
  private mutedUntil = 0;
  private placed = false;
  private readonly docked = window.matchMedia(DOCKED);
  private readonly abort = new AbortController();
  still = false;
  /** 0 = halb offen, 1 = ganz offen */
  openness = 0;

  constructor(
    private readonly el: SheetElements,
    private readonly on: { wake: () => void; dismiss: () => void },
  ) {
    const { sheet } = el;
    const { signal } = this.abort;
    const touchY = (e: TouchEvent) => e.touches[0]?.clientY ?? 0;
    sheet.addEventListener('touchstart', e => (e.touches.length > 1 ? this.release() : this.press(touchY(e), e.target)), { passive: true, signal });
    sheet.addEventListener('touchmove', e => {
      if (this.drag && !this.drag.active && e.cancelable && !this.scrollsInside(this.drag.target)) e.preventDefault();
      this.move(touchY(e), e);
    }, { passive: false, signal });
    sheet.addEventListener('touchend', () => this.release(), { signal });
    sheet.addEventListener('touchcancel', () => this.release(), { signal });
    sheet.addEventListener('mousedown', e => e.button === 0 && this.press(e.clientY, e.target), { signal });
    window.addEventListener('mousemove', e => this.drag && (e.buttons === 1 ? this.move(e.clientY, e) : this.release()), { signal });
    window.addEventListener('mouseup', () => this.release(), { signal });
    sheet.addEventListener('wheel', e => this.wheel(e), { passive: false, signal });
    sheet.addEventListener('focusin', e => {
      const t = e.target as Element;
      if (this.kind === 'main' && this.detent === 'mid' && t.closest('.body') && t.matches(':focus-visible')) this.settle('large');
    }, { signal });
    // Nach dem Ziehen darf das Loslassen keinen Knopf auslösen
    sheet.addEventListener('click', e => {
      if (performance.now() >= this.mutedUntil) return;
      e.preventDefault();
      e.stopPropagation();
    }, { capture: true, signal });
  }

  destroy(): void {
    this.abort.abort();
  }

  get moving(): boolean {
    return this.drag?.active === true || this.motion.y !== this.goal || this.motion.v !== 0;
  }

  /** Ganz offen und in Ruhe: Von der Landschaft ist kaum etwas zu sehen */
  get covering(): boolean {
    return !this.docked.matches && this.goal <= this.large + 5 && Math.abs(this.motion.y - this.goal) <= 1;
  }

  private height = 0;
  private inset = 0;

  private measure(): void {
    this.height = this.el.column.clientHeight;
    this.inset = parseFloat(getComputedStyle(this.el.column).paddingTop) || 0;
  }

  private get large(): number {
    return this.docked.matches ? 12 : this.inset + (this.kind === 'big' ? 74 : 108);
  }

  private get mid(): number {
    return this.docked.matches ? 12 : Math.round(this.height * 0.565);
  }

  show(kind: SheetKind, detent: Detent): void {
    this.kind = kind;
    this.drag = null;
    this.settle(detent);
  }

  toggle(): void {
    if (this.kind === 'big') this.on.dismiss();
    else this.settle(this.detent === 'mid' ? 'large' : 'mid');
  }

  settle(detent = this.detent): void {
    this.measure();
    this.detent = detent;
    const { pages, grab } = this.el;
    const H = this.height;
    const top = 12 + this.inset;
    pages.style.setProperty('--page-height', `${Math.max(0, H - this.large - GRAB_HEIGHT)}px`);
    pages.style.setProperty('--page-max', `${Math.max(0, H - top - GRAB_HEIGHT)}px`);
    if (this.kind === 'fit') {
      const content = pages.querySelector<HTMLElement>('.page')?.offsetHeight ?? 300;
      this.goal = Math.max(top, H - GRAB_HEIGHT - content);
    } else {
      this.goal = this.kind === 'big' || detent === 'large' ? this.large : this.mid;
    }
    grab.hidden = this.kind === 'fit' || (this.docked.matches && this.kind === 'main');
    grab.setAttribute('aria-expanded', String(this.goal < this.mid));
    if (!this.placed) {
      this.placed = true;
      this.motion = { y: H + 40, v: 0 };
    }
    if (this.still) this.motion = { y: this.goal, v: 0 };
    this.place();
    this.on.wake();
  }

  frame(dt: number): void {
    if (this.drag?.active) return this.place();
    if (!this.moving) return;
    this.motion = this.still ? { y: this.goal, v: 0 } : spring(this.motion, this.goal, dt);
    this.place();
  }

  private place(): void {
    const { sheet, hero } = this.el;
    sheet.style.transform = `translate3d(0,${this.motion.y.toFixed(2)}px,0)`;
    const range = this.mid - (this.inset + 108);
    const p = this.docked.matches || range <= 0 ? 0 : clamp((this.mid - this.motion.y) / range, -1, 1.2);
    hero.style.opacity = String(clamp(1 - p * 1.9));
    hero.style.transform = `translateY(${(-p * 34).toFixed(2)}px) scale(${(1 - p * 0.07).toFixed(4)})`;
    this.openness = clamp(p);
  }

  private scrollsInside(target: Element): boolean {
    const scroller = target.closest('.body, .page.fit');
    if (!scroller) return false;
    if (this.kind === 'fit') return scroller.scrollHeight > scroller.clientHeight;
    return this.kind === 'big' || this.detent === 'large' || this.docked.matches;
  }

  private press(y: number, target: EventTarget | null): void {
    if (!(target instanceof Element) || target.closest(OWN_GESTURES)) return;
    this.drag = { startY: y, sheetY: this.motion.y, target, active: false, log: [[performance.now(), y]] };
  }

  private move(y: number, event: Event): void {
    const drag = this.drag;
    if (!drag) return;
    const dy = y - drag.startY;
    if (!drag.active) {
      if (Math.abs(dy) < 6) return;
      const scroller = drag.target.closest('.body, .page.fit');
      if (scroller && this.scrollsInside(drag.target) && !(scroller.scrollTop <= 0 && dy > 0)) {
        this.drag = null;
        return;
      }
      drag.active = true;
      drag.startY = y;
      drag.sheetY = this.motion.y;
      if (event.cancelable) event.preventDefault();
      this.on.wake();
      return;
    }
    if (event.cancelable) event.preventDefault();
    const min = this.kind === 'fit' ? this.goal : this.large;
    const max = this.kind === 'fit' ? this.goal : this.kind === 'big' ? this.height : this.mid;
    this.motion = { y: rubber(drag.sheetY + dy, min, max), v: 0 };
    drag.log.push([performance.now(), y]);
    if (drag.log.length > 6) drag.log.shift();
    this.on.wake();
  }

  private release(): void {
    const drag = this.drag;
    this.drag = null;
    if (!drag?.active) return;
    const now = performance.now();
    this.mutedUntil = now + 80;
    const first = drag.log[0] as [number, number];
    const last = drag.log[drag.log.length - 1] as [number, number];
    // Wer vor dem Loslassen stehen bleibt, gibt keinen Schwung mit
    const v = now - last[0] > 90 ? 0 : ((last[1] - first[1]) / Math.max(8, last[0] - first[0])) * 1000;
    this.motion = { y: this.motion.y, v };
    const aim = this.motion.y + v * 0.16;
    if (this.kind === 'big') {
      if (aim > this.large + 150) this.on.dismiss();
      else this.settle();
    } else if (this.kind === 'main') {
      this.settle(Math.abs(aim - this.large) < Math.abs(aim - this.mid) ? 'large' : 'mid');
    }
    this.on.wake();
  }

  private wheel(e: WheelEvent): void {
    if (e.ctrlKey || this.kind !== 'main' || this.docked.matches || !(e.target instanceof Element) || e.target.closest(OWN_GESTURES)) return;
    const body = e.target.closest('.body');
    if (this.detent === 'mid') {
      e.preventDefault();
      if (e.deltaY > 0) this.settle('large');
    } else if ((!body || body.scrollTop <= 0) && e.deltaY < -8) {
      e.preventDefault();
      this.settle('mid');
    }
  }
}
