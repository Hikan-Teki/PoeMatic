import { gems, supports, passives, classes, issuesFor } from './catalog.js'
import { home, nativePlan, stages, targets } from './plan.js'
import { socketGroups } from './snapshot.js'

const format = 'poematic-build-1'
const limit = 524288
const byId = (rows) => new Map(rows.map((row) => [row.id, row]))
export const activeById = byId(gems),
  supportById = byId(supports),
  passiveById = byId(passives),
  classById = byId(classes)
export const slots = [...new Set([...targets.map(([id]) => id), 'Ring2', 'Weapon2', 'Offhand2'])]
const bytes = (value) => new TextEncoder().encode(JSON.stringify(value))
function fail() {
  throw new Error('Invalid build')
}
function list(v, max) {
  if (v === undefined) return []
  if (!Array.isArray(v) || v.length > max) fail()
  return v
}
function text(v, max) {
  if (v == null) return ''
  if (
    typeof v !== 'string' ||
    v.length > max ||
    /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u202A-\u202E\u2066-\u2069]/.test(v)
  )
    fail()
  return v
}
function id(v) {
  const s = text(v, 200)
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_./+-]*$/.test(s) || s.includes('..')) fail()
  return s
}
function int(v, max) {
  if (!Number.isInteger(v) || v < 0 || v > max) fail()
  return v
}
function base(v) {
  const result = { id: id(typeof v === 'string' ? v : v.id) }
  if (v.additional_text) result.additional_text = text(v.additional_text, 2000)
  if (v.level_interval != null) {
    const interval = v.level_interval
    if (Array.isArray(interval)) {
      if (interval.length !== 2 || interval[0] > interval[1]) fail()
      result.level_interval = interval.map((n) => int(n, 100))
    } else result.level_interval = int(interval, 100)
  }
  return result
}
function chapter(v) {
  return {
    stage: int(v.stage, 7),
    clear: text(v.clear, 1200),
    boss: text(v.boss, 1200),
    steps: list(v.steps, 50).map((step) => text(step, 300)),
    skills: list(v.skills, 60).map((skill) => ({
      ...base(skill),
      support_skills: list(skill.support_skills, 12).map(base),
    })),
    passives: list(v.passives, 500).map((node) => {
      const n = base(node)
      if (n.additional_text?.length > 1000) fail()
      if (node.weapon_set != null) n.weapon_set = int(node.weapon_set, 2)
      return n
    }),
    inventory_slots: list(v.inventory_slots, 70).map((g) => {
      const gear = { inventory_id: id(g.inventory_id), additional_text: text(g.additional_text, 2500) }
      if (g.level_interval != null)
        gear.level_interval = base({ id: g.inventory_id, level_interval: g.level_interval }).level_interval
      if (g.unique_name) gear.unique_name = text(g.unique_name, 150)
      if (g.slot_x != null) gear.slot_x = int(g.slot_x, 100)
      if (g.slot_y != null) gear.slot_y = int(g.slot_y, 100)
      if (g.filter) gear.filter = text(g.filter, 180)
      return gear
    }),
  }
}
// Only author-provided guide content crosses a share boundary. No imported
// profile, external URL, account identifiers, character inventory or logs.
export function validateDraft(value) {
  if (value?.format !== format) fail()
  const chapters = list(value.chapters, 8)
    .map(chapter)
    .sort((a, b) => a.stage - b.stage)
  if (!chapters.length || new Set(chapters.map((c) => c.stage)).size !== chapters.length) fail()
  const d = {
    format,
    title: text(value.title, 160),
    author: text(value.author, 80),
    intro: text(value.intro, 32768),
    ascendancy: value.ascendancy ? id(value.ascendancy) : '',
    chapters,
  }
  if (bytes(d).length > limit) fail()
  return d
}
export const emptyChapter = (stage) => chapter({ stage })
export const blank = (stage = 0) => validateDraft({ format, chapters: [{ stage }] })
export function fromNative(build, stage) {
  if (!build?.name || !['skills', 'passives', 'inventory_slots'].some((k) => build[k]?.length)) fail()
  return validateDraft({
    format,
    title: build.name,
    author: build.author,
    intro: build.description,
    ascendancy: build.ascendancy,
    chapters: [{ ...build, stage, steps: [], clear: '', boss: '' }],
  })
}
export function template(lang) {
  return validateDraft({
    format,
    title: 'Plants Oracle',
    ascendancy: 'Druid1',
    intro: nativePlan(2, lang).description,
    chapters: stages.map((_, stage) => ({
      ...nativePlan(stage, lang),
      stage,
      clear: stage === 0 ? 'Contagion → Entangle' : 'Entangle → Thunderstorm',
      boss:
        stage === 0
          ? 'Frost Bomb → Volcano'
          : stage === 1
            ? 'Entangle → Thunderstorm → Bonestorm'
            : 'Entangle → Thunderstorm → Thrashing Vines',
    })),
  })
}
export function fromSnapshot(c, stage) {
  const d = blank(stage),
    ch = d.chapters[0]
  d.ascendancy = classes.find((a) => a.name === c.className)?.id || ''
  const index = new Map(passives.map((a) => [a.hash, a.id]))
  const start = classById.get(d.ascendancy)
  const omitted = []
  for (const hash of c.passives) {
    if (hash === start?.start || hash === start?.ascendancyStart) continue
    if (index.has(hash)) ch.passives.push({ id: index.get(hash) })
    else omitted.push('#' + hash)
  }
  const toGem = (rows) => new Map(rows.map((row) => [row.name.toLowerCase(), row.id]))
  const skills = toGem(gems),
    links = toGem(supports)
  for (const names of socketGroups(c)) {
    let skill
    for (const name of names) {
      const gem = skills.get(name.toLowerCase()),
        link = links.get(name.toLowerCase())
      if (gem && ch.skills.length < 60) {
        skill = { id: gem, support_skills: [] }
        ch.skills.push(skill)
      } else if (skill && link && skill.support_skills.length < 5) skill.support_skills.push({ id: link })
      else omitted.push(name)
    }
  }
  return { draft: validateDraft(d), omitted }
}
export function toNative(draft, stage) {
  const d = validateDraft(draft),
    c = d.chapters.find((c) => c.stage === stage)
  if (!c || !d.title.trim()) fail()
  const data = { name: d.title.trim() }
  if (d.author.trim()) data.author = d.author.trim()
  if (d.ascendancy) data.ascendancy = d.ascendancy
  const meta = c.skills.filter((s) => activeById.get(s.id)?.meta)
  const extra = meta.map((s) =>
    [
      activeById.get(s.id).name,
      ...s.support_skills.map((g) => supportById.get(g.id)?.name || g.id),
      s.additional_text,
    ]
      .filter(Boolean)
      .join(' · '),
  )
  data.description = [d.intro, c.clear, c.boss, ...extra, ...c.steps].filter(Boolean).join('\n')
  if (data.description.length > 32768) fail()
  data.skills = c.skills.filter((s) => !activeById.get(s.id)?.meta)
  data.passives = c.passives
  data.inventory_slots = c.inventory_slots.map(({ filter, ...v }) => v)
  if (!data.skills.length && !data.passives.length && !data.inventory_slots.length) fail()
  if (bytes(data).length > limit) fail()
  return data
}
export function checks(d, c) {
  const ids = c.passives.map((v) => v.id)
  const duplicate = (items) => new Set(items).size !== items.length
  return {
    missing: !d.title.trim(),
    empty:
      !c.skills.length &&
      !c.passives.length &&
      !c.inventory_slots.length &&
      !c.steps.length &&
      !c.clear &&
      !c.boss,
    duplicate:
      duplicate(ids) ||
      duplicate(c.skills.map((g) => g.id)) ||
      duplicate(c.inventory_slots.map((s) => s.inventory_id)) ||
      c.skills.some((s) => duplicate(s.support_skills.map((g) => supportById.get(g.id)?.family || g.id))),
    overflow: c.skills.some((g) => g.support_skills.length > 5),
    meta: c.skills.some((g) => activeById.get(g.id)?.meta),
    unknown: !!(
      (d.ascendancy && !classById.has(d.ascendancy)) ||
      c.skills.some((s) => !activeById.has(s.id) || s.support_skills.some((g) => !supportById.has(g.id))) ||
      c.inventory_slots.some((g) => !slots.includes(g.inventory_id)) ||
      ids.some((id) => !passiveById.has(id))
    ),
    disconnected: classById.has(d.ascendancy) ? issuesFor(d.ascendancy, ids) : [],
    noClass: !!(ids.length && !classById.has(d.ascendancy)),
  }
}
// Share the complete document, never a reference to mutable local storage.
// Strict decompression limit protects previews opened from an untrusted link.
export async function shareURL(input) {
  const stream = new Blob([bytes(validateDraft(input))])
    .stream()
    .pipeThrough(new CompressionStream('deflate'))
  const packed = new Uint8Array(await new Response(stream).arrayBuffer())
  let binary = ''
  for (let i = 0; i < packed.length; i += 16384)
    binary += String.fromCharCode(...packed.subarray(i, i + 16384))
  return home + '#build=' + btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}
export async function fromLink(input) {
  const code = input.trim().split('#build=').at(-1)
  if (!code || code.length > 750000 || !/^[\w-]+$/.test(code)) fail()
  const raw = Uint8Array.from(atob(code.replaceAll('-', '+').replaceAll('_', '/')), (x) => x.charCodeAt(0))
  const stream = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate'))
  const reader = stream.getReader(),
    decoder = new TextDecoder('utf-8', { fatal: true })
  let size = 0,
    data = ''
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.length
      if (size > limit) fail()
      data += decoder.decode(value, { stream: true })
    }
  } finally {
    await reader.cancel().catch(() => {})
  }
  return validateDraft(JSON.parse(data + decoder.decode()))
}
