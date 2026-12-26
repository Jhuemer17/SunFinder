import { useEffect, useState } from 'react';
import { navigate } from '../app/router';

export function StartPage({ evening, onLocate }: { evening: boolean; onLocate: () => void }) {
  return (
    <div className="welcome">
      <h2 tabIndex={-1}>{evening ? 'Wo ist der Abend heute schöner?' : 'Wo scheint heute die Sonne?'}</h2>
      <p>SunFinder vergleicht das Wetter bei dir mit Orten in der Nähe.</p>
      <p className="soft small">Dein Standort bleibt auf deinem Gerät.</p>
      <button type="button" className="btn main" onClick={onLocate}>Meinen Standort verwenden</button>
      <button type="button" className="btn" onClick={() => navigate('/suche')}>Ort selbst wählen</button>
    </div>
  );
}

/** Solange die Standortfrage offen ist, meldet der Browser nichts. Dann soll es einen Ausweg geben. */
const OFFER_CHOICE_AFTER = 4000;

export function WaitPage({ reason, onChoose }: { reason: 'standort' | 'wetter'; onChoose: () => void }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), OFFER_CHOICE_AFTER);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div className="seek">
      <div className="seek-row" role="status">
        <i />
        <h2 tabIndex={-1}>{reason === 'standort' ? 'Standort wird gesucht' : 'Wetter wird geladen'}</h2>
      </div>
      {slow && reason === 'standort' && <button type="button" className="btn" onClick={onChoose}>Ort selbst wählen</button>}
    </div>
  );
}
