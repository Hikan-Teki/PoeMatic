using System;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.WinForms;
using static PoeMatic.Smoke;

namespace PoeMatic
{
    internal static class OverlaySmoke
    {
        [DllImport("user32.dll", EntryPoint = "GetWindowLongW")]
        private static extern int Style(IntPtr hwnd, int index);

        internal static void CheckPassThrough(CompanionWindow form)
        {
            var before = form.Opacity;
            form.SetPassThrough(true);
            if (!form.PassAvailable)
            {
                Assert(!form.PassesClicks && form.Opacity == before, "unavailable shortcut cannot trap the mouse");
                return;
            }
            const int transparent = 0x20, layered = 0x80000, noActivate = 0x08000000;
            int mask = transparent | layered | noActivate;
            Assert(form.PassesClicks && (Style(form.Handle, -20) & mask) == mask,
                "mini uses layered click-through without activation");
            Assert(Math.Abs(form.Opacity - Math.Max(0, before - 0.08)) < 0.01,
                "locked HUD is translucent without exposing invisible hosts");
            form.SetPassThrough(false);
            Assert(!form.PassesClicks && form.Opacity == before &&
                (Style(form.Handle, -20) & (transparent | noActivate)) == 0, "unlocked mini is interactive again");
        }

        private static void CheckOpacityStorage(string file)
        {
            const string legacy = "{\"Device\":\"test\",\"Dpi\":96,\"X\":21,\"Y\":12,\"Width\":420," +
                "\"Height\":325,\"AreaWidth\":1920,\"AreaHeight\":1080";
            File.WriteAllText(file, legacy + "}");
            var prefs = new MiniPlacement(file);
            Assert(prefs.HasSavedPosition && prefs.HudOpacity == 88, "old position uses the default HUD opacity");
            prefs.SetHudOpacity(77);
            prefs = new MiniPlacement(file);
            Assert(prefs.HudOpacity == 77 && prefs.Restore(new Rectangle(0, 0, 1920, 1080), 96) ==
                new Rectangle(21, 12, 420, 325), "opacity saves immediately without moving or resizing the HUD");
            prefs.SetHudOpacity(9);
            Assert(new MiniPlacement(file).HudOpacity == 65, "HUD opacity cannot hide the panel");
            prefs.SetHudOpacity(125);
            Assert(new MiniPlacement(file).HudOpacity == 100, "HUD opacity is capped at 100");
            foreach (var invalid in new[] { "0", "101", "null", "\"bad\"" })
            {
                File.WriteAllText(file, legacy + ",\"HudOpacity\":" + invalid + "}");
                prefs = new MiniPlacement(file);
                Assert(prefs.HasSavedPosition && prefs.HudOpacity == 88,
                    "invalid HUD opacity falls back without losing the position");
            }
            File.Delete(file);
        }

        internal static async Task CheckStartup(string tempRoot)
        {
            var companion = new[] { "--companion", "Oak.xml", "Forest Route.build" };
            var normal = new DesktopLaunch(companion);
            var mini = new DesktopLaunch(new[] { "--mini" }.Concat(companion).ToArray());
            var oracle = new DesktopLaunch(new[] { "--oracle-overlay" }.Concat(companion).ToArray());
            Assert(!normal.StartMini && !normal.FollowZones && normal.PlacementFile == "mini.json" &&
                normal.CompanionArgs.SequenceEqual(companion), "regular companion retains full startup");
            Assert(mini.StartMini && !mini.FollowZones && mini.PlacementFile == normal.PlacementFile &&
                mini.CompanionArgs.SequenceEqual(companion), "generic mini keeps zone tracking opt-in");
            Assert(oracle.StartMini && oracle.FollowZones && oracle.PlacementFile == "oracle-mini.json" &&
                oracle.CompanionArgs.SequenceEqual(companion), "Oracle overlay uses shared placement and preserves companion arguments");
            var file = Path.Combine(tempRoot, Guid.NewGuid().ToString("N") + ".json");
            try
            {
                CheckOpacityStorage(file);
                var settings = new MiniPlacement(file);
                var screen = Screen.PrimaryScreen;
                var panel = settings.Restore(screen, 96);
                panel.Offset(-22, 27);
                panel = CompanionWindow.Fit(screen.WorkingArea, panel);
                using (var form = new CompanionWindow(placement: settings, startMini: true)
                    { ShowInTaskbar = false })
                {
                    var handle = form.Handle;
                    Assert(form.TopMost && !form.Visible, "mini is pinned before the first visible frame");
                    Assert(Math.Abs(form.Opacity - 0.88) < 0.01 && (Style(handle, -20) & 0x80000) != 0,
                        "interactive mini mode is genuinely layered before display");
                    CheckPassThrough(form);
                    using (var other = new CompanionWindow(startMini: true) { ShowInTaskbar = false })
                    {
                        var otherHandle = other.Handle;
                        other.SetPassThrough(true);
                        Assert(!other.PassAvailable && !other.PassesClicks,
                            "a conflicting keyboard shortcut keeps the second window interactive");
                    }
                    form.Bounds = panel;
                    panel = form.Bounds;
                    form.ToggleMini();
                    Assert(!form.TopMost && form.Opacity == 1, "expand after direct mini launch restores full opacity");
                    settings.SetHudOpacity(100);
                    form.ToggleMini();
                    Assert(form.TopMost && form.Bounds == panel && form.Opacity == 1,
                        "mini restores moved panel and selected opacity after expanding");
                    if (form.PassAvailable)
                    {
                        form.SetPassThrough(true);
                        Assert(Math.Abs(form.Opacity - 0.92) < 0.01 && (Style(handle, -20) & 0x80000) != 0,
                            "click-through remains layered at maximum opacity");
                        form.ToggleMini();
                        Assert(!form.PassesClicks && !form.PassAvailable && form.Opacity == 1, "expand releases game clicks");
                        form.ToggleMini();
                    }
                }
                using (var form = new CompanionWindow(placement: new MiniPlacement(file), startMini: oracle.StartMini)
                    { Opacity = 0, ShowInTaskbar = false })
                {
                    var handle = form.Handle;
                    Assert(form.TopMost && form.Bounds == panel, "relaunch keeps the same mini position and size");
                    await form.InitializeAsync(tempRoot, Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "test-profile"),
                        followZones: oracle.FollowZones);
                    var core = form.Controls.OfType<WebView2>().Single().CoreWebView2;
                    while (await core.ExecuteScriptAsync("window.mini === true && 'zoneDefault' in window") != "true")
                        await Task.Delay(50);
                    Assert(await core.ExecuteScriptAsync("window.zoneDefault") == "true",
                        "Oracle overlay tells WebView to follow zones by default");
                    Assert(await core.ExecuteScriptAsync("window.poeMaticStartMini === true") == "true",
                        "WebView knows it starts in mini mode before app initialization");
                    await core.ExecuteScriptAsync(
                        "window.chrome.webview.addEventListener('message', e => { if ('mini' in e.data) window.pct = e.data.hudOpacity });" +
                        "window.chrome.webview.postMessage('hud-opacity:76');" +
                        "window.chrome.webview.postMessage('hud-opacity:bogus');" +
                        "window.chrome.webview.postMessage('toggle-mini')");
                    while (await core.ExecuteScriptAsync("window.mini === false") != "true") await Task.Delay(50);
                    Assert(await core.ExecuteScriptAsync("window.pct") == "76" &&
                        new MiniPlacement(file).HudOpacity == 76 && form.Opacity == 0,
                        "WebView HUD command persists, ignores malformed input and reports the level back");
                    form.ToggleMini();
                    if (form.PassAvailable)
                    {
                        await core.ExecuteScriptAsync("window.chrome.webview.postMessage('toggle-pass')");
                        while (!form.PassesClicks) await Task.Delay(50);
                        Assert((Style(handle, -20) & 0x20) != 0, "WebView lock button enables native mouse pass-through");
                        form.SetPassThrough(false);
                    }
                }
            }
            finally { File.Delete(file); }
        }
    }
}
