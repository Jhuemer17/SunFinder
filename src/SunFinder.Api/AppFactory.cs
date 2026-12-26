using System.Net;
using SunFinder.Api.Http;
using SunFinder.Api.Places;
using SunFinder.Api.Weather;

namespace SunFinder.Api;

public static class AppFactory
{
    public static WebApplication Create(string[] args, Action<IServiceCollection>? overrides = null)
    {
        var builder = WebApplication.CreateSlimBuilder(args);
        builder.WebHost.ConfigureKestrel(kestrel => kestrel.AddServerHeader = false);
        var services = builder.Services;

        var options = builder.Configuration.GetSection("Weather").Get<WeatherOptions>() ?? new WeatherOptions();
        options.Validate();
        options.DataDirectory = Path.Combine(builder.Environment.ContentRootPath, options.DataDirectory);

        services.AddSingleton(options);
        services.AddSingleton(TimeProvider.System);
        services.AddSingleton(PlaceList.Load(Path.Combine(AppContext.BaseDirectory, "Data", "places.json")));
        services.AddSingleton<HttpMessageHandler>(_ => new SocketsHttpHandler
        {
            AutomaticDecompression = DecompressionMethods.All,
            PooledConnectionLifetime = TimeSpan.FromMinutes(5),
        });
        services.AddSingleton<GeoSphereClient>();
        services.AddSingleton<SnapshotFile>();
        services.AddSingleton<WeatherStore>();
        services.AddSingleton<WeatherUpdater>();
        services.AddSingleton<WeatherResponses>();
        services.AddSingleton<WebApp>();
        services.AddHostedService<WeatherUpdateService>();
        overrides?.Invoke(services);

        var app = builder.Build();
        app.Services.GetRequiredService<WeatherStore>().LoadFromDisk();
        app.UseSecurityHeaders();
        app.UseExceptionHandler(new ExceptionHandlerOptions { ExceptionHandler = _ => Task.CompletedTask });
        app.MapSunFinderEndpoints();
        return app;
    }
}
