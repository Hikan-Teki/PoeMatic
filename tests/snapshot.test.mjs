import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'
import { chromium } from 'playwright-core'
import { parseCharacter, parsePob } from '../web/snapshot.js'

const character = { name: 'Sapling', level: 46, class: 'Oracle', league: 'Standard' }

test('GGG character and response envelope yield the same public snapshot', () => {
  const input = {
    ...character,
    id: 'secret',
    account: { name: 'secret' },
    inventory: [{ typeLine: 'secret' }],
    rucksack: [{ name: 'secret' }],
    skills: [
      { typeLine: 'Entangle', socketedItems: [{ support: true, typeLine: 'Rapid Casting II' }] },
      { typeLine: 'Blasphemy', socketedItems: [{ typeLine: 'Temporal Chains' }] },
    ],
    equipment: [
      {
        inventoryId: 'Weapon',
        name: '<<set:MS>><<set:M>>Oak',
        baseType: 'Bone Wand',
        note: 'secret',
        runeMods: ['+10 Mana'],
        implicitMods: [{ description: '10% more Spell Damage', flags: { crafted: true } }],
        explicitMods: ['+1 to Level of all Spell Skills'],
        flavourText: ['secret'],
        sockets: [{ type: 'rune' }, { type: 'gem', item: 'supportgem' }],
        socketedItems: [
          { socket: 0, typeLine: 'Rune' },
          { socket: 1, typeLine: 'Heft' },
        ],
      },
      { inventoryId: 'MainInventory', typeLine: 'secret' },
    ],
    passives: {
      hashes: [55135, 5571, 0, -1, null, 'bad', 1.5],
      specialisations: { set1: [5571], set2: [31], set3: [42] },
      quest_stats: ['secret'],
    },
  }
  const expected = {
    name: 'Sapling',
    level: 46,
    className: 'Oracle',
    league: 'Standard',
    gear: [
      {
        slot: 'Weapon',
        name: 'Oak',
        base: 'Bone Wand',
        mods: ['+10 Mana', '10% more Spell Damage', '+1 to Level of all Spell Skills'],
      },
    ],
    gems: ['Entangle', 'Rapid Casting II', 'Blasphemy', 'Temporal Chains', 'Heft'],
    passives: [55135, 5571, 31, 42],
  }
  assert.deepEqual(parseCharacter(input), expected)
  assert.deepEqual(parseCharacter({ character: input }), expected)
})

test('absent arrays are empty and invalid character identities are rejected', () => {
  assert.deepEqual(parseCharacter({ ...character, equipment: {}, skills: 'none' }), {
    name: 'Sapling',
    level: 46,
    className: 'Oracle',
    league: 'Standard',
    gear: [],
    gems: [],
    passives: [],
  })
  for (const invalid of [
    null,
    {},
    { character: null },
    { ...character, level: 101 },
    { ...character, level: '1' },
    { ...character, name: [] },
    { ...character, class: '' },
    { ...character, level: 0 },
  ]) {
    assert.throws(() => parseCharacter(invalid), TypeError)
  }
})

test('hostile or excessive input cannot grow a character snapshot indefinitely', () => {
  const long = '<script>\u0000\u202e' + 'x'.repeat(2000)
  const result = parseCharacter({
    ...character,
    name: long,
    equipment: Array(999).fill({ baseType: 'Wand', explicitMods: Array(999).fill(long) }),
    skills: Array.from({ length: 999 }, (_, index) => ({ typeLine: 'gem' + index })),
    passives: { hashes: Array.from({ length: 999 }, (_, i) => i + 1) },
  })
  assert.ok(result.name.length <= 64)
  assert.doesNotMatch(result.name, /[<>\u0000\u202e]/)
  assert.equal(result.gear.length, 40)
  assert.equal(result.gear[0].mods.length, 32)
  assert.ok(result.gear[0].mods[0].length <= 256)
  assert.equal(result.gems.length, 192)
  assert.equal(result.passives.length, 512)
})

const exportCode = (xml) => deflateSync(Buffer.from(xml)).toString('base64url')

test('rejects invalid exports, DTDs and oversized zlib output before parsing XML', async () => {
  for (const invalid of [
    null,
    '',
    'https://pobb.in/abc',
    '!!!',
    'eJw',
    '<!DOCTYPE a><a/>',
    exportCode('<!DOCTYPE b><b/>'),
    '<x/>'.repeat(50001),
    'X'.repeat(1024 * 1024 + 1),
    exportCode('A'.repeat(4 * 1024 * 1024 + 1)),
  ]) {
    await assert.rejects(parsePob(invalid), (err) => !(err instanceof ReferenceError))
  }
})

// Use the browser's real DOMParser. No server, user profile or network needed.
const executablePath = [
  process.env.CHROME_PATH,
  chromium.executablePath(),
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].find((path) => path && existsSync(path))

test(
  'PoB 2 XML and share codes import the active spec, skill set and equipped items only',
  {
    skip: executablePath ? false : 'Set CHROME_PATH to run the DOMParser checks',
  },
  async (t) => {
    const browser = await chromium.launch({ executablePath, headless: true })
    t.after(() => browser.close())
    const page = await browser.newPage({ offline: true })
    const source = readFileSync(new URL('../web/snapshot.js', import.meta.url), 'utf8')
    await page.evaluate(async (text) => {
      const url = URL.createObjectURL(new Blob([text], { type: 'text/javascript' }))
      window.parsePob = (await import(url)).parsePob
      URL.revokeObjectURL(url)
    }, source)
    const parse = (value) => page.evaluate((input) => window.parsePob(input), value)
    const xml = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<PathOfBuilding2><Build level="78" className="Druid" ascendClassName="Oracle"/>',
      '<Import lastAccountHash="secret" lastCharacterHash="secret"/>',
      '<Tree activeSpec="2"><Spec nodes="1,2"/><Spec nodes="55135,5571,0,55135,not-a-node"/></Tree>',
      '<Skills activeSkillSet="7"><SkillSet id="2"><Skill><Gem nameSpec="old"/></Skill></SkillSet>',
      '<SkillSet id="7"><Skill enabled="true"><Gem nameSpec="Entangle"/><Gem nameSpec="Heft Support"/>',
      '<Gem nameSpec="disabled" enabled="false"/></Skill><Skill removed="true"><Gem nameSpec="removed"/></Skill>',
      '<Skill enabled="false"><Gem nameSpec="unused"/></Skill></SkillSet></Skills>',
      '<Items activeItemSet="4"><Item id="1">Rarity: NORMAL\nunused</Item>',
      '<Item id="3" variant="2">Rarity: RARE\nKök\nBone Wand\nUnique ID: secret\nImplicits: 1',
      '{variant:1}wrong\n{variant:2}{fractured}+2 Spell Skills\n{custom}secret\n{disabled}disabled',
      '20% more Spell Damage\nCorrupted<ModRange id="1" range="0.2"/></Item>',
      '<ItemSet id="3"><Slot name="Helmet" itemId="1"/></ItemSet>',
      '<ItemSet id="4"><Slot name="Weapon 1" itemId="3" note="secret"/><Slot name="Boots" itemId="0"/></ItemSet>',
      '</Items><Notes>secret</Notes></PathOfBuilding2>',
    ].join('\n')
    const expected = {
      name: 'PoB 2',
      level: 78,
      className: 'Oracle',
      league: '',
      passives: [55135, 5571],
      gems: ['Entangle', 'Heft'],
      gear: [
        {
          slot: 'Weapon 1',
          name: 'Kök',
          base: 'Bone Wand',
          mods: ['+2 Spell Skills', '20% more Spell Damage'],
        },
      ],
    }
    assert.deepEqual(await parse(xml), expected)
    assert.deepEqual(await parse(exportCode(xml)), expected)
    assert.deepEqual(await parse(deflateSync(xml).toString('base64')), expected)
    assert.deepEqual(
      await parse(
        '<PathOfBuilding2><Build className="Druid" ascendClassName="None" level="1"/></PathOfBuilding2>',
      ),
      {
        name: 'PoB 2',
        level: 1,
        className: 'Druid',
        league: '',
        passives: [],
        gems: [],
        gear: [],
      },
    )
    await assert.rejects(parse(xml.replaceAll('PathOfBuilding2', 'PathOfBuilding')))
    await assert.rejects(parse(xml.slice(0, -4)))
    await assert.rejects(parse('<PathOfBuilding2/>'))
  },
)
