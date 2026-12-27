import { useLayoutEffect, useMemo, useRef, type RefObject } from 'react';
import { MAX_RADIUS } from '../config';
import { hitsWithin, suggestRadius, type Comparison } from '../core/comparison';
import { hourCells } from '../core/rating';
import type { Day, Situation } from '../core/situation';
import type { View } from '../data/storage';
import type { Places, Weather } from '../data/types';
import type { Home } from '../app/useHome';
import { DataProblem, problemTitle, type DataProblemKind } from './DataProblem';
import { HitCard } from './HitCard';
import { HitList } from './HitList';
import { Icon } from './icons';
import { MapView } from './MapView';
import { plural } from './plural';
import { RadiusSlider } from './RadiusSlider';
import { Segmented } from './Segmented';
import { Legend } from './Strip';
import { useSwap } from './Swap';
import { stamp } from './texts';

interface Props {
  day: Day;
  /** `null`, solange die Daten des Tages laden oder fehlen */
  comparison: Comparison | null;
  weather: Weather | null;
  problem: DataProblemKind | null;
  busy: boolean;
  places: Places;
  home: Home;
  radius: number;
  view: View;
  selected: string | null;
  notice: string | null;
  scroll: RefObject<number>;
  onDay: (day: Day) => void;
  onRetry: () => void;
  onRadius: (radius: number) => void;
  onView: (view: View) => void;
  onSelect: (id: string) => void;
}

function titleFor(count: number, { situation, goodAtHome }: Comparison): string {
  if (situation.tooLate) return 'Heute lohnt sich keine Fahrt mehr';
  if (count) return situation.mode === 'abend' ? `${count} ${plural(count)} für einen schöneren Abend` : `${count} ${plural(count)} mit mehr Sonne`;
  if (situation.day === 'morgen') return goodAtHome ? 'Bei dir ist es morgen am schönsten' : 'In der Nähe ist es morgen auch nicht besser';
  return goodAtHome ? 'Bei dir ist es gerade am schönsten' : 'In der Nähe ist es auch nicht besser';
}

function Empty({ comparison, radius, onRadius, onTomorrow }: { comparison: Comparison; onTomorrow: () => void } & Pick<Props, 'radius' | 'onRadius'>) {
  if (comparison.situation.tooLate) {
    return (
      <div className="empty">
        <p>Bis Mitternacht bleibt weniger als eine Stunde. Schau lieber, wo es morgen am sonnigsten wird.</p>
        <button type="button" className="btn main" onClick={onTomorrow}>Morgen ansehen</button>
      </div>
    );
  }
  const larger = suggestRadius(comparison);
  const area = radius === MAX_RADIUS ? 'In ganz Österreich' : `Im Umkreis von ${radius} km`;
  const count = larger > radius ? hitsWithin(comparison, larger).length : 0;
  return (
    <div className="empty">
      <p>{comparison.goodAtHome ? `${area} bringt dir kein Ort einen spürbaren Vorteil.` : `${area} sieht es überall ähnlich aus.`}</p>
      {count > 0 && <button type="button" className="btn main" onClick={() => onRadius(larger)}>Bis {larger} km suchen ({count} {plural(count)})</button>}
    </div>
  );
}

const hasRain = (weather: Weather, places: Places, situation: Situation, ids: string[]) =>
  ids.some(id => hourCells(weather, places.indexOf.get(id) ?? -1, situation).some(c => c.wet));

export function ListPage(props: Props) {
  const { day, comparison, weather, places, problem, busy, home, radius, view, selected, notice, scroll } = props;
  const { onDay, onRetry, onRadius, onView, onSelect } = props;
  const inReach = useMemo(() => (comparison ? hitsWithin(comparison, radius) : []), [comparison, radius]);
  // Ausgewählt werden die besten Orte, in der Liste steht der nächste oben. Die Karte beginnt mit dem besten.
  const byDistance = useMemo(() => [...inReach].sort((a, b) => a.km - b.km), [inReach]);
  const ready = !problem && comparison && weather ? { ...comparison, weather, hits: inReach } : null;
  const title = useSwap(problem ? problemTitle(problem) : ready && comparison ? titleFor(ready.hits.length, comparison) : 'Morgen wird geladen');
  const heading = useRef<HTMLHeadingElement>(null);
  const body = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const element = body.current;
    if (!element) return;
    element.scrollTop = scroll.current;
    return () => {
      scroll.current = element.scrollTop;
    };
  }, [scroll]);

  const shownDay = useRef(day);
  useLayoutEffect(() => {
    if (shownDay.current !== day && body.current) body.current.scrollTop = 0;
    shownDay.current = day;
  }, [day]);

  const results = () => {
    if (problem) return <DataProblem kind={problem} busy={busy} onRetry={onRetry} />;
    if (!ready || !comparison) return <p className="wait soft" role="status"><i />Wetter wird geladen</p>;
    const { hits, situation } = ready;
    const chosen = hits.find(h => h.place.id === selected) ?? hits[0];
    const shown = view === 'karte' ? (chosen ? [chosen] : []) : hits;
    const data = { weather: ready.weather, places, situation };
    // Der Knopf verschwindet beim Wechsel, der Fokus soll nicht verloren gehen
    const showTomorrow = () => {
      onDay('morgen');
      heading.current?.focus({ preventScroll: true });
    };
    const notices = (
      <>
        {notice && <p className="notice" role="status">{notice}</p>}
        {ready.weather.stale && <p className="notice">Die Prognose ist älter als sonst und kann danebenliegen.</p>}
      </>
    );
    const empty = !hits.length && <Empty comparison={comparison} radius={radius} onRadius={onRadius} onTomorrow={showTomorrow} />;
    return (
      <>
        {view === 'karte' ? (
          // Die Karte bekommt den Platz, der neben der Auswahl bleibt: Beides ist ohne Scrollen zu sehen
          <div className="map-page">
            {notices}
            <MapView {...data} hits={hits} selected={chosen?.place.id ?? null} onSelect={onSelect} home={home} radius={radius} />
            {chosen && <HitCard key={chosen.place.id} hit={chosen} {...data} />}
            {empty}
          </div>
        ) : (
          <>
            {notices}
            <HitList hits={byDistance} {...data} />
            {empty}
          </>
        )}
        {hits.length > 0 && <Legend situation={situation} rain={hasRain(ready.weather, places, situation, shown.map(h => h.place.id))} />}
        <p className="foot">{stamp(ready.weather, situation.now)}, Daten: GeoSphere Austria</p>
      </>
    );
  };

  return (
    <>
      <div className="head">
        <div className="toolbar">
          <Segmented label="Tag" value={day} onChange={onDay} options={[{ value: 'heute', content: 'Heute' }, { value: 'morgen', content: 'Morgen' }]} />
          <Segmented
            icons
            label="Ansicht"
            value={view}
            onChange={onView}
            options={[{ value: 'liste', content: <Icon name="list" />, label: 'Liste' }, { value: 'karte', content: <Icon name="map" />, label: 'Karte' }]}
          />
        </div>
        <h2 tabIndex={-1} ref={heading} className={title.className} aria-live="polite">{title.text}</h2>
        <RadiusSlider value={radius} onChange={onRadius} />
      </div>
      <div className="body grow" ref={body}>{results()}</div>
    </>
  );
}
