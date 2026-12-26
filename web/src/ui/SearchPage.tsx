import { useMemo, useState } from 'react';
import type { HomeProblem } from '../app/useHome';
import { buildIndex, search } from '../core/search';
import type { Places } from '../data/types';

const PROBLEMS: Record<HomeProblem, string> = {
  denied: 'Der Standort ist für SunFinder gesperrt. Wähl einfach einen Ort aus. Freigeben kannst du ihn in den Browser-Einstellungen.',
  unavailable: 'Dein Gerät konnte den Standort nicht bestimmen. Probier es noch einmal oder wähl einen Ort aus.',
  timeout: 'Die Standortsuche hat zu lange gedauert. Probier es noch einmal oder wähl einen Ort aus.',
  insecure: 'Der Standort geht nur über eine sichere Verbindung (https). Wähl einfach einen Ort aus.',
  outside: 'SunFinder kennt bisher nur Österreich, und du bist gerade zu weit weg. Wähl einen Ort aus, um dich dort umzusehen.',
};

interface Props {
  places: Places | null;
  problem: HomeProblem | null;
  /** Ortsliste ließ sich nicht laden */
  failed: boolean;
  onLocate: () => void;
  onChoose: (id: string) => void;
  onRetry: () => void;
}

export function SearchPage({ places, problem, failed, onLocate, onChoose, onRetry }: Props) {
  const [query, setQuery] = useState('');
  const index = useMemo(() => buildIndex(places?.places ?? []), [places]);
  const results = useMemo(() => search(index, query), [index, query]);
  const first = query.trim() ? results[0] : undefined;
  return (
    <>
      <div className="head">
        <h2 tabIndex={-1}>Welcher Ort?</h2>
        {problem && <p className="notice" role="status">{PROBLEMS[problem]}</p>}
        <input
          className="field"
          type="search"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="search"
          aria-label="Gemeinde oder Wiener Bezirk"
          placeholder="Gemeinde oder Wiener Bezirk"
          value={query}
          onChange={e => setQuery(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && first && onChoose(first.id)}
        />
      </div>
      <div className="body">
        {problem !== 'denied' && problem !== 'insecure' && (
          <ul className="rows"><li><button type="button" onClick={onLocate}>Meinen Standort verwenden</button></li></ul>
        )}
        <p className="sr-only" role="status">{query && places ? (results.length ? `${results.length} Orte in der Liste` : 'Kein Ort gefunden') : ''}</p>
        <ul className="rows">
          {results.map(p => (
            <li key={p.id}><button type="button" onClick={() => onChoose(p.id)}><span>{p.name}</span><span className="soft small">{p.state}</span></button></li>
          ))}
          {places && !results.length && <li className="none">Kein Ort gefunden. SunFinder kennt alle Gemeinden in Österreich und die Wiener Bezirke.</li>}
          {!places && !failed && <li className="none">Ortsliste wird geladen</li>}
          {!places && failed && <li><button type="button" onClick={onRetry}>Ortsliste fehlt. Noch einmal laden</button></li>}
        </ul>
      </div>
    </>
  );
}
