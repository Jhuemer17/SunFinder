import type { CSSProperties } from 'react';
import type { Cell } from '../core/rating';
import type { Situation } from '../core/situation';
import { formatClock, HOUR, localHour } from '../core/time';

interface Props {
  cells: Cell[];
  situation: Situation;
  /** Nur im großen Band: Markierung der Ankunft */
  arrival?: number | null;
  big?: boolean;
}

function describe(cell: Cell, situation: Situation): string {
  const what = cell.missing
    ? 'keine Daten'
    : situation.mode === 'abend'
      ? `${Math.round(cell.value * 100)} % klar`
      : `${Math.round(cell.value * cell.share * 60)} Minuten Sonne`;
  return `ab ${formatClock(cell.start)} Uhr ${what}${cell.wet ? ', Regen' : ''}`;
}

const gapFor = (count: number) => (count > 12 ? 2 : count > 8 ? 3 : 5);

/** Stundenband: ein Feld je Stunde, die Breite entspricht dem Anteil im Zeitfenster */
export function Strip({ cells, situation, arrival, big }: Props) {
  const { from, to } = situation;
  const marker = big && arrival != null && arrival > from && arrival < to ? ((arrival - from) / (to - from)) * 100 : null;
  return (
    <div
      className={big ? 'strip big' : 'strip'}
      role="img"
      aria-label={cells.length ? cells.map(c => describe(c, situation)).join('; ') : 'keine Daten'}
      style={{ gap: gapFor(cells.length) }}
    >
      {cells.map((cell, i) => (
        <span
          key={Math.floor(cell.start / HOUR)}
          className={`cell${cell.wet ? ' wet' : ''}${cell.gone ? ' gone' : ''}`}
          // mal 100: Bei einer Summe unter 1 würde Flexbox die Breite nicht ausfüllen
          style={{ flexGrow: cell.share * 100, '--c': i } as CSSProperties}
        >
          <b style={{ '--v': cell.value < 0.08 ? 0 : Math.max(0.16, cell.value) } as CSSProperties} />
        </span>
      ))}
      {marker !== null && <span className="arrive" style={{ left: `${marker.toFixed(1)}%` }} />}
    </div>
  );
}

export const startLabel = (s: Situation) => (s.from > s.now ? formatClock(s.from) : 'jetzt');
export const endLabel = (s: Situation, short = false) => (s.mode === 'tag' ? formatClock(s.to) : short ? '24 Uhr' : 'Mitternacht');

export function Axis({ situation }: { situation: Situation }) {
  const { from, to } = situation;
  const middle = Math.round((from + to) / 2 / HOUR) * HOUR;
  const position = ((middle - from) / (to - from)) * 100;
  return (
    <div className="axis" aria-hidden="true">
      <span>{startLabel(situation)}</span>
      {to - from >= 2.5 * HOUR && <span className="middle" style={{ left: `${position.toFixed(1)}%` }}>{Math.round(localHour(middle))}:00</span>}
      <span>{endLabel(situation)}</span>
    </div>
  );
}

export function Legend({ situation, marker, rain }: { situation: Situation; marker?: boolean; rain: boolean }) {
  return (
    <div className="legend">
      <span><i className="g" />{situation.mode === 'abend' ? 'klarer Himmel' : 'Sonne'}</span>
      {(rain || situation.mode === 'abend') && <span><i className="r" />Regen</span>}
      {situation.day === 'heute' && (marker ? <span><i className="m" />deine Ankunft</span> : <span>blass: noch unterwegs</span>)}
    </div>
  );
}
