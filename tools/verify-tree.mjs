// Offline check against PoB Community's generated 1.0 tables. Never execute Lua.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { alternate, gemIDs, oracle, route } from '../web/ids.js'
import { ascend, limits, nativePlan, skillSet, stages, targets, tradeURL } from '../web/plan.js'
import { skills } from '../web/skills.js'

const [treeFile = '.tmp/tree.lua', gemFile = '.tmp/gems.lua', tradeFile] = process.argv.slice(2)
const read = (path) => readFileSync(path, 'utf8').replace(/\r\n/g, '\n')
const tree = read(treeFile)
const rows = tree.split('\n\tnodes={\n')[1]?.split('\n\t},\n')[0]
assert.ok(rows, 'Expected the PoB 2 tree.lua nodes table')

const nodes = new Map()
const byID = new Map()
for (const [, key, body] of rows.matchAll(/^\t\t\[(\d+)\]=\{\n([\s\S]*?)^\t\t\}/gm)) {
  const hash = Number(key)
  const id = body.match(/^\t\t\tstringId="([^"]+)"/m)?.[1]
  const name = body.match(/^\t\t\tname="([^"]+)"/m)?.[1]
  const ascendancy = body.match(/^\t\t\tascendancyName="([^"]+)"/m)?.[1]
  const unlock = body.match(/^\t\t\tunlockConstraint=\{\n([\s\S]*?)^\t\t\t\}/m)?.[1]
  // Attribute choices also have numeric IDs. Only connections create edges.
  const links = body.match(/^\t\t\tconnections=\{\n([\s\S]*?)^\t\t\t\}/m)?.[1] ?? ''
  const edges = new Set([...links.matchAll(/\bid=(\d+)/g)].map((match) => Number(match[1])))
  nodes.set(hash, { id, name, body, hash, edges, ascendancy, unlock })
  if (id) byID.set(id, nodes.get(hash))
}
for (const { hash, edges } of nodes.values()) {
  for (const next of edges) nodes.get(next)?.edges.add(hash)
}
const start = [...nodes.values()].find((n) => /classesStart=\{[^}]*"Druid"/.test(n.body))
const oracleStart = byID.get('AscendancyDruid1Start')
assert.ok(start && oracleStart?.body.includes('isAscendancyStart=true'), 'Missing class start')
assert.ok(start.edges.has(oracleStart.hash), 'Oracle must connect to Druid')
assert.match(tree, /id="Oracle",\s*internalId="Druid1"/)
for (const [id, label] of Object.entries(alternate)) {
  assert.equal(byID.get(id)?.name, label, 'Stale alternate passive ' + id)
}

function checkRoute(rows, first, isOracle, granted = new Set()) {
  const reached = new Set([first.hash])
  for (const [hash, id, checkpoint] of rows) {
    const node = nodes.get(hash)
    assert.equal(node?.id, id, 'Missing or stale passive hash ' + hash)
    assert.equal(byID.get(id)?.hash, hash, 'Unexpected passive ID ' + id)
    if (checkpoint) assert.equal(node.name, checkpoint, 'Renamed checkpoint ' + id)
    assert.equal(node.ascendancy, isOracle ? 'Oracle' : undefined, 'Wrong tree for ' + id)
    assert.doesNotMatch(node.body, /\b(?:classesStart=|isMastery=true|isAscendancyStart=true)/)
    assert.ok(!reached.has(hash), 'Repeated node ' + id)
    assert.ok(
      [...node.edges].some((edge) => reached.has(edge)),
      'Disconnected allocation ' + id,
    )
    if (node.unlock) {
      assert.match(node.unlock, /ascendancy="Oracle"/)
      const required = [...node.unlock.matchAll(/\[\d+\]=(\d+)/g)]
      assert.ok(required.length && required.every((m) => granted.has(Number(m[1]))), 'Locked node ' + id)
    }
    reached.add(hash)
  }
  return reached
}

const gems = new Map()
for (const [, body] of read(gemFile).matchAll(/^\t\["[^"]+"\] = \{\n([\s\S]*?)^\t\},?/gm)) {
  // The table key sometimes differs from the in-game gameId.
  const id = body.match(/\bgameId = "([^"]+)"/)?.[1]
  const name = body.match(/\bname = "([^"]+)"/)?.[1]
  const family = body.match(/\bgemFamily = "([^"]+)"/)?.[1]
  const tier = Number(body.match(/\bTier = (\d+)/)?.[1])
  if (id) gems.set(id, { name, family, tier, isSupport: body.includes('gemType = "Support"') })
}
for (const [name, id] of Object.entries(gemIDs)) {
  assert.equal(gems.get(id)?.name, name, 'Missing or stale gem ID ' + id)
}
for (const skill of skills) {
  if (skill.unlock) assert.equal(gems.get(gemIDs[skill.name])?.tier, skill.unlock, skill.name)
}

function checkGem(id, isSupport) {
  const gem = gems.get(id)
  assert.ok(gem && gem.tier > 0, 'Missing or unavailable gem ' + id)
  assert.equal(gem.isSupport, isSupport, 'Wrong gem kind ' + id)
  return gem
}

for (const [index, stage] of stages.entries()) {
  const granted = checkRoute(oracle.slice(0, ascend[index]), oracleStart, true)
  checkRoute(route.slice(0, limits[index]), start, false, granted)
  const plan = nativePlan(index)
  assert.equal(plan.ascendancy, 'Druid1')
  for (const entry of plan.skills) {
    checkGem(entry.id, false)
    const families = new Set()
    for (const { id } of entry.support_skills) {
      const { family } = checkGem(id, true)
      assert.ok(family && !families.has(family), 'Support family collision on ' + entry.id)
      families.add(family)
    }
  }
  for (const skill of skillSet(index)) {
    for (const name of skill.links) {
      // The tracker displays the active curse inside a meta socket.
      checkGem(gemIDs[name], !(skill.id === 'blasphemy' && name === 'Temporal Chains'))
    }
  }
  console.log(
    stage,
    limits[index],
    'connected passives,',
    ascend[index],
    'Oracle points,',
    plan.skills.length,
    'exported skills',
  )
}

if (tradeFile) {
  const ids = new Set([...read(tradeFile).matchAll(/\["id"\] = "([^"]+)"/g)].map((m) => m[1]))
  for (const target of targets) {
    for (const maps of [false, true]) {
      const { query } = JSON.parse(new URL(tradeURL(target, 'Standard', maps)).searchParams.get('q'))
      for (const group of query.stats) {
        for (const { id } of group.filters) assert.ok(ids.has(id), 'Unknown trade stat ' + id)
      }
    }
  }
  console.log('Trade stat IDs verified')
}
console.log('Checked', Object.keys(gemIDs).length, 'gem IDs including legacy references')
