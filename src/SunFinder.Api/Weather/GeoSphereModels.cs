using System.Text.Json.Serialization;

namespace SunFinder.Api.Weather;

internal sealed record ForecastResponse(
    [property: JsonPropertyName("reference_time"), JsonRequired] DateTimeOffset ReferenceTime,
    [property: JsonPropertyName("timestamps"), JsonRequired] DateTimeOffset[] Timestamps,
    [property: JsonPropertyName("features"), JsonRequired] ForecastFeature[] Features);

internal sealed record ForecastFeature(
    [property: JsonPropertyName("geometry"), JsonRequired] ForecastGeometry Geometry,
    [property: JsonPropertyName("properties"), JsonRequired] ForecastProperties Properties);

/// <param name="Coordinates">Longitude, latitude of the grid cell (not the requested point).</param>
internal sealed record ForecastGeometry(
    [property: JsonPropertyName("coordinates"), JsonRequired] double[] Coordinates);

internal sealed record ForecastProperties(
    [property: JsonPropertyName("parameters"), JsonRequired] Dictionary<string, ForecastSeries> Parameters);

internal sealed record ForecastSeries(
    [property: JsonPropertyName("data"), JsonRequired] float?[] Data);

internal sealed record MetadataResponse(
    [property: JsonPropertyName("last_forecast_reftime"), JsonRequired] DateTimeOffset LastForecastReferenceTime);

[JsonSerializable(typeof(ForecastResponse))]
[JsonSerializable(typeof(MetadataResponse))]
internal sealed partial class GeoSphereJsonContext : JsonSerializerContext;
