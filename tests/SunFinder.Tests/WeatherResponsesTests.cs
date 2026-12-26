using System.Globalization;
using System.Text.Json;
using SunFinder.Api.Weather;

namespace SunFinder.Tests;

public class WeatherResponsesTests
{
    [Theory]
    // Summer: UTC+2
    [InlineData("2026-06-10T12:20Z", "2026-06-10T13:00Z", "2026-06-10T22:00Z", 10)]
    [InlineData("2026-06-10T12:00Z", "2026-06-10T13:00Z", "2026-06-10T22:00Z", 10)]
    [InlineData("2026-06-10T21:59Z", "2026-06-10T22:00Z", "2026-06-10T22:00Z", 1)]
    [InlineData("2026-06-10T22:00Z", "2026-06-10T23:00Z", "2026-06-11T22:00Z", 24)]
    [InlineData("2026-06-10T22:01Z", "2026-06-10T23:00Z", "2026-06-11T22:00Z", 24)]
    // Clocks go forward on 2026-03-29: 23 hours
    [InlineData("2026-03-28T22:59Z", "2026-03-28T23:00Z", "2026-03-28T23:00Z", 1)]
    [InlineData("2026-03-28T23:00Z", "2026-03-29T00:00Z", "2026-03-29T22:00Z", 23)]
    [InlineData("2026-03-29T01:30Z", "2026-03-29T02:00Z", "2026-03-29T22:00Z", 21)]
    // Clocks go back on 2026-10-25: 25 hours, 02:30 local occurs twice
    [InlineData("2026-10-24T22:00Z", "2026-10-24T23:00Z", "2026-10-25T23:00Z", 25)]
    [InlineData("2026-10-25T00:30Z", "2026-10-25T01:00Z", "2026-10-25T23:00Z", 23)]
    [InlineData("2026-10-25T01:30Z", "2026-10-25T02:00Z", "2026-10-25T23:00Z", 22)]
    public async Task Contains_the_running_hour_to_the_end_of_the_local_day(string now, string first, string last, int count)
    {
        using var system = new TestSystem(now);
        system.Api.ModelRun = now[..11] + "00:00+00:00";
        await system.UpdateAsync();

        var root = Parse(system);
        var hours = root.GetProperty("hours").EnumerateArray().Select(h => h.GetDateTimeOffset()).ToArray();

        Assert.Equal(count, hours.Length);
        Assert.Equal(DateTimeOffset.Parse(first, CultureInfo.InvariantCulture), hours[0]);
        Assert.Equal(DateTimeOffset.Parse(last, CultureInfo.InvariantCulture), hours[^1]);
        foreach (var parameter in root.GetProperty("values").EnumerateObject())
        {
            Assert.Equal(system.Places.Places.Count, parameter.Value.GetArrayLength());
            Assert.All(parameter.Value.EnumerateArray(), place => Assert.Equal(count, place.GetArrayLength()));
        }

        // The fake numbers its hours from the start of the fetch hour, so the running hour's label is number 1.
        Assert.Equal(1, root.GetProperty("values").GetProperty("sunshine")[0][0].GetInt32());
    }

    [Fact]
    public async Task Is_built_once_per_hour()
    {
        using var system = new TestSystem("2026-06-10T08:20Z");
        await system.UpdateAsync();
        var first = system.Responses.GetCurrent();

        system.Clock.Now = system.Clock.Now.AddMinutes(39);
        Assert.Same(first, system.Responses.GetCurrent());

        system.Clock.Now = system.Clock.Now.AddMinutes(1);
        Assert.NotSame(first, system.Responses.GetCurrent());
        Assert.NotEqual(first!.ETag, system.Responses.GetCurrent()!.ETag);
    }

    [Fact]
    public async Task Is_stale_when_the_model_run_is_older_than_the_limit()
    {
        using var system = new TestSystem("2026-06-10T08:20Z"); // model run 03:00, limit 12 h
        await system.UpdateAsync();

        system.Clock.Now = new DateTimeOffset(2026, 6, 10, 15, 0, 0, TimeSpan.Zero);
        Assert.False(Parse(system).GetProperty("stale").GetBoolean());

        // Within the same hour, so the cached body must be replaced.
        system.Clock.Now = system.Clock.Now.AddSeconds(1);
        Assert.True(Parse(system).GetProperty("stale").GetBoolean());
    }

    [Fact]
    public async Task Is_missing_without_data_or_when_the_forecast_has_run_out()
    {
        using var system = new TestSystem("2026-06-10T08:20Z");
        Assert.Null(system.Responses.GetCurrent());

        await system.UpdateAsync();
        system.Clock.Now = system.Clock.Now.AddHours(60);
        Assert.Null(system.Responses.GetCurrent());
    }

    [Fact]
    public async Task Names_the_place_list_it_belongs_to()
    {
        using var system = new TestSystem();
        await system.UpdateAsync();

        var places = JsonDocument.Parse(system.Places.Response.Raw).RootElement;
        Assert.Equal(places.GetProperty("version").GetString(), Parse(system).GetProperty("placesVersion").GetString());
    }

    [Theory]
    [InlineData("2026-06-10T12:20Z", "2026-06-10T23:00Z", "2026-06-11T22:00Z", 24)]
    [InlineData("2026-06-10T21:59Z", "2026-06-10T23:00Z", "2026-06-11T22:00Z", 24)]
    [InlineData("2026-06-10T22:00Z", "2026-06-11T23:00Z", "2026-06-12T22:00Z", 24)]
    // The next day is 2026-03-29 with 23 hours, or 2026-10-25 with 25
    [InlineData("2026-03-28T12:00Z", "2026-03-29T00:00Z", "2026-03-29T22:00Z", 23)]
    [InlineData("2026-10-24T12:00Z", "2026-10-24T23:00Z", "2026-10-25T23:00Z", 25)]
    // The clocks change today
    [InlineData("2026-03-29T00:30Z", "2026-03-29T23:00Z", "2026-03-30T22:00Z", 24)]
    [InlineData("2026-10-25T00:30Z", "2026-10-26T00:00Z", "2026-10-26T23:00Z", 24)]
    public async Task Tomorrow_is_the_whole_next_local_day(string now, string first, string last, int count)
    {
        using var system = new TestSystem(now);
        system.Api.ModelRun = now[..11] + "00:00+00:00";
        await system.UpdateAsync();

        var root = ParseTomorrow(system);
        var hours = root.GetProperty("hours").EnumerateArray().Select(h => h.GetDateTimeOffset()).ToArray();

        Assert.Equal(count, hours.Length);
        Assert.Equal(DateTimeOffset.Parse(first, CultureInfo.InvariantCulture), hours[0]);
        Assert.Equal(DateTimeOffset.Parse(last, CultureInfo.InvariantCulture), hours[^1]);

        // The fake numbers its hours from the start of the fetch hour.
        var offset = (int)(hours[0] - LocalDay.StartOfHour(system.Clock.Now)).TotalHours;
        Assert.Equal(offset, root.GetProperty("values").GetProperty("sunshine")[0][0].GetInt32());
        Assert.Equal(count, root.GetProperty("values").GetProperty("symbol")[6].GetArrayLength());
    }

    [Fact]
    public async Task Tomorrow_is_kept_until_midnight_and_then_becomes_today()
    {
        using var system = new TestSystem("2026-06-10T20:20Z"); // 22:20 local
        system.Api.ModelRun = "2026-06-10T18:00+00:00";
        await system.UpdateAsync();
        var tomorrow = system.Responses.GetTomorrow();
        var hours = ParseTomorrow(system).GetProperty("hours").GetRawText();

        system.Clock.Now = system.Clock.Now.AddMinutes(99); // 23:59
        Assert.Same(tomorrow, system.Responses.GetTomorrow());

        system.Clock.Now = system.Clock.Now.AddMinutes(1);
        Assert.NotSame(tomorrow, system.Responses.GetTomorrow());
        Assert.Equal("2026-06-11T23:00:00Z", ParseTomorrow(system).GetProperty("hours")[0].GetString());
        Assert.Equal(hours, Parse(system).GetProperty("hours").GetRawText());
    }

    [Fact]
    public async Task Tomorrow_is_missing_unless_the_snapshot_covers_all_of_it()
    {
        using var system = new TestSystem("2026-06-10T08:20Z");
        Assert.Null(system.Responses.GetTomorrow());

        // Labels start at 08:00Z, so the last one needed (06-11T22:00Z) is number 39.
        system.Api.HourCount = 38;
        await system.UpdateAsync();
        Assert.NotNull(system.Responses.GetCurrent());
        Assert.Null(system.Responses.GetTomorrow());

        system.Api.HourCount = 39;
        system.Api.ModelRun = "2026-06-10T06:00+00:00";
        await system.UpdateAsync();
        Assert.NotNull(system.Responses.GetTomorrow());
    }

    private static JsonElement Parse(TestSystem system) =>
        JsonDocument.Parse(system.Responses.GetCurrent()!.Raw).RootElement;

    private static JsonElement ParseTomorrow(TestSystem system) =>
        JsonDocument.Parse(system.Responses.GetTomorrow()!.Raw).RootElement;
}
