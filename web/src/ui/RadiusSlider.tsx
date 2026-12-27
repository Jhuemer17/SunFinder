import type { CSSProperties } from 'react';
import { RADII } from '../config';

interface Props {
  value: number;
  onChange: (radius: number) => void;
}

/** Der Regler läuft über die Stufen, nicht über km: So bleibt der nahe Bereich gut einstellbar */
export function RadiusSlider({ value, onChange }: Props) {
  const index = RADII.indexOf(value);
  const last = RADII.length - 1;
  return (
    <label className="radius">
      <span>Umkreis</span>
      <input
        type="range"
        min={0}
        max={last}
        step={1}
        value={index}
        aria-valuetext={`${value} km`}
        style={{ '--v': index / last } as CSSProperties}
        onChange={e => onChange(RADII[e.target.valueAsNumber] ?? value)}
      />
      <b aria-hidden="true">{value} km</b>
    </label>
  );
}
