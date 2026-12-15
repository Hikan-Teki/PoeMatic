using System;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace PoeMatic
{
    internal static class Smoke
    {
        [STAThread]
        private static void Main()
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            var root = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "fixture");
            Directory.CreateDirectory(root);
            File.WriteAllText(Path.Combine(root, "index.html"),
                "<!doctype html><title>Fixture</title><script>" +
                "window.chrome.webview.addEventListener('message', e => window.mini = e.data.mini);" +
                "</script>");
            var destination = Path.Combine(root, Guid.NewGuid() + ".json");
            using (var window = new CompanionWindow(name => Path.ChangeExtension(destination, Path.GetExtension(name)))
                { Opacity = 0, ShowInTaskbar = false })
            {
                var handle = window.Handle;
                window.BeginInvoke(new Action(async () =>
                {
                    try
                    {
                        var run = Check(window, root, destination);
                        if (await Task.WhenAny(run, Task.Delay(20000)) != run)
                            throw new TimeoutException("WebView2 smoke test timed out.");
                        await run;
                    }
                    catch (Exception error)
                    {
                        Console.Error.WriteLine(error);
                        Environment.ExitCode = 1;
                    }
                    finally { Application.ExitThread(); }
                }));
                Application.Run();
            }
        }

        internal static void Assert(bool value, string message)
        {
            if (!value) throw new Exception(message);
            Console.WriteLine("PASS " + message);
        }

        private static async Task Check(CompanionWindow window, string app, string destination)
        {
            Assert(CompanionWindow.IsApp("https://poematic.local/index.html#act3") &&
                !CompanionWindow.IsApp("https://poematic.local.evil.example/index.html") &&
                !CompanionWindow.IsApp("https://poematic.local:445/index.html") &&
                !CompanionWindow.IsApp("https://poematic.local@evil.example/index.html") &&
                !CompanionWindow.IsApp("https://poematic.local/example.html"), "app URL boundary");
            Assert(CompanionWindow.IsExternal("https://www.pathofexile.com/trade2") &&
                !CompanionWindow.IsExternal("http://example.org") &&
                !CompanionWindow.IsExternal("file:///C:/Windows") &&
                !CompanionWindow.IsExternal("javascript:alert(1)"), "HTTPS external links");
            var area = new Rectangle(-800, -200, 800, 600);
            Assert(CompanionWindow.Fit(area, new Rectangle(10, 10, 1280, 850)) == area, "small monitor bounds");
            await window.InitializeAsync(app, Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "test-profile"));
            var core = window.Controls.OfType<WebView2>().Single().CoreWebView2;
            core.PermissionRequested += (s, e) =>
            {
                if (e.PermissionKind == CoreWebView2PermissionKind.MultipleAutomaticDownloads)
                {
                    e.SavesInProfile = false;
                    e.State = CoreWebView2PermissionState.Allow;
                }
            };
            while (await core.ExecuteScriptAsync("window.mini === false") != "true") await Task.Delay(50);
            Assert(core.Source == "https://poematic.local/index.html", "local page loaded");
            var normal = window.Bounds;
            const string toggle = "window.chrome.webview.postMessage('toggle-mini')";
            await core.ExecuteScriptAsync(toggle);
            while (await core.ExecuteScriptAsync("window.mini === true") != "true") await Task.Delay(50);
            Assert(window.TopMost && window.Width < normal.Width, "mini mode");
            await core.ExecuteScriptAsync(toggle);
            while (await core.ExecuteScriptAsync("window.mini === false") != "true") await Task.Delay(50);
            Assert(!window.TopMost && window.Bounds == normal, "full window restored");
            await core.ExecuteScriptAsync(
                "const link = document.createElement('a'); link.download = 'build.json';" +
                "link.href = URL.createObjectURL(new Blob(['{}'],{type:'application/json'})); link.click();");
            while (!File.Exists(destination)) await Task.Delay(50);
            Assert(File.ReadAllText(destination) == "{}", "local JSON export");
            await core.ExecuteScriptAsync(
                "const plan = document.createElement('a'); plan.download = 'Oracle.build';" +
                "plan.href = URL.createObjectURL(new Blob(['{}'],{type:'application/json'})); plan.click();");
            var build = Path.ChangeExtension(destination, ".build");
            while (!File.Exists(build)) await Task.Delay(50);
            Assert(File.ReadAllText(build) == "{}", "native .build export");
            await core.ExecuteScriptAsync("window.chrome.webview.addEventListener('message', " +
                "e => window.statusReply = e.data.oauth); window.chrome.webview.postMessage('auth-status')");
            while (await core.ExecuteScriptAsync("['ready','unavailable'].includes(window.statusReply)") != "true")
                await Task.Delay(50);
            Assert(true, "WebView2 OAuth status message");
            var actualApp = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "app");
            if (File.Exists(Path.Combine(actualApp, "index.html")))
            {
                core.SetVirtualHostNameToFolderMapping("poematic.local", actualApp, CoreWebView2HostResourceAccessKind.Deny);
                var loaded = new TaskCompletionSource<bool>();
                core.NavigationCompleted += (s, e) => loaded.TrySetResult(e.IsSuccess);
                core.Reload();
                Assert(await loaded.Task, "packaged app loads");
                Assert(await core.ExecuteScriptAsync("document.querySelector('h1')?.textContent") == "\"Plants Oracle\"",
                    "packaged app mounts");
                await core.ExecuteScriptAsync("document.body.querySelector('[data-a=mini]').click()");
                while (!window.TopMost) await Task.Delay(50);
                Assert(await core.ExecuteScriptAsync("!!document.querySelector('.campaign .check')") == "true",
                    "packaged mini campaign");
                var builds = Directory.CreateDirectory(Path.Combine(app, @"Path of Building (PoE2)\Builds"));
                var plans = Directory.CreateDirectory(Path.Combine(app, @"My Games\Path of Exile 2\BuildPlanner"));
                File.WriteAllText(Path.Combine(builds.FullName, "Oak.xml"),
                    "<PathOfBuilding2><Build level='45' className='Druid' ascendClassName='Oracle'/></PathOfBuilding2>");
                File.WriteAllText(Path.Combine(plans.FullName, "Test.build"),
                    "{\"name\":\"Example route\",\"passives\":[{\"id\":\"physical64\",\"additional_text\":\"Next plant point\"}]}");
                var linked = CompanionWindow.ReadCompanion(app, new[] {"--companion","Oak.xml","Test.build"});
                core.PostWebMessageAsJson(linked);
                while (await core.ExecuteScriptAsync("document.body.innerText.includes('Next plant point')") != "true") await Task.Delay(50);
                Assert(true, "companion plan hint");
                await core.ExecuteScriptAsync("document.querySelector('[data-a=\u0022tab:profile\u0022]').click()");
                Assert(await core.ExecuteScriptAsync("document.body.innerText.includes('Lv. 45')") == "true", "local character XML");
                try
                {
                    CompanionWindow.ReadCompanion(app, new[] {"--companion", @"..\other.xml"});
                    Assert(false, "unexpected folder accepted");
                }
                catch (InvalidDataException) { Assert(true, "local companion file names only"); }
            }
            var cancelled = new TaskCompletionSource<bool>();
            core.NavigationStarting += (s, e) => { cancelled.TrySetResult(e.Cancel); e.Cancel = true; };
            core.Navigate("https://example.org");
            Assert(await cancelled.Task, "foreign navigation cancelled");
            await OAuthSmoke.Run();
        }
    }
}
