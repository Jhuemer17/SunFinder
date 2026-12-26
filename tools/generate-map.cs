#:property TargetFramework=net10.0
#:property Nullable=enable
#:property TreatWarningsAsErrors=true
#:property InvariantGlobalization=true
#:property PublishAot=false

// Builds the app's own map (borders, rivers, lakes) from Natural Earth 1:10m data (public domain).
// Usage: dotnet run tools/generate-map.cs -- <folder with the GeoJSON files> <austria.json>
// Files: https://github.com/nvkelso/natural-earth-vector/tree/master/geojson, names see Read() calls.
// Diagnostics go to stderr so the result can be reviewed after an update.

using System.Globalization;
using System.Text;
using System.Text.Encodings.Web;
using System.Text.Json;

const double West = 8.5, South = 45.8, East = 18.2, North = 49.6;
// About 50 m: less than one pixel when the map is 25 km wide.
const double Tolerance = 0.00045;

if (args.Length != 2)
{
    Console.Error.WriteLine("Usage: dotnet run tools/generate-map.cs -- <natural-earth-folder> <austria.json>");
    return 1;
}

// Natural Earth has either no German name or a truncated one ("Neusiedler").
var germanNames = new Dictionary<string, string>
{
    ["Danube"] = "Donau", ["Rhin"] = "Rhein", ["Rhine"] = "Rhein", ["Morava"] = "March", ["Vltava"] = "Moldau",
    ["Adige"] = "Etsch", ["Sava"] = "Save", ["Ticino"] = "Tessin", ["Sio"] = "Sió",
    ["Neusiedlersee"] = "Neusiedler See", ["Starnberger See"] = "Starnberger See", ["Lago di Como"] = "Comer See",
    ["Lake Balaton"] = "Plattensee",
};

var austria = Read("admin_0_countries")
    .Where(f => f.Text("ADM0_A3") == "AUT")
    .SelectMany(f => f.Lines).Select(r => Simplify(r)).ToList();

var borders = Join(Read("admin_0_boundary_lines_land").SelectMany(f => f.Lines).SelectMany(ClipLine), 1e-4)
    .Select(l => Simplify(l)).Where(IsLine).ToList();

var states = Join(Read("admin_1_states_provinces_lines").Where(f => f.Text("ADM0_A3") == "AUT")
        .SelectMany(f => f.Lines).SelectMany(ClipLine), 1e-4)
    .Select(l => Simplify(l)).Where(IsLine).ToList();

// Some lakes are in both files; the European one has more detail.
var lakes = Read("lakes_europe").Concat(Read("lakes"))
    .Select(f => (Name: GermanName(f), Rings: f.Lines.Select(ClipRing).Where(r => r.Count > 3).Select(r => Simplify(r)).Where(r => r.Count > 3).ToList()))
    .Where(l => l.Rings.Count > 0)
    .GroupBy(l => l.Name.Length > 0 ? l.Name : $"{l.Rings[0][0]}")
    .Select(g => g.First())
    .OrderBy(l => l.Name, StringComparer.Ordinal).ToList();

// Lines through a lake only matter where the lake itself (a reservoir) is missing.
var rivers = Read("rivers_lake_centerlines").Concat(Read("rivers_europe"))
    .Where(f => f.Text("featurecla") != "Lake Centerline" || !f.Lines.All(l => lakes.Any(k => Contains(k.Rings[0], l[l.Count / 2]))))
    .Select(f => (Name: GermanName(f), Major: f.Number("scalerank") <= 8, Lines: f.Lines.SelectMany(ClipLine).ToList()))
    .GroupBy(r => r.Name)
    .SelectMany(g => Join(g.SelectMany(r => r.Lines), 0.01).Select(line => (
        Name: g.Key,
        Rank: g.Key == "Donau" ? 1 : g.Key.Length == 0 ? 4 : g.Any(r => r.Major) ? 2 : 3,
        Line: Simplify(line))))
    .Where(r => IsLine(r.Line))
    .OrderBy(r => r.Rank).ThenBy(r => r.Name, StringComparer.Ordinal).ToList();

if (austria.Count == 0 || borders.Count == 0 || states.Count == 0 || lakes.Count == 0 || rivers.Count == 0)
    throw new InvalidDataException("A layer is empty; has Natural Earth renamed a column?");

var output = new StringBuilder();
output.Append(CultureInfo.InvariantCulture, $"{{\"version\":1,\"bbox\":[{West},{South},{East},{North}],\n\"austria\":[");
output.AppendJoin(",\n", austria.Select(Format)).Append("],\n\"borders\":[");
output.AppendJoin(",\n", borders.Select(Format)).Append("],\n\"states\":[");
output.AppendJoin(",\n", states.Select(Format)).Append("],\n\"rivers\":[");
output.AppendJoin(",\n", rivers.Select(r => $"{{\"name\":{Quote(r.Name)},\"rank\":{r.Rank},\"line\":{Format(r.Line)}}}")).Append("],\n\"lakes\":[");
output.AppendJoin(",\n", lakes.Select(l => $"{{\"name\":{Quote(l.Name)},\"rings\":[{string.Join(',', l.Rings.Select(Format))}]}}")).Append("]}\n");
File.WriteAllText(args[1], output.ToString(), new UTF8Encoding(false));

Console.Error.WriteLine($"austria {austria.Count} rings, {Points(austria)} points; borders {borders.Count}, {Points(borders)}; states {states.Count}, {Points(states)}");
foreach (var r in rivers.GroupBy(r => (r.Rank, r.Name)))
    Console.Error.WriteLine($"river {r.Key.Rank} {r.Key.Name}: {r.Count()} lines, {r.Sum(x => x.Line.Count)} points");
foreach (var l in lakes) Console.Error.WriteLine($"lake {l.Name}: {Points(l.Rings)} points, near {l.Rings[0][0]}");
Console.Error.WriteLine($"{new FileInfo(args[1]).Length} bytes written.");
return 0;

List<Feature> Read(string layer)
{
    using var document = JsonDocument.Parse(File.ReadAllBytes(Path.Combine(args[0], $"ne_10m_{layer}.geojson")));
    var features = new List<Feature>();
    foreach (var f in document.RootElement.GetProperty("features").EnumerateArray())
    {
        var geometry = f.GetProperty("geometry");
        if (geometry.ValueKind == JsonValueKind.Null) continue;
        var lines = new List<List<Point>>();
        Collect(geometry.GetProperty("coordinates"), lines);
        if (lines.Count == 0) continue;
        // Natural Earth is not consistent about upper and lower case in column names.
        var properties = f.GetProperty("properties").EnumerateObject()
            .Where(p => p.Value.ValueKind is JsonValueKind.String or JsonValueKind.Number)
            .GroupBy(p => p.Name, StringComparer.OrdinalIgnoreCase)
            .ToDictionary(p => p.Key, p => p.First().Value.ToString(), StringComparer.OrdinalIgnoreCase);
        features.Add(new Feature(properties, lines));
    }

    return features;
}

static void Collect(JsonElement coordinates, List<List<Point>> lines)
{
    if (coordinates.GetArrayLength() == 0) return;
    if (coordinates[0][0].ValueKind == JsonValueKind.Number)
        lines.Add(coordinates.EnumerateArray().Select(p => new Point(p[0].GetDouble(), p[1].GetDouble())).ToList());
    else
        foreach (var part in coordinates.EnumerateArray()) Collect(part, lines);
}

string GermanName(Feature f) =>
    germanNames.GetValueOrDefault(f.Text("name")) ?? (f.Text("name_de") is { Length: > 0 } german ? german : f.Text("name"));

// Cuts at the edge instead of following it, so no line runs along the box.
static IEnumerable<List<Point>> ClipLine(List<Point> line)
{
    var part = new List<Point>();
    for (var i = 1; i < line.Count; i++)
    {
        if (ClipSegment(line[i - 1], line[i]) is not var (a, b))
        {
            if (part.Count > 1) yield return part;
            part = [];
            continue;
        }

        if (part.Count > 0 && part[^1] != a)
        {
            if (part.Count > 1) yield return part;
            part = [];
        }

        if (part.Count == 0) part.Add(a);
        if (b != a) part.Add(b);
    }

    if (part.Count > 1) yield return part;
}

// Liang-Barsky
static (Point, Point)? ClipSegment(Point a, Point b)
{
    double dx = b.Lon - a.Lon, dy = b.Lat - a.Lat, from = 0, to = 1;
    foreach (var (p, q) in new[] { (-dx, a.Lon - West), (dx, East - a.Lon), (-dy, a.Lat - South), (dy, North - a.Lat) })
    {
        if (p == 0)
        {
            if (q < 0) return null;
            continue;
        }

        if (p < 0) from = Math.Max(from, q / p);
        else to = Math.Min(to, q / p);
        if (from > to) return null;
    }

    return (from == 0 ? a : new Point(a.Lon + from * dx, a.Lat + from * dy), to == 1 ? b : new Point(a.Lon + to * dx, a.Lat + to * dy));
}

// Sutherland-Hodgman. An area has to be closed along the box; only lakes at the very edge are affected.
static List<Point> ClipRing(List<Point> ring)
{
    (Func<Point, double> Inside, bool Vertical, double At)[] edges =
    [
        (p => p.Lon - West, true, West), (p => East - p.Lon, true, East),
        (p => p.Lat - South, false, South), (p => North - p.Lat, false, North),
    ];
    var points = ring[..^1];
    foreach (var (inside, vertical, at) in edges)
    {
        var next = new List<Point>();
        for (var i = 0; i < points.Count; i++)
        {
            Point a = points[(i + points.Count - 1) % points.Count], b = points[i];
            if (inside(a) >= 0 != inside(b) >= 0)
            {
                next.Add(vertical
                    ? new Point(at, a.Lat + (b.Lat - a.Lat) * (at - a.Lon) / (b.Lon - a.Lon))
                    : new Point(a.Lon + (b.Lon - a.Lon) * (at - a.Lat) / (b.Lat - a.Lat), at));
            }

            if (inside(b) >= 0) next.Add(b);
        }

        points = next;
    }

    if (points.Count > 0) points.Add(points[0]);
    return points;
}

// Natural Earth splits lines at many places; joined ones are drawn without seams. Rivers get a larger
// tolerance because the pieces of the Danube from its two files are 800 m apart.
static List<List<Point>> Join(IEnumerable<List<Point>> lines, double tolerance)
{
    var open = lines.ToList();
    var result = new List<List<Point>>();
    while (open.Count > 0)
    {
        var line = open[0];
        open.RemoveAt(0);
        for (var i = 0; i < open.Count; i++)
        {
            var other = open[i];
            if (Near(line[^1], other[0])) line = [.. line, .. other];
            else if (Near(other[^1], line[0])) line = [.. other, .. line];
            else if (Near(line[^1], other[^1])) line = [.. line, .. Enumerable.Reverse(other)];
            else if (Near(line[0], other[0])) line = [.. Enumerable.Reverse(other), .. line];
            else continue;
            open.RemoveAt(i);
            i = -1;
        }

        result.Add(line);
    }

    return result;

    bool Near(Point a, Point b) => Math.Abs(a.Lon - b.Lon) < tolerance && Math.Abs(a.Lat - b.Lat) < tolerance;
}

// Douglas-Peucker, then rounding to 3 decimals (about 100 m).
static List<Point> Simplify(List<Point> line)
{
    var keep = new bool[line.Count];
    keep[0] = keep[^1] = true;
    var ranges = new Stack<(int, int)>([(0, line.Count - 1)]);
    while (ranges.TryPop(out var range))
    {
        var (first, last) = range;
        var (farthest, distance) = (-1, Tolerance);
        for (var i = first + 1; i < last; i++)
            if (DistanceToSegment(line[i], line[first], line[last]) is var d && d > distance) (farthest, distance) = (i, d);
        if (farthest < 0) continue;
        keep[farthest] = true;
        ranges.Push((first, farthest));
        ranges.Push((farthest, last));
    }

    var result = new List<Point>();
    for (var i = 0; i < line.Count; i++)
    {
        if (!keep[i]) continue;
        var point = new Point(Math.Round(line[i].Lon, 3), Math.Round(line[i].Lat, 3));
        if (result.Count == 0 || result[^1] != point) result.Add(point);
    }

    return result;
}

static double DistanceToSegment(Point p, Point a, Point b)
{
    // Degrees of latitude; a degree of longitude is about a third shorter here.
    const double scale = 0.67;
    double dx = (b.Lon - a.Lon) * scale, dy = b.Lat - a.Lat, px = (p.Lon - a.Lon) * scale, py = p.Lat - a.Lat;
    var length = dx * dx + dy * dy;
    var t = length == 0 ? 0 : Math.Clamp((px * dx + py * dy) / length, 0, 1);
    return Math.Sqrt((px - t * dx) * (px - t * dx) + (py - t * dy) * (py - t * dy));
}

static bool Contains(List<Point> ring, Point p)
{
    var inside = false;
    for (int i = 0, j = ring.Count - 1; i < ring.Count; j = i++)
        if (ring[i].Lat > p.Lat != ring[j].Lat > p.Lat
            && p.Lon < (ring[j].Lon - ring[i].Lon) * (p.Lat - ring[i].Lat) / (ring[j].Lat - ring[i].Lat) + ring[i].Lon)
            inside = !inside;
    return inside;
}

// Pieces of a few metres collapse to one point when rounded.
static bool IsLine(List<Point> line) => line.Count > 1;

static int Points(List<List<Point>> lines) => lines.Sum(l => l.Count);

static string Format(List<Point> line) =>
    $"[{string.Join(',', line.Select(p => string.Create(CultureInfo.InvariantCulture, $"[{p.Lon:0.###},{p.Lat:0.###}]")))}]";

static string Quote(string s) => $"\"{JsonEncodedText.Encode(s, JavaScriptEncoder.UnsafeRelaxedJsonEscaping).Value}\"";

readonly record struct Point(double Lon, double Lat);

sealed record Feature(Dictionary<string, string> Properties, List<List<Point>> Lines)
{
    public string Text(string name) => Properties.GetValueOrDefault(name, "").Trim();

    public double Number(string name) => double.Parse(Text(name), CultureInfo.InvariantCulture);
}
