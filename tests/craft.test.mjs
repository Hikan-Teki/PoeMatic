import { test } from 'node:test'
import assert from 'node:assert/strict'
import { deflateSync, inflateSync } from 'node:zlib'
import {
  blank,
  checks,
  classById,
  emptyChapter,
  fromLink,
  fromNative,
  fromSnapshot,
  shareURL,
  template,
  toNative,
  validateDraft,
} from '../web/craft-model.js'
import { gems, passives, supports } from '../web/catalog.js'
import { gemIDs, route } from '../web/ids.js'
import { home, inspectPlan, nativePlan, stages } from '../web/plan.js'
import { parseCharacter } from '../web/snapshot.js'

const pack = (data) => deflateSync(data).toString('base64url')
const unpack = (url) => JSON.parse(inflateSync(Buffer.from(new URL(url).hash.slice(7), 'base64url')))
const gem = (name) => ({ id: gemIDs[name] })

test('both localized templates round-trip through sharing and every native game stage', async () => {
  assert.notEqual(template('tr').intro, template('en').intro)
  for (const lang of ['tr', 'en']) {
    const d = template(lang)
    const link = await shareURL(d)
    assert.equal(link.split('#')[0], home)
    assert.match(new URL(link).hash, /^#build=[\w-]+$/)
    assert.ok(link.length < JSON.stringify(d).length)
    assert.deepEqual(await fromLink(link), d)
    assert.deepEqual(await fromLink(link.split('=')[1]), d)
    assert.equal(d.chapters.length, stages.length)
    for (const c of d.chapters) {
      const report = checks(d, c)
      assert.deepEqual(report.disconnected, [])
      assert.equal(report.unknown, false)
      const exported = toNative(d, c.stage)
      const expected = nativePlan(c.stage, lang)
      for (const key of ['passives', 'skills', 'inventory_slots']) {
        assert.deepEqual(exported[key], expected[key])
      }
      assert.equal(inspectPlan(exported).gems[0].name, 'Entangle')
      const imported = fromNative(JSON.parse(JSON.stringify(exported)), c.stage)
      assert.equal(imported.ascendancy, d.ascendancy)
      assert.deepEqual(toNative(imported, c.stage), exported)
      assert.deepEqual(imported.chapters[0].skills, c.skills)
      assert.deepEqual(imported.chapters[0].passives, c.passives)
      assert.deepEqual(imported.chapters[0].inventory_slots, c.inventory_slots)
    }
  }
})

test('a portable link freezes the guide, keeps Unicode and orders stages without changing the draft', async () => {
  const d = blank(6)
  d.title = 'Kök & Yağmur 🌿'
  d.author = 'Çınar'
  d.intro = 'First line\nİkinci satır'
  d.chapters.push({ ...emptyChapter(2), steps: ['Ketzuli’yi yen', 'Alva ile konuş'] })
  const url = await shareURL(d)
  assert.deepEqual(
    d.chapters.map((c) => c.stage),
    [6, 2],
  )
  const copy = validateDraft(d)
  d.title = 'Changed after sharing'
  d.chapters[1].steps.pop()
  assert.deepEqual(unpack(url), copy)
  assert.deepEqual(await fromLink(url), copy)
  assert.deepEqual(
    copy.chapters.map((c) => c.stage),
    [2, 6],
  )
})

test('project fields stay in a shared draft while native exports use one chapter and readable meta notes', async () => {
  const d = blank(2)
  Object.assign(d, { title: 'Seeds', author: 'Pine', ascendancy: 'Druid1', intro: 'How to play' })
  const c = d.chapters[0]
  c.clear = 'Gather enemies'
  c.boss = 'Renew the area'
  c.steps = ['Take the reward']
  c.inventory_slots = [
    {
      inventory_id: 'Ring2',
      unique_name: 'Test ring',
      additional_text: 'Life',
      slot_x: 0,
      slot_y: 0,
      filter: 'life|mana',
    },
  ]
  c.passives = [{ id: route[0][1], additional_text: 'Start here', weapon_set: 2 }]
  c.skills = [
    { ...gem('Entangle'), level_interval: [1, 45], support_skills: [{ ...gem('Heft'), level_interval: 5 }] },
    {
      ...gem('Blasphemy'),
      additional_text: 'Insert curse manually',
      support_skills: [gem('Magnified Area II')],
    },
  ]
  d.chapters.push({ ...emptyChapter(3), steps: ['Later step'] })
  assert.equal(checks(d, c).meta, true)
  const exported = toNative(d, 2)
  assert.equal(exported.author, d.author)
  assert.deepEqual(exported.passives, c.passives)
  assert.deepEqual(exported.skills, [c.skills[0]])
  assert.equal(exported.inventory_slots[0].unique_name, 'Test ring')
  assert.equal('filter' in exported.inventory_slots[0], false)
  for (const hint of [
    c.clear,
    c.boss,
    ...c.steps,
    'Blasphemy',
    'Insert curse manually',
    'Magnified Area II',
  ]) {
    assert.ok(exported.description.includes(hint), hint)
  }
  assert.doesNotMatch(JSON.stringify(exported), /Later step|life\|mana/)
  assert.deepEqual(await fromLink(await shareURL(d)), d)
  assert.throws(() => toNative(d, 1))
  assert.throws(() => toNative(d, 3))
  assert.throws(() => fromNative({ name: 'Missing content' }, 0))
})

test('long native plans, level intervals and IDs containing a plus survive repeated imports', () => {
  const data = {
    name: 'A'.repeat(160),
    description: 'Intro '.repeat(850),
    passives: [{ id: 'spell_suppression11+' }],
    skills: [],
    inventory_slots: [{ inventory_id: 'Boots1', additional_text: 'Speed', level_interval: [12, 55] }],
  }
  const d = fromNative(data, 2)
  assert.deepEqual(toNative(d, 2), data)
  d.intro = 'x'.repeat(32768)
  d.chapters[0].clear = 'Would exceed description limit'
  assert.throws(() => toNative(d, 2))
})

test('new builds from a synthetic snapshot retain per-skill links without private character data', async () => {
  const { start, ascendancyStart } = classById.get('Druid1')
  const snapshot = parseCharacter({
    name: 'PRIVATE_NAME',
    league: 'PRIVATE_LEAGUE',
    level: 54,
    class: 'Oracle',
    passives: { hashes: [start, ascendancyStart, route[0][0], 4294967295] },
    equipment: [{ inventoryId: 'Weapon', name: 'PRIVATE_STAFF', explicitMods: ['PRIVATE_ROLL'] }],
    skills: [
      {
        typeLine: 'Entangle',
        socketedItems: [{ typeLine: 'Heft Support' }, { typeLine: 'Unknown sigil' }],
      },
      { typeLine: 'Thrashing Vines', socketedItems: [{ typeLine: 'Rapid Casting I' }, { typeLine: 'Heft' }] },
    ],
  })
  const { draft, omitted } = fromSnapshot(snapshot, 2)
  const [chapter] = draft.chapters
  assert.equal(draft.ascendancy, 'Druid1')
  assert.equal(chapter.stage, 2)
  assert.deepEqual(chapter.passives, [{ id: route[0][1] }])
  assert.deepEqual(chapter.skills, [
    { ...gem('Entangle'), support_skills: [gem('Heft')] },
    { ...gem('Thrashing Vines'), support_skills: [gem('Rapid Casting I'), gem('Heft')] },
  ])
  assert.ok(omitted.includes('#4294967295'))
  assert.ok(omitted.includes('Unknown sigil'))
  draft.title = 'Public example'
  const shared = unpack(await shareURL(draft))
  assert.deepEqual(shared, draft)
  assert.doesNotMatch(JSON.stringify(shared), /PRIVATE_|4294967295|Unknown sigil/)
  assert.deepEqual(toNative(shared, 2).skills, chapter.skills)
})

test('share boundaries discard non-guide fields at every level, even on incoming compressed documents', async () => {
  const extra = JSON.parse(
    '{"__proto__":{"bad":"PRIVATE"},"profile":"PRIVATE","url":"https://PRIVATE.invalid/"}',
  )
  const d = {
    ...blank(),
    ...extra,
    account: 'PRIVATE',
    oauth: 'PRIVATE',
    log: 'PRIVATE',
    character: 'PRIVATE',
  }
  Object.assign(d.chapters[0], {
    ...extra,
    skills: [{ ...gem('Entangle'), ...extra, support_skills: [{ ...gem('Heft'), ...extra }] }],
    inventory_slots: [{ inventory_id: 'Ring1', ...extra }],
    passives: [{ id: route[0][1], ...extra }],
  })
  const clean = validateDraft(d)
  assert.doesNotMatch(JSON.stringify(clean), /PRIVATE|__proto__/)
  assert.deepEqual(unpack(await shareURL(d)), clean)
  assert.deepEqual(await fromLink(pack(JSON.stringify(d))), clean)
  assert.equal(Object.hasOwn(Object.prototype, 'bad'), false)
})

test('validation rejects invalid stages, hostile IDs, excessive collections and control characters', () => {
  for (const invalid of [
    { format: 'future-version' },
    { title: 'a\u202eb' },
    { intro: 'embedded\u0000' },
    { author: 'a'.repeat(81) },
    { chapters: [] },
    { chapters: [{ stage: 3 }, { stage: 3 }] },
    { chapters: [{ stage: 8 }] },
    { chapters: [{ stage: '2' }] },
    { chapters: [{ stage: 0, steps: ['x'.repeat(301)] }] },
    { chapters: [{ stage: 0, passives: Array(501).fill('placeholder2') }] },
    { chapters: [{ stage: 0, passives: [{ id: '../../wrong' }] }] },
    { chapters: [{ stage: 0, passives: [{ id: 'x', weapon_set: 3 }] }] },
    { chapters: [{ stage: 0, inventory_slots: [{ inventory_id: '<script>' }] }] },
    { chapters: [{ stage: 0, skills: [{ id: 'x', level_interval: [80, 15] }] }] },
    { chapters: [{ stage: 0, skills: [{ id: 'x', support_skills: Array(13).fill('x') }] }] },
  ]) {
    assert.throws(() => validateDraft({ ...blank(), ...invalid }))
  }
  const large = blank()
  large.chapters[0].passives = Array(200).fill({ id: 'x', additional_text: '界'.repeat(900) })
  assert.ok(JSON.stringify(large).length < 524288)
  assert.throws(() => validateDraft(large), 'limit is measured in UTF-8 bytes')
})

test('malformed, non-UTF8 and oversized links fail before import', async () => {
  const valid = JSON.stringify(blank())
  const tooLarge = pack(valid + ' '.repeat(524288))
  assert.ok(tooLarge.length < 3000)
  for (const value of [
    '',
    '#build=bad/code',
    'A'.repeat(750001),
    pack('{not JSON}'),
    pack('{}'),
    pack(Buffer.from([0xff, 0xfe, 0xfd])),
    tooLarge,
  ])
    await assert.rejects(fromLink(value))
})

test('author warnings flag unsupported links, duplicate families, disconnected points and missing content', () => {
  const d = blank()
  const c = d.chapters[0]
  assert.ok(checks(d, c).missing && checks(d, c).empty)
  c.passives = [{ id: route[2][1] }]
  assert.equal(checks(d, c).noClass, true)
  d.ascendancy = 'Druid1'
  assert.deepEqual(checks(d, c).disconnected, [route[2][1]])
  c.skills = [{ ...gem('Entangle'), support_skills: [gem('Rapid Casting I'), gem('Rapid Casting II')] }]
  assert.equal(checks(d, c).duplicate, true)
  assert.equal(checks(d, c).unknown, false)
  c.skills[0].support_skills = Array(6).fill({ id: 'NewSupport' })
  assert.ok(checks(d, c).unknown && checks(d, c).overflow)
})

test('the draft ID format accepts every entry in the bundled catalog', () => {
  const all = [...passives, ...gems, ...supports].map(({ id }) => id)
  for (let i = 0; i < all.length; i += 500) {
    const d = blank()
    d.chapters[0].passives = all.slice(i, i + 500).map((id) => ({ id }))
    assert.deepEqual(validateDraft(d), d)
  }
})
