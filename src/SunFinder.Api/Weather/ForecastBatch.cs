using SunFinder.Api.Places;

namespace SunFinder.Api.Weather;

/// <summary>The checked response for one group of places, in the order of those places.</summary>
internal sealed record ForecastBatch(DateTimeOffset ModelRun, DateTimeOffset[] Hours, short[][] Values)
{
    // Grid spacing of nwp-v2-1h-1km in degrees.
    private const double CellLat = 0.009;
    private const double CellLon = 0.0135;

    public static ForecastBatch From(ForecastResponse response, IReadOnlyList<Place> places)
    {
        var hours = response.Timestamps;
        if (hours.Length == 0) throw new InvalidDataException("Forecast without timestamps.");
        for (var h = 1; h < hours.Length; h++)
            if (hours[h] - hours[h - 1] != TimeSpan.FromHours(1)) throw new InvalidDataException("Forecast hours are not consecutive.");

        var parameters = WeatherParameter.All;
        var values = parameters.Select(_ => new short[places.Count * hours.Length]).ToArray();
        for (var p = 0; p < places.Count; p++)
        {
            var feature = FindFeature(response.Features, places[p], p);
            for (var i = 0; i < parameters.Count; i++)
            {
                if (!feature.Properties.Parameters.TryGetValue(parameters[i].Source, out var series))
                    throw new InvalidDataException($"Parameter {parameters[i].Source} is missing for place {places[p].Id}.");
                if (series.Data.Length != hours.Length)
                    throw new InvalidDataException($"Parameter {parameters[i].Source} has {series.Data.Length} values for {hours.Length} hours.");

                for (var h = 0; h < hours.Length; h++) values[i][p * hours.Length + h] = parameters[i].Encode(series.Data[h]);
            }
        }

        return new ForecastBatch(response.ReferenceTime, hours, values);
    }

    // GeoSphere answers in request order, but does not document it. So the order is only trusted if the
    // coordinates agree; otherwise the nearest returned grid cell is used.
    private static ForecastFeature FindFeature(ForecastFeature[] features, Place place, int index)
    {
        if (index < features.Length && DistanceInCells(features[index], place) <= 0.51) return features[index];

        var nearest = features.MinBy(f => DistanceInCells(f, place));
        return nearest is not null && DistanceInCells(nearest, place) <= 1
            ? nearest
            : throw new InvalidDataException($"No forecast near place {place.Id} in the response.");
    }

    private static double DistanceInCells(ForecastFeature feature, Place place)
    {
        var c = feature.Geometry.Coordinates;
        return c.Length < 2
            ? double.PositiveInfinity
            : Math.Max(Math.Abs(c[0] - place.Lon) / CellLon, Math.Abs(c[1] - place.Lat) / CellLat);
    }
}
