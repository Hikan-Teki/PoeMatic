using System;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Threading;
using System.Threading.Tasks;
using System.Web;
using Newtonsoft.Json.Linq;
using static PoeMatic.Smoke;

namespace PoeMatic
{
    // Only the local redirect socket is real. Both GGG endpoints and the browser are simulated.
    internal sealed class OAuthSmoke : HttpMessageHandler
    {
        private Task browser;
        private string challenge;
        private int calls;
        private bool wrongScope;

        private async Task Redirect(string address)
        {
            var uri = new Uri(address);
            var query = HttpUtility.ParseQueryString(uri.Query);
            challenge = query["code_challenge"];
            using (var client = new HttpClient(new HttpClientHandler { UseProxy = false, AllowAutoRedirect = false }))
            {
                var callback = Loopback.Redirect + "?code=fixture&state=";
                using (var invalid = await client.GetAsync(callback + "unrelated"))
                    Assert(invalid.StatusCode == HttpStatusCode.BadRequest, "state mismatch rejected");
                using (var valid = await client.GetAsync(callback + Uri.EscapeDataString(query["state"])))
                    Assert(valid.IsSuccessStatusCode, "matching loopback callback accepted");
            }
            Assert(uri.GetLeftPart(UriPartial.Path) == "https://www.pathofexile.com/oauth/authorize" &&
                query["redirect_uri"] == Loopback.Redirect && query["response_type"] == "code" &&
                query["scope"] == Loopback.Scope && query["code_challenge_method"] == "S256" &&
                query["state"].Length == 43 && challenge.Length == 43, "public authorization parameters");
        }

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellation)
        {
            calls++;
            var url = request.RequestUri.AbsoluteUri;
            if (!request.Headers.UserAgent.ToString().StartsWith("OAuth fixture/") ||
                !request.Headers.UserAgent.ToString().Contains("(contact: test@example.org)")) throw new Exception();
            if (url == "https://www.pathofexile.com/oauth/token")
            {
                var body = HttpUtility.ParseQueryString(await request.Content.ReadAsStringAsync());
                Assert(request.Method == HttpMethod.Post && request.Headers.Authorization == null &&
                    body["code"] == "fixture" && body["client_secret"] == null &&
                    body["redirect_uri"] == Loopback.Redirect && body["scope"] == Loopback.Scope &&
                    body["grant_type"] == "authorization_code" && body["client_id"] == "fixture" &&
                    Loopback.Challenge(body["code_verifier"]) == challenge, "PKCE exchange and User-Agent");
                return Json("{'access_token':'testonly','refresh_token':'discard','token_type':'bearer'," +
                    "'expires_in':36000,'scope':'" + (wrongScope ? "account:profile" : Loopback.Scope) + "'}");
            }
            const string root = "https://api.pathofexile.com/character/poe2";
            const string fields = "'name':'Çınar','class':'Oracle','level':42,'league':'Standard','id':'private'";
            if (request.Method != HttpMethod.Get || request.Headers.Authorization?.ToString() != "Bearer testonly")
                throw new Exception();
            if (url == root) return Json("{'characters':[{" + fields + ",'inventory':[1]}]}");
            if (url != root + "/" + Uri.EscapeDataString("Çınar")) throw new Exception();
            if (calls > 3)
            {
                var busy = new HttpResponseMessage((HttpStatusCode)429);
                busy.Headers.Add("Retry-After", "20");
                return busy;
            }
            return Json("{'character':{" + fields + ",'passives':{'hashes':[123],'quest_stats':['Spirit']}," +
                "'inventory':[42],'stash':[1],'skills':[{'typeLine':'Entangle','socketedItems':[{'typeLine':'Heft'}]}]," +
                "'equipment':[{'inventoryId':'Helm','baseType':'Hat','note':'private','explicitMods':[{'description':'Life'}]}]}}");
        }

        private static HttpResponseMessage Json(string text) =>
            new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent(text.Replace('\'', '"')) };

        private static bool Safe(string text) =>
            new[] { "testonly", "discard", "private", "\"inventory\"", "stash" }.All(key => !text.Contains(key));

        internal static async Task Run()
        {
            using (var off = new CharacterSession(null, null, null, null))
                Assert((await off.HandleAsync("login")).Contains("unavailable"), "no client configured");
            Assert(Loopback.Challenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk") ==
                "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM", "RFC 7636 challenge");
            Assert(Loopback.ParseCallback("GET /callback?state=t&code=x HTTP/1.1\r\nHost: other", "t") == null &&
                Loopback.ParseCallback("GET /callback?state=t&code=a&code=b HTTP/1.1\r\nHost: 127.0.0.1:48192", "t") == null,
                "unexpected host and repeated code rejected");
            using (var limits = new HttpResponseMessage())
            {
                limits.Headers.Add("X-Rate-Limit-Rules", "ip,client");
                limits.Headers.Add("X-Rate-Limit-Client", "2:3:5,5:30:10");
                limits.Headers.Add("X-Rate-Limit-Client-State", "1:3:0,5:30:0");
                Assert(CharacterSession.WaitSeconds(limits.Headers) == 30, "dynamic quota window");
            }
            foreach (var badScope in new[] { false, true })
            {
                var fake = new OAuthSmoke { wrongScope = badScope };
                using (var session = new CharacterSession("fixture", "test@example.org",
                    uri => fake.browser = fake.Redirect(uri), fake))
                {
                    var response = await session.HandleAsync("login");
                    await fake.browser;
                    if (badScope)
                    {
                        Assert(response.Contains("error") && Safe(response) && fake.calls == 1, "wrong scope rejected");
                        continue;
                    }
                    var list = JObject.Parse(response);
                    Assert((string)list["oauth"] == "characters" && (string)list["characters"][0]["name"] == "Çınar" &&
                        Safe(response) && (await session.HandleAsync("auth-status")).Contains("connected"), "filtered list");
                    Assert((await session.HandleAsync("character:Other")).Contains("error") && fake.calls == 2,
                        "unlisted character blocked before HTTP");
                    var text = await session.HandleAsync("character:Çınar");
                    var character = JObject.Parse(text)["character"];
                    Assert(Safe(text) && (string)character["skills"][0]["socketedItems"][0]["typeLine"] == "Heft" &&
                        (string)character["equipment"][0]["explicitMods"][0]["description"] == "Life" &&
                        (int)character["passives"]["hashes"][0] == 123, "selected character data only");
                    await session.HandleAsync("character:Çınar");
                    Assert((await session.HandleAsync("character:Çınar")).Contains("error") && fake.calls == 4,
                        "Retry-After blocks repeated requests");
                    Assert((await session.HandleAsync("logout")).Contains("ready") &&
                        (await session.HandleAsync("auth-status")).Contains("ready") &&
                        (await session.HandleAsync("character:Çınar")).Contains("error") && fake.calls == 4, "local logout");
                }
            }
            using (var session = new CharacterSession("fixture", "test@example.org", uri => { }, new OAuthSmoke()))
            {
                var login = session.HandleAsync("login");
                await session.HandleAsync("logout");
                Assert(await login == null, "logout cancels pending authorization");
            }
        }
    }
}
