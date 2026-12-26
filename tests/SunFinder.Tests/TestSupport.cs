using System.Globalization;
using System.Net;
using System.Text;
using Microsoft.Extensions.Logging.Abstractions;
using SunFinder.Api.Places;
using SunFinder.Api.Weather;

namespace SunFinder.Tests;

/// <summary>Fixed time. Delays return at once, move the clock and are recorded.</summary>
internal sealed class TestClock(string now) : TimeProvider
{
    private readonly Lock _lock = new();

    public DateTimeOffset Now { get; set; } = DateTimeOffset.Parse(now, CultureInfo.InvariantCulture);

    public List<TimeSpan> Delays { get; } = [];

    public override DateTimeOffset GetUtcNow() => Now.ToUniversalTime();

    public override ITimer CreateTimer(TimerCallback callback, object? state, TimeSpan dueTime, TimeSpan period)
    {
        lock (_lock)
        {
            if (dueTime != Timeout.InfiniteTimeSpan)
            {
                Delays.Add(dueTime);
                Now += dueTime;
                ThreadPool.QueueUserWorkItem(_ => callback(state));
            }
        }

        return new DoneTimer();
    }

    private sealed class DoneTimer : ITimer
    {
        public bool Change(TimeSpan dueTime, TimeSpan period) => true;
        public void Dispose() { }
        public ValueTask DisposeAsync() => ValueTask.CompletedTask;
    }
}

/// <summary>Imitates GeoSphere. The temperature encodes the place, so a mix-up shows.</summary>
internal sealed class FakeGeoSphere : HttpMessageHandler
{
    private int _forecastRequests;

    public string ModelRun { get; set; } = "2026-06-10T03:00+00:00";

    /// <summary>Called with the 1-based number of the forecast request; null means a normal answer.</summary>
    public Func<int, HttpResponseMessage?> Intercept { get; set; } = _ => null;

    /// <summary>Model run reported by the forecast request with this number.</summary>
    public Func<int, string>? ModelRunOf { get; set; }

    public bool ReverseFeatures { get; set; }

    public int HourCount { get; set; } = 60;

    public List<string> Urls { get; } = [];

    public int ForecastRequests => _forecastRequests;

    public static float TemperatureOf(double lat) => MathF.Round((float)(lat - 46) * 100) / 10;

    protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
    {
        var uri = request.RequestUri!;
        lock (Urls) Urls.Add(uri.ToString());
        if (uri.AbsolutePath.EndsWith("/metadata", StringComparison.Ordinal))
            return Task.FromResult(Json($"{{\"last_forecast_reftime\":\"{ModelRun}\"}}"));

        var number = Interlocked.Increment(ref _forecastRequests);
        return Task.FromResult(Intercept(number) ?? Json(Forecast(uri, ModelRunOf?.Invoke(number) ?? ModelRun)));
    }

    public static HttpResponseMessage Json(string body) =>
        new(HttpStatusCode.OK) { Content = new StringContent(body, Encoding.UTF8, "application/json") };

    private string Forecast(Uri uri, string modelRun)
    {
        var query = uri.Query.TrimStart('?').Split('&').Select(p => p.Split('=', 2)).ToLookup(p => p[0], p => Uri.UnescapeDataString(p[1]));
        var start = DateTimeOffset.Parse(query["start"].Single() + "Z", CultureInfo.InvariantCulture);
        var hours = Enumerable.Range(0, HourCount).Select(h => $"\"{start.AddHours(h).UtcDateTime:yyyy-MM-ddTHH:mm}+00:00\"");

        var features = query["lat_lon"].Select(point =>
        {
            var parts = point.Split(',');
            var temperature = TemperatureOf(double.Parse(parts[0], CultureInfo.InvariantCulture)).ToString(CultureInfo.InvariantCulture);
            var parameters = query["parameters"].Single().Split(',').Select(name =>
                $"\"{name}\":{{\"data\":[{string.Join(',', Enumerable.Range(0, HourCount).Select(h => name == "2t" ? temperature : $"{h}.0"))}]}}");
            return $"{{\"geometry\":{{\"coordinates\":[{parts[1]},{parts[0]}]}},\"properties\":{{\"parameters\":{{{string.Join(',', parameters)}}}}}}}";
        });
        if (ReverseFeatures) features = features.Reverse();

        return $"{{\"reference_time\":\"{modelRun}\",\"timestamps\":[{string.Join(',', hours)}],\"features\":[{string.Join(',', features)}]}}";
    }
}

/// <summary>The weather services wired together without a host, with a data folder of their own.</summary>
internal sealed class TestSystem : IDisposable
{
    public TestSystem(string now = "2026-06-10T08:20Z", int placeCount = 7, int batchSize = 3)
    {
        Clock = new TestClock(now);
        Places = new PlaceList(Enumerable.Range(0, placeCount)
            .Select(i => new Place($"{i}", $"Ort {i}", "Tirol", 46.5 + i * 0.1, 11 + i * 0.1, 500, 1000, "natur")).ToArray());
        Options = new WeatherOptions
        {
            DataDirectory = Path.Combine(Path.GetTempPath(), "sunfinder-tests", Guid.NewGuid().ToString("N")),
            BatchSize = batchSize,
        };
        File = new SnapshotFile(Options);
        Store = NewStore();
        Responses = new WeatherResponses(Store, Options, Clock);
        Client = new GeoSphereClient(Api, Options, Clock, NullLogger<GeoSphereClient>.Instance);
        Updater = new WeatherUpdater(Client, Store, Responses, Places, NullLogger<WeatherUpdater>.Instance);
    }

    public TestClock Clock { get; }
    public FakeGeoSphere Api { get; } = new();
    public PlaceList Places { get; }
    public WeatherOptions Options { get; }
    public SnapshotFile File { get; }
    public WeatherStore Store { get; }
    public WeatherResponses Responses { get; }
    public GeoSphereClient Client { get; }
    public WeatherUpdater Updater { get; }

    public WeatherStore NewStore(PlaceList? places = null) => new(File, places ?? Places, NullLogger<WeatherStore>.Instance);

    public Task<bool> UpdateAsync() => Updater.UpdateAsync(CancellationToken.None);

    public void Dispose()
    {
        if (Directory.Exists(Options.DataDirectory)) Directory.Delete(Options.DataDirectory, recursive: true);
    }
}
