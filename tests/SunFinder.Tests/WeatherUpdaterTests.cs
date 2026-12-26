using System.Net;
using SunFinder.Api.Weather;

namespace SunFinder.Tests;

public sealed class WeatherUpdaterTests : IDisposable
{
    private readonly TestSystem _system = new();

    public void Dispose() => _system.Dispose();

    private short[] Temperatures(int hour = 0)
    {
        var s = _system.Store.Current!;
        return Enumerable.Range(0, s.PlaceCount).Select(p => s.Values[0][p * s.Hours.Count + hour]).ToArray();
    }

    private short[] Expected() =>
        _system.Places.Places.Select(p => (short)Math.Round(FakeGeoSphere.TemperatureOf(p.Lat) * 10)).ToArray();

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Batches_cover_all_places_in_order(bool reversed)
    {
        _system.Api.ReverseFeatures = reversed;

        Assert.True(await _system.UpdateAsync());

        Assert.Equal(3, _system.Api.ForecastRequests);
        Assert.Equal(Expected(), Temperatures());
        Assert.Equal(Expected(), Temperatures(hour: 59));
        Assert.All(_system.Api.Urls.Skip(1), u => Assert.Contains("start=2026-06-10T08:00", u));
    }

    [Fact]
    public async Task Fetches_only_when_there_is_a_new_model_run()
    {
        await _system.UpdateAsync();
        Assert.False(await _system.UpdateAsync());
        Assert.Equal(3, _system.Api.ForecastRequests);

        _system.Api.ModelRun = "2026-06-10T06:00+00:00";
        Assert.True(await _system.UpdateAsync());
        Assert.Equal(6, _system.Api.ForecastRequests);
        Assert.Equal(6, _system.Store.Current!.ModelRun.Hour);
    }

    [Fact]
    public async Task Mixed_model_runs_are_fetched_again()
    {
        _system.Api.ModelRunOf = n => n == 1 ? "2026-06-10T03:00+00:00" : "2026-06-10T06:00+00:00";

        Assert.True(await _system.UpdateAsync());

        Assert.Equal(6, _system.Api.ForecastRequests);
        Assert.Equal(6, _system.Store.Current!.ModelRun.Hour);
    }

    [Fact]
    public async Task Repeatedly_mixed_model_runs_are_rejected()
    {
        _system.Api.ModelRunOf = n => n % 3 == 1 ? "2026-06-10T03:00+00:00" : "2026-06-10T06:00+00:00";

        await Assert.ThrowsAsync<MixedModelRunException>(_system.UpdateAsync);
        Assert.Null(_system.Store.Current);
    }

    [Fact]
    public async Task A_failed_fetch_keeps_the_last_snapshot()
    {
        await _system.UpdateAsync();
        var before = _system.Store.Current;
        _system.Api.ModelRun = "2026-06-10T06:00+00:00";
        _system.Api.Intercept = n => n >= 5 ? new HttpResponseMessage(HttpStatusCode.BadGateway) : null;

        await Assert.ThrowsAsync<HttpRequestException>(_system.UpdateAsync);

        Assert.Same(before, _system.Store.Current);
        Assert.NotNull(_system.Responses.GetCurrent());
        Assert.Equal(before!.ModelRun, _system.File.Load()!.ModelRun);
    }

    [Fact]
    public async Task Server_errors_and_broken_bodies_are_retried()
    {
        _system.Api.Intercept = n => n switch
        {
            1 => new HttpResponseMessage(HttpStatusCode.ServiceUnavailable),
            2 => FakeGeoSphere.Json("{\"reference_time\":"),
            _ => null,
        };

        Assert.True(await _system.UpdateAsync());
        Assert.Equal(2, _system.Clock.Delays.Count);
        Assert.Equal(Expected(), Temperatures());
    }

    [Theory]
    [InlineData("Retry-After", "30")]
    [InlineData("RateLimit-Reset", "30")]
    public async Task A_429_waits_as_long_as_requested(string header, string value)
    {
        _system.Api.Intercept = n => n == 1 ? TooManyRequests(header, value) : null;

        Assert.True(await _system.UpdateAsync());
        Assert.Equal(TimeSpan.FromSeconds(30), Assert.Single(_system.Clock.Delays));
    }

    [Fact]
    public async Task A_429_with_a_long_wait_ends_the_fetch()
    {
        _system.Api.Intercept = _ => TooManyRequests("RateLimit-Reset", "1800");

        var e = await Assert.ThrowsAsync<RateLimitedException>(_system.UpdateAsync);

        Assert.Equal(TimeSpan.FromMinutes(30), e.RetryAfter);
        Assert.Empty(_system.Clock.Delays);
        Assert.InRange(_system.Api.ForecastRequests, 1, _system.Options.Parallelism);
    }

    private static HttpResponseMessage TooManyRequests(string header, string value)
    {
        var response = new HttpResponseMessage(HttpStatusCode.TooManyRequests);
        response.Headers.TryAddWithoutValidation(header, value);
        return response;
    }
}
