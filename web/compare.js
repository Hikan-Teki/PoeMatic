import { leagues } from './plan.js'
import { icon } from './icons.js'

const maxChars = 16384
const cleanName = (v) =>
  typeof v === 'string' &&
  v.length > 0 &&
  v.length <= 110 &&
  /^[\p{L}\p{M}\d][\p{L}\p{M}\d ’',.()-]*$/u.test(v)

const sample = [
  'Item Class: Boots',
  'Rarity: Rare',
  'Gale Tread',
  'Feathered Sandals',
  '--------',
  'Requirements:',
  'Level: 34',
  '--------',
  'Item Level: 43',
  '--------',
  '20% increased Movement Speed',
  '+56 to maximum Life',
  '+12 to Intelligence',
  '+21% to Cold Resistance',
  '+18% to Lightning Resistance',
].join('\n')

// English Ctrl+C text only. Magic affixes can be part of a one-line name,
// so only use a magic base when the player supplies one.
export function parseItem(text, magicBase = '') {
  if (
    typeof text !== 'string' ||
    text.length > maxChars ||
    /[\x00-\x08\x0b\x0c\x0e-\x1f\u202a-\u202e\u2066-\u2069]/.test(text)
  )
    throw Error('item')
  const lines = text
    .trim()
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
  if (lines.length > 200 || lines.some((line) => line.length > 512)) throw Error('item')
  const itemClass = /^Item Class: (.+)$/.exec(lines[0])?.[1] || ''
  if (itemClass) lines.shift()
  const rarity = /^Rarity: (Normal|Magic|Rare|Unique)$/.exec(lines.shift())?.[1]
  const divider = lines.findIndex((line) => /^-{5,}$/.test(line))
  const named = rarity === 'Rare' || rarity === 'Unique'
  if (
    !rarity ||
    divider !== (named ? 2 : 1) ||
    lines.some((line) => /^(Rarity:|Item Class:|Unidentified$)/.test(line))
  )
    throw Error('item')
  const name = lines[0]
  const base = rarity === 'Magic' ? magicBase.trim() : lines[divider - 1].replace(/^Superior /, '')
  if (!cleanName(name) || (itemClass && !cleanName(itemClass))) throw Error('item')
  if (base && !cleanName(base)) throw Error('base')
  const mods = lines.slice(divider + 1)
  const level = mods.map((line) => /^(?:Level: |Requires Level )(\d{1,3})(?:,|$)/.exec(line)).find(Boolean)
  return { name, base, rarity, itemClass, requiredLevel: level ? Number(level[1]) : null, mods }
}

const flat = new Map([
  ['maximum life', 'Life'],
  ['maximum mana', 'Mana'],
  ['maximum energy shield', 'Energy Shield'],
  ['spirit', 'Spirit'],
  ['strength', 'Strength'],
  ['dexterity', 'Dexterity'],
  ['intelligence', 'Intelligence'],
])
const percent = new Map([
  ['movement speed', 'Movement Speed'],
  ['cast speed', 'Cast Speed'],
  ['attack speed', 'Attack Speed'],
  ['mana regeneration rate', 'Mana Regeneration Rate'],
  ['spell damage', 'Spell Damage'],
  ['critical hit chance for spells', 'Spell Critical Hit Chance'],
  ['rarity of items found', 'Item Rarity'],
  ['maximum life', 'Maximum Life'],
  ['maximum mana', 'Maximum Mana'],
])
const elements = ['Fire', 'Cold', 'Lightning']
const attributes = ['Strength', 'Dexterity', 'Intelligence']
const title = (s) => s[0].toUpperCase() + s.slice(1)

// Compare only whole, unconditional modifier lines. Ignore base defences,
// requirements, roll ranges, damage ranges and conditional effects.
function readStats(lines) {
  const values = new Map()
  function add(label, value, unit = '') {
    const old = values.get(label)
    values.set(label, { unit, value: (old?.value || 0) + value })
  }
  for (const raw of lines) {
    const line = raw
      .trim()
      .toLowerCase()
      .replace(/(?<=\d)\([+-]?\d+(?:\.\d+)?[-–][+-]?\d+(?:\.\d+)?\)/g, '')
      .replace(/\s+\((?:implicit|rune|enchant|crafted|fractured|desecrated)\)$/, '')
    const match = /^([+-]?\d{1,6})(%?) (to|increased|reduced|more) (.+)$/.exec(line)
    if (!match) continue
    const [, n, unit, op, key] = match
    const value = Number(n) * (op === 'reduced' ? -1 : 1)
    if (!unit && op === 'to') {
      if (flat.has(key)) add(flat.get(key), value)
      else if (key === 'all attributes') attributes.forEach((label) => add(label, value))
      else if (/^(strength|intelligence|dexterity) and (strength|intelligence|dexterity)$/.test(key))
        key.split(' and ').forEach((a) => add(title(a), value))
      else if (
        /^level of all (?:(?:fire|cold|lightning|chaos|physical|projectile|attack|melee|minion|curse|spell) ){0,2}skills$/.test(
          key,
        )
      )
        add(key.slice(9).split(' ').map(title).join(' '), value)
    } else if (unit && op === 'to') {
      if (key === 'all elemental resistances') elements.forEach((e) => add(e + ' Resistance', value, unit))
      else if (/^(fire|cold|lightning|chaos)( and (fire|cold|lightning|chaos))? resistances?$/.test(key))
        key
          .split(' resistance')[0]
          .split(' and ')
          .forEach((e) => add(title(e) + ' Resistance', value, unit))
    } else if (unit && (op === 'increased' || op === 'reduced')) {
      if (percent.has(key)) add(percent.get(key), value, unit)
      else if (key === 'attack and cast speed') {
        add('Attack Speed', value, unit)
        add('Cast Speed', value, unit)
      }
    } else if (unit && op === 'more' && key === 'spell damage') {
      // Multiple "more" factors cannot be summed like additive increases.
      if (values.has('More Spell Damage')) values.set('More Spell Damage', null)
      else add('More Spell Damage', value, unit)
    }
  }
  return values
}

export function statRows(item, equipped) {
  const next = readStats(item.mods)
  const old = readStats(equipped?.mods || [])
  if (![...next.values()].some(Boolean)) return []
  const compare = [...old.values()].some(Boolean)
  const rows = []
  for (const label of new Set([...next.keys(), ...old.keys()])) {
    const a = old.get(label),
      b = next.get(label)
    if (a === null || b === null) continue
    const before = compare ? (a?.value ?? 0) : null
    const after = b?.value ?? 0
    rows.push({ label, unit: (a || b).unit, before, after, delta: compare ? after - before : null })
  }
  return rows.sort((a, b) => Number(a.delta === 0) - Number(b.delta === 0))
}

export function tradeItemURL(item, league) {
  if (!leagues.includes(league) || !cleanName(item.base)) return ''
  const query = { status: { option: 'online' }, type: item.base, stats: [{ type: 'and', filters: [] }] }
  if (item.rarity === 'Unique') {
    if (!cleanName(item.name)) return ''
    query.name = item.name
  }
  return (
    'https://www.pathofexile.com/trade2/search/poe2/' +
    encodeURIComponent(league) +
    '?q=' +
    encodeURIComponent(JSON.stringify({ query, sort: { price: 'asc' } }))
  )
}

function matchingSlots(item, gear) {
  const cls = item.itemClass.toLowerCase()
  const pattern = [
    [/^boots$/, /^boots/],
    [/^helmets$/, /^helm/],
    [/^body armours?$/, /^bodyarmour/],
    [/^gloves$/, /^gloves/],
    [/^rings$/, /^ring/],
    [/^amulets$/, /^amulet/],
    [/^belts$/, /^belt/],
    [/^(shields|foci|focuses|quivers|bucklers)$/, /^(offhand|weapon2$)/],
    [/^(staves|quarterstaves|wands|bows|crossbows|spears|talismans|sceptres|.*maces)$/, /^weapon/],
  ].find(([kind]) => kind.test(cls))?.[1]
  return pattern ? gear.filter((g) => pattern.test(g.slot.toLowerCase().replace(/\s/g, ''))) : []
}

export function createCompare({ T, E, btn, iconBtn, link, copy, toast, character, league, redraw }) {
  let item, text, slot, error, read
  function clear() {
    item = null
    text = slot = error = ''
  }
  clear()
  function action(command) {
    if (command === 'clear') clear()
    else if (command === 'filter') {
      if (!item?.base) return
      const value = item.rarity === 'Unique' ? item.name : item.base
      return copy('"' + value.replace(/[().]/g, '\\$&') + '"')
    } else if (command === 'check' || command === 'demo') {
      const raw = command === 'demo' ? sample : read('item')
      const magicBase = raw === text ? read('base') : ''
      slot = command === 'demo' ? '' : read('slot')
      text = raw.length > maxChars ? '' : raw
      error = ''
      try {
        item = parseItem(raw, magicBase)
      } catch (e) {
        item = null
        error =
          e.message === 'base'
            ? T('Yalnızca eşyanın İngilizce taban adını yaz.', 'Enter only the English base type.')
            : T(
                'Tanımlanmış tek bir eşyanın İngilizce metnini Ctrl+C ile kopyala.',
                'Copy one identified item in English with Ctrl+C.',
              )
        toast(error)
      }
    } else return
    redraw()
  }

  function result(gear, level) {
    const matches = matchingSlots(item, gear)
    const equipped = slot ? gear.find((g) => g.slot === slot) : matches.length === 1 ? matches[0] : null
    const rows = statRows(item, equipped)
    const compare = rows[0]?.before != null
    const url = tradeItemURL(item, league())
    const title = item.base && item.base !== item.name ? item.name + ' · ' + item.base : item.name
    const messages = []
    if (item.requiredLevel && level && item.requiredLevel > level)
      messages.push(
        T('Gereken seviye ', 'Requires level ') +
          item.requiredLevel +
          T(' · Karakter ', ' · Character ') +
          level,
      )
    if (!gear.length)
      messages.push(
        T('Karşılaştırmak için Karakter sekmesinden kayıt aç.', 'Import a snapshot in Character to compare.'),
      )
    else if (!equipped)
      messages.push(
        T('Karşılaştırmak için yuvayı seçip tekrar kontrol et.', 'Choose an equipped slot and check again.'),
      )
    else if (matches.length && !matches.includes(equipped))
      messages.push(
        T('Seçtiğin yuvanın eşya sınıfını kontrol et.', 'Verify that the selected slot fits this item.'),
      )
    if (!rows.length) messages.push(T('Okunabilen bir bonus bulunamadı.', 'No supported modifiers found.'))
    else if (equipped && !compare)
      messages.push(T('Mevcut eşyadaki bonuslar okunamadı.', 'No comparable modifiers on the equipped item.'))
    const table = rows.length
      ? '<table><thead><tr><th>' +
        T('Özellik', 'Modifier') +
        '</th>' +
        (compare ? '<th>' + T('Takılı', 'Equipped') + '</th>' : '') +
        '<th>' +
        T('Yeni', 'New') +
        '</th>' +
        (compare ? '<th>' + T('Fark', 'Change') + '</th>' : '') +
        '</tr></thead><tbody>' +
        rows
          .map(
            ({ label, unit, before, after, delta }) =>
              '<tr><th scope="row">' +
              E(label) +
              '</th>' +
              (compare ? '<td>' + before + unit + '</td>' : '') +
              '<td>' +
              after +
              unit +
              '</td>' +
              (compare
                ? '<td class="' +
                  (delta > 0 ? 'gain' : delta < 0 ? 'warn' : '') +
                  '">' +
                  (delta > 0 ? '+' : '') +
                  delta +
                  unit +
                  '</td>'
                : '') +
              '</tr>',
          )
          .join('') +
        '</tbody></table>'
      : ''
    const current = equipped
      ? '<p>' + T('Takılı', 'Equipped') + ' · ' + E(equipped.slot) + ' · ' + E(equipped.name) + '</p>'
      : ''
    return (
      '<div class="compare-result" aria-live="polite"><b>' +
      E(title) +
      '</b>' +
      current +
      messages.map((message) => '<p class="warn">' + E(message) + '</p>').join('') +
      table +
      '<p>' +
      T(
        'Yalnızca tanınan modlar karşılaştırılır. 0, eşleşen satır yok demektir. Yüzde farkları puan cinsindendir. DPS hesaplanmaz. Taban savunmayı, koşulları ve diğer elindeki eşyayı oyunda kontrol et.',
        'Only recognized modifiers are compared. 0 means no matching line. Percentage changes are in points. DPS is not calculated. Check base defences, conditions and your other hand in game.',
      ) +
      '</p>' +
      (url
        ? '<div class="row">' +
          btn('compare:filter', T('Satıcı filtresini kopyala', 'Copy vendor filter'), 'Copy', 'btn compact') +
          link(url, 'Trade · ' + E(item.rarity === 'Unique' ? item.name : item.base), 'btn compact') +
          '</div>'
        : '') +
      '</div>'
    )
  }

  function render(doc = globalThis.document) {
    read = (key) => doc?.getElementById('compare-' + key)?.value ?? ''
    const c = character(),
      gear = c?.gear || []
    const choice = gear.length
      ? '<label>' +
        T('Takılı eşya', 'Equipped item') +
        '<select id="compare-slot"><option value="">' +
        T('Otomatik eşleştir', 'Auto match') +
        '</option>' +
        gear
          .map(
            (g) =>
              '<option value="' +
              E(g.slot) +
              '"' +
              (slot === g.slot ? ' selected' : '') +
              '>' +
              E(g.slot + ' · ' + g.name) +
              '</option>',
          )
          .join('') +
        '</select></label>'
      : ''
    const magic =
      item?.rarity === 'Magic'
        ? '<label>' +
          T(
            'Trade için ekleri çıkarıp taban adını yaz ve tekrar kontrol et.',
            'For Trade, enter the base without affixes and check again.',
          ) +
          '<input id="compare-base" autocomplete="off" maxlength="110" value="' +
          E(item.base) +
          '"></label>'
        : ''
    return (
      '<section class="panel compare-panel"><div class="panel-head"><h3>' +
      icon('Search', 19) +
      T('Eşyayı kontrol et', 'Check item') +
      '</h3>' +
      '<div class="row">' +
      btn('compare:demo', T('Örnek', 'Example'), 'Eye', 'btn compact') +
      iconBtn('compare:clear', 'Trash2', T('Temizle', 'Clear')) +
      '</div></div><div class="pad compare-layout">' +
      '<div class="compare-form"><label>' +
      T(
        'Oyunda eşyanın üzerinde Ctrl+C yap. İngilizce metni buraya yapıştır.',
        'Hover the item in game, press Ctrl+C and paste its English text here.',
      ) +
      '<textarea rows="3" autocapitalize="off" autocomplete="off" spellcheck="false" maxlength="' +
      (maxChars + 1) +
      '" id="compare-item" placeholder="Item Class: Boots&#10;Rarity: Rare&#10;…">' +
      E(text) +
      '</textarea></label>' +
      magic +
      choice +
      '<div class="row">' +
      btn('compare:check', T('Kontrol et', 'Check item'), 'Search', 'primary') +
      '<small>' +
      T('Yalnızca bu cihazda', 'On this device only') +
      '</small></div>' +
      (error ? '<p role="alert" class="warn">' + E(error) + '</p>' : '') +
      '</div>' +
      (item ? result(gear, c?.level) : '') +
      '</div></section>'
    )
  }
  return { render, action, clear }
}
