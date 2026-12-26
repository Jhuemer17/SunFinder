using System.Buffers;
using System.Text.Json;
using SunFinder.Api.Http;

namespace SunFinder.Api.Weather;

/// <summary>Builds the bodies of /api/weather and /api/weather/tomorrow once per snapshot, period and stale state.</summary>
public sealed class WeatherResponses(WeatherStore store, WeatherOptions options, TimeProvider clock)
{
    private sealed record Entry(WeatherSnapshot Snapshot, DateTimeOffset FirstHour, bool Stale, CompressedContent? Response);

    private sealed class Slot
    {
        public volatile Entry? Entry;
    }

    private readonly Lock _building = new();
    private readonly Slot _today = new();
    private readonly Slot _tomorrow = new();

    /// <summary>Null if there is no snapshot or it does not cover the current hour any more.</summary>
    public CompressedContent? GetCurrent()
    {
        var now = clock.GetUtcNow();
        return Get(_today, now, LocalDay.RemainingHours(now), complete: false);
    }

    /// <summary>Null if there is no snapshot or it does not cover the whole next local day.</summary>
    public CompressedContent? GetTomorrow()
    {
        var now = clock.GetUtcNow();
        return Get(_tomorrow, now, LocalDay.NextDay(now), complete: true);
    }

    // The first label contains the date, so an entry for tomorrow expires at local midnight.
    private CompressedContent? Get(
        Slot slot, DateTimeOffset now, (DateTimeOffset First, DateTimeOffset Last) period, bool complete)
    {
        if (store.Current is not { } snapshot) return null;

        var (first, last) = period;
        var stale = snapshot.IsStale(now, options.StaleAfter);
        var entry = slot.Entry;
        if (Matches(entry)) return entry!.Response;

        lock (_building)
        {
            entry = slot.Entry;
            if (Matches(entry)) return entry!.Response;
            var covered = !complete || snapshot.Hours[^1] >= last;
            entry = new Entry(snapshot, first, stale, covered ? Build(snapshot, first, last, stale) : null);
            slot.Entry = entry;
            return entry.Response;
        }

        bool Matches(Entry? e) => e is not null && ReferenceEquals(e.Snapshot, snapshot) && e.FirstHour == first && e.Stale == stale;
    }

    private static CompressedContent? Build(WeatherSnapshot snapshot, DateTimeOffset first, DateTimeOffset last, bool stale)
    {
        var hourCount = snapshot.Hours.Count;
        var selected = Enumerable.Range(0, hourCount).Where(h => snapshot.Hours[h] >= first && snapshot.Hours[h] <= last).ToArray();
        if (selected.Length == 0 || snapshot.Hours[selected[0]] != first) return null;

        var buffer = new ArrayBufferWriter<byte>(256 * 1024);
        using (var json = new Utf8JsonWriter(buffer))
        {
            json.WriteStartObject();
            json.WriteString("placesVersion", snapshot.PlacesVersion);
            json.WriteString("modelRun", Format(snapshot.ModelRun));
            json.WriteString("fetchedAt", Format(snapshot.FetchedAt));
            json.WriteBoolean("stale", stale);
            json.WriteStartArray("hours");
            foreach (var h in selected) json.WriteStringValue(Format(snapshot.Hours[h]));
            json.WriteEndArray();

            json.WriteStartObject("values");
            for (var i = 0; i < WeatherParameter.All.Count; i++)
            {
                var parameter = WeatherParameter.All[i];
                json.WriteStartArray(parameter.Name);
                for (var p = 0; p < snapshot.PlaceCount; p++)
                {
                    json.WriteStartArray();
                    foreach (var h in selected)
                    {
                        if (parameter.Decode(snapshot.Values[i][p * hourCount + h]) is { } value) json.WriteNumberValue(value);
                        else json.WriteNullValue();
                    }

                    json.WriteEndArray();
                }

                json.WriteEndArray();
            }

            json.WriteEndObject();
            json.WriteEndObject();
        }

        return CompressedContent.Json(buffer.WrittenSpan.ToArray());
    }

    private static string Format(DateTimeOffset time) => time.UtcDateTime.ToString("yyyy-MM-dd'T'HH:mm:ss'Z'", System.Globalization.CultureInfo.InvariantCulture);
}
