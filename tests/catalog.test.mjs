import { test } from 'node:test'
import assert from 'node:assert/strict'
import { classes, gems, supports, passives, passivesFor, pathFor, issuesFor } from '../web/catalog.js'
import { nativePlan, stages } from '../web/plan.js'

const byHash = new Map(passives.map((node) => [node.hash, node]))
const byId = new Map(passives.map((node) => [node.id, node]))
const starts = new Set(classes.flatMap((c) => [c.start, c.ascendancyStart]))

test('cuttable gem lookup uses gameId, keeps support families and identifies meta skills', () => {
  const all = [...gems, ...supports]
  assert.equal(gems.length, 290)
  assert.equal(supports.length, 484)
  assert.equal(new Set(all.map(({ id }) => id)).size, all.length)
  assert.equal(new Set(all.map(({ name }) => name)).size, all.length)
  assert.ok(all.every(({ id, tier }) => /^Metadata\/Items\/Gems?\//.test(id) && tier > 0))
  assert.ok(supports.every(({ family, meta }) => family && !meta))
  assert.equal(gems.find((g) => g.name === 'Entangle').id, 'Metadata/Items/Gem/SkillGemEntangle')
  assert.equal(gems.find((g) => g.name === 'Blasphemy').meta, true)
  assert.equal(gems.find((g) => g.name === 'Cast on Critical').meta, true)
  assert.equal(supports.find((g) => g.name === 'Rapid Casting I').family, 'Rapid Casting')
  assert.equal(supports.find((g) => g.name === 'Rapid Casting II').family, 'Rapid Casting')
  assert.ok(!supports.some((g) => g.name.startsWith('Branching Fissures')))
})

test('tree and ascendancy identifiers, coordinates, edges and starts are consistent', () => {
  assert.equal(classes.length, 27)
  assert.equal(new Set(classes.map(({ base }) => base)).size, 10)
  assert.equal(new Set(classes.map(({ id }) => id)).size, classes.length)
  assert.equal(passives.length, 4932)
  assert.equal(byHash.size, passives.length)
  assert.equal(byId.size, passives.length)
  for (const p of passives) {
    assert.ok(p.id && p.name && Number.isInteger(p.hash))
    assert.ok(!starts.has(p.hash))
    assert.ok(Number.isInteger(p.x) && Number.isInteger(p.y))
    assert.ok(p.requires.every((hash) => byHash.has(hash)))
    assert.ok(p.links.length)
    for (const hash of p.links) {
      assert.ok(starts.has(hash) || byHash.get(hash)?.links.includes(p.hash), p.id)
    }
  }
  for (const c of classes) {
    const view = passivesFor(c.id)
    assert.ok(view.some((p) => p.links.includes(c.start)))
    assert.ok(view.some((p) => p.links.includes(c.ascendancyStart)))
    assert.ok(view.every((p) => !p.ascendancy || p.ascendancy === c.id))
    assert.ok([c.x, c.y, c.ascendancyX, c.ascendancyY].every(Number.isInteger))
  }
})

test('class-specific display names share base IDs without affecting other classes', () => {
  const name = (id, hash) => passivesFor(id).find((p) => p.hash === hash)?.name
  assert.equal(name('Druid1', 6898), 'Guardian of the Wilds')
  assert.equal(name('Witch1', 6898), 'Relentless Vindicator')
  assert.equal(name('Witch3b', 2516), 'Steward of Kulemak')
  assert.equal(name('Witch3', 2516), 'Price of Power')
  assert.equal(name('Witch2', 2516), undefined)
  assert.equal(byHash.get(6898).name, 'Relentless Vindicator')
  assert.deepEqual(passivesFor('__proto__'), [])
})

test('passive effects are plain text and class overrides update stats without changing the base tree', () => {
  assert.equal(passives.filter((p) => !p.stats.length).length, 69)
  const effects = (id, hash) => passivesFor(id).find((p) => p.hash === hash).stats
  assert.match(effects('Druid1', 6898)[0], /random Element/)
  assert.match(effects('Witch1', 6898)[0], /Stun Threshold/)
  assert.equal(effects('Witch3b', 2516)[1], 'Grants Skill: Abyssal Apparition')
  assert.deepEqual(effects('Witch3', 2516), byHash.get(2516).stats)
  assert.deepEqual(effects('Druid1', 7128), ['Gain 10% of Damage as Extra Physical Damage'])
  for (const c of classes) {
    for (const node of passivesFor(c.id)) {
      for (const line of node.stats) {
        assert.ok(line && line === line.trim() && !/[\[\]{}<>\n\r]/.test(line), node.id)
      }
    }
  }
})

test('automatic paths add absent prerequisites, respect class boundaries and report broken imports', () => {
  const target = 'oracle_damage_and_minions4'
  const first = ['AscendancyDruid1Small1', 'AscendancyDruid1Notable2']
  const path = pathFor('Druid1', [], target)
  assert.deepEqual(path.slice(0, 2), first)
  assert.equal(path.at(-1), target)
  assert.deepEqual(pathFor('Druid1', Object.freeze([...first]), target), path.slice(2))
  assert.deepEqual(pathFor('Druid1', path, target), [])
  assert.deepEqual(issuesFor('Druid1', [...path].reverse()), [])
  assert.deepEqual(issuesFor('Druid1', [target, 'unrecognized']), [target, 'unrecognized'])
  assert.ok(issuesFor('Druid1', path.slice(2)).includes(target))
  assert.deepEqual(issuesFor('Druid2', first), first)
  assert.deepEqual(pathFor('Druid2', [], target), [])
  assert.deepEqual(pathFor('Druid1', [], 'unrecognized'), [])
  assert.deepEqual(pathFor('unknown', [], target), [])
  assert.deepEqual(issuesFor('unknown', [target]), [target])
  assert.deepEqual(pathFor('Druid1', [], 'placeholder2'), ['placeholder2'])
})

test('all built-in native plans resolve against the independent official passive graph and gem list', () => {
  for (const i of stages.keys()) {
    const plan = nativePlan(i)
    assert.deepEqual(
      issuesFor(
        plan.ascendancy,
        plan.passives.map(({ id }) => id),
      ),
      [],
    )
    for (const s of plan.skills) {
      assert.ok(gems.some((gem) => gem.id === s.id && !gem.meta))
      assert.ok(s.support_skills.every((support) => supports.some((g) => g.id === support.id)))
    }
  }
})

test('every searchable passive has a connected allocation path for at least one matching class', () => {
  const checked = new Set()
  for (const c of classes) {
    for (const p of passivesFor(c.id)) {
      if (checked.has(p.id)) continue
      const path = pathFor(c.id, [], p.id)
      assert.equal(path.at(-1), p.id)
      const reached = new Set([c.start, c.ascendancyStart])
      for (const id of path) {
        const node = byId.get(id)
        assert.ok(!reached.has(node.hash), id)
        assert.ok(
          node.links.some((hash) => reached.has(hash)),
          id,
        )
        assert.ok(
          node.requires.every((hash) => reached.has(hash)),
          id,
        )
        assert.ok(!node.ascendancy || node.ascendancy === c.branch)
        reached.add(node.hash)
      }
      checked.add(p.id)
    }
  }
  assert.equal(checked.size, passives.length)
})
