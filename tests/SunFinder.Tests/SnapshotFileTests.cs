using SunFinder.Api.Places;
using SunFinder.Api.Weather;

namespace SunFinder.Tests;

public sealed class SnapshotFileTests : IDisposable
{
    private readonly TestSystem _system = new();

    public void Dispose() => _system.Dispose();

    [Fact]
    public async Task Roundtrip_restores_everything()
    {
        await _system.UpdateAsync();
        var saved = _system.Store.Current!;

        var store = _system.NewStore();
        store.LoadFromDisk();
        var loaded = store.Current!;

        Assert.Equal(saved with { Hours = [], Values = [] }, loaded with { Hours = [], Values = [] });
        Assert.Equal(saved.Hours, loaded.Hours);
        Assert.Equal(saved.Values, loaded.Values);
        Assert.Equal(["weather.bin"], Directory.GetFiles(_system.Options.DataDirectory).Select(Path.GetFileName));
    }

    [Theory]
    [InlineData("empty")]
    [InlineData("truncated")]
    [InlineData("bit flip")]
    public async Task A_corrupt_file_is_ignored_and_replaced_later(string damage)
    {
        await _system.UpdateAsync();
        var bytes = File.ReadAllBytes(_system.File.FilePath);
        if (damage == "bit flip") bytes[^10] ^= 1;
        File.WriteAllBytes(_system.File.FilePath, damage switch { "empty" => [], "truncated" => bytes[..^100], _ => bytes });

        var store = _system.NewStore();
        store.LoadFromDisk();
        Assert.Null(store.Current);

        store.Replace(_system.Store.Current!);
        Assert.NotNull(_system.File.Load());
    }

    [Fact]
    public async Task A_snapshot_of_another_place_list_is_ignored()
    {
        await _system.UpdateAsync();
        var store = _system.NewStore(new PlaceList(_system.Places.Places.Reverse().ToArray()));

        store.LoadFromDisk();

        Assert.Null(store.Current);
    }

    [Fact]
    public void A_missing_file_means_no_data()
    {
        _system.Store.LoadFromDisk();
        Assert.Null(_system.Store.Current);
    }
}
