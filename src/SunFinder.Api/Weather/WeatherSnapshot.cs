namespace SunFinder.Api.Weather;

/// <summary>One complete model run for all places. Immutable by convention.</summary>
/// <param name="Hours">
/// GeoSphere labels: each names the END of its hour. Sunshine, precipitation and gusts at 14:00 cover 13:00-14:00.
/// </param>
/// <param name="Values">One array per <see cref="WeatherParameter.All"/>, laid out as [place * Hours.Count + hour].</param>
public sealed record WeatherSnapshot(
    string PlacesVersion,
    int PlaceCount,
    DateTimeOffset ModelRun,
    DateTimeOffset FetchedAt,
    IReadOnlyList<DateTimeOffset> Hours,
    IReadOnlyList<short[]> Values)
{
    public bool IsStale(DateTimeOffset now, TimeSpan limit) => now - ModelRun > limit;
}
