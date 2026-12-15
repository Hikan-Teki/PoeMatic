// Keep the two import formats behind the same small, plain-text data model.
// Never persist the import body, character IDs, inventory, notes or account data.
const MAX_XML = 4 * 1024 * 1024
const MAX_CODE = 1024 * 1024
const MAX_GEAR = 40
const MAX_GEMS = 192
const MAX_PASSIVES = 512
const MAX_MODS = 32

function clean(value, length = 96) {
  if (typeof value !== 'string') return ''
  return value
    .slice(0, length * 4)
    .replace(/<<[^>]*>>/g, '')
    .replace(/[<>\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, length)
}

function snapshot(name, level, className, league) {
  name = clean(name, 64)
  className = clean(className, 64)
  if (!name || !className || !Number.isInteger(level) || level < 1 || level > 100) {
    throw new TypeError('Invalid character')
  }
  return { name, level, className, league: clean(league), gear: [], gems: [], passives: [] }
}

const array = (value, cap) => (Array.isArray(value) ? value.slice(0, cap) : [])

function addPassive(out, id) {
  if (
    out.passives.length < MAX_PASSIVES &&
    Number.isInteger(id) &&
    id > 0 &&
    id <= 0xffffffff &&
    !out.passives.includes(id)
  )
    out.passives.push(id)
}

function addGem(out, value) {
  const name = clean(value).replace(/ Support$/i, '')
  if (name && out.gems.length < MAX_GEMS && !out.gems.includes(name)) out.gems.push(name)
  return name
}

// Preserve socket group boundaries in memory for the explicit "from character" action.
const sockets = new WeakMap()
export const socketGroups = (snapshot) => sockets.get(snapshot) || []
function group(out, names) {
  if (!sockets.has(out)) sockets.set(out, [])
  if (names.length && sockets.get(out).length < MAX_GEMS) sockets.get(out).push(names)
}

function readGem(out, gem, depth = 0, names = []) {
  if (!gem || depth > 2 || out.gems.length >= MAX_GEMS) return
  const name = addGem(out, gem.typeLine || gem.baseType || gem.gemSkill || gem.name)
  if (name) names.push(name)
  for (const child of array(gem.socketedItems, 8)) readGem(out, child, depth + 1, names)
  if (!depth) group(out, names)
}

// GGG ItemMod is an object in the current API. Rune and enchant mods are strings.
const modKeys = ['enchantMods', 'runeMods', 'implicitMods', 'explicitMods', 'bondedMods', 'utilityMods']
function readEquipment(out, item) {
  if (!item || typeof item !== 'object') return
  const slot = clean(item.inventoryId, 40)
  if (/inventory|rucksack|stash/i.test(slot)) return
  const base = clean(item.baseType || item.typeLine)
  const name = clean(item.name || item.typeLine || base)
  if (!name && !base) return
  const mods = []
  for (const key of modKeys) {
    for (const mod of array(item[key], MAX_MODS - mods.length)) {
      const description = clean(typeof mod === 'string' ? mod : mod?.description, 256)
      if (description) mods.push(description)
    }
  }
  out.gear.push({ slot, name, base, mods })
  // Equipment may also hold runes, soul cores and jewels.
  for (const gem of array(item.socketedItems, 8)) {
    const socket = array(item.sockets, 8)[gem?.socket]
    if (
      gem?.support ||
      gem?.gemSkill ||
      gem?.frameType === 4 ||
      socket?.type === 'gem' ||
      /^(?:active|support)?gem$/i.test(clean(socket?.item || gem?.frameTypeId))
    )
      readGem(out, gem)
  }
}

// https://www.pathofexile.com/developer/docs/reference#type-Character
export function parseCharacter(input) {
  const c = input && Object.hasOwn(input, 'character') ? input.character : input
  if (!c || typeof c !== 'object' || Array.isArray(c)) throw new TypeError('Invalid character')
  const out = snapshot(c.name, c.level, c.class, c.league)
  for (const gem of array(c.skills, MAX_GEMS)) readGem(out, gem)
  for (const item of array(c.equipment, MAX_GEAR)) readEquipment(out, item)
  const p = c.passives
  for (const ids of [
    p?.hashes,
    p?.specialisations?.set1,
    p?.specialisations?.set2,
    p?.specialisations?.set3,
  ]) {
    for (const id of array(ids, MAX_PASSIVES)) addPassive(out, id)
  }
  return out
}

// PoB 2 share codes are URL-safe base64 of zlib-compressed UTF-8 XML.
// Enforce the expanded limit while reading, before allocating a DOM.
async function inflateCode(text) {
  if (text.length > MAX_CODE) throw new RangeError('PoB code too large')
  const code = text.replace(/\s/g, '').replace(/-/g, '+').replace(/_/g, '/')
  if (!code || !/^[A-Za-z0-9+/]+={0,2}$/.test(code)) throw new TypeError('Invalid PoB code')
  const compressed = Uint8Array.from(atob(code), (char) => char.charCodeAt(0))
  const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream('deflate'))
  const reader = stream.getReader()
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let bytes = 0
  let xml = ''
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) return xml + decoder.decode()
      bytes += value.byteLength
      if (bytes > MAX_XML) throw new RangeError('PoB XML too large')
      xml += decoder.decode(value, { stream: true })
    }
  } finally {
    await reader.cancel().catch(() => {})
  }
}

const attr = (el, key) => el?.getAttribute(key) || ''
const children = (el, tag) => Array.from(el?.children || []).filter((child) => child.tagName === tag)

function activeSet(parent, tag) {
  const sets = children(parent, tag)
  if (!sets.length) return parent
  const selected = attr(parent, 'active' + tag)
  return selected ? sets.find((set) => attr(set, 'id') === selected) : sets[0]
}

function readPobItem(item, slot) {
  // PoB saves an item as its in-game text plus its own metadata and roll tags.
  const lines = item.textContent
    .slice(0, 32768)
    .split(/\r?\n/, 512)
    .map((line) => line.trim())
    .filter(Boolean)
  const rarity = lines[0]?.match(/^Rarity:\s*(\w+)/i)?.[1]
  if (!rarity || !lines[1]) return
  const named = /^(rare|unique|relic)$/i.test(rarity)
  const name = clean(lines[1])
  const base = clean(lines[named ? 2 : 1])
  if (!name || !base) return
  const mods = []
  const variant = attr(item, 'variant')
  for (const line of lines.slice(named ? 3 : 2)) {
    if (mods.length === MAX_MODS) break
    if (/\{(?:disabled|custom)\}/i.test(line)) continue
    const variants = line.match(/\{variant:([\d,]+)\}/i)?.[1]
    if (variant && variants && !variants.split(',').includes(variant)) continue
    const mod = clean(line.replace(/\{[^{}]{1,256}\}/g, ''), 256)
    if (!mod || /^(?:[A-Za-z ]+:|---|Corrupted$|Mirrored$|Unidentified$|Sanctified$)/i.test(mod)) continue
    mods.push(mod)
  }
  return { slot, name, base, mods }
}

// Save schema in PathOfBuildingCommunity/PathOfBuilding-PoE2, src/Classes/*Tab.lua.
export async function parsePob(text) {
  if (typeof text !== 'string' || !text.trim()) throw new TypeError('Missing PoB export')
  if (text.length > MAX_XML) throw new RangeError('PoB export too large')
  const source = text.trim()
  const xml = source.startsWith('<') ? source : await inflateCode(source)
  if (/<!\s*(?:doctype|entity)\b/i.test(xml) || xml.split('<', 50001).length > 50000) {
    throw new TypeError('Unsafe or oversized PoB XML')
  }
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  const root = doc.documentElement
  const build = children(root, 'Build')[0]
  if (!build || root.tagName !== 'PathOfBuilding2' || doc.querySelector('parsererror')) {
    throw new TypeError('Invalid PoB 2 export')
  }
  const asc = attr(build, 'ascendClassName')
  const className = asc && asc !== 'None' ? asc : attr(build, 'className')
  // Standard PoB files store character and account hashes, not a character name.
  const out = snapshot(
    attr(build, 'characterName') || 'PoB 2',
    Number(attr(build, 'level')),
    className,
    attr(build, 'league'),
  )
  const tree = children(root, 'Tree')[0]
  // Unlike the item and skill set IDs, activeSpec is a one-based position.
  const spec = children(tree, 'Spec')[Number(attr(tree, 'activeSpec') || 1) - 1]
  for (const id of attr(spec, 'nodes').split(',', MAX_PASSIVES)) {
    if (/^\d{1,10}$/.test(id.trim())) addPassive(out, Number(id))
  }

  const skills = activeSet(children(root, 'Skills')[0], 'SkillSet')
  for (const skill of children(skills, 'Skill')) {
    if (attr(skill, 'enabled') === 'false' || attr(skill, 'removed') === 'true') continue
    const names = []
    for (const gem of children(skill, 'Gem')) {
      if (attr(gem, 'enabled') === 'false') continue
      const name = addGem(out, attr(gem, 'nameSpec'))
      if (name) names.push(name)
    }
    group(out, names)
  }
  const items = children(root, 'Items')[0]
  const byId = new Map(children(items, 'Item').map((item) => [attr(item, 'id'), item]))
  for (const slot of children(activeSet(items, 'ItemSet'), 'Slot').slice(0, MAX_GEAR)) {
    const id = attr(slot, 'itemId')
    if (!id || id === '0' || !byId.has(id)) continue
    const gear = readPobItem(byId.get(id), clean(attr(slot, 'name'), 40))
    if (gear) out.gear.push(gear)
  }
  return out
}
