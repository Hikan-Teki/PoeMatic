import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createCompare, parseItem, statRows, tradeItemURL } from '../web/compare.js'
import { leagues } from '../web/plan.js'

const boots = [
  'Item Class: Boots',
  'Rarity: Rare',
  'Gale Tread',
  'Feathered Sandals',
  '--------',
  'Energy Shield: 54 (augmented)',
  '--------',
  'Requirements:',
  'Level: 34',
  'Int: 45',
  '--------',
  'Item Level: 43',
  '--------',
  '20% increased Movement Speed',
  '+56 to maximum Life',
  '+12 to Intelligence',
  '+21(20-24)% to Cold Resistance',
  '+5% to all Elemental Resistances (implicit)',
  '+9% to Fire and Cold Resistances (rune)',
].join('\r\n')
const current = {
  slot: 'Boots',
  name: 'Previous pair',
  mods: ['+21 to maximum Life', '+12 to Intelligence', '+28% to Fire Resistance', '+4 to Spirit'],
}
const byName = (rows) => Object.fromEntries(rows.map((row) => [row.label, row]))

test('English item paste separates requirements, total defences and comparable modifiers', () => {
  const item = parseItem(boots)
  assert.equal(item.requiredLevel, 34)
  assert.equal(item.base, 'Feathered Sandals')
  const stats = byName(statRows(item, current))
  assert.equal(stats['Movement Speed'].delta, 20)
  assert.equal(stats.Life.delta, 35)
  assert.equal(stats.Intelligence.delta, 0)
  assert.equal(stats['Cold Resistance'].after, 35)
  assert.equal(stats['Fire Resistance'].delta, -14)
  assert.equal(stats['Lightning Resistance'].after, 5)
  assert.equal(stats.Spirit.delta, -4)
  assert.equal(stats['Energy Shield'], undefined)
  assert.equal(statRows(item)[0].delta, null)
  assert.equal(statRows(item, { mods: [] })[0].before, null)
})

test('spell scopes stay distinct, attributes combine and conditional or ambiguous effects are skipped', () => {
  const candidate = {
    mods: [
      '+2 to Level of all Physical Spell Skills',
      '+1 to Level of all Spell Skills',
      '15% increased Attack and Cast Speed',
      '5% reduced Cast Speed',
      '+5 to all Attributes',
      '+2 to Strength and Dexterity',
      '38% increased Spell Damage',
      '24% more Spell Damage',
      '+7 to Spirit while on Full Life',
      '{disabled}+7 to Spirit',
      '10% increased Movement Speed if you have not been Hit Recently',
      'Adds 15 to 30 Physical Damage',
    ],
  }
  const old = { mods: ['+1 to Level of all Lightning Spell Skills', '18% more Spell Damage'] }
  const rows = byName(statRows(candidate, old))
  assert.equal(rows['All Physical Spell Skills'].delta, 2)
  assert.equal(rows['All Spell Skills'].delta, 1)
  assert.equal(rows['All Lightning Spell Skills'].delta, -1)
  assert.equal(rows['Cast Speed'].delta, 10)
  assert.equal(rows.Strength.delta, 7)
  assert.equal(rows.Intelligence.delta, 5)
  assert.equal(rows['Spell Damage'].after, 38)
  assert.equal(rows['More Spell Damage'].delta, 6)
  assert.equal(rows.Spirit, undefined)
  assert.equal(rows['Movement Speed'], undefined)
  candidate.mods.push('5% more Spell Damage')
  assert.equal(byName(statRows(candidate, old))['More Spell Damage'], undefined)
  assert.deepEqual(statRows({ mods: ['15% chance to Shock'] }, current), [])
})

test('official trade links carry only the chosen league and unique or base search fields', () => {
  const item = parseItem(boots + '\nNote: PRIVATE')
  const url = new URL(tradeItemURL(item, leagues[0]))
  assert.equal(url.origin, 'https://www.pathofexile.com')
  assert.equal(decodeURIComponent(url.pathname), '/trade2/search/poe2/' + leagues[0])
  const { query } = JSON.parse(url.searchParams.get('q'))
  assert.equal(query.type, item.base)
  assert.equal(query.name, undefined)
  assert.doesNotMatch(JSON.stringify(query), /PRIVATE|Gale Tread|Resistance/)
  const unique = parseItem(boots.replace('Rare', 'Unique').replace('Gale Tread', "Hero's Walk"))
  const result = JSON.parse(new URL(tradeItemURL(unique, leagues[0])).searchParams.get('q'))
  assert.equal(result.query.name, "Hero's Walk")
  const magic = 'Rarity: Magic\nStrong Iron Ring of Ice\n--------\n+10 to Strength'
  assert.equal(tradeItemURL(parseItem(magic), leagues[0]), '')
  assert.equal(parseItem(magic, 'Iron Ring').base, 'Iron Ring')
  assert.equal(tradeItemURL(item, '../bad'), '')
  assert.equal(tradeItemURL({ ...item, base: 'https://wrong.invalid' }, leagues[0]), '')
})

test('invalid, ambiguous and oversized paste data cannot produce a trusted result', () => {
  for (const raw of [
    '',
    boots + '\n' + boots,
    boots + '\nUnidentified',
    boots.replace('Rarity: Rare', 'Rarity: Currency'),
    boots.replace('Feathered Sandals', '<img src=x>'),
    boots + '\u202e',
    boots + 'x'.repeat(16384),
    'Rarity: Rare\nOnly name\n--------\n+4 to Strength',
  ])
    assert.throws(() => parseItem(raw))
})

test('comparison requires an explicit action and a clear detaches the prior result', () => {
  const fields = { 'compare-item': boots + '\n</textarea><script>bad</script>' }
  const doc = { getElementById: (id) => ({ value: fields[id] || '' }) }
  const copies = []
  const widget = createCompare({
    T: (_tr, en) => en,
    E: (s) => s.replaceAll('<', '&lt;').replaceAll('>', '&gt;'),
    btn: (id) => id,
    iconBtn: (id) => id,
    link: (href) => href,
    copy: (value) => copies.push(value),
    character: () => ({ gear: [current], level: 25 }),
    league: () => leagues[0],
    redraw: () => {},
    toast: () => {},
  })
  assert.doesNotMatch(widget.render(doc), /<table>/)
  widget.action('check')
  const html = widget.render(doc)
  assert.match(html, /Equipped · Boots · Previous pair/)
  assert.match(html, /Requires level 34/)
  assert.match(html, /<table>/)
  assert.doesNotMatch(html, /<script>/)
  assert.deepEqual(copies, [])
  widget.action('filter')
  assert.deepEqual(copies, ['"Feathered Sandals"'])
  widget.clear()
  assert.doesNotMatch(widget.render(doc), /<table>|Gale Tread/)
})
