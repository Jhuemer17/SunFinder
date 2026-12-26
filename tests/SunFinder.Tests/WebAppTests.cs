using System.IO.Compression;
using System.Net;
using System.Text;

namespace SunFinder.Tests;

/// <summary>Delivery of the React app, with a small made-up build in wwwroot.</summary>
public sealed class WebAppTests : IAsyncLifetime
{
    private const string Page = "<!doctype html><title>SunFinder</title><div id=\"root\"></div>";
    private static readonly string Script = $"console.log('{new string('ü', 2000)}')";
    private static readonly byte[] Icon = [0x89, 0x50, 0x4e, 0x47, 1, 2, 3];

    private TestHost _host = null!;

    public async Task InitializeAsync() => _host = await TestHost.StartAsync(
        new TestClock("2026-06-10T08:20Z"),
        new Dictionary<string, byte[]>
        {
            ["index.html"] = Encoding.UTF8.GetBytes(Page),
            ["sw.js"] = "self.skipWaiting()"u8.ToArray(),
            ["manifest.webmanifest"] = "{}"u8.ToArray(),
            ["icon-192.png"] = Icon,
            ["map/austria.json"] = "{\"version\":1}"u8.ToArray(),
            ["assets/index-Ab12Cd34.js"] = Encoding.UTF8.GetBytes(Script),
            ["assets/index-Ab12Cd34.css"] = "body{}"u8.ToArray(),
        });

    public async Task DisposeAsync() => await _host.DisposeAsync();

    [Theory]
    [InlineData("/", "text/html", "no-cache")]
    [InlineData("/index.html", "text/html", "no-cache")]
    [InlineData("/sw.js", "text/javascript", "no-cache")]
    [InlineData("/manifest.webmanifest", "application/manifest+json", "no-cache")]
    [InlineData("/icon-192.png", "image/png", "public, max-age=3600")]
    [InlineData("/map/austria.json", "application/json", "public, max-age=3600")]
    [InlineData("/assets/index-Ab12Cd34.js", "text/javascript", "public, max-age=31536000, immutable")]
    [InlineData("/assets/index-Ab12Cd34.css", "text/css", "public, max-age=31536000, immutable")]
    public async Task Files_have_type_caching_and_etag(string path, string type, string caching)
    {
        var response = await _host.Http.GetAsync(path);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(type, response.Content.Headers.ContentType!.MediaType);
        Assert.Equal(caching, string.Join(", ", response.Headers.GetValues("Cache-Control")));

        var request = new HttpRequestMessage(HttpMethod.Get, path);
        request.Headers.IfNoneMatch.Add(response.Headers.ETag!);
        Assert.Equal(HttpStatusCode.NotModified, (await _host.Http.SendAsync(request)).StatusCode);
    }

    [Theory]
    [InlineData("/impressum")]
    [InlineData("/datenschutz")]
    [InlineData("/ort/123")]
    [InlineData("/ort/123?ansicht=karte")]
    public async Task Client_routes_get_the_page(string path)
    {
        var response = await _host.Http.GetAsync(path);

        Assert.Equal(Page, await response.Content.ReadAsStringAsync());
        Assert.Equal("no-cache", response.Headers.CacheControl!.ToString());
    }

    [Theory]
    [InlineData("/api")]
    [InlineData("/api/unknown")]
    [InlineData("/API/unknown/deeper")]
    [InlineData("/assets/index-Old00000.js")]
    [InlineData("/assets/unknown")]
    [InlineData("/unknown.png")]
    [InlineData("/ort/unknown.js")]
    [InlineData("/..%2fappsettings.json")]
    [InlineData("/%2e%2e/appsettings.json")]
    public async Task Unknown_api_paths_and_files_are_404(string path)
    {
        var response = await _host.Http.GetAsync(path);

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        Assert.Empty(await response.Content.ReadAsByteArrayAsync());
    }

    [Theory]
    [InlineData("br")]
    [InlineData("gzip")]
    [InlineData(null)]
    public async Task Text_is_compressed(string? encoding)
    {
        var response = await GetAsync("/assets/index-Ab12Cd34.js", encoding);
        var body = await response.Content.ReadAsByteArrayAsync();

        Assert.Equal(encoding, response.Content.Headers.ContentEncoding.SingleOrDefault());
        Assert.Contains("Accept-Encoding", response.Headers.Vary);
        if (encoding is not null) Assert.True(body.Length < Script.Length / 10);
        Assert.Equal(Script, Encoding.UTF8.GetString(Decompress(body, encoding)));
    }

    [Fact]
    public async Task Images_are_sent_as_they_are()
    {
        var response = await GetAsync("/icon-192.png", "br, gzip");

        Assert.Empty(response.Content.Headers.ContentEncoding);
        Assert.Equal(Icon, await response.Content.ReadAsByteArrayAsync());
    }

    [Fact]
    public async Task Head_has_no_body_and_post_is_refused()
    {
        var head = await _host.Http.SendAsync(new HttpRequestMessage(HttpMethod.Head, "/"));
        Assert.Equal(HttpStatusCode.OK, head.StatusCode);
        Assert.Equal(Page.Length, head.Content.Headers.ContentLength);

        Assert.Equal(HttpStatusCode.MethodNotAllowed, (await _host.Http.PostAsync("/", null)).StatusCode);
    }

    [Fact]
    public async Task A_new_build_is_served_without_a_restart()
    {
        await _host.Http.GetAsync("/");
        await File.WriteAllTextAsync(Path.Combine(_host.WebRoot, "index.html"), "new");

        Assert.Equal("new", await _host.Http.GetStringAsync("/"));
    }

    [Fact]
    public async Task Without_a_build_only_the_api_works()
    {
        await using var host = await TestHost.StartAsync(new TestClock("2026-06-10T08:20Z"));

        Assert.Equal(HttpStatusCode.NotFound, (await host.Http.GetAsync("/")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await host.Http.GetAsync("/impressum")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await host.Http.GetAsync("/api/places")).StatusCode);
    }

    private Task<HttpResponseMessage> GetAsync(string path, string? accept)
    {
        var request = new HttpRequestMessage(HttpMethod.Get, path);
        if (accept is not null) request.Headers.Add("Accept-Encoding", accept);
        return _host.Http.SendAsync(request);
    }

    private static byte[] Decompress(byte[] body, string? encoding)
    {
        if (encoding is null) return body;
        using var input = new MemoryStream(body);
        using Stream stream = encoding == "br"
            ? new BrotliStream(input, CompressionMode.Decompress)
            : new GZipStream(input, CompressionMode.Decompress);
        using var output = new MemoryStream();
        stream.CopyTo(output);
        return output.ToArray();
    }
}
