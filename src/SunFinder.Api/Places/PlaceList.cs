using System.Security.Cryptography;
using System.Text.Json;
using SunFinder.Api.Http;

namespace SunFinder.Api.Places;

/// <param name="Landscape">Background scene by population: "natur", "haeuser" or "stadt".</param>
public sealed record Place(
    string Id, string Name, string State, double Lat, double Lon, int Elevation, int Population, string Landscape);

/// <summary>The static place list. Weather values are stored and sent in exactly this order.</summary>
public sealed class PlaceList
{
    public PlaceList(IReadOnlyList<Place> places)
    {
        if (places.Count == 0) throw new InvalidDataException("The place list is empty.");
        Places = places;

        // Hash of the parsed content, so line endings in a Git checkout do not change the version.
        var json = JsonSerializer.SerializeToUtf8Bytes(places, WebJson.Options);
        Version = Convert.ToHexStringLower(SHA256.HashData(json))[..16];
        Response = CompressedContent.Json(JsonSerializer.SerializeToUtf8Bytes(
            new { version = Version, places }, WebJson.Options));
    }

    public IReadOnlyList<Place> Places { get; }

    public string Version { get; }

    public CompressedContent Response { get; }

    public static PlaceList Load(string path)
    {
        using var stream = File.OpenRead(path);
        return new PlaceList(JsonSerializer.Deserialize<Place[]>(stream, WebJson.Options)
            ?? throw new InvalidDataException("The place list is empty."));
    }
}
