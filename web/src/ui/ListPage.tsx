import { useLayoutEffect, useRef, type RefObject } from 'react';
import { RADII, type Radius } from '../config';
import type { Comparison } from '../core/comparison';
import { hourCells } from '../core/rating';
import type { Situation } from '../core/situation';
import type { View } from '../data/storage';
import type { Places, Weather } from '../data/types';
import type { Home } from '../app/useHome';
import { HitCard } from './HitCard';
import { HitList } from './HitList';
import { Icon } from './icons';
import { MapView } from './MapView';
import { plural } from './plural';
import { Segmented } from './Segmented';
import { Legend } from './Strip';
import { useSwap } from './Swap';
import { stamp } from './texts';

interface Props {
  comparison: Comparison;
  weather: Weather;
  places: Places;
  home: Home;
  radius: Radius;
  view: View;
  selected: string | null;
  notice: string | null;
  scroll: RefObject<number>;
  onRadius: (radius: Radius) => void;
  onView: (view: View) => void;
  onSelect: (id: string) => void;
}

function titleFor(count: number, { situation, goodAtHome }: Comparison): string {
  if (situation.tooLate) return 'Heute lohnt sich keine Fahrt mehr';
  if (count) return situation.mode === 'abend' ? `${count} ${plural(count)} für einen schöneren Abend` : `${count} ${plural(count)} mit mehr Sonne`;
  return goodAtHome ? 'Bei dir ist es gerade am schönsten' : 'In der Nähe ist es auch nicht besser';
}

function Empty({ comparison, radius, onRadius }: Pick<Props, 'comparison' | 'radius' | 'onRadius'>) {
  if (comparison.situation.tooLate) {
    return <div className="empty"><p>Bis Mitternacht bleibt weniger als eine Stunde. Danach zeigt dir SunFinder, wo der neue Tag am sonnigsten wird.</p></div>;
  }
  const larger = RADII.find(r => r > radius && comparison.hits[r].length > 0);
  const count = larger ? comparison.hits[larger].length : 0;
  return (
    <div className="empty">
      <p>{comparison.goodAtHome ? `Im Umkreis von ${radius} km bringt dir kein Ort einen spürbaren Vorteil.` : `Im Umkreis von ${radius} km sieht es überall ähnlich aus.`}</p>
      {larger && <button type="button" className="btn main" onClick={() => onRadius(larger)}>Bis {larger} km suchen ({count} {plural(count)})</button>}
    </div>
  );
}

const hasRain = (weather: Weather, places: Places, situation: Situation, ids: string[]) =>
  ids.some(id => hourCells(weather, places.indexOf.get(id) ?? -1, situation).some(c => c.wet));

export function ListPage(props: Props) {
  const { comparison, weather, places, home, radius, view, selected, notice, scroll, onRadius, onView, onSelect } = props;
  const { situation } = comparison;
  const hits = comparison.hits[radius];
  const title = useSwap(titleFor(hits.length, comparison));
  const chosen = hits.find(h => h.place.id === selected) ?? hits[0];
  const body = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const element = body.current;
    if (!element) return;
    element.scrollTop = scroll.current;
    return () => {
      scroll.current = element.scrollTop;
    };
  }, [scroll]);

  const shown = view === 'karte' ? (chosen ? [chosen] : []) : hits;
  const data = { weather, places, situation };
  return (
    <>
      <div className="head">
        <div className="titlebar">
          <h2 tabIndex={-1} className={title.className}>{title.text}</h2>
          <Segmented
            icons
            label="Ansicht"
            value={view}
            onChange={onView}
            options={[{ value: 'liste', content: <Icon name="list" />, label: 'Liste' }, { value: 'karte', content: <Icon name="map" />, label: 'Karte' }]}
          />
        </div>
        <Segmented label="Umkreis" value={radius} onChange={onRadius} options={RADII.map(r => ({ value: r, content: `${r} km` }))} />
      </div>
      <div className="body grow" ref={body}>
        {notice && <p className="notice" role="status">{notice}</p>}
        {weather.stale && <p className="notice">Die Prognose ist älter als sonst und kann danebenliegen.</p>}
        {view === 'karte' ? (
          <>
            <MapView {...data} hits={hits} selected={chosen?.place.id ?? null} onSelect={onSelect} home={home} radius={radius} />
            {chosen && <HitCard key={chosen.place.id} hit={chosen} {...data} />}
          </>
        ) : (
          <HitList hits={hits} {...data} />
        )}
        {hits.length ? <Legend situation={situation} rain={hasRain(weather, places, situation, shown.map(h => h.place.id))} /> : <Empty comparison={comparison} radius={radius} onRadius={onRadius} />}
        <p className="foot">{stamp(weather, situation.now)}, Daten: GeoSphere Austria</p>
      </div>
    </>
  );
}
