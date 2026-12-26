export type DataProblemKind = 'no-data' | 'offline' | 'expired' | 'clock' | 'no-home-data' | 'no-tomorrow';

const TEXTS: Record<DataProblemKind, { title: string; text: string }> = {
  'no-data': { title: 'Gerade fehlen die Wetterdaten', text: 'Unser Server hat noch keine Prognose bekommen. Probier es in ein paar Minuten noch einmal.' },
  offline: { title: 'Keine Verbindung', text: 'Die Wetterdaten lassen sich gerade nicht laden. Prüf deine Verbindung und probier es noch einmal.' },
  expired: { title: 'Die Prognose ist abgelaufen', text: 'Die gespeicherten Werte gelten nicht mehr für jetzt, und neue lassen sich gerade nicht laden.' },
  clock: { title: 'Die Uhrzeit passt nicht', text: 'Die Prognose gilt nicht für die Uhrzeit deines Geräts. Prüf, ob Datum und Uhrzeit stimmen.' },
  'no-home-data': { title: 'Gerade fehlen die Wetterdaten', text: 'Für deinen Ort gibt es im Moment keine Werte. Probier es später noch einmal oder wähl einen anderen Ort.' },
  'no-tomorrow': { title: 'Für morgen fehlt noch die Prognose', text: 'Unser Server hat für morgen noch nicht alle Werte. Probier es später noch einmal.' },
};

export const problemTitle = (kind: DataProblemKind) => TEXTS[kind].title;

export function DataProblem({ kind, busy, onRetry }: { kind: DataProblemKind; busy: boolean; onRetry: () => void }) {
  return (
    <div className="empty">
      <p>{TEXTS[kind].text}</p>
      <button type="button" className="btn main" aria-disabled={busy} onClick={() => !busy && onRetry()}>
        {busy ? 'Wird geladen' : 'Noch einmal versuchen'}
      </button>
    </div>
  );
}
