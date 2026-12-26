namespace SunFinder.Api.Weather;

public sealed class WeatherUpdateService(
    WeatherUpdater updater, WeatherOptions options, TimeProvider clock, ILogger<WeatherUpdateService> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            var wait = options.PollInterval;
            try
            {
                await updater.UpdateAsync(stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                return;
            }
            catch (Exception e)
            {
                logger.LogError(e, "Weather update failed, keeping the last snapshot");
                if (e is RateLimitedException limited && limited.RetryAfter > wait) wait = limited.RetryAfter;
            }

            await Task.Delay(wait, clock, stoppingToken).ConfigureAwait(ConfigureAwaitOptions.SuppressThrowing);
        }
    }
}
