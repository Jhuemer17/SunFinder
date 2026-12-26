using System.IO.Compression;
using System.Security.Cryptography;
using Microsoft.Net.Http.Headers;

namespace SunFinder.Api.Http;

/// <summary>A response body compressed once and then served as ready-made bytes.</summary>
public sealed class CompressedContent
{
    private readonly string _contentType;

    /// <param name="compress">False for formats that are compressed already, such as PNG.</param>
    public CompressedContent(byte[] body, string contentType, bool compress = true)
    {
        _contentType = contentType;
        Raw = body;
        if (compress)
        {
            Brotli = Compress(body, s => new BrotliStream(s, new BrotliCompressionOptions { Quality = 6 }, leaveOpen: true));
            Gzip = Compress(body, s => new GZipStream(s, CompressionLevel.Optimal, leaveOpen: true));
        }

        // Weak, because the same tag covers all encodings.
        ETag = new EntityTagHeaderValue($"\"{Convert.ToHexStringLower(SHA256.HashData(body))[..16]}\"", isWeak: true);
    }

    public byte[] Raw { get; }

    public byte[]? Brotli { get; }

    public byte[]? Gzip { get; }

    public EntityTagHeaderValue ETag { get; }

    public static CompressedContent Json(byte[] json) => new(json, "application/json; charset=utf-8");

    /// <summary>Answers with 304 if the client already has this version.</summary>
    public IResult ToResult(HttpContext context, string cacheControl)
    {
        var headers = context.Response.Headers;
        headers.CacheControl = cacheControl;
        if (Brotli is null || Gzip is null) return Results.Bytes(Raw, _contentType, entityTag: ETag);

        headers.Vary = HeaderNames.AcceptEncoding;
        var accepted = context.Request.GetTypedHeaders().AcceptEncoding;
        var (body, encoding) = Accepts("br") ? (Brotli, "br") : Accepts("gzip") ? (Gzip, "gzip") : (Raw, null);
        if (encoding is not null) headers.ContentEncoding = encoding;
        return Results.Bytes(body, _contentType, entityTag: ETag);

        bool Accepts(string name) => accepted.Any(e =>
            e.Value.Equals(name, StringComparison.OrdinalIgnoreCase) && e.Quality is null or > 0);
    }

    private static byte[] Compress(byte[] input, Func<Stream, Stream> wrap)
    {
        using var output = new MemoryStream();
        using (var compressor = wrap(output)) compressor.Write(input);
        return output.ToArray();
    }
}
