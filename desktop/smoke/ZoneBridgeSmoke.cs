using System.IO;
using System.Threading.Tasks;
using Microsoft.Web.WebView2.Core;
using static PoeMatic.Smoke;

namespace PoeMatic
{
    internal sealed class ZoneBridgeSmoke
    {
        private readonly string path;
        private readonly ZoneFeed.Source source;

        internal ZoneBridgeSmoke(string fixture)
        {
            var game = Path.Combine(fixture, "follow", "Path of Exile 2");
            path = Path.Combine(Directory.CreateDirectory(Path.Combine(game, "logs")).FullName, "Client.txt");
            source = new ZoneFeed.Source(Path.Combine(game, "PathOfExileSteam.exe"), 9191);
            File.WriteAllText(path, "");
            Visit("G3_12");
        }

        internal ZoneFeed Create() => new ZoneFeed(() => source);

        private void Visit(string area) => File.AppendAllText(path,
            "2026/12/15 12:30:00 123456 abcd [DEBUG Client 9191] Generating level 42 area \"" +
            area + "\" with seed 1234567\r\n");

        internal async Task Check(CoreWebView2 core)
        {
            async Task Until(string expression, string label)
            {
                for (int n = 0; n < 80; n++)
                {
                    if (await core.ExecuteScriptAsync(expression) == "true") { Assert(true, label); return; }
                    await Task.Delay(50);
                }
                Assert(false, label);
            }
            Task<string> Click(string action) => core.ExecuteScriptAsync(
                $"document.querySelector('[data-a=\"{action}\"]').click()");
            const string current = "document.querySelector('.campaign h2')?.textContent";
            const string toggle = "document.querySelector('.campaign .zone-toggle')";
            await Until(toggle + "?.getAttribute('aria-pressed') === 'false'", "desktop waits for opt-in");
            await Click("stage:0");
            await Click("zone-auto");
            await Until(current + "==='Temple of Kopec'", "initial log read locates the correct act and area");
            await core.ExecuteScriptAsync("document.querySelector('[data-key=\"run-kopec-0\"]').click()");
            Visit("G3_town");
            await Until("document.querySelector('.zone-hint')?.textContent.includes('Ziggurat') && " +
                current + "==='Utzaal' && document.querySelector('[data-key=\"run-utzaal-0\"]')?.checked === false && " +
                "JSON.parse(localStorage.getItem('poematic:1')).profiles[0].zones.a3 === 'run-kopec'",
                "Ziggurat previews Utzaal without replacing saved Kopec progress");
            Visit("G3_14");
            await Until(current + "==='Utzaal' && !document.querySelector('.steps .done') && " +
                "JSON.parse(localStorage.getItem('poematic:1')).profiles[0].zones.a3 === 'run-utzaal'",
                "new area opens the next checklist without checking it");
            await Click("prev");
            await Until("document.querySelector('[data-key=\"run-kopec-0\"]')?.checked",
                "manual return preserves a previous check");
            Visit("G3_14");
            await Task.Delay(1200);
            await Until(current + "==='Temple of Kopec'", "manual choice survives duplicate records");
            await Click("gotoArea");
            await Until(current + "==='Utzaal'", "one-click return to detected area");
            await Click("section:notes");
            await core.ExecuteScriptAsync("document.getElementById('newtask').value='unsaved task'");
            Visit("G3_16");
            await Task.Delay(1300);
            await Until("document.getElementById('newtask')?.value==='unsaved task'", "area event preserves note draft");
            await Click("section:story");
            await Until(current + "==='Aggorat'", "deferred event applied when returning to story");
            Visit("G3_7");
            await Until(current + "==='Aggorat' && document.querySelector('.zone-rewards[open] [data-key=\"a3-bog\"]')?.checked === false",
                "side area surfaces its local reward without abandoning the story route");
            await core.ExecuteScriptAsync("document.querySelector('[data-key=\"a3-bog\"]').click()");
            await Click("section:rewards");
            await Until("document.querySelector('.area [data-key=\"a3-bog\"]')?.checked", "shared reward check persists");
            await Click("section:story");
            await Click("zone-auto");
            Visit("G4_3_1");
            await Task.Delay(1200);
            await Until(current + "==='Aggorat' && " + toggle + ".getAttribute('aria-pressed')==='false'",
                "stopping leaves the current guide in place");
            await Click("zone-auto");
            await Until(current + "==='Whakapanu Island'", "resume reads the current act");
            await Click("zone-auto");
            await Click("stage:2");
            await core.ExecuteScriptAsync("document.querySelector('[data-select=zone]').value='8';" +
                "document.querySelector('[data-select=zone]').dispatchEvent(new Event('change',{bubbles:true}));" +
                "document.querySelector('[data-key=\"run-kopec-0\"]').click()");
        }
    }
}
