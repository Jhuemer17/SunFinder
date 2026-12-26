using SunFinder.Api.Places;

namespace SunFinder.Api.Weather;

/// <summary>Holds the current snapshot. Readers always see one complete snapshot.</summary>
public sealed class WeatherStore(SnapshotFile file, PlaceList places, ILogger<WeatherStore> logger)
{
    private volatile WeatherSnapshot? _current;

    public WeatherSnapshot? Current => _current;

    public void Replace(WeatherSnapshot snapshot)
    {
        _current = snapshot;
        try
        {
            file.Save(snapshot);
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException)
        {
            logger.LogError(e, "Snapshot could not be saved to {Path}; it stays in memory only", file.FilePath);
        }
    }

    public void LoadFromDisk()
    {
        try
        {
            var snapshot = file.Load();
            if (snapshot is null) return;
            if (snapshot.PlacesVersion != places.Version || snapshot.PlaceCount != places.Places.Count)
            {
                logger.LogWarning("Saved snapshot belongs to another place list and is ignored");
                return;
            }

            _current = snapshot;
            logger.LogInformation("Loaded model run {ModelRun:u} from disk", snapshot.ModelRun);
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException or InvalidDataException)
        {
            logger.LogWarning(e, "Saved snapshot is unreadable and is ignored");
        }
    }
}
