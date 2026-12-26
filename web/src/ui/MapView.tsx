import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { Radius } from '../config';
import { formatDegrees } from '../core/format';
import type { Coords } from '../core/geo';
import { outlook, type Rated } from '../core/rating';
import type { Situation } from '../core/situation';
import { HOUR } from '../core/time';
import type { Place, Places, Weather } from '../data/types';
import { glowGrid } from '../map/glow';
import { townLabels } from '../map/labels';
import { loadMapData } from '../map/mapData';
import { MapEngine } from '../map/mapEngine';
import { Icon } from './icons';
import { plural } from './plural';

interface Props {
  hits: Rated[];
  selected: string | null;
  onSelect: (id: string) => void;
  home: { place: Place; coords: Coords };
  radius: Radius;
  weather: Weather;
  places: Places;
  situation: Situation;
}

export function MapView({ hits, selected, onSelect, home, radius, weather, places, situation }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const me = useRef<HTMLSpanElement>(null);
  const pins = useRef(new Map<string, HTMLElement>());
  const [engine, setEngine] = useState<MapEngine | null>(null);
  const [moved, setMoved] = useState(false);
  const [failed, setFailed] = useState(false);
  const evening = situation.mode === 'abend';

  useEffect(() => {
    if (!root.current || !canvas.current || !me.current) return;
    const created = new MapEngine(root.current, canvas.current, me.current, setMoved);
    setEngine(created);
    let active = true;
    loadMapData().then(
      data => active && created.setData(data),
      () => active && setFailed(true), // Schilder, Orte und Umkreis funktionieren auch ohne Umrisse
    );
    return () => {
      active = false;
      created.destroy();
    };
  }, []);

  const towns = useMemo(() => townLabels(places.places), [places]);
  const glow = useMemo(() => {
    const { from, to, sun, mode } = situation;
    const hours = Math.max((to - from) / HOUR, 0.01);
    return glowGrid(places.places, places.places.map((_, i) => {
      const o = outlook(weather, i, from, to, sun);
      if (mode === 'abend') return o.cloud === null ? null : 1 - o.cloud / 100;
      return o.sunHours === null ? null : Math.min(1, o.sunHours / hours);
    }));
  }, [places, weather, situation]);

  const { lat, lon } = home.coords;
  useEffect(() => engine?.setHome({ lat, lon, radius }), [engine, lat, lon, radius]);
  useEffect(() => engine?.setTowns(towns), [engine, towns]);
  useEffect(() => engine?.setGlow(glow, evening), [engine, glow, evening]);
  useEffect(() => engine?.setTheme(situation.dark), [engine, situation.dark]);

  const text = (hit: Rated) => (evening ? formatDegrees(hit.outlook.temperature) : hit.head);
  useEffect(() => {
    engine?.setPins(hits.flatMap(hit => {
      const element = pins.current.get(hit.place.id);
      if (!element) return [];
      const label = evening ? formatDegrees(hit.outlook.temperature) : hit.head;
      return [{ lat: hit.place.lat, lon: hit.place.lon, text: label, selected: hit.place.id === selected, element }];
    }));
  }, [engine, hits, selected, evening]);

  return (
    <div
      className="map"
      ref={root}
      role="group"
      tabIndex={0}
      aria-label={`Karte mit ${hits.length} besseren ${plural(hits.length, 'dativ')}. Mit den Pfeiltasten verschieben, mit Plus und Minus zoomen.`}
    >
      <canvas ref={canvas} aria-hidden="true" />
      <span className="me-at" ref={me}><span className="me-dot" role="img" aria-label={`Dein Ort: ${home.place.name}`} /></span>
      {hits.map((hit, i) => (
        <span
          key={hit.place.id}
          className="pin-at"
          ref={el => {
            if (el) pins.current.set(hit.place.id, el);
            else pins.current.delete(hit.place.id);
          }}
        >
          <button
            type="button"
            className="pin"
            style={{ '--c': i } as CSSProperties}
            aria-pressed={hit.place.id === selected}
            aria-label={`${hit.place.name}, ${hit.head}`}
            onClick={() => onSelect(hit.place.id)}
          >
            <span>{text(hit)}</span>
          </button>
        </span>
      ))}
      <div className="zoom">
        <button type="button" className={moved ? '' : 'off'} aria-label="Zurück zu deinem Ort" onClick={() => engine?.recenter()}><i /></button>
        <button type="button" aria-label="Vergrößern" onClick={() => engine?.zoomBy(1.8)}><Icon name="plus" /></button>
        <button type="button" aria-label="Verkleinern" onClick={() => engine?.zoomBy(1 / 1.8)}><Icon name="minus" /></button>
      </div>
      <span className="note">{failed ? 'Umrisse gerade nicht verfügbar' : 'Kartendaten: Natural Earth'}</span>
    </div>
  );
}
