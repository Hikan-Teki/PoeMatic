# Craft a Build data

The bundled lookup supports offline name search, passive path suggestions and conversion between planner IDs and character hashes. Users can browse the catalogue without connecting a game account.

## Sources for PoE 2 version 1.0

| Source | Fields used |
| --- | --- |
| [GGG's official PoE 2 passive tree](https://github.com/grindinggear/poe2-skilltree-export/blob/73854d1d3484e99dac5a4f82f3b6e0ab9ee45c18/data.json), listed in [Data Exports](https://www.pathofexile.com/developer/docs/data) | Class and ascendancy IDs, start positions, node labels, passive stats, hashes, planner IDs, connections, unlock requirements, class overrides and rounded coordinates |
| [Path of Building Community's gem table](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/3d6df1a6600976d50131baa5698e606f31e51db5/src/Data/Gems.lua) | English names, native game IDs, positive tiers, gem types, meta flags and support families |
| [GGG's Build Planner format](https://www.pathofexile.com/developer/docs/game) and [PoB's exporter](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/3d6df1a6600976d50131baa5698e606f31e51db5/src/Modules/BuildExportPoE2.lua) | The file format uses the planner's string IDs. The separate numeric passive hashes allow a character snapshot to be matched to the graph. |

The 1.0 lookup contains 290 skill gems, 484 support gems, 4,932 passive IDs and 27 named ascendancies across ten base classes. Tier zero entries include granted skills, legacy gems and drop-only supports. They are omitted from the gem picker. The tier is a cutting tier. Support family matches can reveal duplicate upgrades. Two supports without a listed family use their own name. The lookup does not simulate gem interactions. The game planner currently lacks meta socket support.

## Reading the tree

`passivesFor(classId)` applies the selected class's names and stats to the base graph. Each node's `stats` array contains its fixed effects in English, with keyword markup removed and repeated text stored once. The official export gives no fixed effect for 60 jewel sockets and nine choice-only nodes. Those entries carry an empty array. A passive's effect can depend on conditions that the tree alone cannot confirm.

The graph has separate origins for the base class and its ascendancy. A build's existing selections can arrive in any order. Reachability expands from those two starts until no further nodes connect. A path suggestion adds required unlock nodes, then walks back from the target to the nearest reachable point over currently unlocked edges. For example, an Oracle needs The Unseen Path to access Comradery. The graph excludes mastery artwork, unreleased placeholders, anoint-only nodes and other isolated nodes. It displays class overrides while keeping base planner IDs. Abyssal Lich uses the Lich graph with its own label overrides.

The result is a connectivity check. Verify point budgets, attribute choices, mutually exclusive choices, special allocation effects and weapon sets in the game. For a passive gated by a choice on another passive, the checker requires the parent. It cannot confirm which option was picked. A planner can legitimately have an unrecognized node after a patch.

## Regeneration

Run from the repository root in PowerShell. Inputs stay under the ignored `.tmp` directory. The generator verifies both SHA-256 digests before reading the data and never executes the Lua file.

```powershell
New-Item -ItemType Directory -Force .tmp | Out-Null
$tree = '73854d1d3484e99dac5a4f82f3b6e0ab9ee45c18'
$pob = '3d6df1a6600976d50131baa5698e606f31e51db5'
Invoke-WebRequest -UseBasicParsing "https://raw.githubusercontent.com/grindinggear/poe2-skilltree-export/$tree/data.json" -OutFile .tmp/official-catalog-tree.json
Invoke-WebRequest -UseBasicParsing "https://raw.githubusercontent.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/$pob/src/Data/Gems.lua" -OutFile .tmp/gems.lua
node tools/create-catalog.mjs
node --test tests/catalog.test.mjs
git diff -- web/catalog-data.js
```

[Tests](../tests/catalog.test.mjs) check the eight built-in routes and every searchable passive from at least one matching class. When changing game versions, review the official exports, update the digests in the [generator](../tools/create-catalog.mjs), check counts and inspect the generated diff before release.

## Credits

The name Path of Exile 2 and underlying game data belong to Grinding Gear Games. PoeMatic's MIT license applies to its original code. The generated lookup omits art, flavour text and skill descriptions. The app bundles no Lua code or raw upstream tables. Thanks to the [Path of Building Community contributors](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/blob/3d6df1a6600976d50131baa5698e606f31e51db5/LICENSE.md). Refer to [GGG's developer guidelines](https://www.pathofexile.com/developer/docs) and [Terms of Use](https://www.pathofexile.com/legal/terms-of-use-and-privacy-policy) before reusing game data.

This product isn't affiliated with or endorsed by Grinding Gear Games in any way.
