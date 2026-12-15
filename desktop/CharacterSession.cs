using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;

namespace PoeMatic
{
    // The WebView can ask for a character by name. URLs and credentials stay native.
    internal sealed class CharacterSession : IDisposable
    {
        private const string TokenUrl = "https://www.pathofexile.com/oauth/token";
        private const string CharactersUrl = "https://api.pathofexile.com/character/poe2";
        private readonly HttpClient http;
        private readonly string clientId;
        private readonly Action<string> open;
        private readonly DateTime[] retryAt = new DateTime[2];
        private CancellationTokenSource pending;
        private string token;
        private DateTime expires;
        private JArray characters;

        internal CharacterSession() : this(Environment.GetEnvironmentVariable("POEMATIC_CLIENT_ID"),
            Environment.GetEnvironmentVariable("POEMATIC_CONTACT"), Loopback.OpenBrowser, null) { }

        internal CharacterSession(string id, string contact, Action<string> openBrowser, HttpMessageHandler handler)
        {
            if (string.IsNullOrEmpty(id) || string.IsNullOrEmpty(contact) ||
                !Regex.IsMatch(id, @"\A[A-Za-z0-9._-]{1,128}\z") || contact.Length > 254 ||
                !Regex.IsMatch(contact, @"\A[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\z")) return;
            clientId = id;
            open = openBrowser;
            http = new HttpClient(handler ?? new HttpClientHandler { AllowAutoRedirect = false, UseCookies = false })
            {
                Timeout = TimeSpan.FromSeconds(15),
                MaxResponseContentBufferSize = 4 * 1024 * 1024
            };
            var version = typeof(CharacterSession).Assembly.GetName().Version.ToString(3);
            http.DefaultRequestHeaders.UserAgent.ParseAdd($"OAuth {id}/{version} (contact: {contact})");
            http.DefaultRequestHeaders.Accept.ParseAdd("application/json");
            http.DefaultRequestHeaders.CacheControl = new CacheControlHeaderValue { NoStore = true };
        }

        private void Forget()
        {
            token = null;
            characters = null;
            expires = DateTime.MinValue;
        }

        public void Dispose()
        {
            pending?.Cancel();
            Forget();
            http?.Dispose();
        }

        private static string Error(string tr, string en) =>
            JsonConvert.SerializeObject(new { oauth = "error", message = Program.Localize(tr, en) });

        internal async Task<string> HandleAsync(string command)
        {
            if (command != "login" && command != "logout" && command != "auth-status" &&
                !command.StartsWith("character:", StringComparison.Ordinal)) return null;
            if (http == null) return "{\"oauth\":\"unavailable\"}";
            if (command == "logout") pending?.Cancel();
            if (command == "logout" || DateTime.UtcNow >= expires) Forget();
            if (command == "auth-status" || command == "logout")
                return JsonConvert.SerializeObject(new { oauth = token == null ? "ready" : "connected" });
            if (pending != null) return null;
            using (var source = new CancellationTokenSource())
            {
                pending = source;
                try
                {
                    if (command == "login")
                    {
                        if (token == null) await LoginAsync(source.Token);
                        return JsonConvert.SerializeObject(new { oauth = "characters", characters });
                    }
                    var name = command.Substring("character:".Length);
                    if (characters == null || !characters.Any(c => (string)c["name"] == name))
                        return Error("Hesabına bağlanıp listeden bir karakter seç.",
                            "Connect your account and choose a character from the list.");
                    var detail = await RequestAsync(CharactersUrl + "/" + Uri.EscapeDataString(name),
                        source.Token, bearer: token);
                    var character = Project(detail["character"] as JObject, true);
                    if ((string)character["name"] != name) throw new InvalidDataException();
                    return JsonConvert.SerializeObject(new { oauth = "detail", character });
                }
                catch (Exception) when (source.IsCancellationRequested) { return null; }
                catch (RateLimited ex)
                {
                    return Error($"GGG istek sınırı. {ex.Seconds} sn bekle.",
                        $"GGG request limit reached. Wait {ex.Seconds} seconds.");
                }
                catch (UnauthorizedAccessException)
                {
                    Forget();
                    return Error("İzin verilmedi veya süresi doldu. Yeniden bağlan.",
                        "Permission denied or expired. Connect again.");
                }
                catch (TimeoutException)
                {
                    return Error("Giriş süresi doldu. Yeniden bağlan.",
                        "Sign-in timed out. Connect again.");
                }
                catch (Exception)
                {
                    // Never forward a URL, authorization response, or raw exception to the page.
                    return Error("GGG bağlantısı kurulamadı. Yerel bağlantı noktasını ve interneti kontrol et.",
                        "Could not connect to GGG. Check the local port and internet connection.");
                }
                finally { pending = null; }
            }
        }

        private async Task LoginAsync(CancellationToken cancellation)
        {
            CheckLimit(0);
            CheckLimit(1);
            var verifier = Loopback.RandomValue();
            var code = await Loopback.AuthorizeAsync(clientId, verifier, open, cancellation);
            cancellation.ThrowIfCancellationRequested();
            if (string.IsNullOrEmpty(code)) throw new UnauthorizedAccessException();
            var grant = await RequestAsync(TokenUrl, cancellation, body: new FormUrlEncodedContent(
                new Dictionary<string, string>
                {
                    ["grant_type"] = "authorization_code", ["client_id"] = clientId,
                    ["code"] = code, ["redirect_uri"] = Loopback.Redirect,
                    ["scope"] = Loopback.Scope, ["code_verifier"] = verifier
                }));
            var access = (string)grant["access_token"];
            var seconds = (int?)grant["expires_in"] ?? 0;
            if ((string)grant["scope"] != Loopback.Scope || string.IsNullOrWhiteSpace(access) ||
                !string.Equals((string)grant["token_type"], "bearer", StringComparison.OrdinalIgnoreCase) ||
                seconds <= 15) throw new UnauthorizedAccessException();
            var until = DateTime.UtcNow.AddSeconds(Math.Min(seconds, 36000) - 15);
            var account = await RequestAsync(CharactersUrl, cancellation, bearer: access);
            var list = account["characters"] as JArray ?? throw new InvalidDataException();
            characters = new JArray(list.OfType<JObject>().Where(c => (bool?)c["deleted"] != true)
                .Select(c => Project(c, false)));
            expires = until;
            token = access;
        }

        private static JObject Project(JObject source, bool full)
        {
            var name = (string)source?["name"];
            if (string.IsNullOrWhiteSpace(name) || name.Length > 128 ||
                name == "." || name == ".." || name.IndexOfAny(new[] { '/', '\\' }) >= 0)
                throw new InvalidDataException();
            var result = new JObject
            {
                ["name"] = name, ["level"] = (int)source["level"],
                ["class"] = (string)source["class"], ["league"] = (string)source["league"]
            };
            if (full)
            {
                foreach (var field in new[] { "equipment", "skills", "jewels", "passives" })
                    if (source[field] != null) result[field] = Filter(source[field]);
            }
            return result;
        }

        private static readonly HashSet<string> Allowed = new HashSet<string>(StringComparer.Ordinal)
        {
            "inventoryId", "name", "typeLine", "baseType", "ilvl", "rarity", "socket", "socketedItems",
            "sockets", "group", "type", "item", "gemSkill", "support", "properties", "values", "grantedSkills",
            "frameType", "frameTypeId", "utilityMods", "implicitMods", "explicitMods", "description",
            "runeMods", "enchantMods", "bondedMods",
            "hashes", "specialisations", "set1", "set2", "set3", "quest_stats"
        };

        private static JToken Filter(JToken token)
        {
            if (token is JObject obj)
                return new JObject(obj.Properties().Where(p => Allowed.Contains(p.Name))
                    .Select(p => new JProperty(p.Name, Filter(p.Value))));
            if (token is JArray array) return new JArray(array.Select(Filter));
            return token;
        }

        private async Task<JObject> RequestAsync(string url, CancellationToken cancellation,
            string bearer = null, HttpContent body = null)
        {
            using (var request = new HttpRequestMessage(body == null ? HttpMethod.Get : HttpMethod.Post, url)
                { Content = body })
            {
                var service = bearer == null ? 0 : 1;
                CheckLimit(service);
                if (bearer != null) request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", bearer);
                using (var response = await http.SendAsync(request, cancellation))
                {
                    cancellation.ThrowIfCancellationRequested();
                    var wait = WaitSeconds(response.Headers);
                    if ((int)response.StatusCode == 429 && wait == 0) wait = 60;
                    if (wait > 0) retryAt[service] = DateTime.UtcNow.AddSeconds(wait);
                    if ((int)response.StatusCode == 429) throw new RateLimited(wait);
                    if (response.StatusCode == HttpStatusCode.Unauthorized || response.StatusCode == HttpStatusCode.Forbidden)
                        throw new UnauthorizedAccessException();
                    response.EnsureSuccessStatusCode();
                    var json = await response.Content.ReadAsStringAsync();
                    cancellation.ThrowIfCancellationRequested();
                    return JObject.Parse(json);
                }
            }
        }

        private sealed class RateLimited : Exception
        {
            internal readonly int Seconds;
            internal RateLimited(int seconds) { Seconds = seconds; }
        }

        private void CheckLimit(int service)
        {
            var delay = (retryAt[service] - DateTime.UtcNow).TotalSeconds;
            if (delay > 0) throw new RateLimited((int)Math.Ceiling(delay));
        }

        // Pause through a full window when a rule is exhausted, including on a successful response.
        internal static int WaitSeconds(HttpResponseHeaders headers)
        {
            string[] Entries(string key) => headers.TryGetValues(key, out var values)
                ? string.Join(",", values).Split(',').Select(s => s.Trim()).ToArray() : new string[0];
            var wait = (int)(headers.RetryAfter?.Delta?.TotalSeconds ?? 0);
            foreach (var rule in Entries("X-Rate-Limit-Rules"))
            {
                if (!Regex.IsMatch(rule, @"\A[A-Za-z0-9_-]+\z")) continue;
                var limits = Entries("X-Rate-Limit-" + rule);
                var states = Entries("X-Rate-Limit-" + rule + "-State");
                for (int i = 0; i < Math.Min(limits.Length, states.Length); i++)
                {
                    var max = limits[i].Split(':');
                    var used = states[i].Split(':');
                    if (max.Length != 3 || used.Length != 3) continue;
                    if (int.TryParse(used[2], out var penalty)) wait = Math.Max(wait, penalty);
                    if (int.TryParse(max[0], out var hits) && int.TryParse(used[0], out var count) &&
                        count >= hits && int.TryParse(max[1], out var interval)) wait = Math.Max(wait, interval);
                }
            }
            return Math.Max(wait, 0);
        }
    }
}
