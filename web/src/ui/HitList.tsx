import { useLayoutEffect, useRef, type ComponentProps } from 'react';
import type { Rated } from '../core/rating';
import { HitCard } from './HitCard';
import { GLIDE, prefersReducedMotion } from './motion';

/** Trefferliste: Bleibende Einträge gleiten an ihren neuen Platz, neue blenden ein */
export function HitList({ hits, ...rest }: { hits: Rated[] } & Omit<ComponentProps<typeof HitCard>, 'hit'>) {
  const list = useRef<HTMLDivElement>(null);
  const positions = useRef<Map<string, number> | null>(null);

  useLayoutEffect(() => {
    const before = positions.current;
    const after = new Map<string, number>();
    const cards = [...(list.current?.querySelectorAll<HTMLElement>('.hit') ?? [])];
    for (const card of cards) after.set(card.dataset.key ?? '', card.offsetTop);
    positions.current = after;
    if (!before || prefersReducedMotion()) return;
    cards.forEach((card, i) => {
      const was = before.get(card.dataset.key ?? '');
      if (was === undefined) {
        card.animate([{ opacity: 0, transform: 'translateY(26px) scale(.96)' }, { opacity: 1, transform: 'none' }], { duration: 620, delay: Math.min(i, 6) * 45, easing: GLIDE, fill: 'backwards' });
      } else if (Math.abs(was - card.offsetTop) > 1) {
        card.animate([{ transform: `translateY(${was - card.offsetTop}px)` }, { transform: 'none' }], { duration: 620, easing: GLIDE });
      }
    });
  }, [hits]);

  return <div ref={list}>{hits.map(hit => <HitCard key={hit.place.id} hit={hit} {...rest} />)}</div>;
}
