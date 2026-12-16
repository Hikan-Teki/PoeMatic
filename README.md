# PoeMatic

[Open web app](https://hikan-teki.github.io/PoeMatic/) · [Download for Windows](https://github.com/Hikan-Teki/PoeMatic/releases/latest) · [Product tour](https://hikan-teki.github.io/PoeMatic/showcase/) · [Seven-page PDF](docs/showcase/PoeMatic.pdf) · [Türkçe](docs/Olustur.tr.md)

**Follow a Path of Exile 2 build while you play.** Check off each campaign objective, keep track of permanent rewards and locate your next passive on the tree. Switch to [Craft a build](https://hikan-teki.github.io/PoeMatic/#craft) to plan a route for someone else.

PoeMatic is free and open source. It runs without ads, an account or Overwolf. The built-in **Plants Oracle** guide covers the six acts of PoE 2 1.0, Maps and Endgame. Instructions are available in English and Turkish. In-game names stay in English for search.

[![Temple of Kopec with the stairs checked off and Ketzuli highlighted as the next objective](docs/showcase/guide.webp)](https://hikan-teki.github.io/PoeMatic/showcase/#campaign)

## Keep the guide over the game

In the Windows app, select **Mini mode** and use **Windowed Fullscreen** in PoE 2. Turn on **Auto** to follow area changes from the local game log. Your checks stay yours to mark or undo. With a linked plan that has passive hints, click the next passive in the gold strip. The numbered ring identifies the exact node even when several share its name.

<p>
  <a href="docs/showcase/hud.webp"><img width="48%" alt="Mini guide with the next campaign task and point 55" src="docs/showcase/hud.webp"></a>
  <a href="docs/showcase/locator.webp"><img width="48%" alt="A gold ring marks point 55 beside allocated passives on the tree" src="docs/showcase/locator.webp"></a>
</p>

| While playing on Windows | Action |
| --- | --- |
| Keep the guide visible and send clicks to the game | **Ctrl + Shift + F10** to lock or unlock |
| Hide or show the guide | **Ctrl + Shift + Space** |
| Change opacity | **Settings → Mini window opacity** (65–100%) |
| Undo a step | Open **Completed** and clear its check |

The window remembers its monitor, position and size. Locking the panel hides the controls and makes it more transparent. The lock button appears when Windows can reserve the shortcut. In a browser, mini mode changes the layout inside the tab.

## Make a build someone else can follow

Open **Craft a build**. Start with a blank guide, the eight-stage Plants Oracle template, a local `.build` or a character you imported. Give the build a name. Your drafts save to a library on this device, with undo and redo while editing.

1. **Choose an ascendancy** and search for a skill by its English name. Order supports by which one to socket first. Add a hint about when to switch. The [1.0 catalog](docs/catalog.md) covers 290 active gems, 484 supports and 27 ascendancies.
2. **Preview a path** on the interactive passive tree. Search for a notable, compare the extra points and inspect the effect. Select **Add path** to put it in your draft. The editor checks graph connections across 4,932 passive IDs. Confirm weapon sets, level and gem compatibility in the game.
3. **Plan each act**. Add gear priorities, vendor searches, clear and boss rotations and quest rewards. Open another stage and copy one you've finished. The changes view lists differences in gems, passives and gear.
4. **Share a copy**. Preview the build, then copy a link or download all stages as `.poematic.json`. Links contain a compressed snapshot in the URL fragment. Anyone with the link can read the author, hints and notes. Review them before sharing. Long links can exceed chat limits. Send the JSON instead. Later changes require a new copy.
5. **Follow** opens a separate local copy from a shared link. Campaign tasks and build targets can be checked independently. Choose **Stop following** to return to the built-in route. Progress backups and saved build files are separate.

[![The route to Practiced Signs costs eight more points in this example](docs/showcase/tree.webp)](https://hikan-teki.github.io/PoeMatic/#craft)

**For the game's own planner** download the current stage as a `.build`. You can [upload it to GGG Build Guides](https://pathofexile2.com/my-account/builds/upload) to manage subscriptions yourself. Meta gems appear in the description and need manual setup. Use the complete JSON to edit a build again.

## Check an upgrade

In **Gear**, paste the English item text copied with Ctrl+C. Choose an equipped item from an imported character, or use **Example**. Compare recognized modifiers and check the requirements. This is a line-by-line comparison. Conditional effects, complete defence totals and changes in DPS require independent checks.

![Equipment comparison with synthetic sample boots](docs/showcase/compare.webp)

## Start playing

1. Use the browser version or extract the entire Windows ZIP and run `PoeMatic.exe`. The Windows x64 build uses .NET Framework 4.8 and the Microsoft Edge WebView2 Runtime. The executable is unsigned.
2. Pick an act. Click the zone title to jump to any stop. The starting view is Act 3, Temple of Kopec. In **Story**, tick a single step, undo it, or check the whole zone. **Rewards** and **Notes** have their own lists. Changing zones leaves every checkbox alone.
3. Switch between **Clear** and **Boss**, click any skill for details, and copy its supports. **Gear** offers English vendor filters and links to editable searches on the official trade site. Select your league and verify the filters and price there. The app never trades for you.
4. On Windows, launch with `PoeMatic.exe --mini` to start pinned. For a linked plan, put `--mini` before `--companion`. The optional `--oracle-overlay` preset starts pinned with separate window placement and enables area tracking on first use. A saved choice to turn off Auto takes priority.
5. Open settings to create a profile or back up progress. Web and Windows use separate local storage. Restore creates a new profile. An external build and its own checks are excluded from progress backups.

## Bring your own data

**Locate a passive** by clicking its name or the crosshair, even in mini mode. PoeMatic matches the node ID so identical names lead to their own positions. The gold ring marks your target, green shows the imported character's allocations and dashed lines show the plan. Use the arrows to preview other points or copy the nearby notable's name for the in-game search. Only the checkbox changes your progress.

Windows can open a local snapshot and an optional plan together. Save your PoB 2 XML under `Documents\Path of Building (PoE2)\Builds` and the plan under `Documents\My Games\Path of Exile 2\BuildPlanner`. Launch with file names only, for example `PoeMatic.exe --companion "Forest.xml" "Route.build"`. The window reads the two files on startup. To refresh, reimport your character in PoB and save there. Windows reloads the named files when a stable save is detected. The files stay in memory. Switching profiles, clearing the snapshot or manually replacing an import stops file monitoring for this session. Progress on the linked plan is stored separately by file content. In mini mode, the next planned passive appears along the bottom of the guide. The general campaign route remains available.

- **Game plans**. Download a native `.build` on the Skills or Passives page or get all eight stages from Releases. Put plans under `Documents\My Games\Path of Exile 2\BuildPlanner` and choose a plan in the game. [GGG documents the file format](https://www.pathofexile.com/developer/docs/game). Attach meta skills manually, including Temporal Chains inside Blasphemy. You can also open a local `.build` on the Character page to track its own gems, equipment and passive IDs. Unrecognized IDs remain visible. The built-in guide remains separate.
- **Character snapshots**. In Path of Building Community for PoE 2, start a new build, select Import/Export Build and authorize PoB on the official site. Import both Passive Tree and Jewels and Items and Skills. Save the XML or copy a PoB 2 export code. On the Character page, open the XML or paste the code. Supported GGG Character JSON also works. Repeat to refresh. A PoB file can contain planned gear.
- **Automatic zone tracking**. In Campaign, click **Manual** to turn on **Auto**. Windows looks for the running PoE 2 client in a standard local installation and follows area changes in `logs\Client.txt` about once a second. This setting is saved per profile. Preview another stop until the next area change or click **Go to zone** to return immediately. Ordinary town visits and unknown areas keep your place. After Kopec, returning to Ziggurat Encampment previews the Time Portal objective for Utzaal without changing your saved checklist. Some side areas show their own rewards. A visit never checks off a quest.
- **File selection**. For other installations or to see recent level events, select `Client.txt` under Character. In compatible browsers, use **Manual** and choose the file to follow it for the session. File handles are checked every five seconds. Browsers without file handles read one snapshot. Level events can include other party members. No chat is displayed.
- **Account access**. Direct GGG login is disabled in the distributed build. The [optional Windows OAuth bridge](desktop/OAUTH.md) requires an approved public client. Its tests simulate the GGG server. Never share a password, cookie or token with this project.

Progress, profile details, saved drafts and a manually opened plan stay in local storage. Creating a draft from a character keeps recognized gem links and passives in that draft. It does not copy the account, character name, gear or log. A character import can update the saved level and league. Other character details and log events stay in memory. There is no analytics service or game input automation. The web app caches its files after a successful first visit. The Windows package includes them. Links to sources and trade open external sites.

## Develop

Use Node.js 22.16+ and npm. From the repository root run the following.

```powershell
npm ci
npm run dev
```

Open [localhost](http://127.0.0.1:4173). Restart after source changes. For the Windows build, use a .NET SDK with the .NET Framework 4.8 targeting pack.

```powershell
npm test
npm run test:ui
dotnet run --project desktop/smoke/PoeMatic.Smoke.csproj -c Release
dotnet publish desktop/PoeMatic.csproj -c Release -o out/PoeMatic
```

UI tests build the app and use installed Chrome. Set `PM_BROWSER=msedge` to use Edge. `npm run build` alone produces a static `dist/` and eight Turkish plans under `out/Plans`. The in-app export uses the selected language.

## Project notes

On Windows, an explicit `npm run build` also runs a local MSBuild project if you have created `desktop/Publish.local.proj.user`. This optional file stays out of Git. The development server and UI tests skip local publishing.

Read the [public product comparison](docs/web-tools.md) and the [open-source tool comparison](docs/open-tools.md) for feature gaps and upstream credits. The [Windows account design](desktop/OAUTH.md) covers the proposed read-only integration. Direct sign-in is off. PoeMatic has no approved GGG client.

## Contribute

See [sources and verification](docs/data.md) for the versioned tree, gem and trade checks. Each guide step needs a stable ID, short Turkish and English instructions and a source. Keep earlier IDs stable when publishing corrections. Test both a new profile and existing progress. Use synthetic fixtures in issues and pull requests. Remove account names, logs and credentials from screenshots.

Original code is [MIT licensed](LICENSE). Game data and third-party projects retain their own rights. Bundled font and icon licenses ship with the assets. [Art notes](docs/art.md).

This product isn't affiliated with or endorsed by Grinding Gear Games in any way.
