namespace SunFinder.Api.Weather;

/// <param name="Source">Name in the GeoSphere API.</param>
/// <param name="Name">Name in our API.</param>
/// <param name="Scale">Values are stored as short = value x scale.</param>
public sealed record WeatherParameter(string Source, string Name, int Scale)
{
    public const short Missing = short.MinValue;

    /// <summary>Order of <see cref="WeatherSnapshot.Values"/>. Changing it requires a new snapshot file version.</summary>
    public static readonly IReadOnlyList<WeatherParameter> All =
    [
        new("2t", "temperature", 10),
        new("tcc", "cloudCover", 1),
        new("sund", "sunshine", 1),
        new("tp", "precipitation", 100),
        new("10fg", "gust", 10),
        new("sy", "symbol", 1),
    ];

    public short Encode(double? value)
    {
        if (value is not { } number) return Missing;
        var scaled = Math.Round(number * Scale, MidpointRounding.AwayFromZero);
        return scaled is > short.MinValue and <= short.MaxValue ? (short)scaled : Missing;
    }

    public decimal? Decode(short stored) => stored == Missing ? null : (decimal)stored / Scale;
}
