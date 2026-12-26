namespace SunFinder.Api.Weather;

public sealed class WeatherOptions
{
    /// <summary>Relative paths are resolved against the content root.</summary>
    public string DataDirectory { get; set; } = "runtime-data";

    public TimeSpan PollInterval { get; set; } = TimeSpan.FromMinutes(10);

    /// <summary>
    /// A new run starts every 3 h and is published some hours later, so the newest available run is regularly
    /// several hours old. 12 h leaves room for that; beyond it, runs are really missing.
    /// </summary>
    public TimeSpan StaleAfter { get; set; } = TimeSpan.FromHours(12);

    /// <summary>300 points work; 1,000 exceed GeoSphere's URL length limit.</summary>
    public int BatchSize { get; set; } = 300;

    public int Parallelism { get; set; } = 2;

    public TimeSpan RequestTimeout { get; set; } = TimeSpan.FromSeconds(90);

    /// <summary>Per request. 8 requests x 3 attempts x 6 polls stays below GeoSphere's 240 requests/h.</summary>
    public int MaxAttempts { get; set; } = 3;

    public void Validate()
    {
        if (string.IsNullOrWhiteSpace(DataDirectory)) throw new InvalidOperationException("Weather:DataDirectory is missing.");
        if (PollInterval < TimeSpan.FromMinutes(1)) throw new InvalidOperationException("Weather:PollInterval must be at least 1 minute.");
        if (StaleAfter <= TimeSpan.Zero) throw new InvalidOperationException("Weather:StaleAfter must be positive.");
        if (BatchSize is < 1 or > 400) throw new InvalidOperationException("Weather:BatchSize must be 1 to 400.");
        if (Parallelism is < 1 or > 4) throw new InvalidOperationException("Weather:Parallelism must be 1 to 4.");
        if (RequestTimeout <= TimeSpan.Zero) throw new InvalidOperationException("Weather:RequestTimeout must be positive.");
        if (MaxAttempts < 1) throw new InvalidOperationException("Weather:MaxAttempts must be at least 1.");
    }
}
