import { formatHalfHours } from '../core/format';
import { isWet, type Outlook, type Rated } from '../core/rating';
import type { Situation } from '../core/situation';
import type { WeatherKind } from '../core/symbols';
import { formatStamp, HOUR } from '../core/time';
import type { Weather } from '../data/types';

const SPACE = '\u00a0';

const snowy = (kind: WeatherKind) => kind === 'schnee' || kind === 'schneegewitter';

/** Satz unter der Temperatur für den eigenen Ort */
export function homeHeadline(o: Outlook, s: Situation, kind: WeatherKind): string {
  if (s.mode === 'abend') {
    if (o.cloud === null) return 'Keine Werte für heute Abend';
    if (isWet(o)) return snowy(kind) ? 'Heute Abend schneit es bei dir' : 'Heute Abend regnet es bei dir';
    return o.cloud < 35 ? 'Heute Abend bleibt es klar' : 'Heute Abend ist es bewölkt';
  }
  if (s.day === 'morgen') {
    if (o.sunHours === null) return 'Keine Werte für morgen';
    return o.sunHours < 0.75 ? 'Morgen kaum Sonne bei dir' : `Morgen ${formatHalfHours(o.sunHours)}${SPACE}h Sonne bei dir`;
  }
  if (o.sunHours === null) return 'Keine Werte für heute';
  const begun = s.now >= s.sun.sunrise;
  if (o.sunHours < 0.75) return s.to - s.now < 2 * HOUR ? 'Heute kaum noch Sonne bei dir' : 'Heute kaum Sonne bei dir';
  return `Heute ${begun ? 'noch ' : ''}${formatHalfHours(o.sunHours)}${SPACE}h Sonne bei dir`;
}

export function targetHeadline(o: Outlook, s: Situation, { reachable, compared }: { reachable: boolean; compared: boolean }): string {
  if (s.day === 'morgen') {
    if (o.sunHours === null) return 'Keine Werte für morgen';
    return o.sunHours < 0.25 ? 'Morgen keine Sonne' : `Morgen ${formatHalfHours(o.sunHours)}${SPACE}h Sonne`;
  }
  if (!reachable) return 'Heute nicht mehr rechtzeitig erreichbar';
  if (s.mode === 'abend') {
    if (o.cloud === null) return 'Keine Werte für heute Abend';
    return `Abends ${isWet(o) ? 'regnerisch' : o.cloud > 80 ? 'bedeckt' : o.cloud > 28 ? 'teils bewölkt' : 'klar'}`;
  }
  if (o.sunHours === null) return 'Keine Werte für heute';
  const hours = `${formatHalfHours(o.sunHours)}${SPACE}h Sonne`;
  // Vor Sonnenaufgang hängt die Sonne nicht davon ab, ob man jetzt losfährt
  if (!compared || s.now < s.sun.sunrise) return o.sunHours < 0.25 ? 'Heute keine Sonne' : `Heute ${s.now >= s.sun.sunrise ? 'noch ' : ''}${hours}`;
  return o.sunHours < 0.25 ? 'Keine Sonne mehr, wenn du jetzt losfährst' : `Noch ${hours}, wenn du jetzt losfährst`;
}

const capital = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

export function detailTitle(r: Rated, s: Situation): string {
  if (s.mode === 'abend') return capital(r.why);
  return r.gain >= 0.25 ? `${formatHalfHours(r.gain)}${SPACE}h mehr Sonne als bei dir` : 'Nicht sonniger als bei dir';
}

export const stamp = (weather: Weather, now: number) => `Prognose von ${formatStamp(weather.modelRun, now)}`;
