# Sources and verification

This is a community guide for Path of Exile 2 version 1.0, reviewed on 15 December 2026. PoeMatic keeps its route and text in the application. Checking a box, opening a local plan or following a stage works without an external build service.

## What the guide recommends

[DEADRABB1T’s Plants Oracle](https://mobalytics.gg/poe-2/builds/deadrabbit-spellcaster-druid) is the starting point for the playstyle. Its 0.5.5 title and old gem recommendations were still visible during review. [Raxxanterax’s leveling guide](https://mobalytics.gg/poe-2/builds/plant-oracle-druid-leveling-build-guide) and [endgame guide](https://mobalytics.gg/poe-2/builds/plant-druid-oracle-endgame-guide) informed the 1.0 alternatives. PoeMatic has its own allocation order, skill choices, instructions and equipment thresholds. The authors of those guides have no obligation to maintain this project.

Check [GGG’s 1.0.0 announcement](https://pathofexile2.com/community/post/683) and [the searchable patch notes on PoE2DB](https://poe2db.tw/us/Version_1.0.0) when reviewing a change. The tracker follows six acts. The 1.0 update removed the Interludes and retired Branching Fissures. Its old identifiers remain in the lookup table so imported guides can be flagged.

- The campaign setup places [Thunderstorm](https://poe2db.tw/us/Thunderstorm) over [Entangle](https://poe2db.tw/us/Entangle). [Thrashing Vines](https://poe2db.tw/us/Thrashing_Vines) benefits from cast speed when aiming. The skill panel links each gem to its reference.
- [The Unseen Path](https://poe2db.tw/us/The_Unseen_Path) opens the Oracle branches used in this route. The default path skips [Wildsurge Incantation](https://poe2db.tw/us/Wildsurge_Incantation) to preserve duration. The warning for a missing `intelligence76` bridge checks one approach to that keystone. Other valid approaches may exist.
- Stages are cumulative goals. A character reaching a given act can have fewer points, sockets or attributes. Check your gear, skill costs and remaining Spirit in the client before reallocating. Neither the checks below nor the guide predict boss damage or guarantee a map tier.

## Campaign and local events

[Story steps](../web/story.js) and [rewards](../web/quests.js) have independent progress IDs. Each entry links its source. The main references are [PoE2DB quests and permanent bonuses](https://poe2db.tw/us/Quest), the [Act 5 walkthrough](https://pathofexile.gg/path-of-exile-2-act-5-walkthrough/) and the [ascendancy trial guide](https://pathofexile2guide.com/ascendancy-points/). A suggested reward represents one choice when alternatives exist. The three campaign Spirit rewards add up to 100. Optional post-campaign rewards are tracked separately.

The [English client log reader](../web/log.js) checks at most the last 8 MiB. It recognizes zone generation messages and character level announcements. Area names were checked against [Act 1](https://poe2db.tw/us/Act_1), [Act 2](https://poe2db.tw/us/Act_2), [Act 3](https://poe2db.tw/us/Act_3), [Act 4](https://poe2db.tw/us/Act_4), [Act 5](https://poe2db.tw/us/Act_5) and [Act 6](https://poe2db.tw/us/Act_6). The area codes were cross-checked against the 1.0 observations in [S-Borkowski’s ExilePact2 data](https://github.com/S-Borkowski/ExilePact2/blob/main/apps/quest-tracker/data/quests.json).

Unknown areas can have a code without a display name. Monster level is ignored. A level message can belong to a party member. Check which character you select. A zone load does not show that a quest is complete. Chat, seeds, timestamps and account details are excluded from the reader’s output. Never include a real client log in an issue or test fixture.

## Import and export boundaries

| Input | Meaning | Limits |
| --- | --- | --- |
| [GGG Character JSON](https://www.pathofexile.com/developer/docs/reference#type-Character) | Reported equipment, skill names and passive hashes | The importer accepts a character or a response envelope. It omits the inventory, IDs of accounts and characters, and private item notes. Missing sections are empty. |
| Path of Building Community for PoE 2 | Selected passive spec, enabled gems and equipped slots of the selected item set | Paste a share code or XML with a `PathOfBuilding2` root. The limits are 1 MiB for a code and 4 MiB for expanded XML. PoB usually omits the character name. Item modifier ranges remain text. A planned PoB loadout may differ from a live character. |
| Native `.build` | Guide targets, skill links and equipment notes | The planner cannot establish what a character has equipped or allocated. The inspector only recognizes a small set of stale recommendations. |

The [native export](../web/plan.js) follows the [PoB BuildPlanner export convention](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/3d6df1a6600976d50131baa5698e606f31e51db5/src/Modules/BuildExportPoE2.lua). PoeMatic writes support gems in `support_skills`. It leaves out meta sockets and skills granted by equipment. **Manually put Temporal Chains inside Blasphemy** if you have enough free Spirit. For the optional Cast on Critical setup, move Thunderstorm into the trigger yourself. A Chiming Staff grants Sigil of Power. The exported setup assumes manual rain. A successful JSON round trip checks our own reader and writer. In-game planner compatibility still needs a client check after updates.

The [trade links](../web/plan.js) open filtered searches on [GGG’s trade site](https://www.pathofexile.com/trade2/search/poe2/Standard). Prices, listings, league names and accepted query parameters can change independently of the game patch.

## Verify the data locally

The reference revision of [Path of Building Community for PoE 2](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/tree/3d6df1a6600976d50131baa5698e606f31e51db5) is `3d6df1a6600976d50131baa5698e606f31e51db5`. The checker reads generated tables as text. It never runs Lua. The upstream files stay outside the distributed app.

| Upstream table | SHA-256 of the unmodified file |
| --- | --- |
| [tree.lua](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/3d6df1a6600976d50131baa5698e606f31e51db5/src/TreeData/1_0/tree.lua) | `95be1a7d40147d3c8fab7ebed05458d4340882ba8b81c246952d1b03e603b135` |
| [Gems.lua](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/3d6df1a6600976d50131baa5698e606f31e51db5/src/Data/Gems.lua) | `d9c7d090de75bb19af9b77a2aaf2ad89e5de6c36653a6e8fac894710013b702b` |
| [TradeSiteStats.lua](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/3d6df1a6600976d50131baa5698e606f31e51db5/src/Data/TradeSiteStats.lua) | `e332b70a2c707c60bc67f34993861dae4f9978638801c7043ad623da89af4f00` |

From the repository root, use PowerShell with Node.js 22 and the project dependencies installed.

```powershell
$revision = '3d6df1a6600976d50131baa5698e606f31e51db5'
$base = "https://raw.githubusercontent.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/$revision/src"
New-Item -ItemType Directory -Force .tmp | Out-Null
Invoke-WebRequest -UseBasicParsing "$base/TreeData/1_0/tree.lua" -OutFile .tmp/tree.lua
Invoke-WebRequest -UseBasicParsing "$base/Data/Gems.lua" -OutFile .tmp/gems.lua
Invoke-WebRequest -UseBasicParsing "$base/Data/TradeSiteStats.lua" -OutFile .tmp/trade.lua
Get-FileHash .tmp/tree.lua, .tmp/gems.lua, .tmp/trade.lua -Algorithm SHA256
node tools/verify-tree.mjs .tmp/tree.lua .tmp/gems.lua .tmp/trade.lua
npm test
```

The [verifier](../tools/verify-tree.mjs) checks the passive hash and string ID pairs, checkpoint names, Oracle prerequisites and whether every point connects to a previously reachable node in allocation order. It checks gem names against `gameId`, unlock tiers, support types and family collisions in native exports. Supplying the third file enables trade stat ID checks. This does not simulate every support interaction or validate the live trade service.

When updating the guide, keep saved IDs stable, recheck the relevant patch notes, and repeat these checks against the new revision. Record the new revision and file hashes here.

## Credits

Path of Exile 2, game names, identifiers and underlying game data belong to Grinding Gear Games. This product isn't affiliated with or endorsed by Grinding Gear Games in any way.

Thanks to the [Path of Building Community contributors](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/3d6df1a6600976d50131baa5698e606f31e51db5/LICENSE.md), PoE2DB, ExilePact2 and the guide authors linked above. PoeMatic’s MIT license covers its original code. Third-party materials retain their respective rights. See [art credits](art.md) for the original illustrations.
