import { test } from 'node:test'
import assert from 'node:assert/strict'
import { route, oracle, gemIDs } from '../web/ids.js'
import { skills } from '../web/skills.js'
import { story } from '../web/story.js'
import { quests } from '../web/quests.js'
import {
  ascend,
  limits,
  stages,
  stageNames,
  skillSet,
  nativePlan,
  inspectPlan,
  passiveDirections,
  targets,
  tradeURL,
  leagues,
} from '../web/plan.js'

function unique(values) {
  assert.equal(new Set(values).size, values.length, 'Duplicate in ' + values.join(', '))
}

function bilingual(record) {
  for (const lang of ['tr', 'en']) assert.ok(record[lang]?.trim(), 'Missing text for ' + lang)
}

test('each stage extends the previous passive targets and unlocks Oracle before gated nodes', () => {
  assert.deepEqual(stages, ['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'maps', 'end'])
  assert.equal(stageNames.length, stages.length)
  assert.equal(limits.length, stages.length)
  assert.equal(limits.at(-1), route.length)
  assert.deepEqual(ascend, [0, 2, 4, 4, 4, 4, 6, 8])
  assert.equal(ascend.at(-1), oracle.length)
  assert.deepEqual(
    oracle.filter((_, i) => i % 2).map((row) => row[2]),
    ['The Unseen Path', 'The Lesser Harm', 'Forced Outcome', 'Fateful Vision'],
  )
  unique([...route, ...oracle].map((row) => row[0]))
  unique([...route, ...oracle].map((row) => row[1]))
  for (const i of stages.keys()) {
    assert.ok(limits[i] > (limits[i - 1] ?? 0))
    const passives = nativePlan(i).passives.map((p) => p.id)
    assert.deepEqual(
      passives,
      [...oracle.slice(0, ascend[i]), ...route.slice(0, limits[i])].map((row) => row[1]),
    )
    if (passives.some((id) => id.startsWith('oracle_')))
      assert.ok(passives.includes('AscendancyDruid1Notable2'))
    if (i >= 2) assert.ok(passives.includes('intelligence76'))
  }
  assert.throws(() => nativePlan(-1))
  assert.throws(() => nativePlan(stages.length))
})

test('story checkpoints and optional rewards have distinct persistent IDs and sources', () => {
  assert.deepEqual(Object.keys(story), stages)
  assert.deepEqual(Object.keys(quests), stages)
  const ids = []
  for (const [index, stage] of stages.entries()) {
    assert.ok(quests[stage].length)
    assert.equal(story[stage].length > 0, index < 6)
    for (const row of [...story[stage], ...quests[stage]]) {
      ids.push(row.id)
      assert.ok(row.name && row.id && row.zone)
      assert.equal(new URL(row.src).protocol, 'https:')
      if (row.steps) {
        assert.ok(row.steps.length > 0)
        row.steps.forEach(bilingual)
      } else {
        assert.ok(row.id.startsWith(stage + '-') && row.reward)
        bilingual(row)
      }
    }
  }
  unique(ids)
  const campaign = stages.slice(0, 6).flatMap((stage) => quests[stage])
  const spirit = campaign.filter((q) => q.reward.includes('Spirit')).map((q) => [q.id, q.reward])
  assert.deepEqual(spirit, [
    ['a1-freythorn', '+30 Spirit'],
    ['a3-bog', '+30 Spirit'],
    ['a5-crypt', '+40 Spirit'],
  ])
  assert.deepEqual(
    story.a3.slice(-5).map((s) => s.id),
    ['run-kopec', 'run-utzaal', 'run-aggorat', 'run-black-chambers', 'run-kingsmarch'],
  )
  assert.equal(story.a6.at(-1).id, 'run-beast')
})

test('gem progression changes at Act 3 and maps without modifying the source lists', () => {
  unique(skills.map((s) => s.id))
  unique(skills.map((s) => s.name))
  const original = structuredClone(skills)
  for (const skill of skills) {
    bilingual(skill)
    assert.ok(Number.isInteger(skill.unlock) && skill.unlock >= 0)
    assert.equal(skill.links.length, 2)
    assert.equal(new URL(skill.src).protocol, 'https:')
    if (skill.unlock > 0) assert.ok(gemIDs[skill.name])
  }
  for (const index of stages.keys()) {
    const list = skillSet(index)
    unique(list.map((s) => s.id))
    assert.equal(list[0].name, 'Entangle')
    assert.equal(
      list.some((s) => s.id === 'vines'),
      index >= 2,
    )
    assert.equal(
      list.some((s) => s.id === 'coc'),
      index >= 4,
    )
    if (index >= 2) {
      assert.deepEqual(
        list.slice(0, 4).map((s) => s.name),
        ['Entangle', 'Thunderstorm', 'Thrashing Vines', 'Bonestorm'],
      )
      assert.equal(list.find((s) => s.id === 'blasphemy').links[0], 'Temporal Chains')
    }
    assert.ok(list[0].links.includes(index >= 6 ? 'Rapid Casting II' : 'Rapid Casting I'))
    assert.equal(list[0].links.includes('Accelerated Growth'), index > 0)
    for (const skill of list) {
      unique(skill.links)
      for (const name of skill.links) {
        assert.ok(gemIDs[name], 'Unknown link ' + name)
        assert.doesNotMatch(name, /Branching Fissures/)
      }
    }
  }
  assert.deepEqual(skills, original)
})

test('native plans round-trip in both languages with valid IDs and no nested active gems', () => {
  for (const i of stages.keys()) {
    for (const lang of ['tr', 'en']) {
      const plan = nativePlan(i, lang)
      const result = inspectPlan(JSON.parse(JSON.stringify(plan)))
      assert.equal(plan.ascendancy, 'Druid1')
      assert.equal(result.name, plan.name)
      assert.equal(result.passives.length, limits[i] + ascend[i])
      assert.equal(result.duplicates, 0)
      assert.equal(result.obsolete, false)
      assert.equal(result.missingBridge, false)
      const slots = result.gear.map((row) => row.name)
      unique(slots)
      assert.ok(slots.includes('Ring1') && slots.includes('Ring2'))
      assert.equal(result.gems[0].name, 'Entangle')
      assert.equal(result.gems[0].hint, skills.find((s) => s.id === 'entangle')[lang])
      for (const [j, { name, links }] of result.gems.entries()) {
        assert.ok(!['Blasphemy', 'Cast on Critical', 'Sigil of Power'].includes(name))
        assert.equal(plan.skills[j].id, gemIDs[name])
        assert.deepEqual(links, skillSet(i).find((s) => s.name === name).links)
        for (const { id } of plan.skills[j].support_skills) assert.match(id, /\/SupportGem/)
      }
      if (i >= 2) {
        const curse = result.gems.find((g) => g.name === 'Temporal Chains')
        assert.match(curse.hint, /Blasphemy/)
        assert.equal(
          result.gems.some((g) => g.name === 'Ravenous Swarm'),
          false,
        )
      }
    }
  }
})

test('inspecting older targets identifies duplicates, retired supports and the Wildsurge bridge heuristic', () => {
  const input = {
    name: 'Old target',
    passives: ['passive_keystone_wildsurge_incantation', { id: 'misc' }, 'misc'],
    skills: [{ id: gemIDs.Entangle, support_skills: [gemIDs['Branching Fissures II']] }],
    inventory_slots: [{ inventory_id: 'Ring1', unique_name: 'Example' }],
  }
  const result = inspectPlan(input)
  assert.deepEqual(result.passives, ['Wildsurge Incantation', 'misc'])
  assert.equal(result.duplicates, 1)
  assert.equal(result.obsolete, true)
  assert.equal(result.missingBridge, true)
  assert.equal(result.gear[0].hint, 'Example')
  input.passives.push('intelligence76')
  assert.equal(inspectPlan(input).missingBridge, false)
})

test('the next passive and the checkpoint use distinct localized labels without changing imports', () => {
  const plan = inspectPlan({
    name: 'Sample',
    ascendancy: 'Druid1',
    passives: ['physical64', 'physical66', 'physical63', 'physical68__'].map((id, i) => ({
      id,
      additional_text: 55 + i + '. puan · Dangerous Blossom',
    })),
  })
  const before = JSON.stringify(plan)
  const rows = (lang) =>
    passiveDirections(
      plan.passives,
      plan.nodes.map((row) => row.hint),
      lang,
    )
  assert.deepEqual(
    rows('en').map((r) => [r.label, r.name, r.target]),
    [
      ['Point 55', 'Plant Skill Damage', 'Point 58 · Dangerous Blossom'],
      ['Point 56', 'Plant Skill Damage', 'Point 58 · Dangerous Blossom'],
      ['Point 57', 'Plant Skill Damage', 'Point 58 · Dangerous Blossom'],
      ['Point 58', 'Dangerous Blossom', ''],
    ],
  )
  assert.equal(rows('tr')[0].text, '55. puan → 58. puan · Dangerous Blossom')
  assert.deepEqual(
    rows('en').map((step) => step.destination),
    [3, 3, 3, 3],
  )
  assert.equal(JSON.stringify(plan), before)
  const trials = passiveDirections(
    ['Critical Hit Chance', 'Forced Outcome'],
    ['3. deneme · Forced Outcome', '3. deneme · Forced Outcome'],
    'en',
  )
  assert.equal(trials[0].text, 'Trial 3 → Forced Outcome')
  assert.equal(trials[1].text, 'Trial 3')
  assert.equal(
    passiveDirections(['Forced Outcome'], ['Trial 3 · Forced Outcome'], 'tr')[0].label,
    '3. deneme',
  )
})

test('free text, empty hints and discontinuous route numbers are not rewritten as confirmed paths', () => {
  const hints = [undefined, '', 'Do not spend 55. puan · Blossom', '55. puan · Blossom', '58. puan · Blossom']
  const directions = passiveDirections(['a', 'b', 'c', 'd', 'Blossom'], hints, 'en')
  assert.deepEqual(
    directions.slice(0, 4),
    hints.slice(0, 4).map((text) => ({ text })),
  )
  assert.equal(directions[4].text, 'Point 58')
})

test('malformed or oversized .build collections are rejected', () => {
  for (const bad of [
    {},
    { name: ' ' },
    { name: 'empty' },
    { name: 'x', passives: [{}] },
    { name: 'x', skills: {} },
    { name: 'x', inventory_slots: Array(71) },
    { name: 'x', passives: Array(501).fill('x') },
    { name: 'x', skills: [{ id: 'x', support_skills: Array(13).fill('x') }] },
    { name: 'x', skills: [{ id: 'x', additional_text: 'x'.repeat(2001) }] },
  ])
    assert.throws(() => inspectPlan(bad))
})

test('trade search keeps a single category, the selected league and positive filters', () => {
  for (const target of targets) {
    for (const league of leagues) {
      for (const maps of [false, true]) {
        const url = new URL(tradeURL(target, league, maps))
        assert.equal(url.origin, 'https://www.pathofexile.com')
        assert.equal(decodeURIComponent(url.pathname), '/trade2/search/poe2/' + league)
        const { query } = JSON.parse(url.searchParams.get('q'))
        assert.equal(query.filters.type_filters.filters.category.option, target[2])
        assert.ok(query.stats[0].filters.every((f) => f.id && f.value.min > 0))
      }
    }
  }
})
