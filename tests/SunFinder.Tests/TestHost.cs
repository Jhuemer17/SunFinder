using Microsoft.AspNetCore.Builder;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Hosting;
using SunFinder.Api;

namespace SunFinder.Tests;

/// <summary>
/// The real app on a loopback port with the shipped appsettings.json and a content root of its own.
/// GeoSphere and the clock are replaced.
/// </summary>
internal sealed class TestHost : IAsyncDisposable
{
    private readonly WebApplication _app;
    private readonly string _root;

    private TestHost(WebApplication app, string root) => (_app, _root) = (app, root);

    public HttpClient Http { get; } = new();

    public IServiceProvider Services => _app.Services;

    public string WebRoot => Path.Combine(_root, "wwwroot");

    /// <param name="files">Content of wwwroot by relative path; null means there is no wwwroot.</param>
    public static async Task<TestHost> StartAsync(
        TimeProvider clock, IReadOnlyDictionary<string, byte[]>? files = null, Action<IServiceCollection>? overrides = null)
    {
        var root = Path.Combine(Path.GetTempPath(), "sunfinder-tests", Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(root);
        File.Copy(Path.Combine(AppContext.BaseDirectory, "appsettings.json"), Path.Combine(root, "appsettings.json"));
        foreach (var (path, content) in files ?? new Dictionary<string, byte[]>())
        {
            var target = Path.Combine(root, "wwwroot", path);
            Directory.CreateDirectory(Path.GetDirectoryName(target)!);
            await File.WriteAllBytesAsync(target, content);
        }

        var app = AppFactory.Create(["--urls", "http://127.0.0.1:0", "--contentRoot", root], services =>
        {
            services.RemoveAll<IHostedService>(); // updates are triggered by the tests
            services.Replace(ServiceDescriptor.Singleton<HttpMessageHandler>(new FakeGeoSphere()));
            services.Replace(ServiceDescriptor.Singleton(clock));
            overrides?.Invoke(services);
        });
        await app.StartAsync();
        var host = new TestHost(app, root);
        host.Http.BaseAddress = new Uri(app.Urls.Single());
        return host;
    }

    public async ValueTask DisposeAsync()
    {
        Http.Dispose();
        await _app.DisposeAsync();
        Directory.Delete(_root, recursive: true);
    }
}
