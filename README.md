# PoeMatic

[Open PoeMatic](https://hikan-teki.github.io/PoeMatic/) · [Craft a build](https://hikan-teki.github.io/PoeMatic/#craft) · [Windows download](https://github.com/Hikan-Teki/PoeMatic/releases/latest) · [Product tour](https://hikan-teki.github.io/PoeMatic/showcase/) · [Six-page PDF](docs/showcase/PoeMatic.pdf) · [Türkçe](docs/Olustur.tr.md)

PoeMatic is a free, ad-free companion for Path of Exile 2. Check off individual campaign steps, track your permanent rewards and keep your next skill upgrade visible. No account, Overwolf or subscription is required. The first built-in guide is a **Plants Oracle** route for 1.0. The interface and instructions are available in Turkish and English. In-game terms stay in English for search.

[![Campaign guide with one completed step at the Temple of Kopec](docs/showcase/guide.webp)](https://hikan-teki.github.io/PoeMatic/showcase/)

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
4. In Windows **Mini mode** pins the app above other windows. Use a borderless or windowed game. **Ctrl + Shift + Space** hides and restores the app. Browser mini mode is a narrow layout only.
5. Open settings to create a profile or back up progress. Web and Windows use separate local storage. Restore creates a new profile. An external build and its own checks are excluded from progress backups.

## Bring your own data

Windows can open a local snapshot and an optional plan together. Save your PoB 2 XML under `Documents\Path of Building (PoE2)\Builds` and the plan under `Documents\My Games\Path of Exile 2\BuildPlanner`. Launch with file names only, for example `PoeMatic.exe --companion "Forest.xml" "Route.build"`. The window reads the two files on startup. To refresh, reimport your character in PoB and save there. Windows reloads the named files when a stable save is detected. The files stay in memory. Switching profiles, clearing the snapshot or manually replacing an import stops file monitoring for this session. Progress on the linked plan is stored separately by file content. Passive hints from the plan appear above the guide when present. The general campaign route remains available.

- **Game plans**. Download a native `.build` on the Skills or Passives page or get all eight stages from Releases. Put plans under `Documents\My Games\Path of Exile 2\BuildPlanner` and choose a plan in the game. [GGG documents the file format](https://www.pathofexile.com/developer/docs/game). Attach meta skills manually, including Temporal Chains inside Blasphemy. You can also open a local `.build` on the Character page to track its own gems, equipment and passive IDs. Unrecognized IDs remain visible. The built-in guide remains separate.
- **Character snapshots**. In Path of Building Community for PoE 2, start a new build, select Import/Export Build and authorize PoB on the official site. Import both Passive Tree and Jewels and Items and Skills. Save the XML or copy a PoB 2 export code. On the Character page, open the XML or paste the code. Supported GGG Character JSON also works. Repeat to refresh. A PoB file can contain planned gear.
- **Local events**. Select the English `logs\Client.txt` file from your game folder. Where supported, a file handle refreshes the last observed area and level events while the session stays open. Other environments read a snapshot. No chat is displayed. You choose which level or area to apply. An area visit never completes a quest.
- **Account access**. Direct GGG login is disabled in the distributed build. GGG reported [registration unavailable](https://www.pathofexile.com/developer/docs#gettingstarted) on 15 December 2026. The [optional Windows OAuth bridge](desktop/OAUTH.md) requires an approved public client. Its tests simulate the GGG server. Never share a password, cookie or token with this project.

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

Read the [public product comparison](docs/web-tools.md) and the [open-source tool comparison](docs/open-tools.md) for feature gaps and upstream credits. The [Windows account design](desktop/OAUTH.md) covers the proposed read-only integration. Direct sign-in is off. PoeMatic has no approved GGG client.

## Contribute

See [sources and verification](docs/data.md) for the versioned tree, gem and trade checks. Each guide step needs a stable ID, short Turkish and English instructions and a source. Keep earlier IDs stable when publishing corrections. Test both a new profile and existing progress. Use synthetic fixtures in issues and pull requests. Remove account names, logs and credentials from screenshots.

Original code is [MIT licensed](LICENSE). Game data and third-party projects retain their own rights. Bundled font and icon licenses ship with the assets. [Art notes](docs/art.md).

This product isn't affiliated with or endorsed by Grinding Gear Games in any way.
