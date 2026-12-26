/** Stunden auf halbe gerundet: "2½", "½", "0" */
export function formatHalfHours(hours: number): string {
  const n = Math.max(0, Math.round(hours * 2));
  const whole = Math.floor(n / 2);
  return n === 0 ? '0' : `${whole || ''}${n % 2 ? '½' : ''}`;
}

const NONE = '–';

export const formatDegrees = (v: number | null) => (v === null ? NONE : `${Math.round(v) || 0}°`.replace('-', '−'));
export const formatSpeed = (v: number | null) => (v === null ? NONE : `${Math.round(v)} km/h`);
export const formatRain = (v: number | null) => (v === null ? NONE : `${v.toFixed(1).replace('.', ',')} mm`);
export const formatPercent = (v: number | null) => (v === null ? NONE : `${Math.round(v)} %`);
export const formatHours = (v: number | null) => (v === null ? NONE : `${formatHalfHours(v)} h`);
