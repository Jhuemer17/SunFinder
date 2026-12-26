import { useState } from 'react';
import datenschutz from '../../../docs/rechtliches/datenschutz.md?raw';
import impressum from '../../../docs/rechtliches/impressum.md?raw';
import { navigate } from '../app/router';
import { useInstall } from '../app/useInstall';
import type { Weather } from '../data/types';
import { Markdown } from './markdown';
import { stamp } from './texts';

const External = ({ href, children }: { href: string; children: string }) => (
  <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>
);

const License = () => <External href="https://creativecommons.org/licenses/by/4.0/deed.de">CC BY 4.0</External>;

export function InfoPage({ weather, now }: { weather: Weather | null; now: number }) {
  const { option, install } = useInstall();
  const [help, setHelp] = useState(false);
  return (
    <>
      <div className="head"><h2 tabIndex={-1}>Info</h2></div>
      <div className="body">
        <section className="card">
          <h3>So rechnet SunFinder</h3>
          <p className="small">Tagsüber zählt die Sonne von deiner Ankunft bis zum Untergang. Abends zählt bis Mitternacht, ob es trocken, klar und mild ist. Für morgen zählt der ganze Tag. Die Ankunft ist grob aus der Luftlinie geschätzt.</p>
        </section>
        <section className="card">
          <h3>Daten</h3>
          <p className="small">
            Wetter: <External href="https://data.hub.geosphere.at">GeoSphere Austria</External>, <License />, bearbeitet. Orte:{' '}
            <External href="https://www.geonames.org">GeoNames</External>, <License />, bearbeitet. Karte:{' '}
            <External href="https://www.naturalearthdata.com">Natural Earth</External>.{weather && ` ${stamp(weather, now)}.`}
          </p>
        </section>
        <ul className="rows">
          {option !== 'none' && (
            <li><button type="button" aria-expanded={option === 'ios' ? help : undefined} onClick={() => (option === 'ios' ? setHelp(!help) : install())}>Als App installieren</button></li>
          )}
          {option === 'ios' && help && <li className="none">Tipp im Browser auf „Teilen“ und dann auf „Zum Home-Bildschirm“.</li>}
          <li><button type="button" onClick={() => navigate('/impressum')}>Impressum</button></li>
          <li><button type="button" onClick={() => navigate('/datenschutz')}>Datenschutz</button></li>
        </ul>
        <p className="foot">Version vom {__BUILD__}</p>
      </div>
    </>
  );
}

export function LegalPage({ page }: { page: 'impressum' | 'datenschutz' }) {
  return (
    <>
      <div className="head"><h2 tabIndex={-1}>{page === 'impressum' ? 'Impressum' : 'Datenschutz'}</h2></div>
      <div className="body"><div className="card legal"><Markdown source={page === 'impressum' ? impressum : datenschutz} /></div></div>
    </>
  );
}
