import { hourCells, kindFor, type Rated } from '../core/rating';
import type { Situation } from '../core/situation';
import { skyHour } from '../core/sun';
import type { Places, Weather } from '../data/types';
import { navigate } from '../app/router';
import { Strip } from './Strip';
import { Thumbnail } from './Thumbnail';

interface Props {
  hit: Rated;
  weather: Weather;
  places: Places;
  situation: Situation;
}

export function HitCard({ hit, weather, places, situation }: Props) {
  const { place, arrival } = hit;
  const index = places.indexOf.get(place.id) ?? -1;
  return (
    <button type="button" className="hit" data-key={place.id} onClick={() => navigate(`/ort/${place.id}`)}>
      <Thumbnail place={place} kind={kindFor(weather, index, situation, arrival)} hour={skyHour(situation.skyAt, situation.sun)} />
      <span>
        <span className="name">{place.name}</span>
        <span className="meta">{Math.round(hit.km)} km, {hit.why}</span>
      </span>
      <span className="gain">{hit.head}</span>
      <Strip cells={hourCells(weather, index, situation, arrival ?? undefined)} situation={situation} />
    </button>
  );
}
