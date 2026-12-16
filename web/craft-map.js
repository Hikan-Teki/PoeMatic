import { classes, passivesFor, pathFor, issuesFor } from './catalog.js'
import { icon } from './icons.js'

const clamp = (x, min, max) => Math.max(min, Math.min(max, x))
const colors = ['#806d50', '#89e3bf', '#ffca71', '#ff9e86']

// Base and ascendancy trees are far apart in the export. Give each its own viewport.
function layer(root, passives, selected, issues) {
  const nodes = [root, ...passives].map((n) => ({
    ...n,
    state: n === root || selected.has(n.id) ? (issues.has(n.id) ? 3 : 1) : 0,
  }))
  const index = new Map(nodes.map((n) => [n.hash, n]))
  const edges = []
  for (const node of nodes) {
    for (const hash of node.links) {
      const next = index.get(hash)
      if (next && (hash < node.hash || !next.links.includes(node.hash))) edges.push([node, next])
    }
  }
  for (const [a, b] of edges) {
    if (a.state === 1 && !b.state) b.near = true
    if (b.state === 1 && !a.state) a.near = true
  }
  return { root: nodes[0], nodes, edges, chosen: nodes.filter((n) => n.state), view: null }
}

function bounds(nodes) {
  const xs = nodes.map((n) => n.x)
  const ys = nodes.map((n) => n.y)
  const x0 = Math.min(...xs),
    x1 = Math.max(...xs),
    y0 = Math.min(...ys),
    y1 = Math.max(...ys)
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 }
}

function drawTarget(ctx, focus, anchor, number) {
  ctx.save()
  ctx.translate(focus.px, focus.py)
  ctx.strokeStyle = '#ffcf7c'
  ctx.lineWidth = 2
  if (anchor) {
    const dx = anchor.px - focus.px,
      dy = anchor.py - focus.py
    const length = Math.hypot(dx, dy)
    if (length > 38) {
      ctx.save()
      ctx.rotate(Math.atan2(dy, dx))
      ctx.beginPath()
      ctx.moveTo(length - anchor.r, 0)
      ctx.lineTo(21, 0)
      ctx.moveTo(27, -4)
      ctx.lineTo(21, 0)
      ctx.lineTo(27, 4)
      ctx.stroke()
      ctx.restore()
    }
  }
  ctx.shadowColor = '#ffad39'
  ctx.shadowBlur = 13
  ctx.fillStyle = '#291e10'
  ctx.beginPath()
  ctx.arc(0, 0, 14, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.shadowBlur = 0
  ctx.fillStyle = '#ffdf9c'
  if (number) {
    ctx.font = '700 12px inter, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(number, 0, 0.5, 22)
  } else {
    ctx.beginPath()
    ctx.arc(0, 0, 5, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

function renderMap(ctx, width, height, tree, route, focus, hover, locator) {
  const { x, y, z } = tree.view
  const visible = []
  ctx.clearRect(0, 0, width, height)
  for (const n of tree.nodes) {
    n.px = (n.x - x) * z + width / 2
    n.py = (n.y - y) * z + height / 2
    n.tone = n.state || (route.has(n.id) ? 2 : 0)
    n.visible = n.px >= -15 && n.py >= -15 && n.px < width + 15 && n.py < height + 15
    if (!n.visible) continue
    const base = n.kind === 'small' ? 1 : n.kind === 'keystone' ? 2 : 1.6
    n.r = n === tree.root ? 11 : base * clamp(z * 53, n.tone ? 2.7 : 1.1, 6.5)
    visible.push(n)
  }
  // Batch the connections by colour so the full 4,000+ node tree stays inexpensive to pan.
  const lines = colors.map(() => new Path2D())
  const reserved = []
  if (locator) reserved.push([width - 137, 0, width, 44])
  for (const [a, b] of tree.edges) {
    if (
      !a.visible &&
      !b.visible &&
      ((a.px < 0 && b.px < 0) ||
        (a.py < 0 && b.py < 0) ||
        (a.px > width && b.px > width) ||
        (a.py > height && b.py > height))
    )
      continue
    const tone = a.tone && b.tone ? Math.max(a.tone, b.tone) : 0
    const line = lines[tone]
    line.moveTo(a.px, a.py)
    line.lineTo(b.px, b.py)
    // Keep labels clear of the dashed path and the arrow into the target.
    if (locator && z > 0.025 && (tone === 2 || (tone && (a === focus || b === focus)))) {
      const count = Math.ceil(Math.hypot(b.px - a.px, b.py - a.py) / 10)
      for (let i = 1; i < count; i++) {
        const x = a.px + ((b.px - a.px) * i) / count,
          y = a.py + ((b.py - a.py) * i) / count
        reserved.push([x - 2, y - 2, x + 2, y + 2])
      }
    }
  }
  ctx.lineCap = 'round'
  const clarity = clamp(z * 15, 0.35, 1)
  for (let i = 0; i < lines.length; i++) {
    ctx.strokeStyle = i ? colors[i] : '#584a35'
    ctx.setLineDash(i === 2 ? [5, 4] : [])
    // Give the chosen path a soft rim without blurring thousands of individual points.
    if (i) {
      ctx.globalAlpha = 0.12
      ctx.lineWidth = 6
      ctx.stroke(lines[i])
    }
    ctx.globalAlpha = i === 0 ? clarity : 1
    ctx.lineWidth = i ? 2.3 : 1
    ctx.stroke(lines[i])
  }
  ctx.setLineDash([])
  const ring = (n, r, diamond) => {
    ctx.beginPath()
    if (diamond) {
      ctx.moveTo(n.px, n.py - r)
      ctx.lineTo(n.px + r, n.py)
      ctx.lineTo(n.px, n.py + r)
      ctx.lineTo(n.px - r, n.py)
      ctx.closePath()
    } else ctx.arc(n.px, n.py, r, 0, Math.PI * 2)
  }
  visible.sort((a, b) => a.tone - b.tone)
  for (const n of visible) {
    const { r, tone, kind } = n
    const special = kind !== 'small'
    const color = tone ? colors[tone] : n.near ? '#e4d8bb' : special ? '#c2a578' : colors[0]
    ctx.globalAlpha = tone || n === hover || n === focus ? 1 : clarity
    ctx.fillStyle = '#14110c'
    ctx.strokeStyle = color
    ctx.lineWidth = tone || n.near ? 1.8 : 1
    ring(n, r, kind === 'keystone' || kind === 'root')
    if (r < 2) ctx.fillStyle = color
    ctx.fill()
    ctx.stroke()
    if ((tone || special) && r > 2 && kind !== 'socket') {
      ctx.fillStyle = color
      ring(n, r * 0.47, kind === 'root')
      ctx.fill()
    }
    if (n === focus || n === hover) {
      ctx.strokeStyle = n === hover ? '#fff8e5' : colors[2]
      ctx.lineWidth = 1.5
      ring(n, r + 4)
      ctx.stroke()
    }
  }
  ctx.globalAlpha = 1
  if (locator && focus.visible) {
    focus.r = 16
    drawTarget(
      ctx,
      focus,
      visible.find((n) => n.id && n.id === locator.anchor),
      locator.number,
    )
  }
  // Prioritise names on the player's route. Never hide a chosen node behind another label.
  const labels = visible.filter(
    (n) =>
      (locator ? z > 0.025 && n.id && (n.id === locator.anchor || n.id === locator.landmark) : n === focus) ||
      n === tree.root ||
      (!locator && n.near && z > 0.065) ||
      ((n.kind === 'keystone' || n.kind === 'notable') && (n.tone ? z > 0.025 : z > 0.065)),
  )
  const score = (n) =>
    n.id && (n.id === locator?.landmark || n.id === locator?.anchor)
      ? 7
      : n === focus
        ? 6
        : n === tree.root
          ? 5
          : n.tone
            ? 4
            : n.kind === 'keystone'
              ? 3
              : n.kind === 'notable'
                ? 2
                : n.near
                  ? 1
                  : 0
  const distance = (n) => Math.hypot(n.px - width / 2, n.py - height / 2)
  labels.sort((a, b) => score(b) - score(a) || distance(a) - distance(b))
  const boxes = visible
    .filter(
      (n) =>
        n.tone ||
        n.near ||
        n === focus ||
        (visible.length <= 400 && n.kind !== 'small') ||
        tree.nodes.length < 100,
    )
    .map((n) => [n.px - n.r, n.py - n.r, n.px + n.r, n.py + n.r])
  boxes.push(...reserved)
  ctx.font = '600 11px inter, sans-serif'
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'
  ctx.lineJoin = 'round'
  ctx.lineWidth = 4
  ctx.strokeStyle = '#0e0b07'
  let shown = 0
  for (const n of labels) {
    if (locator && (n === focus || n.px < 0 || n.px > width || n.py < 0 || n.py > height)) continue
    if (shown >= (locator ? Math.max(3, width / 115) : Math.max(5, width / 82))) break
    const half = ctx.measureText(n.name).width / 2 + 4
    const center = clamp(n.px, half + 4, width - half - 4)
    const positions = [
      [center, n.py + n.r + 15],
      [center, n.py - n.r - 15],
      [n.px - n.r - half - 4, n.py],
      [n.px + n.r + half + 4, n.py],
    ]
    if (locator && n.py < focus.py) positions.reverse()
    for (const [left, top] of positions) {
      if (top < 10 || top > height - 10 || left < half || left > width - half) continue
      if (
        boxes.some(([x0, y0, x1, y1]) => x0 < left + half && x1 > left - half && y0 < top + 9 && y1 > top - 9)
      )
        continue
      ctx.fillStyle = n === focus ? colors[2] : n.tone ? colors[n.tone] : '#ddceae'
      ctx.strokeText(n.name, left, top)
      ctx.fillText(n.name, left, top)
      boxes.push([left - half, top - 9, left + half, top + 9])
      shown++
      break
    }
  }
  return visible
}

export function mountTree(element, { classId, ids = [], focusId, onPick, tr, locator }) {
  const c = classes.find((item) => item.id === classId)
  const t = (turkish, english) => (tr ? turkish : english)
  element.replaceChildren()
  if (!c) {
    element.textContent = t('Pasif ağacı için bir sınıf seç.', 'Select a class to see its passive tree.')
    return () => {}
  }
  const all = passivesFor(classId)
  const selected = new Set(ids),
    issues = new Set(locator ? [] : issuesFor(classId, ids))
  const base = layer(
    { name: c.base, kind: 'root', hash: c.start, x: c.x, y: c.y, links: [] },
    all.filter((n) => !n.ascendancy),
    selected,
    issues,
  )
  const asc = layer(
    { name: c.name, kind: 'root', hash: c.ascendancyStart, x: c.ascendancyX, y: c.ascendancyY, links: [] },
    all.filter((n) => n.ascendancy),
    selected,
    issues,
  )
  const focus =
    focusId && (asc.nodes.find((n) => n.id === focusId) || base.nodes.find((n) => n.id === focusId))
  const preview = (n) => new Set(n?.id ? pathFor(classId, ids, n.id) : [])
  const initialRoute = locator?.planned ?? preview(focus)
  let route = initialRoute
  let tree = focus?.ascendancy ? asc : base
  let width, height, visible, frame, hover
  const events = new AbortController()
  const on = (el, event, fn) => el.addEventListener(event, fn, { signal: events.signal })
  function make(parent, tag, cls, text) {
    const el = document.createElement(tag)
    el.className = cls
    if (text) el.textContent = text
    parent.append(el)
    return el
  }
  const box = make(element, 'div', 'pm-map')
  const header = make(box, 'div', 'pm-map-tools')
  const switches = make(header, 'div', 'pm-map-tabs')
  const tools = make(header, 'div', 'pm-map-buttons')
  function button(parent, title, action, glyph) {
    const b = make(parent, 'button', '')
    b.type = 'button'
    b.title = title
    b.setAttribute('aria-label', title)
    if (glyph) b.innerHTML = icon(glyph, 16)
    on(b, 'click', action)
    return b
  }
  if (!locator)
    for (const section of [base, asc]) {
      section.button = button(switches, section.root.name, () => {
        tree = section
        point(null)
        if (!tree.view) fit()
        draw()
      })
      make(section.button, 'span', '', section.root.name)
      make(section.button, 'small', '', String(section.chosen.length - 1))
    }
  button(tools, t('Uzaklaştır', 'Zoom out'), () => zoom(0.72), 'Minus')
  button(tools, t('Yakınlaştır', 'Zoom in'), () => zoom(1.4), 'Plus')
  button(
    tools,
    locator ? t('Hedefi ortala', 'Center target') : t('Rotayı ortala', 'Fit route'),
    () => fit(),
    'Crosshair',
  )
  button(tools, t('Ağacın tamamı', 'Show full tree'), () => fit(true), 'Orbit')
  const stage = make(box, 'div', 'pm-map-stage')
  const canvas = make(stage, 'canvas', '')
  canvas.tabIndex = 0
  canvas.setAttribute(
    'aria-label',
    t(
      'Pasif ağacı. Ok tuşlarıyla gez, Enter ile önizle. Artı ve eksi ile yakınlaştır veya uzaklaştır.',
      'Passive tree. Navigate with the arrow keys, preview with Enter. Press plus or minus to zoom.',
    ),
  )
  const ctx = canvas.getContext('2d')
  const tip = make(stage, 'div', 'pm-map-tooltip')
  tip.hidden = true
  const title = make(tip, 'b', '')
  const detail = make(tip, 'small', '')
  const effect = make(tip, 'small', 'pm-effect')
  const footer = make(box, 'div', 'pm-map-status')
  if (locator) make(footer, 'span', 'pm-map-target', t('Hedef', 'Target'))
  if (!locator || locator.showAllocated)
    make(footer, 'span', 'pm-map-picked', locator ? t('Karakterde', 'Allocated') : t('Seçili', 'Selected'))
  const cost = make(footer, 'span', 'pm-map-route')
  const info = make(footer, 'span', 'pm-map-info')
  info.setAttribute('role', 'status')
  const types = {
    small: t('Küçük pasif', 'Small passive'),
    notable: t('Önemli pasif', 'Notable'),
    keystone: t('Kilit pasif', 'Keystone'),
    socket: t('Mücevher yuvası', 'Jewel socket'),
  }
  const describe = (n) =>
    n.kind === 'root'
      ? t('Başlangıç', 'Start')
      : locator
        ? n === focus
          ? t('Hedef', 'Target')
          : n.state
            ? t('Karakterde', 'Allocated')
            : route.has(n.id)
              ? t('Plan', 'Plan')
              : ''
        : n.state === 3
          ? t('Bağlantı eksik', 'Disconnected')
          : n.state
            ? t('Seçili', 'Selected')
            : route.size
              ? '+' + route.size + t(' puan', route.size === 1 ? ' point' : ' points')
              : t('Rota bulunamadı', 'No path')
  function draw() {
    cancelAnimationFrame(frame)
    visible = renderMap(ctx, width, height, tree, route, focus, hover, locator)
    for (const group of [base, asc]) group.button?.setAttribute('aria-pressed', String(group === tree))
    const current = hover || (tree.nodes.includes(focus) ? focus : null)
    cost.textContent = locator ? 'Plan' : t('Rota', 'Path') + (route.size ? ' +' + route.size : '')
    info.textContent = current
      ? current.name + ' · ' + describe(current)
      : t('Sürükle · Noktaya tıkla', 'Drag to pan · Click to preview')
    info.title = info.textContent
    tip.hidden = !hover
    if (hover) {
      title.textContent = hover.name
      detail.textContent = [types[hover.kind], describe(hover)].filter(Boolean).join(' · ')
      effect.textContent = (hover.stats || []).slice(0, 3).join(' · ')
      tip.style.left = clamp(hover.px - tip.offsetWidth / 2, 5, width - tip.offsetWidth - 5) + 'px'
      const above = hover.py - tip.offsetHeight - 20
      tip.style.top = clamp(above > 5 ? above : hover.py + 20, 5, height - tip.offsetHeight - 5) + 'px'
    }
  }
  function refresh() {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(draw)
  }
  function point(n) {
    if (n === hover) return
    hover = n
    route = !locator && hover?.id ? preview(hover) : initialRoute
    canvas.style.cursor = hover?.id ? 'pointer' : 'grab'
    refresh()
  }
  const scale = (extent) => Math.min((width - 46) / (extent.w || 1), (height - 54) / (extent.h || 1))
  function fit(overview = false) {
    point(null)
    if (locator && !overview) {
      const context = tree.nodes.filter((n) => n.id && (n.id === locator.anchor || n.id === locator.landmark))
      const zx = (width / 2 - 27) / Math.max(1, ...context.map((n) => Math.abs(n.x - focus.x)))
      const zy =
        (height / 2 - Math.min(35, height * 0.14)) /
        Math.max(1, ...context.map((n) => Math.abs(n.y - focus.y)))
      tree.view = { x: focus.x, y: focus.y, z: clamp(Math.min(zx, zy), height < 190 ? 0.065 : 0.095, 0.21) }
      draw()
      return
    }
    const target = tree.nodes.filter((n) => n.state || n === focus || initialRoute.has(n.id))
    const area = bounds(overview || tree === asc ? tree.nodes : target)
    const start = tree === base && !overview && target.length === 1
    if (start) {
      // The first two paths usually lead away from the centre of the atlas.
      area.x += tree.root.x * 0.52
      area.y += tree.root.y * 0.52
    }
    tree.view = { x: area.x, y: area.y, z: Math.min(scale(area), start ? 0.073 : 0.25) }
    draw()
  }
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h || (w === width && h === height)) return
    width = w
    height = h
    const ratio = Math.min(2.5, window.devicePixelRatio || 1)
    canvas.width = Math.round(width * ratio)
    canvas.height = Math.round(height * ratio)
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    for (const section of [base, asc]) {
      section.area = bounds(section.nodes)
      section.view = null
    }
    fit()
  }
  function zoom(factor, x = width / 2, y = height / 2, dx = 0, dy = 0) {
    const v = tree.view
    const z = clamp(v.z * factor, Math.min(scale(tree.area), 0.25), 0.45)
    const mid = (a, offset, delta, length) =>
      clamp(a + offset / v.z - (offset + delta) / z, -length / 2, length / 2)
    v.x = tree.area.x + mid(v.x - tree.area.x, x - width / 2, dx, tree.area.w)
    v.y = tree.area.y + mid(v.y - tree.area.y, y - height / 2, dy, tree.area.h)
    v.z = z
    point(null)
    refresh()
  }
  function coords(e) {
    const r = canvas.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }
  function hit({ x, y }, touch = false) {
    let best = null,
      distance = Infinity
    for (const n of visible) {
      const d = Math.hypot(x - n.px, y - n.py)
      if (d < distance && d <= Math.max(n.r + 4, touch ? 15 : 8)) {
        distance = d
        best = n
      }
    }
    return best
  }
  on(canvas, 'wheel', (e) => {
    if (e.shiftKey || !tree.view) return
    e.preventDefault()
    const { x, y } = coords(e)
    zoom(Math.exp(-clamp(e.deltaY * (e.deltaMode ? 20 : 1), -170, 170) / 420), x, y)
  })
  const pointers = new Map()
  let press
  function position() {
    const [a, b] = pointers.values()
    if (!b) return { ...a, size: 1 }
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, size: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) }
  }
  on(canvas, 'pointerdown', (e) => {
    if (e.button !== 0 || !tree.view) return
    canvas.setPointerCapture(e.pointerId)
    const p = coords(e)
    pointers.set(e.pointerId, p)
    press = pointers.size === 1 ? p : null
  })
  on(canvas, 'pointermove', (e) => {
    const p = coords(e)
    if (!pointers.has(e.pointerId)) {
      if (!pointers.size && visible) point(hit(p))
      return
    }
    if (press && Math.hypot(p.x - press.x, p.y - press.y) < 4) return
    press = null
    const before = position()
    pointers.set(e.pointerId, p)
    const after = position()
    zoom(after.size / before.size, before.x, before.y, after.x - before.x, after.y - before.y)
  })
  function end(e) {
    if (!pointers.delete(e.pointerId)) return
    const node = press && e.type === 'pointerup' && hit(coords(e), e.pointerType === 'touch')
    press = null
    if (node?.id) locator ? point(node) : onPick(node.id)
  }
  on(canvas, 'pointerup', end)
  on(canvas, 'pointercancel', end)
  on(canvas, 'lostpointercapture', end)
  on(canvas, 'pointerleave', () => point(null))
  on(canvas, 'blur', () => point(null))
  on(canvas, 'keydown', (e) => {
    if (e.altKey || e.metaKey || e.ctrlKey || !tree.view) return
    const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
    const current = hover || (tree.nodes.includes(focus) ? focus : tree.root)
    if (dir) {
      let next,
        score = Infinity
      for (const n of tree.nodes) {
        const dx = n.x - current.x,
          dy = n.y - current.y
        const forward = dir[0] * dx + dir[1] * dy
        const d = Math.hypot(dx, dy) + Math.abs(dir[0] * dy - dir[1] * dx) * 2
        if (forward > 0 && d < score) {
          next = n
          score = d
        }
      }
      if (next) {
        if (next.px < 30 || next.py < 30 || next.px > width - 30 || next.py > height - 30) {
          tree.view.x = next.x
          tree.view.y = next.y
        }
        point(next)
      }
    } else if (e.key === 'Enter' || e.key === ' ') {
      if (current.id) locator ? point(current) : onPick(current.id)
    } else if (e.key === '+' || e.key === '=') zoom(1.4)
    else if (e.key === '-') zoom(0.72)
    else if (e.key === 'Home') fit()
    else if (e.key === 'End') fit(true)
    else if (e.key === 'Escape' && hover && !locator) point(null)
    else return
    e.preventDefault()
    e.stopPropagation()
  })
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  resize()
  return () => {
    events.abort()
    observer.disconnect()
    cancelAnimationFrame(frame)
    box.remove()
  }
}
