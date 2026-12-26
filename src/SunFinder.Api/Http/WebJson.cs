using System.Text.Encodings.Web;
using System.Text.Json;

namespace SunFinder.Api.Http;

internal static class WebJson
{
    /// <summary>Camel case, umlauts unescaped. Only for bodies sent as application/json, never inside HTML.</summary>
    public static readonly JsonSerializerOptions Options = new(JsonSerializerDefaults.Web)
    {
        Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping,
    };
}
