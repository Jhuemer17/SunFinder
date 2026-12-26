using System.Globalization;
using System.Net;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization.Metadata;
using SunFinder.Api.Places;

namespace SunFinder.Api.Weather;

/// <summary>Batches of one fetch came from different model runs or cover different hours.</summary>
public sealed class MixedModelRunException(string message) : Exception(message);

/// <summary>GeoSphere asks for a longer pause than a retry within the same fetch can bridge.</summary>
public sealed class RateLimitedException(TimeSpan retryAfter)
    : Exception($"GeoSphere rate limit reached, retry after {retryAfter}.")
{
    public TimeSpan RetryAfter { get; } = retryAfter;
}

public sealed class GeoSphereClient(
    HttpMessageHandler handler, WeatherOptions options, TimeProvider clock, ILogger<GeoSphereClient> logger)
{
    private const string BaseUrl = "https://dataset.api.hub.geosphere.at/v1";
    private const string Dataset = "forecast/nwp-v2-1h-1km";
    private static readonly TimeSpan LongestInlineWait = TimeSpan.FromMinutes(2);

    private readonly HttpClient _http = new(handler, disposeHandler: false)
    {
        Timeout = Timeout.InfiniteTimeSpan, // each attempt has its own timeout that also covers the body
        DefaultRequestHeaders = { { "User-Agent", "SunFinder/0.1" } },
    };

    public async Task<DateTimeOffset> GetLatestModelRunAsync(CancellationToken cancellation)
    {
        var metadata = await GetAsync($"{BaseUrl}/grid/{Dataset}/metadata", GeoSphereJsonContext.Default.MetadataResponse, cancellation);
        return metadata.LastForecastReferenceTime;
    }

    /// <summary>Fetches all places. Throws <see cref="MixedModelRunException"/> if a run is published meanwhile.</summary>
    public async Task<WeatherSnapshot> FetchAsync(PlaceList places, CancellationToken cancellation)
    {
        // Fixed for all batches; the API's default is "now" and would shift if the hour changes during the fetch.
        var start = LocalDay.StartOfHour(clock.GetUtcNow());
        var groups = places.Places.Chunk(options.BatchSize).ToArray();
        var batches = new ForecastBatch[groups.Length];

        await Parallel.ForEachAsync(
            Enumerable.Range(0, groups.Length),
            new ParallelOptions { MaxDegreeOfParallelism = options.Parallelism, CancellationToken = cancellation },
            async (i, token) =>
            {
                var response = await GetAsync(ForecastUrl(groups[i], start), GeoSphereJsonContext.Default.ForecastResponse, token);
                batches[i] = ForecastBatch.From(response, groups[i]);
            });

        var first = batches[0];
        if (batches.Any(b => b.ModelRun != first.ModelRun))
            throw new MixedModelRunException("The batches belong to different model runs.");
        if (batches.Any(b => !b.Hours.AsSpan().SequenceEqual(first.Hours)))
            throw new MixedModelRunException("The batches cover different hours.");

        // Batches cover consecutive places, so appending them keeps the [place, hour] layout.
        var values = WeatherParameter.All.Select((_, i) => batches.SelectMany(b => b.Values[i]).ToArray()).ToArray();
        for (var i = 0; i < values.Length; i++)
            if (values[i].All(v => v == WeatherParameter.Missing))
                throw new InvalidDataException($"Parameter {WeatherParameter.All[i].Source} has no values at all.");

        return new WeatherSnapshot(places.Version, places.Places.Count, first.ModelRun, clock.GetUtcNow(), first.Hours, values);
    }

    private static string ForecastUrl(IReadOnlyList<Place> places, DateTimeOffset start)
    {
        var url = new StringBuilder($"{BaseUrl}/timeseries/{Dataset}?output_format=geojson&parameters=");
        url.AppendJoin(',', WeatherParameter.All.Select(p => p.Source));
        url.Append(CultureInfo.InvariantCulture, $"&start={start:yyyy-MM-ddTHH:mm}");
        foreach (var place in places) url.Append(CultureInfo.InvariantCulture, $"&lat_lon={place.Lat},{place.Lon}");
        return url.ToString();
    }

    private async Task<T> GetAsync<T>(string url, JsonTypeInfo<T> type, CancellationToken cancellation)
    {
        for (var attempt = 1; ; attempt++)
        {
            TimeSpan wait;
            string reason;
            try
            {
                using var timeout = CancellationTokenSource.CreateLinkedTokenSource(cancellation);
                timeout.CancelAfter(options.RequestTimeout);
                using var response = await _http.GetAsync(url, HttpCompletionOption.ResponseHeadersRead, timeout.Token);

                if (response.IsSuccessStatusCode)
                {
                    await using var body = await response.Content.ReadAsStreamAsync(timeout.Token);
                    return await JsonSerializer.DeserializeAsync(body, type, timeout.Token)
                        ?? throw new InvalidDataException("GeoSphere returned an empty document.");
                }

                reason = $"HTTP {(int)response.StatusCode}";
                wait = Backoff(attempt);
                if (response.StatusCode == HttpStatusCode.TooManyRequests)
                {
                    var requested = RequestedWait(response);
                    if (requested > LongestInlineWait || attempt >= options.MaxAttempts) throw new RateLimitedException(requested);
                    if (requested > wait) wait = requested;
                }
                else if ((int)response.StatusCode < 500 && response.StatusCode != HttpStatusCode.RequestTimeout)
                {
                    throw new InvalidDataException($"GeoSphere rejected the request: {reason}.");
                }
                else if (attempt >= options.MaxAttempts)
                {
                    throw new HttpRequestException($"GeoSphere failed: {reason}.");
                }
            }
            catch (Exception e) when (IsTransient(e) && attempt < options.MaxAttempts && !cancellation.IsCancellationRequested)
            {
                reason = e is OperationCanceledException ? "timeout" : e.Message;
                wait = Backoff(attempt);
            }

            logger.LogWarning("GeoSphere request failed ({Reason}), attempt {Attempt}, next in {Wait}", reason, attempt, wait);
            await Task.Delay(wait, clock, cancellation);
        }
    }

    private static bool IsTransient(Exception e) =>
        e is HttpRequestException { StatusCode: null } or IOException or OperationCanceledException or JsonException;

    private static TimeSpan Backoff(int attempt) =>
        TimeSpan.FromSeconds(2 * Math.Pow(3, attempt - 1) * (1 + Random.Shared.NextDouble() / 4));

    // Without any stated wait, an exhausted hourly quota means pausing for the whole window.
    private TimeSpan RequestedWait(HttpResponseMessage response)
    {
        if (response.Headers.RetryAfter is { } retryAfter)
        {
            var wait = retryAfter.Delta ?? retryAfter.Date - clock.GetUtcNow() ?? TimeSpan.Zero;
            if (wait > TimeSpan.Zero) return wait;
        }

        if (Header("RateLimit-Reset") is { } seconds and > 0) return TimeSpan.FromSeconds(seconds);
        return Header("X-RateLimit-Remaining-Hour") == 0 ? TimeSpan.FromHours(1) : TimeSpan.Zero;

        int? Header(string name) =>
            response.Headers.TryGetValues(name, out var v) && int.TryParse(v.First(), CultureInfo.InvariantCulture, out var n) ? n : null;
    }
}
