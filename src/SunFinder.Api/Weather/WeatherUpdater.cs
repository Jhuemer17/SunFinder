using System.Diagnostics;
using SunFinder.Api.Places;

namespace SunFinder.Api.Weather;

public sealed class WeatherUpdater(
    GeoSphereClient client, WeatherStore store, WeatherResponses responses, PlaceList places, ILogger<WeatherUpdater> logger)
{
    /// <summary>Fetches all places if a newer model run exists. On any exception the store is unchanged.</summary>
    public async Task<bool> UpdateAsync(CancellationToken cancellation)
    {
        var latest = await client.GetLatestModelRunAsync(cancellation);
        if (store.Current is { } current && latest <= current.ModelRun) return false;

        var watch = Stopwatch.StartNew();
        var snapshot = await FetchAsync(cancellation);

        // The forecast endpoint may lag behind the metadata.
        if (store.Current is { } previous && snapshot.ModelRun <= previous.ModelRun) return false;

        store.Replace(snapshot);
        responses.GetCurrent();
        responses.GetTomorrow();
        logger.LogInformation("Fetched model run {ModelRun:u} for {Places} places in {Seconds:F1} s",
            snapshot.ModelRun, snapshot.PlaceCount, watch.Elapsed.TotalSeconds);
        return true;
    }

    private async Task<WeatherSnapshot> FetchAsync(CancellationToken cancellation)
    {
        try
        {
            return await client.FetchAsync(places, cancellation);
        }
        catch (MixedModelRunException e)
        {
            logger.LogInformation("{Reason} Fetching once more", e.Message);
            return await client.FetchAsync(places, cancellation);
        }
    }
}
