import { useEffect, useRef } from 'react';
import { formatDegrees } from '../core/format';
import { clamp } from '../core/math';
import { prefersReducedMotion } from './motion';

/** Temperatur, die zum neuen Wert zählt. Schreibt direkt ins DOM, damit React nicht je Bild rendert. */
export function CountUp({ value, className }: { value: number | null; className?: string }) {
  const element = useRef<HTMLDivElement>(null);
  const shown = useRef<number | null>(null);
  const target = value === null ? null : Math.round(value);

  useEffect(() => {
    const el = element.current;
    if (!el) return;
    const write = (v: number | null) => {
      shown.current = v;
      el.textContent = formatDegrees(v);
    };
    const from = shown.current;
    if (from === null || target === null || prefersReducedMotion()) return write(target);
    if (from === target) return;
    const start = performance.now();
    let request = requestAnimationFrame(function step(time) {
      const t = clamp((time - start) / 900);
      write(Math.round(from + (target - from) * (1 - (1 - t) ** 3)));
      if (t < 1) request = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(request);
  }, [target]);

  return <div className={className} ref={element} />;
}
