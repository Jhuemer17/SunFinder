using System.Runtime.InteropServices;
using System.Security.Cryptography;

namespace SunFinder.Api.Weather;

/// <summary>Keeps the last snapshot on disk so a restart does not need a new fetch.</summary>
public sealed class SnapshotFile(WeatherOptions options)
{
    private const int FormatVersion = 1;

    public string FilePath { get; } = Path.Combine(options.DataDirectory, "weather.bin");

    /// <summary>File: SHA-256 of the content, then the content.</summary>
    public void Save(WeatherSnapshot snapshot)
    {
        using var content = new MemoryStream();
        using (var writer = new BinaryWriter(content, System.Text.Encoding.UTF8, leaveOpen: true))
        {
            writer.Write(FormatVersion);
            writer.Write(snapshot.PlacesVersion);
            writer.Write(snapshot.PlaceCount);
            writer.Write(snapshot.ModelRun.UtcTicks);
            writer.Write(snapshot.FetchedAt.UtcTicks);
            writer.Write(snapshot.Hours.Count);
            writer.Write(snapshot.Hours[0].UtcTicks);
            foreach (var values in snapshot.Values) writer.Write(MemoryMarshal.AsBytes(values.AsSpan()));
        }

        var bytes = content.GetBuffer().AsSpan(0, (int)content.Length);
        Directory.CreateDirectory(options.DataDirectory);
        var temporary = FilePath + ".tmp";
        using (var file = File.Create(temporary))
        {
            file.Write(SHA256.HashData(bytes));
            file.Write(bytes);
            file.Flush(flushToDisk: true);
        }

        File.Move(temporary, FilePath, overwrite: true);
    }

    /// <summary>Returns null if there is no file. Throws <see cref="InvalidDataException"/> if it is damaged.</summary>
    public WeatherSnapshot? Load()
    {
        if (!File.Exists(FilePath)) return null;

        var bytes = File.ReadAllBytes(FilePath);
        if (bytes.Length <= SHA256.HashSizeInBytes
            || !SHA256.HashData(bytes.AsSpan(SHA256.HashSizeInBytes)).AsSpan().SequenceEqual(bytes.AsSpan(0, SHA256.HashSizeInBytes)))
            throw new InvalidDataException("Checksum mismatch.");

        using var reader = new BinaryReader(new MemoryStream(bytes, SHA256.HashSizeInBytes, bytes.Length - SHA256.HashSizeInBytes));
        if (reader.ReadInt32() != FormatVersion) throw new InvalidDataException("Unknown format version.");

        var placesVersion = reader.ReadString();
        var placeCount = reader.ReadInt32();
        var modelRun = new DateTimeOffset(reader.ReadInt64(), TimeSpan.Zero);
        var fetchedAt = new DateTimeOffset(reader.ReadInt64(), TimeSpan.Zero);
        var hourCount = reader.ReadInt32();
        var firstHour = new DateTimeOffset(reader.ReadInt64(), TimeSpan.Zero);
        var hours = Enumerable.Range(0, hourCount).Select(h => firstHour.AddHours(h)).ToArray();
        var values = new short[WeatherParameter.All.Count][];
        for (var i = 0; i < values.Length; i++)
        {
            values[i] = new short[placeCount * hourCount];
            reader.BaseStream.ReadExactly(MemoryMarshal.AsBytes(values[i].AsSpan()));
        }

        return new WeatherSnapshot(placesVersion, placeCount, modelRun, fetchedAt, hours, values);
    }
}
