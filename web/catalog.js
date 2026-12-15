import { skillRows, supportRows, classes, passiveRows, overrides, statLines } from './catalog-data.js'

export { classes }
export const gems = skillRows.map(([name, id, tier, type, meta]) => ({
  name,
  id,
  tier,
  type,
  meta,
  family: '',
}))
export const supports = supportRows.map(([name, id, tier, family]) => ({
  name,
  id,
  tier,
  type: 'Support',
  meta: false,
  family,
}))
const statsFrom = (indices) => indices.map((index) => statLines[index])
export const passives = passiveRows.map(
  ([name, id, hash, links, x, y, kind, indices, ascendancy = '', requires = []]) => ({
    name,
    id,
    hash,
    links,
    x,
    y,
    kind,
    stats: statsFrom(indices),
    ascendancy,
    requires,
  }),
)
const byId = new Map(passives.map((node) => [node.id, node]))
const byHash = new Map(passives.map((node) => [node.hash, node]))
const getClass = (id) => classes.find((c) => c.id === id)
const inBranch = (c, node) => !node.ascendancy || node.ascendancy === c.branch
const allowed = (c, node) =>
  node && inBranch(c, node) && node.requires.every((hash) => inBranch(c, byHash.get(hash)))

// Class overrides can change names and stats while retaining the same position and planner ID.
const views = new Map()
export function passivesFor(classId) {
  if (views.has(classId)) return views.get(classId)
  const c = getClass(classId)
  if (!c) return []
  const changes = new Map()
  for (const [key, hash, name, indices] of overrides) {
    if (key === c.base || key === classId) changes.set(hash, { name, stats: statsFrom(indices) })
  }
  const view = passives
    .filter((node) => allowed(c, node))
    .map((node) => {
      const change = changes.get(node.hash)
      const ascendancy = node.ascendancy ? classId : ''
      return !change && ascendancy === node.ascendancy ? node : { ...node, ...change, ascendancy }
    })
  views.set(classId, view)
  return view
}

const unlocked = (node, reached) => node.requires.every((hash) => reached.has(hash))
function reachable(c, ids) {
  const reached = new Set([c.start, c.ascendancyStart])
  // Accept imported files in any order. Recheck locked branches after their prerequisites connect.
  const pending = new Set()
  for (const id of ids) {
    const node = byId.get(id)
    if (allowed(c, node)) pending.add(node)
  }
  let before
  do {
    before = reached.size
    for (const node of pending) {
      if (unlocked(node, reached) && node.links.some((hash) => reached.has(hash))) {
        reached.add(node.hash)
        pending.delete(node)
      }
    }
  } while (before !== reached.size && pending.size)
  return reached
}

// Returns native passive IDs outside the connected class tree, including unknown IDs.
export function issuesFor(classId, selectedIds) {
  const c = getClass(classId)
  const ids = [...new Set(selectedIds)]
  if (!c) return ids
  const reached = reachable(c, ids)
  return ids.filter((id) => !reached.has(byId.get(id)?.hash))
}

// Search backwards to the nearest connected node. Exclude locked shortcuts and other class starts.
function bridge(c, reached, target) {
  const queue = [target]
  const next = new Map([[target.hash, null]])
  for (let i = 0; i < queue.length; i++) {
    const node = queue[i]
    for (const hash of node.links) {
      if (reached.has(hash)) {
        const path = []
        for (let step = node; step; step = next.get(step.hash)) path.push(step)
        return path
      }
      if (next.has(hash)) continue
      const previous = byHash.get(hash)
      if (!allowed(c, previous) || !unlocked(previous, reached)) continue
      next.set(hash, node)
      queue.push(previous)
    }
  }
  return []
}

// Missing native IDs in allocation order, including the target. Does not mutate a saved build.
export function pathFor(classId, selectedIds, targetId) {
  const c = getClass(classId)
  if (!c) return []
  const ids = new Set(selectedIds)
  const reached = reachable(c, ids)
  const path = []
  const visiting = new Set()
  function add(node) {
    if (!allowed(c, node) || visiting.has(node.hash)) return false
    if (reached.has(node.hash)) return true
    visiting.add(node.hash)
    for (const hash of node.requires) {
      if (!add(byHash.get(hash))) return false
    }
    visiting.delete(node.hash)
    if (reached.has(node.hash)) return true
    const steps = bridge(c, reached, node)
    for (const step of steps) {
      reached.add(step.hash)
      if (!ids.has(step.id)) path.push(step.id)
    }
    return steps.length > 0
  }
  return add(byId.get(targetId)) ? path : []
}
