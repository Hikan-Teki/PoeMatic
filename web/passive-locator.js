import { classes, passives, passivesFor } from './catalog.js'
import { mountTree } from './craft-map.js'
import { icon } from './icons.js'

const baseNodes = new Map(passives.map((node) => [node.hash, node]))
const indexed = new Map()

// Use the game's numeric hashes throughout. Class overrides affect names and stats.
// Older saved plans have hashes but no class field. Use an unambiguous branch
// in that plan or the class of a linked character, never a name search.
export function locatorRoute(classId, hashes, steps, character) {
  let cls = classes.find((c) => c.id === classId)
  if (!cls && !classId) {
    const branches = new Set(hashes.map((hash) => baseNodes.get(hash)?.ascendancy).filter(Boolean))
    const matches = classes.filter((c) =>
      branches.size ? branches.size === 1 && branches.has(c.branch) : c.name === character?.className,
    )
    if (matches.length === 1) cls = matches[0]
  }
  if (!cls) return null
  if (!indexed.has(cls.id)) indexed.set(cls.id, new Map(passivesFor(cls.id).map((node) => [node.hash, node])))
  const index = indexed.get(cls.id)
  const allocated = new Set(character?.passives || [])
  return {
    cls,
    steps,
    index,
    allocated,
    nodes: hashes.map((hash) => index.get(hash)),
    ids: [...allocated].map((hash) => index.get(hash)?.id).filter(Boolean),
  }
}

export function locateNode(route, i) {
  const node = route?.nodes[i]
  if (!node) return null
  const { nodes, steps, allocated, index } = route
  const step = steps[i]
  const sameTree = (n) => n && n.ascendancy === node.ascendancy
  const adjacent = (n) => sameTree(n) && node.links.includes(n.hash)
  const previous = nodes.slice(0, i).reverse()
  const anchor =
    previous.find((n) => adjacent(n) && allocated.has(n.hash)) ||
    node.links.map((hash) => index.get(hash)).find((n) => sameTree(n) && allocated.has(n.hash)) ||
    previous.find(adjacent)
  const goal = nodes[step?.destination]
  const planned = new Set(
    nodes
      .slice(0, (step?.destination ?? i) + 1)
      .filter(sameTree)
      .map((n) => n.id),
  )
  const named = (n) => sameTree(n) && (n.kind === 'notable' || n.kind === 'keystone')
  let landmark = named(goal) ? goal : named(node) ? node : null
  if (!landmark) {
    let nearest = Infinity
    for (const n of index.values()) {
      if (!named(n)) continue
      const distance = Math.hypot(n.x - node.x, n.y - node.y)
      if (distance < nearest) {
        nearest = distance
        landmark = n
      }
    }
  }
  return { node, step, anchor, planned, landmark }
}

function direction(node, anchor, anchorStep, T) {
  const angle = Math.atan2(node.y - anchor.y, node.x - anchor.x)
  const i = (Math.round((angle * 4) / Math.PI) + 8) % 8
  const tr = [
    'sağında',
    'sağ altında',
    'altında',
    'sol altında',
    'solunda',
    'sol üstünde',
    'üstünde',
    'sağ üstünde',
  ]
  const en = [
    'Right of',
    'Below and right of',
    'Below',
    'Below and left of',
    'Left of',
    'Above and left of',
    'Above',
    'Above and right of',
  ]
  if (anchor.name === node.name && /^(?:\d+\. puan|Point \d+)$/.test(anchorStep?.label))
    return T(anchorStep.label + 'ın ' + tr[i], en[i] + ' ' + anchorStep.label)
  return T(anchor.name + ' düğümünün ' + tr[i], en[i] + ' ' + anchor.name)
}

// Read-only context for a single planned point. Moving between points here
// never advances a checklist or edits a draft.
export function mountLocator(element, route, start, { T, E, copy }) {
  let disposeTree
  let current = start
  function draw(index) {
    const location = locateNode(route, index)
    if (!location) return
    disposeTree?.()
    current = index
    const { node, step, anchor, planned, landmark } = location
    const label = step?.label || T('Pasif', 'Passive')
    const branch = node.ascendancy ? route.cls.name : route.cls.base
    const prev = route.nodes.findLastIndex((n, i) => n && i < current)
    const next = route.nodes.findIndex((n, i) => n && i > current)
    const nav = (i, title, glyph) =>
      `<button type="button" title="${title}" aria-label="${title}" data-step="${i}" ${i === -1 ? 'disabled' : ''}>${icon(glyph, 16)}</button>`
    element.dataset.hash = String(node.hash)
    element.innerHTML = `<div class="locator-head"><div>
      <div class="locator-meta">${E(branch)} <i></i> ${E(label)}${route.allocated.has(node.hash) ? ' · ' + T('Karakterde', 'Allocated') : ''}</div>
      <h2>${E(node.name)}</h2></div>
      <div class="locator-nav">${nav(prev, T('Önceki pasif', 'Previous passive'), 'ChevronLeft')}${nav(next, T('Sonraki pasif', 'Next passive'), 'ChevronRight')}</div>
    </div>
    <div class="locator-stats">${node.stats.map(E).join('<br>')}</div>
    ${anchor ? `<div class="locator-direction">${icon('Waypoints', 14)}${E(direction(node, anchor, route.steps[route.nodes.indexOf(anchor)], T))}</div>` : ''}
    <div class="locator-map"></div>
    ${
      landmark
        ? `<button type="button" class="locator-copy" title="${T('Ağaçta aramak için adı kopyala', 'Copy the name for in-game search')}">
      ${icon('Search', 16)}<span><small>${T('Oyunda aramak için kopyala', 'Copy for in-game search')}</small><b>${E(landmark.name)}</b></span>${icon('Copy', 15)}</button>`
        : ''
    }`
    element.querySelector('.locator-copy')?.addEventListener('click', async (event) => {
      const caption = event.currentTarget.querySelector('small')
      if (await copy(landmark.name)) caption.textContent = T('Kopyalandı', 'Copied')
    })
    for (const button of element.querySelectorAll('[data-step]')) {
      button.addEventListener('click', () => {
        const direction = Number(button.dataset.step) > current ? 1 : 0
        draw(Number(button.dataset.step))
        element.querySelectorAll('[data-step]')[direction]?.focus({ preventScroll: true })
      })
    }
    disposeTree = mountTree(element.querySelector('.locator-map'), {
      classId: route.cls.id,
      ids: route.ids,
      focusId: node.id,
      tr: T(true, false),
      locator: {
        planned,
        anchor: anchor?.id,
        landmark: landmark?.id,
        number: step?.label?.match(/\d+/)?.[0],
        showAllocated: route.ids.length > 0,
      },
    })
  }
  draw(start)
  return () => disposeTree?.()
}
