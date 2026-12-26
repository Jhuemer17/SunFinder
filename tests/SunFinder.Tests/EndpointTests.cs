using System.IO.Compression;
using System.Net;
using System.Net.Http.Headers;
using System.Text.Json;
using Microsoft.Extensions.DependencyInjection;
using SunFinder.Api.Places;
using SunFinder.Api.Weather;

namespace SunFinder.Tests;

/// <summary>The real app on a loopback port, with GeoSphere and the clock replaced.</summary>
public sealed class EndpointTests : IAsyncLifetime
{
    private readonly TestClock _clock = new("2026-06-10T08:20Z");
    private TestHost _host = null!;

    private HttpClient Http => _host.Http;

    public async Task InitializeAsync() => _host = await TestHost.StartAsync(_clock);

    public async Task DisposeAsync() => await _host.DisposeAsync();

    private Task UpdateAsync() => _host.Services.GetRequiredService<WeatherUpdater>().UpdateAsync(CancellationToken.None);

    [Fact]
    public async Task Weather_is_503_with_problem_details_until_there_is_data()
    {
        var response = await Http.GetAsync("/api/weather");

        Assert.Equal(HttpStatusCode.ServiceUnavailable, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType!.MediaType);
        Assert.Equal("degraded", await HealthAsync());
    }

    [Fact]
    public async Task Weather_matches_the_place_list_and_supports_etags()
    {
        await UpdateAsync();
        var places = await JsonAsync(await Http.GetAsync("/api/places"));
        var response = await Http.GetAsync("/api/weather");
        var weather = await JsonAsync(response);

        Assert.Equal(places.GetProperty("version").GetString(), weather.GetProperty("placesVersion").GetString());
        Assert.Equal(places.GetProperty("places").GetArrayLength(), weather.GetProperty("values").GetProperty("symbol").GetArrayLength());
        Assert.Equal("no-cache", response.Headers.CacheControl!.ToString());
        Assert.Equal(HttpStatusCode.NotModified, (await GetAsync("/api/weather", etag: response.Headers.ETag)).StatusCode);

        _clock.Now = _clock.Now.AddHours(1);
        Assert.Equal(HttpStatusCode.OK, (await GetAsync("/api/weather", etag: response.Headers.ETag)).StatusCode);
    }

    [Fact]
    public async Task Tomorrow_has_its_own_etag_and_the_same_headers()
    {
        var missing = await Http.GetAsync("/api/weather/tomorrow");
        Assert.Equal(HttpStatusCode.ServiceUnavailable, missing.StatusCode);
        Assert.Equal("application/problem+json", missing.Content.Headers.ContentType!.MediaType);
        Assert.Equal("no-store", missing.Headers.CacheControl!.ToString());
        Assert.Equal(TimeSpan.FromMinutes(1), missing.Headers.RetryAfter!.Delta);

        await UpdateAsync();
        var today = await Http.GetAsync("/api/weather");
        var response = await GetAsync("/api/weather/tomorrow", "br");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("br", response.Content.Headers.ContentEncoding.Single());
        Assert.Equal("no-cache", response.Headers.CacheControl!.ToString());
        Assert.NotEqual(today.Headers.ETag, response.Headers.ETag);
        Assert.Equal(24, (await JsonAsync(await Http.GetAsync("/api/weather/tomorrow"))).GetProperty("hours").GetArrayLength());

        // Still the same body an hour later, but a new one after local midnight.
        _clock.Now = _clock.Now.AddHours(1);
        Assert.Equal(HttpStatusCode.NotModified, (await GetAsync("/api/weather/tomorrow", etag: response.Headers.ETag)).StatusCode);
        _clock.Now = new DateTimeOffset(2026, 6, 10, 22, 0, 0, TimeSpan.Zero);
        Assert.NotEqual(HttpStatusCode.NotModified, (await GetAsync("/api/weather/tomorrow", etag: response.Headers.ETag)).StatusCode);
    }

    [Theory]
    [InlineData("br, gzip", "br")]
    [InlineData("gzip", "gzip")]
    [InlineData("br;q=0, gzip", "gzip")]
    [InlineData(null, null)]
    public async Task Places_are_sent_in_an_accepted_encoding(string? accept, string? expected)
    {
        var response = await GetAsync("/api/places", accept);
        Assert.Equal(expected, response.Content.Headers.ContentEncoding.SingleOrDefault());
        Assert.Equal(HttpStatusCode.NotModified, (await GetAsync("/api/places", accept, response.Headers.ETag)).StatusCode);

        Stream body = await response.Content.ReadAsStreamAsync();
        body = expected switch
        {
            "br" => new BrotliStream(body, CompressionMode.Decompress),
            "gzip" => new GZipStream(body, CompressionMode.Decompress),
            _ => body,
        };
        Assert.Equal(2114, JsonDocument.Parse(body).RootElement.GetProperty("places").GetArrayLength());
    }

    [Fact]
    public async Task Health_depends_on_the_age_of_the_model_run()
    {
        await UpdateAsync();
        Assert.Equal("healthy", await HealthAsync());

        _clock.Now = _clock.Now.AddHours(12);
        Assert.Equal("degraded", await HealthAsync());
    }

    [Fact]
    public void The_place_list_is_complete()
    {
        var places = _host.Services.GetRequiredService<PlaceList>().Places;

        Assert.Equal(2114, places.Select(p => p.Id).Distinct().Count());
        Assert.Equal(2114, places.Select(p => (p.Name, p.State)).Distinct().Count());
        Assert.Equal(9, places.Select(p => p.State).Distinct().Count());
        Assert.Equal(23, places.Count(p => p.Name.StartsWith("Wien, ", StringComparison.Ordinal)));
        Assert.All(places, p => Assert.True(p.Lat is > 46.3 and < 49.1 && p.Lon is > 9.5 and < 17.2 && p.Elevation is > 100 and < 2100, p.Name));
        Assert.Contains(places, p => p.Name == "Wörgl");
    }

    [Fact]
    public async Task Every_place_has_a_population_and_the_matching_landscape()
    {
        var places = _host.Services.GetRequiredService<PlaceList>().Places;

        Assert.All(places, p => Assert.True(p.Population > 0, p.Name));
        Assert.All(places, p => Assert.Equal(
            p.Name.StartsWith("Wien, ", StringComparison.Ordinal) || p.Population >= 20_000 ? "stadt" : p.Population >= 2_000 ? "haeuser" : "natur",
            p.Landscape));
        Assert.Equal("stadt", places.Single(p => p.Name == "Graz").Landscape);
        Assert.Equal("stadt", places.Single(p => p.Name == "Wien, Innere Stadt").Landscape);
        Assert.Equal("haeuser", places.Single(p => p.Name == "Wörgl").Landscape);
        Assert.Equal("natur", places.Single(p => p.Name == "Hallstatt").Landscape);

        var graz = (await JsonAsync(await Http.GetAsync("/api/places"))).GetProperty("places").EnumerateArray()
            .Single(p => p.GetProperty("name").GetString() == "Graz");
        Assert.Equal("stadt", graz.GetProperty("landscape").GetString());
        Assert.InRange(graz.GetProperty("population").GetInt32(), 250_000, 400_000);
    }

    private async Task<string?> HealthAsync() =>
        (await JsonAsync(await Http.GetAsync("/health"))).GetProperty("status").GetString();

    private async Task<HttpResponseMessage> GetAsync(string path, string? accept = null, EntityTagHeaderValue? etag = null)
    {
        var request = new HttpRequestMessage(HttpMethod.Get, path);
        if (accept is not null) request.Headers.TryAddWithoutValidation("Accept-Encoding", accept);
        if (etag is not null) request.Headers.IfNoneMatch.Add(etag);
        return await Http.SendAsync(request);
    }

    private static async Task<JsonElement> JsonAsync(HttpResponseMessage response) =>
        JsonDocument.Parse(await response.Content.ReadAsStringAsync()).RootElement;
}
