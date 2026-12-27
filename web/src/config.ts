/**
 * Gewichte und Schwellen der Bewertung an einer Stelle. Es sind Startwerte, die mit
 * echten Daten abgestimmt werden.
 */
export const RATING = {
  /** Anfahrt: Luftlinie mal Umwegfaktor bei dieser Durchschnittsgeschwindigkeit */
  detour: 1.3,
  speedKmh: 60,

  day: {
    /** So viele Sonnenstunden mehr muss ein Ort bringen, um zu erscheinen */
    minGainHours: 1,
    /** Böen über diesem Wert (km/h) kosten je km/h so viele Stunden in der Reihung */
    gustFrom: 35,
    gustPenalty: 0.02,
    /** Ab diesem Sonnenanteil gilt eine Stunde als sonnig ("sonnig bis 15:00") */
    sunnyShare: 0.5,
    /** "Bei dir am schönsten" gilt ab so vielen Stunden oder diesem Anteil des Resttags */
    goodHours: 3,
    goodShare: 0.7,
  },

  evening: {
    /** Punktevorsprung, ab dem ein Ort erscheint */
    minGain: 12,
    /** trocken > klar > mild */
    dry: 40,
    perClearPercent: 0.4,
    perDegree: 2,
    gustFrom: 25,
    gustPenalty: 0.5,
    /** Ab dieser Menge (mm bis Mitternacht) gilt der Abend als verregnet */
    wetFrom: 0.05,
    /** So viele Prozentpunkte weniger Wolken machen einen Ort "klarer" */
    clearerFrom: 20,
    /** "Bei dir am schönsten": trocken und weniger Wolken als */
    goodCloud: 45,
    /** Bleibt weniger Zeit (Stunden) bis Mitternacht, lohnt sich keine Fahrt mehr */
    tooLateHours: 1,
  },

  /** Aussehen eines ganzen Tages (morgen) in der Landschaft */
  look: {
    /** Ab diesem Anteil nasser Stunden ist es ein Regen- oder Schneetag, solange die Sonne nicht für `mixedDay` reicht */
    wetDayShare: 0.4,
    /** Sonnenanteile, ab denen der Tag klar, teils bewölkt oder überwiegend bewölkt aussieht */
    sunnyDay: 0.6,
    mixedDay: 0.35,
    cloudyDay: 0.12,
  },

  /** Der Abendmodus beginnt so viele Stunden vor Sonnenuntergang: ab da ist +1 h Sonne unmöglich */
  eveningBeforeSunset: 1,
} as const;

const range = (from: number, to: number, step: number) => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step);
/** Stufen des Umkreises in km: nah fein, fern grob. Die letzte reicht von überall durch ganz Österreich. */
export const RADII: readonly number[] = [...range(10, 95, 5), ...range(100, 190, 10), ...range(200, 600, 25)];
export const MAX_RADIUS = 600;
/** Damit beginnt die Automatik. Sie geht nur so weit wie nötig. */
export const USUAL_RADIUS = 50;

/**
 * Nachbarorte haben fast dasselbe Wetter. Mindestabstand zwischen Treffern: in der Nähe `min` km,
 * weiter weg dieser Anteil der Entfernung von zu Hause.
 */
export const SPACING = { min: 4, share: 0.3 } as const;

/** Weiter weg vom nächsten bekannten Ort (km) endet das Gebiet von SunFinder */
export const MAX_DISTANCE_TO_PLACE = 25;

export const REFRESH_MINUTES = 10;
