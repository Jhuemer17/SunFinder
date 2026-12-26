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
        return (StartOfHour(now).AddHours(1), Midnight(now, 1));
    }

    /// <summary>Hour labels of the whole next local day: 01:00 to the midnight after, 23 to 25 hours.</summary>
    public static (DateTimeOffset First, DateTimeOffset Last) NextDay(DateTimeOffset now) =>
        (Midnight(now, 1).AddHours(1), Midnight(now, 2));

    private static DateTimeOffset Midnight(DateTimeOffset now, int daysAhead)
    {
        var date = TimeZoneInfo.ConvertTime(now, Vienna).Date.AddDays(daysAhead);
        return new DateTimeOffset(TimeZoneInfo.ConvertTimeToUtc(date, Vienna), TimeSpan.Zero);
    }

    public static DateTimeOffset StartOfHour(DateTimeOffset time)
    {
        var utc = time.ToUniversalTime();
        return new DateTimeOffset(utc.Ticks - utc.Ticks % TimeSpan.TicksPerHour, TimeSpan.Zero);
    }
}
