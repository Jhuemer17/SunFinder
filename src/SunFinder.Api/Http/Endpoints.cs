using SunFinder.Api.Places;
using SunFinder.Api.Weather;

namespace SunFinder.Api.Http;

internal static class Endpoints
{
    // There is deliberately no endpoint that takes coordinates: the user's location stays in the browser.
    public static void MapSunFinderEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet("/api/places", (HttpContext context, PlaceList places) =>
            places.Response.ToResult(context, "public, max-age=86400"));

        app.MapGet("/api/weather", (HttpContext context, WeatherResponses responses) =>
            Weather(context, responses.GetCurrent(), "The server has no forecast for the current hour. Try again in a minute."));

        app.MapGet("/api/weather/tomorrow", (HttpContext context, WeatherResponses responses) =>
            Weather(context, responses.GetTomorrow(), "The server has no forecast for the whole next day. Try again later."));

        // Always 200: a restart does not fix old source data, so a watchdog must not react to "degraded".
        app.MapGet("/health", (HttpContext context, WeatherStore store, WeatherOptions options, TimeProvider clock) =>
        {
            context.Response.Headers.CacheControl = "no-store";
            var now = clock.GetUtcNow();
            var snapshot = store.Current;
            return Results.Ok(new
            {
                status = snapshot is null || snapshot.IsStale(now, options.StaleAfter) ? "degraded" : "healthy",
                modelRun = snapshot?.ModelRun,
                fetchedAt = snapshot?.FetchedAt,
                modelRunAgeMinutes = snapshot is null ? (int?)null : (int)(now - snapshot.ModelRun).TotalMinutes,
            });
        });

        app.Map("/api/{**path}", () => Results.NotFound());
        app.MapMethods("/{**path}", [HttpMethods.Get, HttpMethods.Head], (HttpContext context, WebApp web, string? path) =>
            web.Get(context, path));
    }

    private static IResult Weather(HttpContext context, CompressedContent? response, string missing)
    {
        if (response is not null) return response.ToResult(context, "no-cache");

        context.Response.Headers.RetryAfter = "60";
        context.Response.Headers.CacheControl = "no-store";
        return Results.Problem(
            title: "No weather data available yet",
            detail: missing,
            statusCode: StatusCodes.Status503ServiceUnavailable);
    }
}
