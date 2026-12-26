namespace SunFinder.Api.Weather;

public static class LocalDay
{
    // Windows resolves IANA ids only with ICU, which InvariantGlobalization switches off.
    private static readonly TimeZoneInfo Vienna =
        TimeZoneInfo.TryFindSystemTimeZoneById("Europe/Vienna", out var zone)
            ? zone
            : TimeZoneInfo.FindSystemTimeZoneById("W. Europe Standard Time");

    /// <summary>
    /// Hour labels from the running hour to the end of the local day. A label names the end of its hour, so at
    /// 14:20 the first one is 15:00 and the last one is the coming midnight.
    /// </summary>
    public static (DateTimeOffset First, DateTimeOffset Last) RemainingHours(DateTimeOffset now)
    {
        var tomorrow = TimeZoneInfo.ConvertTime(now, Vienna).Date.AddDays(1);
        var midnight = new DateTimeOffset(TimeZoneInfo.ConvertTimeToUtc(tomorrow, Vienna), TimeSpan.Zero);
        return (StartOfHour(now).AddHours(1), midnight);
    }

    public static DateTimeOffset StartOfHour(DateTimeOffset time)
    {
        var utc = time.ToUniversalTime();
        return new DateTimeOffset(utc.Ticks - utc.Ticks % TimeSpan.TicksPerHour, TimeSpan.Zero);
    }
}
