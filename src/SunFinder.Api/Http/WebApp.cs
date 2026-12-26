using System.Collections.Concurrent;
using Microsoft.AspNetCore.StaticFiles;

namespace SunFinder.Api.Http;

/// <summary>
/// Serves the built React app from wwwroot. Files are read and compressed on first use and kept in memory;
/// a new build is picked up without a restart. Works without wwwroot, then everything here is 404.
/// </summary>
internal sealed class WebApp(IWebHostEnvironment environment)
{
    private static readonly FileExtensionContentTypeProvider ContentTypes = new();

    private readonly ConcurrentDictionary<string, Entry> _files = new();

    public IResult Get(HttpContext context, string? path)
    {
        path ??= "";
        if (path.Length > 0 && Find(path) is { } file) return file.ToResult(context, CacheControl(path));

        // Everything that is not a file is a route of the React app. A missing file must stay a 404,
        // otherwise the browser would take the HTML page for a script.
        var isFile = Path.HasExtension(path) || path.StartsWith("assets/", StringComparison.OrdinalIgnoreCase);
        if (!isFile && Find("index.html") is { } index) return index.ToResult(context, "no-cache");

        context.Response.Headers.CacheControl = "no-store";
        return Results.NotFound();
    }

    private static string CacheControl(string path) => path switch
    {
        _ when path.StartsWith("assets/", StringComparison.Ordinal) => "public, max-age=31536000, immutable",
        "index.html" or "sw.js" or "manifest.webmanifest" => "no-cache",
        _ => "public, max-age=3600",
    };

    private CompressedContent? Find(string path)
    {
        var file = environment.WebRootFileProvider.GetFileInfo(path);
        if (!file.Exists || file.IsDirectory || file.PhysicalPath is not { } key) return null;
        if (_files.TryGetValue(key, out var known) && known.Modified == file.LastModified && known.Length == file.Length)
            return known.Content;

        var type = ContentTypes.TryGetContentType(path, out var found) ? found : "application/octet-stream";
        var isText = type.StartsWith("text/", StringComparison.Ordinal);
        var content = new CompressedContent(
            File.ReadAllBytes(key),
            isText ? $"{type}; charset=utf-8" : type,
            compress: isText || type is "image/svg+xml" || type.EndsWith("json", StringComparison.Ordinal));
        _files[key] = new Entry(file.LastModified, file.Length, content);
        return content;
    }

    private sealed record Entry(DateTimeOffset Modified, long Length, CompressedContent Content);
}
