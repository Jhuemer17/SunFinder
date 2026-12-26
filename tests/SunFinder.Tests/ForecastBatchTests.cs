using System.Text.Json;
using SunFinder.Api.Places;
using SunFinder.Api.Weather;

namespace SunFinder.Tests;

public class ForecastBatchTests
{
    private static readonly Place Vienna = new("901", "Wien, Innere Stadt", "Wien", 48.20906, 16.37135, 171, 1000, "natur");
    private static readonly Place Innsbruck = new("70101", "Innsbruck", "Tirol", 47.26266, 11.39454, 574, 1000, "natur");
    private static readonly Place Graz = new("60101", "Graz", "Steiermark", 47.06667, 15.45, 353, 1000, "natur");

    private static ForecastResponse Recorded(Func<string, string>? change = null)
    {
        var json = File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "Fixtures", "forecast.json"));
        return JsonSerializer.Deserialize(change?.Invoke(json) ?? json, GeoSphereJsonContext.Default.ForecastResponse)!;
    }

    private static decimal? Value(ForecastBatch batch, string parameter, int place, int hour)
    {
        var i = WeatherParameter.All.ToList().FindIndex(p => p.Name == parameter);
        return WeatherParameter.All[i].Decode(batch.Values[i][place * batch.Hours.Length + hour]);
    }

    [Fact]
    public void Reads_a_recorded_response()
    {
        var batch = ForecastBatch.From(Recorded(), [Vienna, Innsbruck, Graz]);

        Assert.Equal(new DateTimeOffset(2026, 12, 26, 15, 0, 0, TimeSpan.Zero), batch.ModelRun);
        Assert.Equal(6, batch.Hours.Length);
        Assert.Equal(new DateTimeOffset(2026, 12, 27, 7, 0, 0, TimeSpan.Zero), batch.Hours[0]);
        Assert.Equal(3.8m, Value(batch, "temperature", 0, 0));
        Assert.Equal(677m, Value(batch, "sunshine", 0, 5));
        Assert.Equal(0.09m, Value(batch, "precipitation", 1, 5));
        Assert.Equal(4m, Value(batch, "symbol", 1, 1));
        Assert.Equal(1.3m, Value(batch, "gust", 2, 0));
    }

    [Fact]
    public void Keeps_nulls_as_missing()
    {
        var batch = ForecastBatch.From(Recorded(j => j.Replace("[3.8,6.6,", "[null,6.6,")), [Vienna, Innsbruck, Graz]);

        Assert.Null(Value(batch, "temperature", 0, 0));
        Assert.Equal(6.6m, Value(batch, "temperature", 0, 1));
    }

    [Fact]
    public void Finds_the_right_feature_if_the_order_differs()
    {
        var batch = ForecastBatch.From(Recorded(), [Graz, Vienna, Innsbruck]);

        Assert.Equal(1.4m, Value(batch, "temperature", 0, 0));
        Assert.Equal(3.8m, Value(batch, "temperature", 1, 0));
        Assert.Equal(0.4m, Value(batch, "temperature", 2, 0));
    }

    [Fact]
    public void Rejects_a_response_without_the_requested_place()
    {
        var linz = new Place("40101", "Linz", "Oberösterreich", 48.30639, 14.28611, 266, 1000, "natur");
        Assert.Throws<InvalidDataException>(() => ForecastBatch.From(Recorded(), [Vienna, Innsbruck, linz]));
    }

    [Fact]
    public void Rejects_a_missing_parameter_and_a_short_series()
    {
        Assert.Throws<InvalidDataException>(() => ForecastBatch.From(Recorded(j => j.Replace("\"sund\"", "\"other\"")), [Vienna]));
        Assert.Throws<InvalidDataException>(() => ForecastBatch.From(Recorded(j => j.Replace("[3.8,6.6,", "[6.6,")), [Vienna]));
    }
}
