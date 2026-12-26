#:property TargetFramework=net10.0
#:property Nullable=enable
#:property TreatWarningsAsErrors=true
#:property InvariantGlobalization=true
#:property PublishAot=false

// Builds places.json from the GeoNames country dump of Austria (CC BY 4.0).
// Usage: dotnet run tools/generate-places.cs -- <AT.txt> <places.json>
// Diagnostics go to stderr so outliers can be reviewed after an update.

using System.Globalization;
using System.Text;
using System.Text.Encodings.Web;
using System.Text.Json;

if (args.Length != 2)
{
    Console.Error.WriteLine("Usage: dotnet run tools/generate-places.cs -- <AT.txt> <places.json>");
    return 1;
}

string[] seatRank = ["PPLC", "PPLA", "PPLA2", "PPLA3"];
// Destroyed, abandoned or historical settlements are never the main settlement.
string[] ignored = ["PPLH", "PPLQ", "PPLW", "PPLCH"];

var states = new Dictionary<string, string>();
var municipalities = new List<Feature>();
var settlements = new Dictionary<string, List<Feature>>();

foreach (var line in File.ReadLines(args[0], Encoding.UTF8))
{
    var c = line.Split('\t');
    if (c.Length != 19) throw new InvalidDataException($"Expected 19 columns, found {c.Length}.");

    if (c[7] == "ADM1") states[c[10]] = c[1];
    if (c[7] != "ADM3" && c[6] != "P") continue;

    var feature = new Feature(
        c[1].Normalize(NormalizationForm.FormC), c[3].Split(','), Num(c[4]), Num(c[5]), c[7], c[10], c[12],
        c[14].Length == 0 ? 0 : long.Parse(c[14], CultureInfo.InvariantCulture),
        (int)Num(c[15].Length > 0 ? c[15] : c[16]));

    if (feature.Code == "ADM3") municipalities.Add(feature);
    else if (feature.Admin3.Length > 0 && !ignored.Contains(feature.Code))
    {
        if (!settlements.TryGetValue(feature.Admin3, out var list)) settlements[feature.Admin3] = list = [];
        list.Add(feature);
    }
}

var duplicate = municipalities.GroupBy(m => m.Admin3).FirstOrDefault(g => g.Count() > 1);
if (duplicate is not null) throw new InvalidDataException($"admin3 code {duplicate.Key} is not unique.");

var rules = new SortedDictionary<string, int>();
var distances = new List<double>();
var output = new StringBuilder("[\n");
var names = new List<string>();
var landscapes = new SortedDictionary<string, int>();
var unpopulated = new List<string>();

foreach (var m in municipalities.OrderBy(m => m.Admin3, StringComparer.Ordinal))
{
    const string viennaPrefix = "Gemeindebezirk ";
    var isVienna = m.Name.StartsWith(viennaPrefix, StringComparison.Ordinal);
    var plainName = isVienna ? m.Name[viennaPrefix.Length..].Replace("Landstrasse", "Landstraße") : m.Name;
    var name = isVienna ? $"Wien, {plainName}" : m.Name;

    var (chosen, rule) = Choose(m, plainName, isVienna);
    var distance = Distance(m, chosen);
    distances.Add(distance);
    rules[rule] = rules.GetValueOrDefault(rule) + 1;
    if (distance > 4 || rule is not ("1 seat, same name" or "2 same name"))
        Console.Error.WriteLine($"{rule} | {m.Admin3} {name} -> {chosen.Name} ({chosen.Code}, {chosen.Population}), {distance:F1} km");

    var state = states[m.Admin1];
    names.Add($"{name} ({state})");
    var population = m.Population > 0 ? m.Population : chosen.Population;
    if (population == 0) unpopulated.Add(name);
    var landscape = isVienna || population >= 20_000 ? "stadt" : population >= 2_000 ? "haeuser" : "natur";
    landscapes[landscape] = landscapes.GetValueOrDefault(landscape) + 1;

    if (output.Length > 2) output.Append(",\n");
    output.Append(CultureInfo.InvariantCulture,
        $"{{\"id\":\"{m.Admin3}\",\"name\":\"{Escape(name)}\",\"state\":\"{Escape(state)}\",\"lat\":{chosen.Lat:0.#####},\"lon\":{chosen.Lon:0.#####},\"elevation\":{chosen.Elevation},\"population\":{population},\"landscape\":\"{landscape}\"}}");
}

output.Append("\n]\n");
File.WriteAllText(args[1], output.ToString(), new UTF8Encoding(false));

foreach (var (rule, count) in rules) Console.Error.WriteLine($"{rule}: {count}");
distances.Sort();
Console.Error.WriteLine($"Distance km: median {distances[distances.Count / 2]:F2}, p95 {distances[distances.Count * 95 / 100]:F2}, max {distances[^1]:F2}");
Console.Error.WriteLine($"Names used twice within a state: {string.Join(", ", names.GroupBy(n => n).Where(g => g.Count() > 1).Select(g => g.Key))}");
Console.Error.WriteLine($"Landscapes: {string.Join(", ", landscapes.Select(l => $"{l.Key} {l.Value}"))}");
Console.Error.WriteLine($"Population unknown: {unpopulated.Count} {string.Join(", ", unpopulated)}");
Console.Error.WriteLine($"{names.Count} places written.");
return 0;

(Feature, string) Choose(Feature m, string plainName, bool isVienna)
{
    var all = settlements.GetValueOrDefault(m.Admin3) ?? [];
    var seats = all.Where(p => seatRank.Contains(p.Code)).ToList();

    // Rohr bei Hartberg: the only marked seat is the merged neighbour Wörth an der Lafnitz.
    if (m.Admin3 == "62276") return (all.Single(p => p.Name == "Unterrohr"), "0 manual");
    if (!isVienna && Best(seats.Where(p => p.Name == plainName)) is { } sameSeat) return (sameSeat, "1 seat, same name");
    if (Best(all.Where(p => p.Name == plainName)) is { } same) return (same, "2 same name");
    // A district is one built-up area; another quarter's centre is no better than the district point.
    if (isVienna) return (m, "8 ADM3 point");
    if (Best(all.Where(p => m.AlternateNames.Contains(p.Name))) is { } alternate) return (alternate, "3 alternate name");
    if (Best(all.Where(p => Simplify(p.Name) == Simplify(plainName))) is { } spelling) return (spelling, "4 same name, other spelling");
    if (Best(all.Where(p => IsPartOfName(Simplify(plainName), Simplify(p.Name)))) is { } part) return (part, "5 part of the name");
    // Last because GeoNames still marks seats of municipalities that were merged into this one.
    if (Best(seats) is { } seat) return (seat, "6 seat, other name");
    if (Best(all) is { } largest) return (largest, "7 most populated");
    return (m, "8 ADM3 point");

    // Many hamlets have population 0 in GeoNames, so distance decides between equals.
    Feature? Best(IEnumerable<Feature> candidates) => candidates
        .OrderBy(p => Array.IndexOf(seatRank, p.Code) is var i && i < 0 ? seatRank.Length : i)
        .ThenByDescending(p => p.Population)
        .ThenBy(p => Distance(m, p))
        .ThenBy(p => p.Name, StringComparer.Ordinal)
        .FirstOrDefault();
}

// GeoNames mixes "St."/"Sankt", "ß"/"ss" and hyphens between municipalities and settlements.
static string Simplify(string name) => name
    .Replace("ß", "ss").Replace("St. ", "Sankt ").Replace("Wörther See", "Wörthersee")
    .Replace("a.d.", "an der").Replace("a.M.", "am Manhartsberg").Replace("-Markt", " Markt");

// "Rossatz" in "Rossatz-Arnsdorf", "Mautern" for "Mautern an der Donau", "Neudorf bei Parndorf" for "Neudorf".
static bool IsPartOfName(string municipality, string settlement) =>
    municipality.Split('-').Any(part => Core(part) == Core(settlement));

static string Core(string name)
{
    if (name.StartsWith("Bad ", StringComparison.Ordinal)) name = name[4..];
    string[] qualifiers = [" am ", " an ", " bei ", " im ", " in ", " ob ", " Markt"];
    foreach (var qualifier in qualifiers)
        if (name.IndexOf(qualifier, StringComparison.Ordinal) is var i and > 0) name = name[..i];
    return name;
}

static string Escape(string s) => JsonEncodedText.Encode(s, JavaScriptEncoder.UnsafeRelaxedJsonEscaping).Value;

static double Num(string s) => double.Parse(s, CultureInfo.InvariantCulture);

static double Distance(Feature a, Feature b)
{
    var x = (b.Lon - a.Lon) * Math.Cos(double.DegreesToRadians((a.Lat + b.Lat) / 2));
    return Math.Sqrt(x * x + (b.Lat - a.Lat) * (b.Lat - a.Lat)) * 111.2;
}

sealed record Feature(
    string Name, string[] AlternateNames, double Lat, double Lon, string Code, string Admin1, string Admin3,
    long Population, int Elevation);
