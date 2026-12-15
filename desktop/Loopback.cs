using System;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Web;

namespace PoeMatic
{
    // One short-lived IPv4 loopback listener. No HTTP.sys URL reservation or admin rights.
    internal static class Loopback
    {
        private const int Port = 48192;
        private static readonly string HostPort = "127.0.0.1:" + Port;
        internal static readonly string Redirect = "http://" + HostPort + "/callback";
        internal const string Scope = "account:characters";

        internal static string RandomValue()
        {
            var bytes = new byte[32];
            using (var rng = RandomNumberGenerator.Create()) rng.GetBytes(bytes);
            return Base64Url(bytes);
        }

        private static string Base64Url(byte[] bytes) =>
            Convert.ToBase64String(bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_');

        internal static string Challenge(string verifier)
        {
            using (var sha = SHA256.Create())
                return Base64Url(sha.ComputeHash(Encoding.ASCII.GetBytes(verifier)));
        }

        internal static void OpenBrowser(string uri)
        {
            using (Process.Start(new ProcessStartInfo(uri) { UseShellExecute = true })) { }
        }

        internal static async Task<string> AuthorizeAsync(string clientId, string verifier,
            Action<string> open, CancellationToken cancellation)
        {
            var state = RandomValue();
            var url = "https://www.pathofexile.com/oauth/authorize?response_type=code&client_id=" +
                Uri.EscapeDataString(clientId) + "&scope=" + Uri.EscapeDataString(Scope) +
                "&redirect_uri=" + Uri.EscapeDataString(Redirect) + "&state=" + state +
                "&code_challenge_method=S256&code_challenge=" + Challenge(verifier);

            var server = new TcpListener(IPAddress.Loopback, Port) { ExclusiveAddressUse = true };
            using (var timeout = CancellationTokenSource.CreateLinkedTokenSource(cancellation))
            {
                timeout.CancelAfter(TimeSpan.FromMinutes(2));
                server.Start(4);
                try
                {
                    open(url);
                    using (timeout.Token.Register(server.Stop))
                    {
                        while (true)
                        {
                            timeout.Token.ThrowIfCancellationRequested();
                            using (var connection = await server.AcceptTcpClientAsync().ConfigureAwait(false))
                            {
                                string code;
                                try { code = ReadCallback(connection, state, timeout.Token); }
                                catch (IOException) { continue; }
                                if (code != null) return code;
                            }
                        }
                    }
                }
                catch (Exception) when (timeout.IsCancellationRequested && !cancellation.IsCancellationRequested)
                {
                    throw new TimeoutException();
                }
                finally { server.Stop(); }
            }
        }

        // Null means an unrelated request. An empty code means the user declined.
        private static string ReadCallback(TcpClient connection, string state, CancellationToken cancellation)
        {
            using (var limit = CancellationTokenSource.CreateLinkedTokenSource(cancellation))
            using (limit.Token.Register(connection.Close))
            {
                limit.CancelAfter(TimeSpan.FromSeconds(3));
                var stream = connection.GetStream();
                var buffer = new byte[8192];
                int count = 0;
                while (count < buffer.Length)
                {
                    var n = stream.Read(buffer, count, buffer.Length - count);
                    if (n == 0) return null;
                    count += n;
                    var headers = Encoding.ASCII.GetString(buffer, 0, count);
                    var end = headers.IndexOf("\r\n\r\n", StringComparison.Ordinal);
                    if (end < 0) continue;
                    var code = ParseCallback(headers.Substring(0, end), state);
                    var response = (code == null ? "HTTP/1.1 400 Bad Request" : "HTTP/1.1 200 OK") +
                        "\r\nCache-Control: no-store\r\nContent-Type: text/plain; charset=utf-8" +
                        "\r\nReferrer-Policy: no-referrer\r\nConnection: close\r\n\r\n" +
                        (code == null ? "Invalid callback." : "PoeMatic - " +
                            Program.Localize("Bu sekmeyi kapatabilirsin.", "You can close this tab."));
                    var bytes = Encoding.UTF8.GetBytes(response);
                    stream.Write(bytes, 0, bytes.Length);
                    return code;
                }
                return null;
            }
        }

        internal static string ParseCallback(string headers, string expectedState)
        {
            var lines = headers.Split(new[] { "\r\n" }, StringSplitOptions.None);
            var request = lines[0].Split(' ');
            if (request.Length != 3 || request[0] != "GET" ||
                !request[1].StartsWith("/callback?", StringComparison.Ordinal)) return null;
            var host = Array.FindAll(lines, line => line.StartsWith("Host:", StringComparison.OrdinalIgnoreCase));
            if (host.Length != 1 || host[0].Substring(5).Trim() != HostPort) return null;
            var query = HttpUtility.ParseQueryString(request[1].Substring("/callback?".Length));
            if (query["state"] != expectedState) return null;
            if (query["error"] != null) return "";
            var codes = query.GetValues("code");
            return codes?.Length == 1 && codes[0].Length <= 2048 ? codes[0] : null;
        }
    }
}
