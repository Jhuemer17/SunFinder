using System.Text.Json;
using SunFinder.Api.Places;

namespace SunFinder.Tests;

/// <summary>The map file is a contract between tools/generate-map.cs and the React app.</summary>
public sealed class MapTests
{
    private const double West = 8.5, South = 45.8, East = 18.2, North = 49.6;
    private static readonly string FilePath = Path.Combine(AppContext.BaseDirectory, "austria.json");
    private static readonly JsonElement Map = JsonDocument.Parse(File.ReadAllBytes(FilePath)).RootElement;

    private static IEnumerable<JsonElement> Rings =>
        Items("austria").Concat(Items("lakes").SelectMany(l => l.GetProperty("rings").EnumerateArray()));

    private static IEnumerable<JsonElement> Lines =>
        Items("borders").Concat(Items("states")).Concat(Items("rivers").Select(r => r.GetProperty("line")));

    private static IEnumerable<JsonElement> Items(string layer) => Map.GetProperty(layer).EnumerateArray();

    [Fact]
    public void Header_and_size()
    {
        Assert.Equal(["version", "bbox", "austria", "borders", "states", "rivers", "lakes"], Map.EnumerateObject().Select(p => p.Name));
        Assert.Equal(1, Map.GetProperty("version").GetInt32());
        Assert.Equal([West, South, East, North], Map.GetProperty("bbox").EnumerateArray().Select(v => v.GetDouble()));
        Assert.InRange(new FileInfo(FilePath).Length, 50_000, 150_000);
    }

    [Fact]
    public void Coordinates_are_in_the_box_and_rounded()
    {
        Assert.All(Rings.Concat(Lines).SelectMany(Points), p =>
        {
            Assert.InRange(p.Lon, West, East);
            Assert.InRange(p.Lat, South, North);
            Assert.Equal(Math.Round(p.Lon, 3), p.Lon);
            Assert.Equal(Math.Round(p.Lat, 3), p.Lat);
        });
    }

    [Fact]
    public void Rings_are_closed_and_lines_do_not_follow_the_box()
    {
        Assert.All(Rings.Select(Points), ring =>
        {
            Assert.True(ring.Count > 3);
            Assert.Equal(ring[0], ring[^1]);
        });
        Assert.All(Lines.Select(Points), line =>
        {
            Assert.True(line.Count > 1);
            Assert.All(line.Zip(line.Skip(1)), s =>
            {
                Assert.NotEqual(s.First, s.Second);
                Assert.False(s.First.Lon == s.Second.Lon && s.First.Lon is West or East, "vertical edge");
                Assert.False(s.First.Lat == s.Second.Lat && s.First.Lat is South or North, "horizontal edge");
            });
        });
    }

    [Fact]
    public void Important_rivers_and_lakes_are_named()
    {
        var rivers = Items("rivers").Select(r => (Name: r.GetProperty("name").GetString()!, Rank: r.GetProperty("rank").GetInt32())).ToList();
        var lakes = Items("lakes").Select(l => l.GetProperty("name").GetString()!).ToList();

        Assert.Equal(["Donau"], rivers.Where(r => r.Rank == 1).Select(r => r.Name).Distinct());
        foreach (var name in new[] { "Inn", "Mur", "Drau", "Salzach", "Enns", "Traun", "March" }) Assert.Contains(rivers, r => r.Name == name);
        foreach (var name in new[] { "Neusiedler See", "Bodensee", "Attersee", "Wörthersee", "Traunsee" }) Assert.Contains(name, lakes);
    }

    [Fact]
    public void Nearly_all_places_lie_inside_austria()
    {
        var places = PlaceList.Load(Path.Combine(AppContext.BaseDirectory, "Data", "places.json")).Places;
        var outline = Points(Map.GetProperty("austria")[0]);

        // Villages right at the border may be outside the simplified line.
        Assert.InRange(places.Count(p => !Contains(outline, p.Lon, p.Lat)), 0, 20);
    }

    private static List<(double Lon, double Lat)> Points(JsonElement line) =>
        line.EnumerateArray().Select(p => (p[0].GetDouble(), p[1].GetDouble())).ToList();

    private static bool Contains(List<(double Lon, double Lat)> ring, double lon, double lat) =>
        ring.Zip(ring.Skip(1)).Count(s => s.First.Lat > lat != s.Second.Lat > lat
            && lon < (s.Second.Lon - s.First.Lon) * (lat - s.First.Lat) / (s.Second.Lat - s.First.Lat) + s.First.Lon) % 2 == 1;
}
