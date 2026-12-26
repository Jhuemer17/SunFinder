using System.Collections.Concurrent;
using System.Net;
using System.Net.Sockets;
using System.Text;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace SunFinder.Tests;

/// <summary>What the privacy statement and the browser security rules promise for every response.</summary>
public sealed class PrivacyTests
{
    private static readonly Dictionary<string, byte[]> Files = new() { ["index.html"] = "page"u8.ToArray() };

    [Theory]
    [InlineData("/", 200)]
    [InlineData("/ort/123", 200)]
    [InlineData("/api/places", 200)]
    [InlineData("/health", 200)]
    [InlineData("/api/weather", 503)]
    [InlineData("/api/unknown", 404)]
    [InlineData("/unknown.js", 404)]
    public async Task Every_response_has_the_security_headers(string path, int status)
    {
        await using var host = await TestHost.StartAsync(new TestClock("2026-06-10T08:20Z"), Files);
        var response = await host.Http.GetAsync(path);

        Assert.Equal(status, (int)response.StatusCode);
        AssertHeaders(response);
    }

    [Fact]
    public async Task Errors_have_the_security_headers_and_no_details()
    {
        await using var host = await TestHost.StartAsync(new BrokenClock(), Files);
        var response = await host.Http.GetAsync("/health");

        Assert.Equal(HttpStatusCode.InternalServerError, response.StatusCode);
        Assert.Empty(await response.Content.ReadAsByteArrayAsync());
        AssertHeaders(response);
    }

    [Fact]
    public async Task No_ip_address_reaches_the_log()
    {
        // Another loopback address, so the client can be told apart from the server's own address.
        const string clientIp = "127.0.0.77", forwardedIp = "203.0.113.7";
        var logs = new LogRecorder();
        await using var host = await TestHost.StartAsync(new BrokenClock(), Files, services => services.AddSingleton<ILoggerProvider>(logs));
        Assert.Equal("Warning", host.Services.GetRequiredService<IConfiguration>()["Logging:LogLevel:Microsoft.AspNetCore"]);

        IPAddress? used = null;
        using var http = new HttpClient(new SocketsHttpHandler
        {
            ConnectCallback = async (context, cancellationToken) =>
            {
                var socket = new Socket(AddressFamily.InterNetwork, SocketType.Stream, ProtocolType.Tcp);
                socket.Bind(new IPEndPoint(IPAddress.Parse(clientIp), 0));
                await socket.ConnectAsync(IPAddress.Loopback, context.DnsEndPoint.Port, cancellationToken);
                used = ((IPEndPoint)socket.LocalEndPoint!).Address;
                return new NetworkStream(socket, ownsSocket: true);
            },
        }) { BaseAddress = host.Http.BaseAddress };
        http.DefaultRequestHeaders.Add("X-Forwarded-For", forwardedIp);
        http.DefaultRequestHeaders.Add("X-Real-IP", forwardedIp);

        foreach (var path in new[] { "/", "/ort/123", "/api/places", "/api/unknown", "/unknown.js", "/health" }) await http.GetAsync(path);

        // A malformed request, as scanners send it.
        using (var socket = new Socket(AddressFamily.InterNetwork, SocketType.Stream, ProtocolType.Tcp))
        {
            socket.Bind(new IPEndPoint(IPAddress.Parse(clientIp), 0));
            await socket.ConnectAsync(IPAddress.Loopback, http.BaseAddress!.Port);
            await socket.SendAsync("nonsense\r\n\r\n"u8.ToArray());
            await socket.ReceiveAsync(new byte[1024]);
        }

        Assert.Equal(clientIp, used?.ToString());
        Assert.Contains(logs.Lines, line => line.Contains(BrokenClock.Message)); // the recorder works
        Assert.DoesNotContain(logs.Lines, line => line.Contains(clientIp) || line.Contains(forwardedIp));
    }

    private static void AssertHeaders(HttpResponseMessage response)
    {
        var policy = Header("Content-Security-Policy").Split("; ");
        foreach (var rule in new[]
                 {
                     "default-src 'self'", "script-src 'self'", "style-src 'self'", "img-src 'self' data: blob:", "connect-src 'self'",
                     "worker-src 'self'", "manifest-src 'self'", "object-src 'none'", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'",
                 })
            Assert.Contains(rule, policy);
        Assert.Equal("nosniff", Header("X-Content-Type-Options"));
        Assert.Equal("no-referrer", Header("Referrer-Policy"));
        Assert.Equal("geolocation=(self)", Header("Permissions-Policy"));
        Assert.False(response.Headers.Contains("Server"));
        Assert.False(response.Headers.Contains("Set-Cookie"));

        string Header(string name) => Assert.Single(response.Headers.GetValues(name));
    }

    private sealed class BrokenClock : TimeProvider
    {
        public const string Message = "Broken on purpose";

        public override DateTimeOffset GetUtcNow() => throw new InvalidOperationException(Message);
    }

    /// <summary>Records everything a log sink could write: message, structured values, scopes and exception.</summary>
    private sealed class LogRecorder : ILoggerProvider, ISupportExternalScope
    {
        private IExternalScopeProvider? _scopes;

        public ConcurrentQueue<string> Lines { get; } = new();

        public ILogger CreateLogger(string category) => new Logger(this);

        public void SetScopeProvider(IExternalScopeProvider scopeProvider) => _scopes = scopeProvider;

        public void Dispose() { }

        private sealed class Logger(LogRecorder recorder) : ILogger
        {
            public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;

            public bool IsEnabled(LogLevel level) => true;

            public void Log<TState>(LogLevel level, EventId id, TState state, Exception? e, Func<TState, Exception?, string> format)
            {
                var line = new StringBuilder(format(state, e)).Append(' ').Append(e);
                Append(state);
                recorder._scopes?.ForEachScope((scope, _) => Append(scope), 0);
                recorder.Lines.Enqueue(line.ToString());

                void Append(object? values)
                {
                    line.Append(' ').Append(values);
                    if (values is IEnumerable<KeyValuePair<string, object?>> pairs) line.Append(' ').AppendJoin(' ', pairs);
                }
            }
        }
    }
}
