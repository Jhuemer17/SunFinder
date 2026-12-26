import { useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react';
import { GLIDE, prefersReducedMotion } from './motion';

interface Props {
  /** Höhe nach Inhalt statt über das ganze Blatt */
  fit?: boolean;
  /** 1: tiefer hinein, -1: zurück, 0: ohne Bewegung (erster Aufruf) */
  direction: RefObject<number>;
  /** Ebene für das Abbild der Seite, die gerade geht */
  ghosts: RefObject<HTMLElement | null>;
  onResize: () => void;
  children: ReactNode;
}

/** Lässt ein Abbild der verlassenen Seite ausgleiten, während React schon die neue zeigt */
function fadeOut(page: HTMLElement, layer: HTMLElement, direction: number): void {
  const copy = page.cloneNode(true) as HTMLElement;
  copy.style.height = `${page.offsetHeight}px`;
  copy.querySelectorAll('[id]').forEach(e => e.removeAttribute('id'));
  const originals = page.querySelectorAll('canvas');
  copy.querySelectorAll('canvas').forEach((canvas, i) => {
    const original = originals[i];
    if (original?.width && original.height) canvas.getContext('2d')?.drawImage(original, 0, 0);
  });
  layer.replaceChildren(copy);
  const body = copy.querySelector('.body');
  if (body) body.scrollTop = page.querySelector('.body')?.scrollTop ?? 0;
  const remove = () => copy.remove();
  copy
    .animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translateX(${-36 * direction}px)` }], { duration: 220, easing: 'ease-out', fill: 'forwards' })
    .finished.then(remove, remove);
}

export function Page({ fit, direction, ghosts, onResize, children }: Props) {
  const element = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const page = element.current;
    const layer = ghosts.current;
    if (!page) return;
    const animated = direction.current !== 0;
    if (animated) {
      page.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
      if (!prefersReducedMotion()) {
        page.animate([{ opacity: 0, transform: `translateX(${46 * direction.current}px)` }, { opacity: 1, transform: 'none' }], { duration: 620, delay: 70, easing: GLIDE, fill: 'backwards' });
      }
    }
    return () => {
      // Absichtlich der aktuelle Wert: Er beschreibt den Wechsel, der diese Seite gerade ablöst
      // eslint-disable-next-line react-hooks/exhaustive-deps
      if (layer && !prefersReducedMotion()) fadeOut(page, layer, direction.current || 1);
    };
  }, [direction, ghosts]);

  useLayoutEffect(() => {
    const page = element.current;
    if (!fit || !page) return;
    const observer = new ResizeObserver(onResize);
    observer.observe(page);
    return () => observer.disconnect();
  }, [fit, onResize]);

  return <section ref={element} className={fit ? 'page fit' : 'page'}>{children}</section>;
}
