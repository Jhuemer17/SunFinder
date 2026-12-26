using System.IO.Compression;
using System.Net;
using System.Net.Http.Headers;
using System.Text.Json;
using Microsoft.AspNetCore.Builder;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Hosting;
using SunFinder.Api;
using SunFinder.Api.Places;
using SunFinder.Api.Weather;

namespace SunFinder.Tests;

/// <summary>The real app on a loopback port, with GeoSphere and the clock replaced.</summary>
public sealed class EndpointTests : IAsyncLifetime
{
    private readonly TestClock _clock = new("2026-06-10T08:20Z");
    private readonly string _data = Path.Combine(Path.GetTempPath(), "sunfinder-tests", Guid.NewGuid().ToString("N"));
    private readonly HttpClient _http = new();
    private WebApplication _app = null!;

    public async Task InitializeAsync()
    {
        _app = AppFactory.Create(
            ["--urls", "http://127.0.0.1:0", $"--Weather:DataDirectory={_data}", "--Logging:LogLevel:Default=None"],
            services =>
            {
                services.RemoveAll<IHostedService>(); // updates are triggered by the tests
                services.Replace(ServiceDescriptor.Singleton<HttpMessageHandler>(new FakeGeoSphere()));
                services.Replace(ServiceDescriptor.Singleton<TimeProvider>(_clock));
            });
        await _app.StartAsync();
        _http.BaseAddress = new Uri(_app.Urls.Single());
    }

    public async Task DisposeAsync()
    {
        _http.Dispose();
        await _app.DisposeAsync();
        if (Directory.Exists(_data)) Directory.Delete(_data, recursive: true);
    }

    private Task UpdateAsync() => _app.Services.GetRequiredService<WeatherUpdater>().UpdateAsync(CancellationToken.None);

    [Fact]
    public async Task Weather_is_503_with_problem_details_until_there_is_data()
    {
        var response = await _http.GetAsync("/api/weather");

        Assert.Equal(HttpStatusCode.ServiceUnavailable, response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType!.MediaType);
        Assert.Equal("degraded", await HealthAsync());
    }

    [Fact]
    public async Task Weather_matches_the_place_list_and_supports_etags()
    {
        await UpdateAsync();
        var places = await JsonAsync(await _http.GetAsync("/api/places"));
        var response = await _http.GetAsync("/api/weather");
        var weather = await JsonAsync(response);

        Assert.Equal(places.GetProperty("version").GetString(), weather.GetProperty("placesVersion").GetString());
        Assert.Equal(places.GetProperty("places").GetArrayLength(), weather.GetProperty("values").GetProperty("symbol").GetArrayLength());
        Assert.Equal("no-cache", response.Headers.CacheControl!.ToString());
        Assert.Equal(HttpStatusCode.NotModified, (await GetAsync("/api/weather", etag: response.Headers.ETag)).StatusCode);

        _clock.Now = _clock.Now.AddHours(1);
        Assert.Equal(HttpStatusCode.OK, (await GetAsync("/api/weather", etag: response.Headers.ETag)).StatusCode);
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
        var places = _app.Services.GetRequiredService<PlaceList>().Places;

        Assert.Equal(2114, places.Select(p => p.Id).Distinct().Count());
        Assert.Equal(2114, places.Select(p => (p.Name, p.State)).Distinct().Count());
        Assert.Equal(9, places.Select(p => p.State).Distinct().Count());
        Assert.Equal(23, places.Count(p => p.Name.StartsWith("Wien, ", StringComparison.Ordinal)));
        Assert.All(places, p => Assert.True(p.Lat is > 46.3 and < 49.1 && p.Lon is > 9.5 and < 17.2 && p.Elevation is > 100 and < 2100, p.Name));
        Assert.Contains(places, p => p.Name == "Wörgl");
    }

    private async Task<string?> HealthAsync() =>
        (await JsonAsync(await _http.GetAsync("/health"))).GetProperty("status").GetString();

    private async Task<HttpResponseMessage> GetAsync(string path, string? accept = null, EntityTagHeaderValue? etag = null)
    {
        var request = new HttpRequestMessage(HttpMethod.Get, path);
        if (accept is not null) request.Headers.TryAddWithoutValidation("Accept-Encoding", accept);
        if (etag is not null) request.Headers.IfNoneMatch.Add(etag);
        return await _http.SendAsync(request);
    }

    private static async Task<JsonElement> JsonAsync(HttpResponseMessage response) =>
        JsonDocument.Parse(await response.Content.ReadAsStringAsync()).RootElement;
}
