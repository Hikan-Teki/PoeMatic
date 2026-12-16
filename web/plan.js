import { route, oracle, gemIDs, alternate } from './ids.js'
import { skills } from './skills.js'
import { gems as allGems, supports as allSupports, passives as allNodes, passivesFor } from './catalog.js'

export const stages = ['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'maps', 'end']
export const stageNames = ['Act 1', 'Act 2', 'Act 3', 'Act 4', 'Act 5', 'Act 6', 'Maps', 'Endgame']
export const limits = [16, 33, 54, 66, 76, 84, 98, 114]
export const ascend = [0, 2, 4, 4, 4, 4, 6, 8]
export const repo = 'https://github.com/Hikan-Teki/PoeMatic'
export const home = 'https://hikan-teki.github.io/PoeMatic/'
export const leagues = ['Conquerors of Wraeclast', 'Standard', 'Hardcore Conquerors of Wraeclast', 'Hardcore']
export const targets = [
  [
    'Weapon1',
    'Wand',
    'weapon.wand',
    '+ Physical / All Spell Skills',
    'level of all (physical )?spell|more spell damage',
    'Önce büyü seviyesi, sonra more Spell Damage ve Cast Speed. İyi bir staff bulduysan onu koru.',
    'Prioritise spell levels, then more Spell Damage and cast speed. Keep a good staff if it wins.',
  ],
  [
    'Offhand1',
    'Focus',
    'armour.focus',
    'Energy Shield · +1 All Spell Skills',
    'level of all spell|energy shield',
    'Tek elli wand ile kullan. Yüksek ES, +1 spell ve eksik dirençlerin değerli.',
    'Pair with a wand. Look for high ES, +1 spell level and missing resistances.',
  ],
  [
    'Weapon1',
    'Staff',
    'weapon.staff',
    '+ Physical / All Spell Skills',
    'level of all (physical )?spell|cast speed',
    'İki elli alternatif. Toplam artışı wand ve focus birlikte takılıyken karşılaştır. Chiming Staff ikinci sette Sigil of Power sağlar.',
    'Two-handed option. Compare against both wand and focus together. A Chiming Staff grants Sigil of Power in the second set.',
  ],
  [
    'Boots1',
    'Boots',
    'armour.boots',
    'Movement Speed · Life',
    'movement speed',
    'Önce hareket hızı. Kampanyada %20, haritalarda %25+ hedefle.',
    'Start with movement speed. Aim for 20% in campaign and 25%+ for maps.',
  ],
  [
    'BodyArmour1',
    'Body Armour',
    'armour.chest',
    'Energy Shield · Resistances',
    'energy shield|to maximum life',
    'Kampanyada Life, haritalarda yüksek taban ES. Değişimde direnç kaybetme.',
    'Use life during campaign, then high base ES on maps. Keep resistances covered.',
  ],
  [
    'Helm1',
    'Helmet',
    'armour.helmet',
    'Energy Shield · Life',
    'energy shield|to maximum life',
    'Illuminated Crown için önce iyi bir ES başlığı bul.',
    'Get a strong ES helmet before investing in Illuminated Crown.',
  ],
  [
    'Gloves1',
    'Gloves',
    'armour.gloves',
    'Life · Resistances',
    'maximum life|resistance',
    'Büyüler için saldırıya eklenen düz hasarı sayma.',
    'Ignore flat damage added only to attacks.',
  ],
  [
    'Amulet1',
    'Amulet',
    'accessory.amulet',
    '+ All Spell Skills · Spirit',
    'level of all spell|spirit',
    'Spell seviyesi ve Spirit. Taş değiştirmeden önce INT ve STR gereksinimlerine bak.',
    'Check spell levels and Spirit. Watch INT and STR requirements when swapping.',
  ],
  [
    'Ring1',
    'Ring',
    'accessory.ring',
    'Life · Resistances · Mana',
    'resistance|maximum life|mana regen',
    'İki yüzükle açıkları tamamla. Haritada ateş, soğuk ve yıldırımı ayrı ayrı %75’e getir.',
    'Use both rings to fill gaps. Aim for 75% each fire, cold and lightning resistance in maps.',
  ],
  [
    'Belt1',
    'Belt',
    'accessory.belt',
    'Life · Resistances',
    'maximum life|resistance',
    'Life ve eksik dirençleri al. Chaos direncini de yükselt.',
    'Get life and missing resists. Build up chaos resistance too.',
  ],
]
export function tradeURL(item, league, maps) {
  const [slot, , category] = item
  const stat = (id, min) => ({ id, value: { min } })
  const phys = stat('explicit.stat_1600707273', maps ? 3 : 2)
  const all = stat('explicit.stat_124131830', slot === 'Weapon1' && maps ? 2 : 1)
  const life = stat('explicit.stat_3299347043', maps ? 60 : 35)
  const res = stat('pseudo.pseudo_total_elemental_resistance', maps ? 40 : 20)
  const es = stat(
    'pseudo.pseudo_total_energy_shield',
    slot === 'BodyArmour1' ? (maps ? 300 : 120) : maps ? 100 : 50,
  )
  const filters = {
    Weapon1: [phys, all],
    Offhand1: [es],
    Helm1: [es],
    Amulet1: [all],
    Boots1: [stat('explicit.stat_2250533757', maps ? 25 : 20)],
    BodyArmour1: [es],
  }[slot] ?? [life, res]
  const stats = [
    slot === 'Weapon1' ? { type: 'count', value: { min: 1 }, filters } : { type: 'and', filters },
  ]
  const query = {
    status: { option: 'online' },
    stats,
    filters: {
      type_filters: { filters: { category: { option: category }, rarity: { option: 'nonunique' } } },
    },
  }
  return (
    'https://www.pathofexile.com/trade2/search/poe2/' +
    encodeURIComponent(league) +
    '?q=' +
    encodeURIComponent(JSON.stringify({ query, sort: { price: 'asc' } }))
  )
}

export function skillSet(index) {
  const ids =
    index === 0
      ? ['entangle', 'volcano', 'contagion', 'frost', 'bonestorm', 'thunderstorm', 'swarm']
      : index === 1
        ? ['entangle', 'thunderstorm', 'bonestorm', 'swarm', 'chains']
        : [
            'entangle',
            'thunderstorm',
            'vines',
            'bonestorm',
            'blasphemy',
            'chains',
            ...(index >= 4 ? ['convalescence', 'sigil', 'coc'] : []),
            'swarm',
          ]
  return ids.map((id) => {
    const skill = skills.find((s) => s.id === id)
    let links = skill.links[index >= 6 ? 1 : 0]
    if (index === 0 && id === 'entangle') links = ['Unleash', 'Rapid Casting I']
    if (index < 2 && id !== 'entangle') links = links.slice(0, 1)
    if (index === 1 && id === 'entangle') links = links.slice(0, 2)
    return { ...skill, links }
  })
}
export function nativePlan(index, lang = 'tr') {
  if (!stages[index]) throw new Error('Unknown stage')
  const meta = ['blasphemy', 'coc', 'sigil']
  const gem = (name) => {
    if (!gemIDs[name]) throw new Error('Missing gem ' + name)
    return { id: gemIDs[name] }
  }
  const include = skillSet(index).filter(
    (s) => !meta.includes(s.id) && !(index >= 2 && s.id === 'swarm') && !(index >= 6 && s.id === 'bonestorm'),
  )
  const tr = lang === 'tr'
  const note = tr
    ? '60 Spirit varsa Temporal Chains’i Blasphemy içine tak.'
    : 'Socket Temporal Chains inside Blasphemy at 60 free Spirit.'
  return {
    name: 'PM ' + stageNames[index] + ' - Plants Oracle 1.0',
    author: 'PoeMatic',
    link: repo,
    description: tr
      ? 'Önce bağlı yolu tamamla. Yağmuru elle at. ' + note
      : 'Follow the connected path. Cast rain manually. ' + note,
    ascendancy: 'Druid1',
    passives: [...oracle.slice(0, ascend[index]), ...route.slice(0, limits[index])].map(([, id]) => ({ id })),
    skills: include.map((s) => ({
      ...gem(s.name),
      additional_text: s.id === 'chains' ? note : s[lang],
      support_skills: s.links.map(gem),
    })),
    inventory_slots: targets
      .filter((t) => t[1] !== 'Staff')
      .flatMap(([slot, name, , mods, , trText, enText]) =>
        (slot === 'Ring1' ? ['Ring1', 'Ring2'] : [slot]).map((inventory_id) => ({
          inventory_id,
          slot_x: 0,
          slot_y: 0,
          additional_text: name + ' · ' + mods + '\n' + (tr ? trText : enText),
        })),
      ),
  }
}

const gemLabel = new Map(Object.entries(gemIDs).map(([name, id]) => [id, name]))
for (const item of [...allGems, ...allSupports]) gemLabel.set(item.id, item.name)
const nodeCatalog = new Map(allNodes.map((node) => [node.id, node]))
const labels = new Map(
  [...route, ...oracle]
    .filter((row) => row[2])
    .map(([, id, name]) => [id, name])
    .concat(Object.entries(alternate)),
)
function limitString(val, limit = 200) {
  if (typeof val !== 'string' || val.length > limit) throw Error('Invalid text')
  return val.trim()
}
function arr(val, limit = 200) {
  if (val == null) return []
  if (!Array.isArray(val) || val.length > limit) throw Error('Invalid collection')
  return val
}
const readId = (v) => limitString(typeof v === 'string' ? v : v?.id)
function asGem(val) {
  const id = readId(val)
  return (
    gemLabel.get(id) ||
    id
      .split('/')
      .pop()
      .replace(/^(Skill|Support)Gem/, '')
      .replace(/([a-z])([A-Z])/g, '$1 $2')
  )
}
// A generated checkpoint hint can cover several travel nodes. Only infer the
// destination when the ordered group actually ends on that named passive.
// Leave the saved hints, IDs and arbitrary author notes unchanged.
export function passiveDirections(names, hints, lang) {
  const parsed = hints.map((text, index) => {
    const tr = /^([1-9]\d{0,2})\. (puan|deneme) · ([^\r\n·]+)$/u.exec(text)
    const en = tr ? null : /^(Point|Trial) ([1-9]\d{0,2}) · ([^\r\n·]+)$/u.exec(text)
    if (!tr && !en) return null
    const n = Number(tr ? tr[1] : en[2])
    const trial = tr ? tr[2] === 'deneme' : en[1] === 'Trial'
    const label = lang === 'tr' ? n + (trial ? '. deneme' : '. puan') : (trial ? 'Trial ' : 'Point ') + n
    return { n, trial, label, goal: (tr || en)[3], index }
  })
  const result = hints.map((text) => ({ text }))
  let end
  for (let i = hints.length - 1; i >= 0; i--) {
    const step = parsed[i]
    if (!step) {
      end = null
      continue
    }
    const next = parsed[i + 1]
    if (step.goal === names[i]) end = step
    else if (
      !next ||
      next.goal !== step.goal ||
      next.trial !== step.trial ||
      next.n !== step.n + (step.trial ? 0 : 1)
    )
      end = null
    if (!end || !names[i]) continue
    const target = end === step ? '' : step.trial ? end.goal : end.label + ' · ' + end.goal
    result[i] = {
      label: step.label,
      name: names[i],
      target,
      destination: end.index,
      text: step.label + (target ? ' → ' + target : ''),
    }
  }
  return result
}

// A .build describes intended allocations. Never treat it as an equipped character.
export function inspectPlan(data) {
  const name = limitString(data.name, 160)
  const passives = arr(data.passives, 500).map(readId)
  const ids = new Set(passives)
  const hints = new Map(
    arr(data.passives, 500).map((node) => [readId(node), limitString(node.additional_text ?? '', 1000)]),
  )
  const names = new Map(passivesFor(data.ascendancy).map((node) => [node.id, node.name]))
  const gems = arr(data.skills, 60).map((g) => ({
    name: asGem(g),
    links: arr(g.support_skills, 12).map(asGem),
    hint: limitString(g.additional_text ?? '', 2000),
  }))
  const gear = arr(data.inventory_slots, 70).map((g) => ({
    name: limitString(g.inventory_id),
    hint: limitString(g.additional_text ?? g.unique_name ?? '', 2500),
  }))
  if (!name || !(ids.size + gems.length + gear.length)) throw Error('Invalid planner')
  return {
    name,
    ascendancy: names.size ? data.ascendancy : '',
    gems,
    gear,
    duplicates: passives.length - ids.size,
    passives: [...ids].map((id) => names.get(id) || labels.get(id) || nodeCatalog.get(id)?.name || id),
    nodes: [...ids].map((id) => ({ hash: nodeCatalog.get(id)?.hash || 0, hint: hints.get(id) })),
    obsolete: gems.some((g) => g.links.some((x) => x.startsWith('Branching Fissures'))),
    missingBridge: ids.has('passive_keystone_wildsurge_incantation') && !ids.has('intelligence76'),
  }
}
