using System;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.Web.WebView2.Core;
using static PoeMatic.Smoke;

namespace PoeMatic
{
    // All files and all saves are synthetic, rooted below the smoke fixture.
    internal sealed class CompanionSmoke
    {
        internal readonly string[] Args = { "--companion", "Oak.xml", "Test.build" };
        private readonly string xml, plan;

        private static string Build(int level) =>
            $"<PathOfBuilding2><Build level='{level}' className='Druid' ascendClassName='Oracle'/></PathOfBuilding2>";
        private const string Planner = "{\"name\":\"Example route\",\"ascendancy\":\"Druid1\",\"passives\":[{\"id\":\"physical64\"," +
            "\"additional_text\":\"Next plant point\"}]}";

        internal CompanionSmoke(string root)
        {
            var builds = Directory.CreateDirectory(Path.Combine(root, @"Path of Building (PoE2)\Builds"));
            var plans = Directory.CreateDirectory(Path.Combine(root, @"My Games\Path of Exile 2\BuildPlanner"));
            xml = Path.Combine(builds.FullName, Args[1]);
            plan = Path.Combine(plans.FullName, Args[2]);
            File.WriteAllText(xml, Build(45));
            File.WriteAllText(plan, Planner);
            Assert(CompanionFeed.Open(root, Array.Empty<string>()) == null, "no arbitrary directory scan");
            foreach (var bad in new[] { @"..\other.xml", "bad.xml:stream.xml", "nul.xml", "other.json" })
            {
                try
                {
                    CompanionFeed.Open(root, new[] { "--companion", bad });
                    Assert(false, "unexpected path accepted");
                }
                catch (InvalidDataException) { Assert(true, "reject invalid companion name " + bad); }
            }
            var single = CompanionFeed.Open(root, new[] { "--companion", Args[1] });
            Assert(single.Poll() == null && single.Poll().Contains("\"planner\":null"), "XML without a plan");

            var feed = CompanionFeed.Open(root, Args);
            string[] Sample(int ticks) => Enumerable.Range(0, ticks).Select(_ => feed.Poll()).Where(x => x != null).ToArray();
            Assert(feed.Poll() == null && Sample(5).Single().Contains("\"companion\":\"saved\""), "stable pair delivered once");
            File.SetLastWriteTimeUtc(xml, DateTime.UtcNow.AddMinutes(-1));
            Assert(Sample(65).Length == 0, "unchanged content ignored on touch and recheck");
            var originalTime = File.GetLastWriteTimeUtc(xml);
            File.WriteAllText(xml, Build(44));
            File.SetLastWriteTimeUtc(xml, originalTime);
            Assert(Sample(65).Single().Contains("level='44'"), "timestamp-preserving save detected");
            File.WriteAllText(xml, "<PathOfBuilding2><Build");
            Assert(Sample(3).Length == 0, "partial XML not delivered");
            File.WriteAllText(xml, Build(46));
            Assert(Sample(5).Single().Contains("level='46'"), "complete XML after partial save");
            File.Delete(plan);
            Assert(Sample(2).Length == 0, "transient file replacement ignored");
            File.WriteAllText(plan, "{\"name\":\"unfinished\"");
            Assert(Sample(8).Single() == CompanionFeed.Unavailable, "persistent malformed plan reported once");
            File.WriteAllText(plan, Planner);
            Assert(Sample(4).Single().Contains("Next plant point"), "recovered pair");
            File.WriteAllText(xml, "<!DOCTYPE PathOfBuilding2>" + Build(47));
            Assert(Sample(5).Single() == CompanionFeed.Unavailable, "DTD rejected");
            File.WriteAllText(xml, Build(45));
            Assert(Sample(4).Single().Contains("level='45'"), "readable after invalid XML");
            File.WriteAllText(xml, "<PathOfBuilding2><Build/></PathOfBuilding2>");
            Assert(Sample(5).Single() == CompanionFeed.Unavailable, "incomplete build rejected");
            File.WriteAllText(xml, Build(45));
            Assert(Sample(4).Single().Contains("level='45'"), "same character restored");
            using (var file = new FileStream(plan, FileMode.Create)) file.SetLength(524289);
            Assert(Sample(5).Single() == CompanionFeed.Unavailable, "oversized plan rejected");
            File.WriteAllText(plan, Planner);
        }

        internal async Task CheckBridge(CoreWebView2 core)
        {
            async Task WaitFor(string text)
            {
                while (await core.ExecuteScriptAsync($"document.body.innerText.includes('{text}')") != "true")
                    await Task.Delay(50);
            }
            await WaitFor("Next plant point");
            Assert(true, "companion plan hint");
            await core.ExecuteScriptAsync("document.querySelector('.passive-next .locate-link').click()");
            Assert(await core.ExecuteScriptAsync("document.querySelector('dialog[open] .passive-locator')?.dataset.hash === '20848' && " +
                "document.querySelector('.passive-locator canvas')?.width > 0 && !document.querySelector('.passive-next input').checked") == "true",
                "companion opens exact passive without checking it");
            await core.ExecuteScriptAsync("document.querySelector('dialog').close()");
            await core.ExecuteScriptAsync("document.querySelector('[data-a=\"tab:profile\"]').click()");
            await WaitFor("Lv. 45");
            Assert(true, "local character XML");
            File.WriteAllText(xml + ".tmp", Build(46));
            File.SetLastWriteTimeUtc(xml + ".tmp", DateTime.UtcNow.AddMinutes(-2));
            File.Replace(xml + ".tmp", xml, null);
            await WaitFor("Lv. 46");
            Assert(true, "PoB atomic save updates the character without reopening");
            File.WriteAllText(plan, Planner.Replace("Next plant point", "New route target"));
            await WaitFor("New route target");
            Assert(true, "updated linked plan");
            await core.ExecuteScriptAsync("window.chrome.webview.postMessage('companion-stop')");
            File.WriteAllText(xml, Build(47));
            File.SetLastWriteTimeUtc(xml, DateTime.UtcNow.AddMinutes(-3));
            await Task.Delay(1600);
            Assert(await core.ExecuteScriptAsync("document.body.innerText.includes('Lv. 46') && " +
                "!document.body.innerText.includes('Lv. 47')") == "true", "stop detaches native feed");
        }
    }
}
