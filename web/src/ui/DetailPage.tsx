import { routeLink } from '../app/routeLink';
import type { Home } from '../app/useHome';
import type { Comparison } from '../core/comparison';
import { formatDegrees, formatHours, formatPercent, formatRain, formatSpeed } from '../core/format';
import { hourCells, outlook, type Outlook, type Rated } from '../core/rating';
import type { Situation } from '../core/situation';
import { formatRough } from '../core/time';
import type { Place, Places, Weather } from '../data/types';
import { Icon, type IconName } from './icons';
import { Axis, Legend, Strip } from './Strip';
import { detailTitle, stamp, targetHeadline } from './texts';

interface Props {
  place: Place;
  /** Vergleich mit zu Hause; `null`, wenn der Ort nicht mehr rechtzeitig erreichbar ist */
  rated: Rated | null;
  home: Home | null;
  comparison: Comparison | null;
  weather: Weather;
  places: Places;
  situation: Situation;
  notice: string | null;
  onLocate: () => void;
}

type Tile = [icon: IconName, label: string, value: (o: Outlook) => string];

const DAY: Tile[] = [
  ['sun', 'Sonne', o => formatHours(o.sunHours)],
  ['temp', 'Höchstwert', o => formatDegrees(o.maxTemperature)],
  ['wind', 'Böen bis', o => formatSpeed(o.gust)],
  ['rain', 'Regen', o => formatRain(o.rain)],
];
const EVENING: Tile[] = [
  ['moon', 'Klarer Himmel', o => formatPercent(o.cloud === null ? null : 100 - o.cloud)],
  ['rain', 'Regen', o => formatRain(o.rain)],
  ['temp', 'Temperatur', o => formatDegrees(o.temperature)],
  ['wind', 'Böen bis', o => formatSpeed(o.gust)],
];

export function DetailPage({ place, rated, home, comparison, weather, places, situation, notice, onLocate }: Props) {
  const index = places.indexOf.get(place.id) ?? -1;
  const { from, to, sun } = situation;
  const there = rated?.outlook ?? outlook(weather, index, from, to, sun);
  const cells = hourCells(weather, index, situation, rated?.arrival);
  const homeCells = home && hourCells(weather, places.indexOf.get(home.place.id) ?? -1, situation);
  const title = rated ? detailTitle(rated, situation) : targetHeadline(there, situation, { reachable: !home, compared: false });
  const link = routeLink(place);
  return (
    <>
      <div className="head">
        <h2 tabIndex={-1}>{title}</h2>
        <p className="soft sub">{rated ? `${Math.round(rated.km)} km, Ankunft gegen ${formatRough(rated.arrival)} Uhr` : place.state}</p>
      </div>
      <div className="body grow">
        {notice && <p className="notice" role="status">{notice}</p>}
        <a className="btn main route" href={link.href} rel="noopener noreferrer" target={link.newTab ? '_blank' : undefined}>Route öffnen</a>
        {!home && <button type="button" className="btn route" onClick={onLocate}>Mit meinem Standort vergleichen</button>}
        <section className="card">
          <h3>{place.name}</h3>
          <Strip big cells={cells} situation={situation} arrival={rated?.arrival} />
          {home && homeCells && (
            <>
              <h3>{home.place.name}</h3>
              <Strip big cells={homeCells} situation={situation} />
            </>
          )}
          <Axis situation={situation} />
        </section>
        <Legend situation={situation} marker={rated !== null} rain={[...cells, ...(homeCells ?? [])].some(c => c.wet)} />
        <dl className="tiles">
          {(situation.mode === 'abend' ? EVENING : DAY).map(([icon, label, value]) => (
            <div className="tile" key={label}>
              <dt><Icon name={icon} />{label}</dt>
              <dd>{value(there)}</dd>
              {comparison && <dd className="me">bei dir {value(comparison.homeOutlook)}</dd>}
            </div>
          ))}
        </dl>
        <p className="foot">{rated ? 'Werte ab deiner Ankunft, grob geschätzt aus der Luftlinie. ' : 'Werte ab jetzt. '}{stamp(weather, situation.now)}.</p>
      </div>
    </>
  );
}
