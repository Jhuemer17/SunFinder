import { useEffect, useRef } from 'react';
import type { WeatherKind } from '../core/symbols';
import type { Place } from '../data/types';
import { WEATHER } from '../landscape/environment';
import { drawThumbnail } from '../landscape/landscape';
import { sceneFor } from './sceneFor';

// Wenige Bilder je Frame, damit ein langer Wechsel die Bewegungen nicht bremst
const queue = new Set<() => void>();
let request = 0;
function work(): void {
  request = 0;
  for (const job of [...queue].slice(0, 2)) {
    queue.delete(job);
    job();
  }
  if (queue.size) request = requestAnimationFrame(work);
}
function enqueue(job: () => void): () => void {
  queue.add(job);
  request ||= requestAnimationFrame(work);
  return () => queue.delete(job);
}

/** Kleine Landschaft eines Treffers mit dem Wetter dort */
export function Thumbnail({ place, kind, hour }: { place: Place; kind: WeatherKind; hour: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  // Das Licht ändert sich langsam, alle zehn Minuten neu zeichnen reicht
  const light = Math.round(hour * 6) / 6;
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const cancel = enqueue(() => drawThumbnail(el, sceneFor(place), { hour: light, ...WEATHER[kind] }));
    return () => void cancel();
  }, [place, kind, light]);
  return <canvas ref={canvas} width={116} height={116} aria-hidden="true" />;
}
