import { useRef, type RefObject } from 'react';
import type { Cell } from '../core/rating';
import type { Situation } from '../core/situation';
import { CountUp } from './CountUp';
import { GpsIcon, Icon } from './icons';
import { endLabel, startLabel, Strip } from './Strip';
import { useSwap } from './Swap';

export interface HeroContent {
  name: string;
  temperature: number | null;
  headline: string;
  cells: Cell[];
  situation: Situation;
  /** Eigener Ort: Der Name ist ein Knopf zur Ortsauswahl */
  own: boolean;
  gps: boolean;
}

/** Beim Ausblenden bleibt der letzte Inhalt stehen, statt vorher leer zu werden */
export function useLast<T>(value: T | null): T | null {
  const last = useRef(value);
  if (value !== null) last.current = value;
  return last.current;
}

export function Hero({ content, element }: { content: HeroContent | null; element: RefObject<HTMLElement | null> }) {
  const shown = useLast(content);
  const headline = useSwap(shown?.headline ?? '');
  return (
    <section className={content ? 'hero' : 'hero off'} ref={element} aria-label="Wetter am Ort">
      <CountUp className="temp" value={shown?.temperature ?? null} />
      <h1 className={headline.className}>{headline.text}</h1>
      {shown && shown.cells.length > 0 && (
        <div className="mini">
          <span>{startLabel(shown.situation)}</span>
          <Strip cells={shown.cells} situation={shown.situation} />
          <span>{endLabel(shown.situation, true)}</span>
        </div>
      )}
    </section>
  );
}

export function PlacePill({ content, onOpen }: { content: Pick<HeroContent, 'name' | 'own' | 'gps'> | null; onOpen: () => void }) {
  const shown = useLast(content);
  const name = useSwap(shown?.name ?? '');
  const own = shown?.own ?? false;
  return (
    <button
      type="button"
      className={`where${content ? '' : ' off'}${own && shown?.gps ? ' here' : ''}`}
      disabled={!own}
      aria-label={own ? `Ort ändern, gewählt: ${shown?.name}` : shown?.name}
      onClick={onOpen}
    >
      <GpsIcon className="gps" />
      <span className={name.className}>{name.text}</span>
      <Icon name="chevron" className="chev" />
    </button>
  );
}
