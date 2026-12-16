import { icon as I } from './icons.js'
import { quests } from './quests.js'
import { story } from './story.js'
import {
  ascend,
  limits,
  targets,
  skillSet,
  nativePlan,
  tradeURL,
  inspectPlan,
  passiveDirections,
  stages,
  stageNames,
  repo,
  leagues,
} from './plan.js'
import { oracle, route } from './ids.js'
import { parseCharacter, parsePob } from './snapshot.js'
import { areaInfo, readLog } from './log.js'
import { campaignTarget } from './zone-route.js'
import { createCraft } from './craft.js'
import { createCompare } from './compare.js'
import { locatorRoute, mountLocator } from './passive-locator.js'

const $ = (id) => document.getElementById(id)
const app = $('app'),
  dialog = $('dialog'),
  host = window.chrome?.webview
const storageKey = 'poematic:1'
const fresh = () => ({
  stage: 2,
  zones: { a3: 'run-kopec' },
  checked: {},
  custom: [],
  note: '',
  level: 0,
  league: 0,
})
let db, lastSaved, requestedProfile, sessionPlan
let detached = false,
  seq = 0,
  sourcePlan = null,
  syncedAt = '',
  stale = false
function stopCompanion() {
  stale = false
  if (detached) return
  detached = true
  seq++
  host?.postMessage('companion-stop')
}
try {
  lastSaved = localStorage.getItem(storageKey)
  db = JSON.parse(lastSaved)
} catch {}
if (!db?.profiles?.[db.active])
  db = {
    lang: navigator.language.startsWith('tr') ? 'tr' : 'en',
    active: 0,
    profiles: [{ ...fresh(), name: 'Oracle' }],
  }
let p = db.profiles[db.active],
  tab = 'guide',
  section = 'story',
  mini = Boolean(host && window.poeMaticStartMini),
  passAvailable = false,
  passClicks = false,
  hudOpacity = 88,
  boss = false,
  openSkill = '',
  noticeTimer
let oauth = 'unavailable',
  characters = [],
  character = null,
  log = null,
  watch = null,
  fileMode = '',
  busy = false
let desktopZones = false,
  zoneSubscription = 0,
  zoneState = 'off',
  detectedRoute = null,
  pendingRoute = null,
  townPreview = null,
  newArea = false,
  zoneDirty = false
const T = (tr, en) => (db.lang === 'tr' ? tr : en)
const E = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  )
const t = (entry) => E(entry[db.lang])
const stage = () => stages[p.stage]
const act = () => stageNames[p.stage]
const ms = () => story[stage()] ?? []
const qs = () => quests[stage()]
const zone = () => ms().find((m) => m.id === (townPreview ?? p.zones[stage()])) ?? ms()[0]
const steps = (m) => [
  ...m.steps.map((step, i) => ({ ...step, id: m.id + '-' + i })),
  ...p.custom.filter((c) => c.zone === m.id).map((c) => ({ id: c.id, tr: c.text, en: c.text })),
]
const count = (items) => items.filter((k) => p.checked[k.id]).length
const checks = () => [...ms().flatMap(steps), ...qs()]
const iconBtn = (a, icon, title, cls = '') =>
  `<button data-a="${a}" class="icon ${cls}" title="${E(title)}" aria-label="${E(title)}">${I(icon)}</button>`
const btn = (a, text, icon = '', cls = 'btn') =>
  `<button data-a="${a}" class="${cls}">${icon ? I(icon, 16) : ''}${text}</button>`
const link = (url, text, cls = 'textlink') =>
  `<a class="${cls}" href="${E(url)}" target="_blank" rel="noreferrer noopener">${text} ${I('ArrowUpRight', 15)}</a>`
const art = (kind = 'magic') => `<span aria-hidden="true" class="art ${kind}"></span>`
const txt = (tr, en) => `<p>${T(tr, en)}</p>`
const mark = (id, desc, extra = '') =>
  `<label class="check ${p.checked[id] ? 'done' : ''}"><input type="checkbox" data-key="${E(id)}" ${p.checked[id] ? 'checked' : ''}><span class="box">${I('Check', 14)}</span><span>${desc}${extra}</span></label>`
const locations = []
let disposeLocator
function passiveMark(key, html, tree, index) {
  const node = tree?.nodes[index]
  if (!node) return mark(key, html)
  const ref = locations.push({ tree, index }) - 1
  const title = T('Pasif ağacında göster', 'Show on passive tree')
  const check = T('İşaretle', 'Mark complete') + ' · ' + node.name
  return `<div class="check locate-row ${p.checked[key] ? 'done' : ''}">
    <label class="locate-check"><input type="checkbox" aria-label="${E(check)}" data-key="${E(key)}" ${p.checked[key] ? 'checked' : ''}><span class="box">${I('Check', 14)}</span></label>
    <button type="button" data-a="locate:${ref}" class="locate-link" title="${title}" aria-haspopup="dialog">
      <span>${html}</span>${I('Crosshair', 16)}
    </button></div>`
}
function openLocation(ref) {
  if (!ref) return
  modal(T('Pasif ağacı', 'Passive tree'), '<section class="passive-locator"></section>')
  disposeLocator = mountLocator(dialog.querySelector('.passive-locator'), ref.tree, ref.index, { T, E, copy })
}
function clearLocation() {
  disposeLocator?.()
  disposeLocator = null
}
let locationDirty = false
dialog.addEventListener('close', () => {
  if (dialog.open) return
  clearLocation()
  if (locationDirty) {
    locationDirty = false
    render()
  }
})
const bar = (n, total) =>
  `<progress value="${n}" max="${total || 1}" aria-label="${T('İlerleme', 'Progress')}"></progress>`
const labelDone = (items) => `<span class="counter">${count(items)} <em>/ ${items.length}</em></span>`
const planBtn = () => btn('native', '.build ' + T('indir', 'download'), 'Download')
const tabs = () => [
  ['guide', 'Compass', T('Rehber', 'Guide')],
  ['skills', 'Gem', T('Beceriler', 'Skills')],
  ['passives', 'Waypoints', T('Pasifler', 'Passives')],
  ['gear', 'Shield', T('Ekipman', 'Gear')],
  ['profile', 'UserRound', T('Karakter', 'Character')],
  ['craft', 'Hammer', T('Build oluştur', 'Craft a build')],
]
const compare = createCompare({
  T,
  E,
  btn,
  iconBtn,
  link,
  copy,
  toast,
  character: () => character,
  league: () => leagues[p.league],
  redraw: render,
})
const studio = createCraft({
  T,
  E,
  btn,
  iconBtn,
  link,
  mark,
  passiveMark,
  toast,
  modal,
  download,
  copy,
  redraw: render,
  profile: () => p,
  context: () => ({ character, native: sourcePlan, inStudio: tab === 'craft' }),
  go(next, opts = {}) {
    if (opts.remove)
      for (const q of db.profiles) {
        if (q.following === opts.remove) delete q.following
        for (const key in q.checked) if (key.startsWith('cf-' + opts.remove + '-')) delete q.checked[key]
      }
    if (opts.follow) {
      p.following = opts.follow
      changeStage(opts.stage)
    } else if (opts.follow === '') delete p.following
    tab = next
    save()
    render()
    window.scrollTo(0, 0)
  },
})
function toast(message) {
  $('toast').textContent = message
  clearTimeout(noticeTimer)
  $('toast').className = 'show'
  noticeTimer = setTimeout(() => ($('toast').className = ''), 3400)
}
function save() {
  try {
    if (localStorage.getItem(storageKey) !== lastSaved) {
      return modal(
        T('Başka pencerede değişti', 'Changed in another window'),
        txt(
          'Bu penceredeki son işlem kaydedilmedi. En yeni kaydı yükle.',
          'The latest edit in this window was not saved. Reload the most recent version.',
        ) + btn('reload', T('Yenile', 'Reload'), 'RefreshCw'),
      )
    }
    const next = JSON.stringify(db)
    if (next !== lastSaved) {
      localStorage.setItem(storageKey, next)
      lastSaved = next
    }
  } catch {
    toast(
      T('Depolama dolu veya kapalı. İlerlemeyi dışa aktar.', 'Storage full or disabled. Export progress.'),
    )
  }
}
function select(action, values, index, title, cls = '') {
  return `<select data-select="${action}" aria-label="${E(title)}" class="${cls}">${values.map((n, i) => `<option value="${i}" ${i === index ? 'selected' : ''}>${E(n)}</option>`).join('')}</select>`
}
function miniNav() {
  const choices = tabs()
  const pick = (action, options, current, label) =>
    `<label class="hud-choice"><span>${E(options[current])}</span>${I('ChevronDown', 13)}${select(action, options, current, label)}</label>`
  return `<div class="minihead">${pick('stage', stageNames, p.stage, 'Act')}<i></i>${pick(
    'tab',
    choices.map((x) => x[2]),
    choices.findIndex(([k]) => k === tab),
    T('Sayfa', 'Page'),
  )}</div>`
}
function header() {
  const nav = tabs()
    .map(([key, icon, name]) => btn('tab:' + key, name, icon, 'navitem ' + (key === tab ? 'active' : '')))
    .join('')
  const canLock = host && mini && passAvailable
  const lockTitle = T('Tıklamaları oyuna geçir', 'Pass clicks to the game') + ' · Ctrl + Shift + F10'
  return `<header><div class="wrap top${passClicks ? ' pass-active' : ''}">
    ${
      canLock
        ? `<div class="pass-hint" role="status">${I('LockKeyhole', 17)}
      <span>${T('Tıklamalar oyuna gider', 'Clicks go to the game')}<small>${T('Kilidi aç', 'Unlock')}</small></span>
      <kbd>Ctrl + Shift + F10</kbd></div>`
        : ''
    }
    ${mini ? miniNav() : `<button class="brand" data-a="tab:guide"><img src="./pm.svg" alt="PM">PoeMatic</button><nav>${nav}</nav>`}
    <div class="actions">
    ${canLock ? iconBtn('toggle-pass', 'LockKeyhole', lockTitle, 'pass-control') : ''}
    ${mini ? iconBtn('mini', 'PanelRightOpen', T('Genişlet', 'Expand'), 'mini-btn') : btn('mini', `<span>${T('Mini mod', 'Mini mode')}</span>`, 'PanelRightClose', 'btn mini-btn')}
    ${btn('language', db.lang.toUpperCase(), '', 'lang')}
    ${iconBtn('settings', 'Settings2', T('Ayarlar ve profiller', 'Settings and profiles'))}</div>
 </div></header>`
}
function banner() {
  return `<section class="banner${tab === 'guide' ? '' : ' banner-compact'}">
    <div class="buildname"><div class="eyebrow">${I('Leaf', 16)} DRUID <i></i> ORACLE </div>
    <h1>Plants Oracle</h1>
    <div class="metas"><button data-a="patch" class="patch">${I('Sparkles', 14)} PoE 2 · 1.0 ${I('ChevronRight', 13)}</button>
    <button class="profilebutton" data-a="settings">${I('CircleUserRound', 16)} ${E(p.name)}${character?.level || p.level ? ' · Lv. ' + (character?.level || p.level) : ''} ${I('ChevronDown', 13)}</button></div></div>
    <div class="banner-side">${btn('import', T('Build aç', 'Open build'), 'FileUp', 'btn glass')}</div>
  </section>
  ${campaignStages()}`
}
function campaignStages() {
  return `<div class="stagebar">${stageNames.map((v, i) => `<button data-a="stage:${i}" class="${i === p.stage ? 'selected' : ''}" ${i === p.stage ? 'aria-current="step"' : ''}><span class="diamond"></span>${v}</button>`).join('')}</div>`
}
function storyContent() {
  const m = zone()
  if (!m) return rewardContent()
  const list = ms(),
    pos = list.indexOf(m),
    items = steps(m),
    done = count(items)
  if (mini) {
    const showStep = (s) => mark(s.id, t(s))
    const remaining = items.filter((s) => !p.checked[s.id])
    const completed = items.filter((s) => p.checked[s.id])
    const location = list.map((a, i) => `${i + 1}. ${a.zone}  (${count(steps(a))}/${steps(a).length})`)
    return `<div class="area hud-story">
      <div class="hud-heading">
        ${pos > 0 || p.stage > 0 ? iconBtn('prev', 'ChevronLeft', T('Önceki bölge', 'Previous zone')) : '<i></i>'}
        <div class="picker"><h2>${E(m.zone)}</h2>${I('ChevronDown', 14)}${select('zone', location, pos, T('Bölge seç', 'Choose zone'))}</div>
        ${labelDone(items)}
        ${iconBtn('next', 'ChevronRight', T('Sonraki bölge', 'Next zone'))}
      </div>
      <div class="hud-rule">${bar(done, items.length)}<i></i></div>
      <div class="steps">${remaining.map(showStep).join('')}
      ${done ? `<details class="hud-done"><summary>${I('CheckCheck', 15)}${T('Tamamlananlar', 'Completed')} · ${done}${I('ChevronDown', 13)}</summary>${completed.map(showStep).join('')}</details>` : ''}</div>
      <div class="row spread endrow">
        ${btn('checkzone', T(remaining.length ? 'Tümünü işaretle' : 'İşaretleri kaldır', remaining.length ? 'Check all' : 'Uncheck all'), 'CheckCheck', 'textlink')}
        ${btn('next', T('Sonraki bölge', 'Next zone') + I('ArrowRight', 14), '', 'textlink')}
      </div></div>`
  }
  return `<div class="area">
  <div class="row spread">
    <div class="eyebrow">${I('MapPin', 15)} ${act()} <i></i> ${T('Bölge', 'Zone')} ${pos + 1}/${list.length}</div>
    <div class="row tiny">${pos > 0 || p.stage > 0 ? iconBtn('prev', 'ChevronLeft', T('Önceki bölge', 'Previous zone'), 'border') : ''}${iconBtn('next', 'ChevronRight', T('Sonraki bölge', 'Next zone'), 'border')}</div>
  </div>
  <div class="row spread"><div class="picker"><h2>${E(m.zone)}</h2>${I('ChevronDown', 20)}${select(
    'zone',
    list.map((a) => a.zone + '  (' + count(steps(a)) + '/' + steps(a).length + ')'),
    pos,
    T('Bölge seç', 'Choose zone'),
  )}</div>${labelDone(items)}</div>
  ${bar(done, items.length)}
  <div class="steps">${items.map((s) => mark(s.id, t(s))).join('')}</div>
  <div class="row spread endrow">${btn('checkzone', T(done === items.length ? 'İşaretleri kaldır' : 'Tümünü işaretle', done === items.length ? 'Uncheck all' : 'Check all'), 'CheckCheck', 'textlink')}
    ${btn('next', T('Sonraki bölge', 'Next zone') + I('ArrowRight', 16), '', 'primary')}</div>
 </div>`
}
function rewardContent() {
  const list = qs()
  const all = Object.values(quests).flat()
  const total = (kind) =>
    all.reduce((sum, q) => sum + (p.checked[q.id] && q.reward.includes(kind) ? parseInt(q.reward, 10) : 0), 0)
  const stats = all.filter((q) => p.checked[q.id]).length
  return `<div class="area"><div class="row spread"><h2>${act()} · ${T('Ödüller', 'Rewards')}</h2>${labelDone(list)}</div>${bar(count(list), list.length)}
   <div class="cf-bonuses"><b>${T('Tüm işaretli ödüller', 'All checked rewards')} · ${stats}/${all.length}</b>
    <div class="row craft-row"><strong>+${total('Spirit')} Spirit</strong><strong>+${total('Weapon Set Passive')} ${T('Silah seti pasifi', 'Weapon set points')}</strong><strong>+${total('Ascendancy')} Ascendancy</strong></div>
    <small>${T('İşaretlerine göre hesaplanır. Oyundaki değerleri ayrıca kontrol et.', 'Based on your checks. Verify actual totals in game.')}</small></div>
  ${list.map((q) => `<div class="reward">${mark(q.id, `<b>${E(q.zone)}</b><small>${E(q.name)}</small>`, `<strong>${E(q.reward)}</strong><p>${t(q)}</p>`)}${link(q.src, '', 'icon')}</div>`).join('')}</div>`
}
function notes() {
  const custom = p.custom.filter((c) => c.stage === p.stage)
  return `<div class="area"><h2>${act()} · ${T('Notlarım', 'My notes')}</h2>${zone() ? `<label class="row cf-pin"><input id="pinzone" type="checkbox"> ${T('Bölgeye sabitle', 'Pin in zone')} · ${E(zone().zone)}</label>` : ''}<div class="formrow"><input id="newtask" maxlength="200" placeholder="${T('Kendi adımını ekle', 'Add a step')}">${iconBtn('add', 'Plus', T('Ekle', 'Add'), 'border')}</div>
 ${custom.map((c) => `<div class="row spread">${mark(c.id, E(c.text) + (c.zone ? '<small>' + E(ms().find((m) => m.id === c.zone)?.zone) + '</small>' : ''))}${iconBtn('remove:' + c.id, 'Trash2', T('Sil', 'Delete'))}</div>`).join('')}
 <textarea id="notes" rows="5" maxlength="5000" placeholder="${T('Karakter notları', 'Character notes')}">${E(p.note)}</textarea></div>`
}
function campaign() {
  const sections = [
    ...(ms().length ? [['story', 'ScrollText', T('Hikâye', 'Story')]] : []),
    ['rewards', 'Gift', T('Ödüller', 'Rewards')],
    ['notes', 'NotebookPen', T('Notlar', 'Notes')],
  ]
  const active = !ms().length && section === 'story' ? 'rewards' : section
  return `<section class="panel campaign"><div class="panel-head"><h3>${I('BookOpen', 20)}${T('Kampanya', 'Campaign')}</h3>${labelDone(checks())}</div>
  <div class="subtabs">${sections.map(([id, icon, name]) => btn('section:' + id, name, icon, id === active ? 'active' : '')).join('')}${zoneToggle()}</div>
  ${zoneHint()}${active === 'story' ? zoneRewards() : ''}
  ${active === 'notes' ? notes() : active === 'story' ? storyContent() : rewardContent()}</section>`
}
function rotation() {
  const ids =
    p.stage === 0
      ? boss
        ? ['frost', 'volcano']
        : ['contagion', 'entangle']
      : p.stage === 1
        ? boss
          ? ['entangle', 'thunderstorm', 'bonestorm']
          : ['entangle', 'thunderstorm']
        : boss
          ? ['entangle', 'thunderstorm', 'vines']
          : ['entangle', 'thunderstorm']
  const list = skillSet(p.stage)
  return `<section class="panel rotation"><div class="panel-head"><h3>${I('Swords', 21)}${T('Beceri sırası', 'Rotation')}</h3>
 <div class="segment">${btn('clear', T('Grup', 'Clear'), '', boss ? '' : 'active')}${btn('boss', 'Boss', '', boss ? 'active' : '')}</div></div>
 <div class="combo">${ids
   .map((id, i) => {
     const s = list.find((s) => s.id === id)
     return `<button class="skillrow" data-a="skill:${id}">${art(s.icon)}<span class="skilltext"><small>0${i + 1}</small><b>${s.name}</b><span>${s.links.slice(0, 2).join(' · ') || s.role}</span></span>${I('ChevronRight', 17)}</button>`
   })
   .join('')}</div>
 <div class="tip">${I('Info', 16)}<span>${p.stage === 0 ? T('14. seviyede Bonestorm’a geç.', 'Switch to Bonestorm at level 14.') : boss && p.stage > 1 ? T('Tek Vines alanın var. Boss çıkana veya süre bitene kadar Entangle kullan.', 'Only one Vines patch. Use Entangle until the boss moves or it expires.') : T('Yağmuru köklerin üstüne at. Bitkiler büyür ve daha çok hedefe ulaşır.', 'Cast rain over the roots to overgrow them and reach more targets.')}</span></div></section>`
}
function shortcut() {
  return `<section class="panel quick"><div class="row spread"><h3>${I('Search', 19)}${T('Satıcıda ara', 'Vendor search')}</h3>${btn('tab:gear', T('Tümü', 'All') + I('ChevronRight', 14), '', 'textlink')}</div>
 <div class="row spread"><span>Wand / Staff <small>· Spell</small></span>${btn('copy:0', T('Filtreyi kopyala', 'Copy filter'), 'Copy', 'btn compact')}</div></section>`
}
const directionsFor = (plan) =>
  passiveDirections(
    plan.passives,
    (plan.nodes ?? []).map((node) => node.hint),
    db.lang,
  )
const treeFor = (plan, steps) =>
  locatorRoute(
    plan.ascendancy,
    (plan.nodes ?? []).map((node) => node.hash),
    steps,
    character,
  )
function localRoute(dock = false) {
  const plan = sessionPlan || p.plan
  if (!plan?.nodes) return ''
  const from = sessionPlan ? 'pinned-' + plan.fingerprint + '-' : 'import-'
  const i = plan.nodes.findIndex(
    ({ hash, hint }, i) => hint && !p.checked[from + 'passives' + i] && !character?.passives.includes(hash),
  )
  if (i < 0) return ''
  const steps = directionsFor(plan)
  const step = steps[i]
  if (dock) {
    const number = step.label?.match(/\d+/)?.[0]
    const title = step.label
      ? `<span class="passive-point" data-number="${E(number)}">${E(step.label)}</span><span><b>${E(step.name)}</b>${step.target ? '<small class="passive-target">' + I('ArrowRight', 12) + E(step.target) + '</small>' : ''}</span>`
      : `<span>${E(step.text)}</span>`
    return `<section class="passive-next hud-passive" aria-label="${E(plan.name)}">
      ${passiveMark(from + 'passives' + i, title, treeFor(plan, steps), i)}
      ${iconBtn('tab:profile', 'ListChecks', T('Tüm pasifler', 'All passives') + ' · ' + plan.name)}
    </section>`
  }
  const hint = step.label
    ? '<span class="passive-point">' +
      E(step.label) +
      '</span> · <b>' +
      E(step.name) +
      '</b>' +
      (step.target
        ? '<small class="passive-target">' + I('ArrowRight', 13) + E(step.target) + '</small>'
        : '')
    : E(step.text)
  return (
    '<section class="panel quick passive-next"><div class="row spread"><h3>' +
    I('Waypoints', 17) +
    E(plan.name) +
    '</h3>' +
    btn('tab:profile', T('Tümü', 'All'), 'ArrowRight', 'textlink') +
    '</div>' +
    passiveMark(from + 'passives' + i, hint, treeFor(plan, steps), i) +
    '</section>'
  )
}
function guide() {
  const n = checks(),
    m = zone()
  const journey = mini
    ? campaign() + (section === 'story' ? localRoute(true) : '')
    : localRoute() + campaign()
  return `<div class="columns"><div class="stack journey">${journey}
 <div class="panel summary"><div class="row spread"><b>${act()} · ${T('Toplam ilerleme', 'Overall progress')}</b><span>${n.length ? Math.round((count(n) * 100) / n.length) : 0}%</span></div>${bar(count(n), n.length)}
 <div class="row spread">${btn('section:rewards', count(qs()) + ' / ' + qs().length + ' ' + T('ödül', 'rewards'), 'Gift', 'textlink')}${m ? link(m.src, T('Bölge kaynağı', 'Zone source')) : ''}</div></div>
 </div><aside class="stack">${rotation()}${shortcut()}${btn('patch', T('1.0’da neler değişti?', 'What changed in 1.0?') + I('ChevronRight', 16), 'Sparkles', 'patchbox')}</aside></div>`
}

const head = (title, icon, action = '') =>
  `<div class="panel-head"><h3>${I(icon, 21)}${title}</h3>${action}</div>`
const box = (title, body, icon = 'Info') =>
  `<section class="panel">${head(title, icon)}<div class="pad">${body}</div></section>`
function skillPanel() {
  const members = skillSet(p.stage)
  return `<div class="columns"><div class="panel">${head(T('Beceriler ve destekler', 'Skills and supports'), 'Gem', planBtn())}
 <div class="pad"><p>${T('Taşın yanındaki sayı gereken kesilmemiş taş seviyesidir. Destekleri soldan sağa, yuvan açıldıkça tak.', 'Numbers show uncut gem level. Add supports from left to right as sockets become available.')}</p></div>
 ${members
   .map(
     (s) => `<article class="skillcard">
  <button class="skillrow" data-a="expand:${s.id}" aria-expanded="${s.id === openSkill}">${art(s.icon)}<span class="skilltext">
  <b>${s.name}</b><span>${s.role} · ${s.unlock ? (['blasphemy', 'swarm', 'convalescence', 'coc'].includes(s.id) ? 'Spirit Gem ' : 'Skill Gem ') + s.unlock : 'Chiming Staff'}</span></span>${I(s.id === openSkill ? 'Minus' : 'Plus')}</button>
  ${s.links.length ? `<div class="gems">${s.links.map((name) => btn('clip:' + name, E(name), 'Copy', 'chip')).join('')}</div>` : ''}
  ${openSkill === s.id ? `<div class="skillinfo"><p>${t(s)}</p><div class="row spread">${btn('clip:' + s.name, T('Adı kopyala', 'Copy name'), 'Copy', 'textlink')}${link(s.src, 'PoE2DB')}</div></div>` : ''}</article>`,
   )
   .join('')}</div>
 <aside class="stack">${rotation()}${box('Spirit', txt('30 → Ravenous Swarm. 60 → Swarm’ı kapat, Blasphemy içine Temporal Chains tak. 90 → istersen Convalescence ekle. Desteklerden sonra gerçek maliyeti kontrol et.', '30 → Ravenous Swarm. 60 → replace Swarm with Blasphemy and Temporal Chains. 90 → optionally add Convalescence. Check the actual reservation after supports.') + txt('Alternatif olarak 100 boş Spirit ve Forced Outcome ile Cast on Critical içine Thunderstorm tak. Enerji yeterince hızlı dolmazsa manuel yağmura dön.', 'Alternatively, with 100 free Spirit and Forced Outcome, socket Thunderstorm inside Cast on Critical. Return to manual rain if energy generation is slow.'), 'FlaskConical')}
 ${box('1.0 · Entangle', txt('Branching Fissures artık edinilemiyor. Rapid Casting ile hız kazan. Kapsama yetmezse Upheaval’ı tek başına dene. Hasar ve hız bedelini karşılaştır.', 'Branching Fissures no longer drops. Use Rapid Casting. Test Upheaval for coverage and compare its damage and speed penalties.') + link('https://poe2db.tw/us/Upheaval', 'Upheaval'))}</aside></div>`
}
function passives() {
  const ids = character?.passives || []
  const generalTree = locatorRoute(
    'Druid1',
    route.map(([hash]) => hash),
    route.map((_, i) => ({ label: T(i + 1 + '. puan', 'Point ' + (i + 1)) })),
    character,
  )
  const oracleTree = locatorRoute(
    'Druid1',
    oracle.map(([hash]) => hash),
    oracle.map((_, i) => ({ label: T(i + 1 + '. puan', 'Point ' + (i + 1)) })),
    character,
  )
  const status = (hash) =>
    ids.includes(hash) ? `<small class="live">${T('Karakterde', 'Allocated')}</small>` : ''
  return `<div class="columns"><div class="panel">${localRoute()}${head(T('Genel pasif rotası', 'General passive route'), 'Waypoints', planBtn())}
 <div class="pad"><p>${T('Sayılar harcanan normal puanları gösterir. Ağaçta yerini görmek için pasifin adına tıkla. Oklarla ara düğümleri inceleyebilirsin.', 'Numbers show regular points spent. Click a passive name to locate it on the tree. Use the arrows to inspect the points in between.')}</p>
 <div class="pathlist">${route
   .slice(0, limits[p.stage])
   .map(([hash, id, name], i) =>
     name
       ? `<div class="row"><span class="point">${i + 1}</span>${passiveMark('node' + hash, `<b>${name}</b>${status(hash)}`, generalTree, i)}${iconBtn('clip:' + name, 'Copy', T('Kopyala', 'Copy'))}</div>`
       : '',
   )
   .join('')}</div></div></div>
 <aside class="stack">${box('Oracle · ' + ascend[p.stage] + '/8', oracle.map(([hash, id, name], i) => (i % 2 ? `<div class="asc ${i >= ascend[p.stage] ? 'future' : ''}">${passiveMark('node' + hash, `<small>${i + 1} / 8</small><b>${name}</b>${status(hash)}`, oracleTree, i)}</div>` : '')).join('') + txt('The Unseen Path, Comradery gibi özel düğümleri gösterir. The Lesser Harm’dan sonra Forced Outcome al. Son çift Fateful Vision ile Align Fate açar.', 'The Unseen Path reveals nodes such as Comradery. Take The Lesser Harm before Forced Outcome. The last pair grants Align Fate via Fateful Vision.') + link('https://poe2db.tw/us/Oracle', 'Oracle'), 'Orbit')}
 ${box('Wildsurge Incantation', txt('48. normal puandaki bağlantıdan bir puanla ulaşılır. %50 daha fazla hasar ve yarı maliyet karşılığında süre %75 kısalır. Bu rota uzun boss pencereleri için onu atlar. Zaten seviyorsan tut ve bir sonraki hedefi bir puan ertele.', 'One point off the route after point 48. 50% more damage and half cost, but 75% less duration. We skip it for longer boss windows. If you like it, keep it and delay the next target one point.') + link('https://poe2db.tw/us/Wildsurge_Incantation', 'PoE2DB'), 'Leaf')}
 ${box(T('Yeniden dağıtım', 'Respec'), txt('Önce yeni bağlantıyı tamamla. Mevcut yolun kopmayacağından emin olunca gereksiz uçları geri al. INT ve STR’yi taşlarının ihtiyacına göre seç.', 'Finish new connections before refunding old branches. Keep enough INT and STR for your gems.') + txt('Entwined Realities çevredeki küçük düğümlere erişimi sınırlar. Bu rotada Blackflame Covenant veya Elemental Equilibrium gerekmiyor.', 'Entwined Realities has limited reach. This route needs neither Blackflame Covenant nor Elemental Equilibrium.'))}</aside></div>`
}
function gear() {
  return `<section class="panel">${head(T('Ekipman hedefleri', 'Gear targets'), 'Shield', select('league', leagues, p.league, T('Lig', 'League')))}
 <div class="pad"><p>${T('Satıcı veya depoda arama kutusuna filtreyi yapıştır. Trade, resmî sitede başlangıç filtresini açar. Bütçeni ve seviye sınırını orada ayarla.', 'Paste a filter in the vendor or stash search. Trade opens a starter query on the official site. Set your budget and level cap there.')}</p>
 <div class="geargrid">${targets
   .map(
     (
       [slot, name, , mods, , tr, en],
       i,
     ) => `<article class="gear"><div class="row spread"><h3>${name}</h3>${i === 2 ? `<small>${T('İki elli alternatif', 'Two-handed option')}</small>` : ''}</div><strong>${mods}</strong><p>${T(tr, en)}</p>
 <div class="row spread">${btn('copy:' + i, T('Filtreyi kopyala', 'Copy filter'), 'Copy', 'btn compact')}${link(tradeURL(targets[i], leagues[p.league], p.stage >= 6), 'Trade', 'btn compact')}</div></article>`,
   )
   .join('')}</div></div></section>`
}
function profile() {
  const c = character
  const following = studio.followed()
  const plan = following ? null : sessionPlan || p.plan
  let detail = ''
  if (c) {
    const passiveIds = route.slice(0, limits[p.stage]).map(([hash]) => hash)
    const matched = passiveIds.filter((id) => c.passives.includes(id))
    const missing = route
      .slice(0, limits[p.stage])
      .find(([hash, , name]) => name && !c.passives.includes(hash))
    const core = skillSet(p.stage).filter(
      (s) => ['entangle', 'thunderstorm', 'vines'].includes(s.id) && !c.gems.includes(s.name),
    )
    detail = box(
      E(c.name) + ' · ' + E(c.className) + ' · Lv. ' + c.level,
      `<p>${E(c.league)} · ${T('Bu oturumdaki son veri', 'Last session snapshot')}</p>
    ${syncedAt && !detached ? '<p><strong>' + T('PoB dosyası izleniyor', 'Watching PoB save') + ' · ' + E(syncedAt) + '</strong></p>' : ''}
    ${following ? '<p>' + E(following.title) + '</p>' : '<p>' + (c.passives.length ? matched.length + '/' + passiveIds.length + ' ' + T('genel rehber pasifi eşleşiyor.', 'general guide passives match.') : T('Pasif verisi yok.', 'No passive data.')) + '</p>'}
    ${!following && !plan && c.passives.length && missing ? txt('Genel rehberdeki ilk eksik hedef · ' + missing[2], 'First missing general checkpoint · ' + missing[2]) : ''}
    ${!following && c.gems.length && core.length ? txt('Veride görünmeyen beceriler · ', 'Core skills missing from data · ') + core.map((s) => E(s.name)).join(', ') : ''}
    ${c.gems.some((name) => name.includes('Branching Fissures')) ? '<p class="warn">Branching Fissures → Rapid Casting</p>' : ''}
    ${c.gems.length ? `<div class="chips">${c.gems.map((s) => `<span class="chip">${E(s)}</span>`).join('')}</div>` : ''}
    ${c.gear.map((g) => `<details><summary>${E(g.slot)} · ${E(g.name)} ${E(g.base === g.name ? '' : g.base)}</summary>${g.mods.map((m) => `<p>${E(m)}</p>`).join('')}</details>`).join('')}
    <div class="row craft-row">${btn('draft-character', T('Karakterden build oluştur', 'Build from character'), 'Hammer', 'primary')}${btn('forget', T('Veriyi temizle', 'Clear snapshot'), 'Trash2')}</div>`,
      'UserRound',
    )
  }
  const auth =
    oauth === 'unavailable'
      ? txt(
          'Bu sürümde doğrudan hesap bağlantısı kapalı. Karakterini PoB 2 kaydı veya GGG karakter JSON dosyasıyla açabilirsin.',
          'Direct login is disabled in this build. Open your character from a PoB 2 save or a GGG character JSON file.',
        ) +
        link(
          'https://www.pathofexile.com/developer/docs#gettingstarted',
          T('GGG geliştirici rehberi', 'GGG developer guide'),
        )
      : `${btn('login', T('PoE hesabına bağlan', 'Connect PoE account'), 'Link2')}${oauth === 'connected' ? btn('logout', T('Bağlantıyı kes', 'Disconnect'), 'X') : ''}
   ${characters.map((ch, i) => btn('character:' + i, E(ch.name) + ' · ' + E(ch.level), 'UserRound', 'btn pick')).join('')}`
  const prefix = sessionPlan ? 'pinned-' + plan.fingerprint + '-' : 'import-'
  const directions = plan ? directionsFor(plan) : []
  const importedTree = plan ? treeFor(plan, directions) : null
  const imported = plan
    ? `<section class="panel">${head(E(plan.name), 'ScrollText', iconBtn('dropplan', 'Trash2', T('Kaldır', 'Remove')))}
  <div class="pad">${sourcePlan ? btn('draft-plan', T('Kopyasını düzenle', 'Edit a copy'), 'PenLine', 'btn compact') : ''}<p>${T('İçe aktarılan hedefler', 'Imported targets')} · ${plan.duplicates} ${T('tekrarlı pasif', 'duplicate passives')}</p>
  ${plan.obsolete ? `<p class="warn">Branching Fissures → Rapid Casting</p>` : ''}
  ${plan.missingBridge ? `<p class="warn">${T('Wildsurge’a bağlanan düğüm eksik.', 'Missing connection to Wildsurge.')}</p>` : ''}
  ${[
    ['gems', T('Beceriler', 'Skills')],
    ['gear', T('Ekipman', 'Gear')],
    ['passives', T('Pasifler', 'Passives')],
  ]
    .map(
      ([key, label]) =>
        `<details><summary>${label} · ${plan[key].length}</summary>${plan[key]
          .map((v, i) =>
            key === 'passives'
              ? passiveMark(
                  prefix + key + i,
                  `<b>${E(v)}</b><small>${E(directions[i]?.text)}</small>`,
                  importedTree,
                  i,
                )
              : mark(
                  prefix + key + i,
                  `<b>${E(v.name || v)}</b><small>${E(v.links?.join(' · '))}</small><p>${E(v.hint)}</p>`,
                ),
          )
          .join('')}</details>`,
    )
    .join('')}</div></section>`
    : ''
  return `<div class="columns"><div class="stack">${stale ? '<p class="warn">' + T('PoB dosyasına ulaşılamadı. Tekrar deneniyor.', 'PoB file unavailable. Retrying.') + '</p>' : ''}${following ? '' : localRoute()}${detail}${imported}
 ${box(
   T('Karakteri içe aktar', 'Import character'),
   txt(
     'Path of Building 2’den kaydedilen XML’i seç veya dışa aktarım kodunu yapıştır. GGG karakter JSON’u da açılır. Bu dosyalar cihazında okunur.',
     'Choose a saved Path of Building 2 XML or paste an export code. You can also use GGG character JSON. Files are read on this device.',
   ) +
     `<div class="row">${btn('snapshot', T('XML veya JSON seç', 'Open XML or JSON'), 'FileUp')}</div><textarea id="pob" rows="3" placeholder="Path of Building 2 · ${T('paylaşım kodu', 'export code')}"></textarea>${btn('parsecode', T('Kodu aç', 'Load code'), 'ArrowRight', 'primary')}`,
   'UserRound',
 )}
 ${box(T('Build Planner dosyası', 'Build Planner file'), txt('Bir .build rehberini aç ve hedeflerini ayrıca işaretle. Bu dosya karakterin üzerindeki eşyaları veya harcanan puanları göstermez.', 'Open a .build to track its goals separately. It holds planned items and passives, not actual character progress.') + `<div class="row">${btn('import', T('Build aç', 'Open build'), 'FileUp')}${planBtn()}</div>`, 'ScrollText')}</div>
 <aside class="stack">${box(
   T('Oyun günlüğü', 'Game log'),
   txt(
     desktopZones
       ? 'Oto, çalışan PoE 2’nin Client.txt dosyasından bölgeyi bulur. Elle dosya seçersen seviye kayıtları da görünür. Görevleri sen işaretlersin.'
       : 'Oyunun logs klasöründen Client.txt seç. Desteklenen tarayıcılarda Oto, bölge değiştikçe rehberi günceller. Görevleri sen işaretlersin.',
     desktopZones
       ? 'Auto follows the running game’s area through Client.txt. Select a file manually to see level events too. You check off quests yourself.'
       : 'Select logs/Client.txt in the game folder. Supported browsers can follow zone changes with Auto. You check off quests yourself.',
   ) + `<div id="log-options">${logOptions()}</div>`,
   'RefreshCw',
 )}
 ${box('Path of Exile · OAuth', auth, 'LockKeyhole')}
 ${box(T('Gizlilik', 'Privacy'), txt('Tikler, açtığın build, seviye ve lig bu profilde tutulur. Diğer karakter detayları ve günlük kayıtları sadece oturumda kalır. Parola, çerez veya erişim anahtarı yapıştırma.', 'Checks, the opened build, level and league are saved to this profile. Other character details and log entries stay in memory. Never paste passwords, cookies or access tokens.'), 'Shield')}</aside></div>`
}

function render() {
  locations.length = 0
  if (tab === 'guide' && section !== 'notes' && !dialog.open) {
    if (newArea && mini && section === 'story') window.scrollTo(0, 0)
    newArea = false
    zoneDirty = false
    if (pendingRoute) {
      const target = pendingRoute
      pendingRoute = null
      if (!atRoute(target)) {
        const keepRewards = section === 'rewards' && ms().length
        goToRoute(target)
        if (keepRewards) section = 'rewards'
        save()
      }
    }
  }
  studio.dispose()
  const last = document.activeElement?.dataset?.key
  document.documentElement.lang = db.lang
  document.body.classList.toggle('mini', mini)
  if (!ms().length && section === 'story') section = 'rewards'
  const current = { guide, skills: skillPanel, passives, gear, profile, craft: studio.render }[tab]
  const tracked = studio.followed() && tab !== 'craft' && tab !== 'profile'
  app.innerHTML =
    header() +
    `<main class="wrap">${
      mini || tab === 'craft' || tracked ? '' : studio.followed() ? campaignStages() : banner()
    }${tracked ? studio.followedView(tab, campaign, mini ? '' : campaignStages(), tab === 'gear' ? compare.render() : '') : (tab === 'gear' ? compare.render() : '') + current()}</main>
 <footer class="wrap"><span>PoeMatic v0.3.0 · ${T('Cihazında saklanır', 'Saved locally')}</span><span>This product isn't affiliated with or endorsed by Grinding Gear Games in any way.</span>${link('https://hikan-teki.github.io/PoeMatic/showcase/', T('Tanıtım', 'Product tour'))}${link(repo, 'GitHub')}</footer>`
  if (tab === 'craft') studio.after()
  if (last) {
    const previous = app.querySelector('[data-key="' + CSS.escape(last) + '"]')
    if (!previous?.closest('.hud-done')) previous?.focus({ preventScroll: true })
  }
  if (!mini && tab !== 'craft') {
    const el = app.querySelector('.stagebar .selected')
    el.parentElement.scrollLeft =
      el.offsetLeft - el.parentElement.offsetLeft - (el.parentElement.clientWidth - el.clientWidth) / 2
  }
}
function modal(title, body) {
  clearLocation()
  dialog.innerHTML = `<div class="panel-head"><h3>${title}</h3>${iconBtn('close', 'X', T('Kapat', 'Close'))}</div><div class="pad modal">${body}</div>`
  if (!dialog.open) dialog.showModal()
}
function settings() {
  const opacity = host
    ? `<div class="hud-opacity"><label for="hud-opacity">${T('Mini pencere opaklığı', 'Mini window opacity')}<output for="hud-opacity" id="hud-value">${hudOpacity}%</output></label>
    <input type="range" id="hud-opacity" min="65" max="100" value="${hudOpacity}"></div>`
    : ''
  modal(
    T('Ayarlar ve profiller', 'Settings and profiles'),
    opacity +
      `<label>${T('Aktif profil', 'Active profile')}${select(
        'profile',
        db.profiles.map((q) => q.name),
        db.active,
        'Profile',
      )}</label>
 <div class="row formrow"><label>${T('Profil adı', 'Profile name')}<input id="name" maxlength="36" value="${E(p.name)}"></label><label>${T('Seviye', 'Level')}<input id="lvl" type="number" min="1" max="100" value="${p.level || ''}"></label></div>
 <div class="row spread">${btn('new', T('Yeni profil', 'New profile'), 'Plus')}${btn('apply', T('Kaydet', 'Save'), 'Check', 'primary')}</div>
 <hr><div class="row spread">${btn('backup', T('Yedekle', 'Export progress'), 'FileDown')}${btn('restore', T('Yedeği aç', 'Restore'), 'FileUp')}</div>
 ${txt('Yedek yeni profile açılır. Dışarıdan açtığın .build ve ona ait tikler yedeklenmez.', 'Restores to a new profile. Imported .build files and their checks are excluded.')}
 <div class="row spread">${planBtn()}${link(repo + '/releases/latest', 'Windows · ZIP')}</div>
 ${
   host
     ? `<section class="mini-help">
    <h3>${I('PanelRightOpen', 17)}${T('Oyunda mini mod', 'In-game mini mode')}</h3>
    <p>${T('Rehberin üstte kalması için PoE 2’de kenarlıksız tam ekranı seç.', 'Use Windowed Fullscreen in PoE 2 to keep the guide on top.')}</p>
    <p><kbd>Ctrl + Shift + Space</kbd> ${T('Pencereyi gizler veya gösterir.', 'Show or hide the window.')}</p>
    <p><kbd>Ctrl + Shift + F10</kbd> ${mini && !passAvailable ? T('Kısayol kullanılamıyor. Tıklamalar PoeMatic’te kalır.', 'Shortcut unavailable. Clicks stay in PoeMatic.') : T('Mini modda tıklamaları oyuna geçirir. Tekrar basınca rehberi kullanabilirsin.', 'In mini mode, send clicks to the game. Press again to use the guide.')}</p>
 </section>`
     : txt(
         'Windows’ta mini mod hep üstte kalır. Ctrl + Shift + Space pencereyi gizler veya gösterir. Tarayıcıda mini mod yalnızca görünümü daraltır.',
         'On Windows mini mode stays on top. Ctrl + Shift + Space hides or shows the window. Browser mini mode only narrows the view.',
       )
 }
 ${db.profiles.length > 1 ? btn('delete', T('Profili sil', 'Delete profile'), 'Trash2', 'textlink warn') : ''}`,
  )
}
function patch() {
  modal(
    'Plants Oracle · 1.0',
    `<b>${T('Act 3’ten devam', 'Continuing from Act 3')}</b>
 ${txt('Entangle → Thunderstorm. Boss altında Thrashing Vines’ı bir kere kullan. Güvenli aralık varsa Bonestorm ekle. Branching Fissures yerine Rapid Casting tak. Zenith II’nin hasar koşulu için manan %90’ın üzerinde kalmalı.', 'Entangle → Thunderstorm. Add one Thrashing Vines patch under bosses. Channel Bonestorm when safe. Replace Branching Fissures with Rapid Casting. Zenith II needs above 90% mana for its damage bonus.')}
 ${txt('Accelerated Growth paketler için hızlı patlar. Eski II artık Malignant Growth, üç saniyelik gecikmeyi sabit boss’ta dene. Thrashing Vines hedefleme hızı da cast speed ile artar.', 'Accelerated Growth detonates quickly for packs. The old tier II is now Malignant Growth. Test the three-second delay on stationary bosses. Cast speed now helps Thrashing Vines target enemies.')}
 <b>${T('Haritalara hazırlık', 'Preparing for maps')}</b>
 ${txt('Interludes kaldırıldı. Act 5’te Blighted Crypt’ten +40 Spirit al. Act 6 çıkışında element dirençlerini %75’e yaklaştır. ES tabanı yüksek göğüslük ve kask al. İlk haritaları elle yağmur ile test et.', 'Interludes are gone. Take +40 Spirit from Blighted Crypt in Act 5. Bring elemental resists close to 75% by the end of Act 6. Prioritise high ES on chest and helmet. Test early maps with manual rain.')}
 ${txt('Forced Outcome artık kaçan her ilk kritik denemesinde kritik hasar bonusunu %50 azaltıyor. Gerçek kritik şansını artır. Cast on Critical gizli enerji çarpanını kaybetti. Çalışan düzeni bozmadan önce 100 boş Spirit ve mana sürdürülebilirliğini test et.', 'Forced Outcome now halves the crit damage bonus for each missed critical roll. Invest in real crit chance. Cast on Critical lost a hidden energy multiplier. Test 100 free Spirit and mana sustain before switching.')}
 ${txt('Rehber bağımsız bir öneridir. Karakterindeki hasarı veya boss süresini garanti etmez.', 'Independent route. Damage and boss times depend on the character.')}
 <div class="refs">${link('https://pathofexile2.com/community/post/683', 'GGG · 1.0.0')}${link('https://poe2db.tw/us/Version_1.0.0', 'PoE2DB · 1.0.0')}
 ${link('https://mobalytics.gg/poe-2/builds/deadrabbit-spellcaster-druid', 'DEADRABB1T · 0.5.5')}${link('https://mobalytics.gg/poe-2/builds/plant-druid-oracle-endgame-guide', 'Raxx · 1.0')}${link(repo + '/blob/main/docs/data.md', T('Veri kaynakları', 'Data sources'))}</div>${planBtn()}`,
  )
}
function download(name, data) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }))
  const a = document.createElement('a')
  a.download = name
  a.href = url
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}
function switchProfile(index) {
  compare.clear()
  stopCompanion()
  sourcePlan = null
  sessionPlan = null
  stopLog()
  character = null
  log = null
  requestedProfile = null
  characters = []
  if (oauth !== 'unavailable') host?.postMessage('logout')
  db.active = index
  p = db.profiles[index]
  if (desktopZones && p.autoZone === undefined) p.autoZone = false
  if (desktopZones && p.autoZone === true) startNativeZones()
  tab = 'guide'
  section = 'story'
  dialog.close()
}
function addProfile(profile) {
  if (db.profiles.length >= 30) throw Error('Too many profiles')
  db.profiles.push(profile)
  switchProfile(db.profiles.length - 1)
}
function restore(data) {
  if (
    data?.format !== 'poematic-1' ||
    typeof data.name !== 'string' ||
    !stages[data.stage] ||
    !Number.isInteger(data.stage)
  )
    throw Error()
  const q = { ...fresh(), name: data.name.slice(0, 36) || 'Oracle', stage: data.stage }
  for (const [id, done] of Object.entries(data.checked || {}))
    if (/^[\w-]{1,120}$/.test(id) && !/^(import-|cf-|pinned-)/.test(id) && done === true) q.checked[id] = true
  for (const st of stages) if (story[st].some((x) => x.id === data.zones?.[st])) q.zones[st] = data.zones[st]
  for (const item of (data.custom || []).slice(0, 500))
    if (
      /^my-[\da-f-]{36}$/.test(item.id) &&
      stages[item.stage] &&
      Number.isInteger(item.stage) &&
      typeof item.text === 'string'
    )
      q.custom.push({
        id: item.id,
        text: item.text.slice(0, 200),
        stage: item.stage,
        ...(story[stages[item.stage]].some((m) => m.id === item.zone) ? { zone: item.zone } : {}),
      })
  if (Number.isInteger(data.level) && data.level >= 0 && data.level <= 100) q.level = data.level
  if (Number.isInteger(data.league) && leagues[data.league]) q.league = data.league
  q.note = String(data.note ?? '').slice(0, 5000)
  addProfile(q)
}
function clearImported() {
  stopCompanion()
  sourcePlan = null
  if (sessionPlan) {
    sessionPlan = null
    return
  }
  delete p.plan
  for (const key of Object.keys(p.checked)) if (key.startsWith('import-')) delete p.checked[key]
}
function useCharacter(snapshot) {
  compare.clear()
  stopCompanion()
  character = snapshot
  tab = 'profile'
  p.level = character.level
  if (leagues.includes(character.league)) p.league = leagues.indexOf(character.league)
}
const zoneAuto = () => zoneState !== 'off' || !!watch?.auto
const atRoute = (target) => target?.stage === p.stage && zone()?.id === target.id
function goToRoute(target) {
  changeStage(target.stage)
  if (target.preview) townPreview = target.id
  else p.zones[stage()] = target.id
}
function zoneStatus() {
  if (!zoneAuto()) return ''
  if (zoneState === 'waiting') return T('PoE 2 bekleniyor', 'Waiting for PoE 2')
  if (zoneState === 'missing') return T('Client.txt bekleniyor', 'Waiting for Client.txt')
  if (zoneState === 'unavailable')
    return T(
      'Günlük okunamadı. Karakter sekmesinden dosya seçebilirsin.',
      'Cannot read the log. Choose a file under Character.',
    )
  if (!log?.area) return T('Bölge bekleniyor', 'Waiting for an area')
  if (log.zone && log.area.endsWith('_town')) return T('Kamptasın', 'In camp') + ' · ' + log.zone
  if (!detectedRoute) return (log.zone || log.area) + ' · ' + T('Rehber yerini koruyor', 'Keeping your place')
  return ''
}
function zoneToggle() {
  if (!desktopZones && !watch && !window.showOpenFilePicker) return ''
  const on = zoneAuto()
  const title = on
    ? T('Otomatik bölge takibini kapat', 'Turn off automatic zone tracking')
    : desktopZones || watch
      ? T('Bölgeyi Client.txt üzerinden otomatik takip et', 'Follow your area automatically from Client.txt')
      : T('Otomatik takip için Client.txt seç', 'Choose Client.txt to follow your area')
  const state = on && !log?.area ? ' waiting' : ''
  const detail = zoneStatus() || log?.zone
  return `<button class="zone-toggle${state}" data-a="zone-auto" aria-pressed="${on}"
    aria-label="${E(title)}" title="${E(title + (detail ? ' · ' + detail : ''))}">${I('Crosshair', 14)}
    ${on ? T('Oto', 'Auto') : T('Elle', 'Manual')}</button>`
}
function zoneHint() {
  if (detectedRoute && !atRoute(detectedRoute))
    return `<div class="zone-hint" role="status">${I('MapPin', 14)}<span>${E(log.zone)}</span>${btn('gotoArea', T('Bölgeye git', 'Go to zone'), 'ArrowRight', 'textlink')}</div>`
  const detail =
    zoneStatus() ||
    (zoneAuto() && log?.zone && log.zone !== zone()?.zone ? T('Oyunda', 'In game') + ' · ' + log.zone : '')
  return detail
    ? `<div class="zone-hint" role="status">${I('MapPin', 14)}<span>${E(detail)}</span></div>`
    : ''
}
function zoneRewards() {
  if (!zoneAuto() || !log?.zone || log.area.endsWith('_town') || (detectedRoute && !atRoute(detectedRoute)))
    return ''
  const here = (quests['a' + log.act] || []).filter(
    (q) =>
      q.zone === log.zone ||
      (log.area === 'G3_10' && q.id === 'a3-chaos') ||
      (log.area === 'G4_13' && q.id === 'a4-runeseeker'),
  )
  if (!here.length) return ''
  const completed = count(here)
  return `<details class="zone-rewards" ${!detectedRoute && completed < here.length ? 'open' : ''}>
    <summary>${I('Gift', 15)}<span>${here.length === 1 ? E(here[0].reward) : T('Bu bölgedeki ödüller', 'Rewards in this area')}</span>${labelDone(here)}${I('ChevronDown', 14)}</summary>
    ${here.map((q) => `<div class="reward">${mark(q.id, `<b>${E(q.name)}</b>`, `${here.length > 1 ? '<strong>' + E(q.reward) + '</strong>' : ''}<p>${t(q)}</p>`)}${link(q.src, '', 'icon')}</div>`).join('')}
  </details>`
}
function logOptions() {
  return `<div class="row">${zoneToggle()}${btn('log', 'Client.txt', 'FileUp')}${watch ? btn('unwatch', T('Durdur', 'Stop'), 'X') : ''}</div>
    ${zoneStatus() ? `<p>${E(zoneStatus())}</p>` : ''}
    ${log?.area && !zoneStatus() ? `<p>${E(log.zone || log.area)} ${log.act ? '· Act ' + log.act : ''}</p>` : ''}
    ${detectedRoute ? btn('gotoArea', T('Bölgeye git', 'Go to zone'), 'MapPin') : ''}
    ${
      log?.levels.length
        ? `<p>${T('Son seviye kayıtları', 'Latest level records')}</p>${log.levels
            .slice(0, 8)
            .map((c, i) =>
              btn('level:' + i, E(c.name) + ' · ' + E(c.className) + ' · ' + c.level, 'Plus', 'btn pick'),
            )
            .join('')}`
        : ''
    }`
}
// Focus stays with the editor. The next visit to the guide consumes only the latest
// area event. A manual preview stays put when the log grows without a new zone.
function refreshZoneView() {
  if (!zoneDirty || dialog.open) return
  if (tab === 'profile' && $('log-options')) $('log-options').innerHTML = logOptions()
  if (
    tab === 'guide' &&
    section !== 'notes' &&
    !document.querySelector('textarea:focus,input:not([type=checkbox]):focus,select:focus')
  )
    render()
}
dialog.addEventListener('close', refreshZoneView)
document.addEventListener('focusout', () => {
  if (zoneDirty && tab === 'guide') requestAnimationFrame(refreshZoneView)
})
function receiveLog(next) {
  if (log?.area !== next?.area) {
    townPreview = null
    newArea = Boolean(next?.area && zoneAuto())
    detectedRoute = next?.area ? campaignTarget(next.area, p) : null
    pendingRoute = zoneAuto() ? detectedRoute : null
  }
  log = next
  zoneDirty = true
  refreshZoneView()
}
function startNativeZones() {
  zoneState = 'starting'
  host.postMessage('zones-start:' + ++zoneSubscription)
}
function stopLog() {
  townPreview = null
  newArea = false
  if (zoneState !== 'off') {
    ++zoneSubscription
    host.postMessage('zones-stop')
  }
  if (watch) clearInterval(watch.timer)
  watch = log = detectedRoute = pendingRoute = null
  zoneState = 'off'
  zoneDirty = false
}
async function toggleZones() {
  if (watch) {
    watch.auto = !watch.auto
    townPreview = null
    pendingRoute = watch.auto ? detectedRoute : null
  } else if (desktopZones) {
    p.autoZone = !zoneAuto()
    stopLog()
    if (p.autoZone) startNativeZones()
  } else await openLog(true)
}
async function openLog(auto = false) {
  const dest = p
  if (!window.showOpenFilePicker) return choose('log', '.txt')
  let handle
  try {
    ;[handle] = await window.showOpenFilePicker({
      multiple: false,
      types: [{ description: 'Client.txt', accept: { 'text/plain': ['.txt'] } }],
    })
  } catch (error) {
    if (error.name !== 'AbortError') choose('log', '.txt')
    return
  }
  if (dest !== p) return
  if (handle.name.toLowerCase() !== 'client.txt') throw Error()
  stopLog()
  let stamp = null
  const tick = async () => {
    if (busy || watch?.handle !== handle) return
    busy = true
    try {
      const f = await handle.getFile()
      const revision = f.lastModified + ':' + f.size
      if (revision === stamp) return
      const next = await readLog(f)
      if (watch?.handle !== handle) return
      stamp = revision
      if (JSON.stringify(log) === JSON.stringify(next)) return
      receiveLog(next)
    } catch {
      if (watch?.handle === handle) {
        stopLog()
        zoneDirty = true
        refreshZoneView()
        toast(T('Günlük izleme durdu.', 'Log watch stopped.'))
      }
    } finally {
      busy = false
    }
  }
  watch = { handle, timer: setInterval(tick, 5000), auto }
  await tick()
}
function choose(mode, accept) {
  fileMode = mode
  $('upload').value = ''
  $('upload').accept = accept
  $('upload').click()
}
const invalid = () =>
  toast(
    T(
      'Dosya veya kod okunamadı. Türünü ve boyutunu kontrol et.',
      'Could not read file or code. Check type and size.',
    ),
  )
$('upload').onchange = async (e) => {
  const file = e.target.files[0]
  if (!file) return
  try {
    if (fileMode === 'log') {
      const dest = p
      const next = await readLog(file)
      if (dest !== p) return
      stopLog()
      receiveLog(next)
    } else {
      if (file.size > (fileMode === 'snapshot' ? 4194304 : 524288)) throw Error()
      const text = (await file.text()).trim()
      if (fileMode === 'restore') restore(JSON.parse(text))
      if (fileMode === 'import') {
        const raw = JSON.parse(text)
        if (raw?.format === 'poematic-build-1') return studio.openPreview(raw)
        const data = inspectPlan(raw)
        if (
          (p.plan || sessionPlan) &&
          !confirm(T('Açık plan ve plan tikleri değiştirilsin mi?', 'Replace the open plan and its checks?'))
        )
          return
        sessionPlan = null
        clearImported()
        sourcePlan = raw
        delete p.following
        p.plan = data
        tab = 'profile'
      }
      if (fileMode === 'snapshot')
        useCharacter(text.startsWith('{') ? parseCharacter(JSON.parse(text)) : await parsePob(text))
    }
    save()
    render()
  } catch {
    invalid()
  }
}
function changeStage(index) {
  pendingRoute = null
  townPreview = null
  p.stage = index
  section = ms().length ? 'story' : 'rewards'
  openSkill = ''
}
function move(delta) {
  pendingRoute = null
  const list = ms()
  const next = list[list.indexOf(zone()) + delta]
  townPreview = null
  if (next) p.zones[stage()] = next.id
  else if (stages[p.stage + delta]) {
    changeStage(p.stage + delta)
    const m = ms().at(delta === 1 ? 0 : -1)
    if (m) p.zones[stage()] = m.id
  }
}
function setCheck(id, on) {
  if (on) p.checked[id] = true
  else delete p.checked[id]
}
document.addEventListener('change', (e) => {
  const el = e.target
  const key = el.dataset.key,
    selectId = el.dataset.select,
    i = Number(el.value)
  if (key) setCheck(key, el.checked)
  else if (selectId === 'zone') {
    pendingRoute = null
    townPreview = null
    p.zones[stage()] = ms()[i].id
  } else if (selectId === 'league') p.league = i
  else if (selectId === 'profile') switchProfile(i)
  else if (selectId === 'stage') changeStage(i)
  else if (selectId === 'tab') tab = tabs()[i][0]
  else return
  save()
  render()
  if (mini && ['zone', 'tab', 'stage'].includes(selectId)) window.scrollTo(0, 0)
})
document.addEventListener('input', (e) => {
  if (e.target.id === 'hud-opacity') {
    hudOpacity = e.target.valueAsNumber
    $('hud-value').textContent = hudOpacity + '%'
    host?.postMessage('hud-opacity:' + hudOpacity)
  }
  if (e.target.id === 'notes') {
    p.note = e.target.value
    save()
  }
})
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.id === 'newtask') document.querySelector('[data-a="add"]').click()
})
async function copy(value) {
  try {
    await navigator.clipboard.writeText(value)
    toast(T('Kopyalandı', 'Copied') + (value.length < 75 ? ' · ' + value : ''))
    return true
  } catch {
    modal(T('Kopyala', 'Copy'), `<input id="manual" readonly value="${E(value)}">`)
    $('manual').select()
  }
}
document.addEventListener('click', async (e) => {
  const action = e.target.closest('[data-a]')?.dataset.a
  if (!action) return
  const [a, v] = action.split(':')
  try {
    switch (a) {
      case 'locate':
        return openLocation(locations[Number(v)])
      case 'compare':
        return compare.action(v)
      case 'craft':
        await studio.action(action.slice(6))
        return
      case 'draft-character':
        tab = 'craft'
        await studio.action('character')
        break
      case 'draft-plan':
        await studio.action('linked')
        tab = 'craft'
        break
      case 'reload':
        return location.reload()
      case 'close':
        return dialog.close()
      case 'settings':
        return settings()
      case 'patch':
        return patch()
      case 'tab':
        tab = v
        break
      case 'stage':
        changeStage(+v)
        break
      case 'section':
        section = v
        break
      case 'skill':
        tab = 'skills'
        openSkill = v
        break
      case 'expand':
        openSkill = openSkill === v ? '' : v
        break
      case 'next':
        move(1)
        break
      case 'prev':
        move(-1)
        break
      case 'boss':
      case 'clear':
        boss = a === 'boss'
        break
      case 'checkzone': {
        const items = steps(zone()),
          on = count(items) !== items.length
        for (const s of items) setCheck(s.id, on)
        break
      }
      case 'add': {
        const text = $('newtask').value.trim()
        if (!text || p.custom.length >= 500) return
        p.custom.push({
          id: 'my-' + crypto.randomUUID(),
          stage: p.stage,
          text,
          ...($('pinzone')?.checked ? { zone: zone().id } : {}),
        })
        break
      }
      case 'remove':
        p.custom = p.custom.filter((c) => c.id !== v)
        delete p.checked[v]
        break
      case 'language':
        db.lang = T('en', 'tr')
        break
      case 'mini':
        if (host) return host.postMessage('toggle-mini')
        mini = !mini
        break
      case 'toggle-pass':
        if (host && mini && passAvailable && !passClicks) host.postMessage('toggle-pass')
        return
      case 'apply':
        p.name = $('name').value.trim() || p.name
        p.level = Math.min(100, Math.max(0, Math.round(Number($('lvl').value))))
        dialog.close()
        break
      case 'new':
        addProfile({ ...fresh(), name: 'Oracle ' + (db.profiles.length + 1) })
        break
      case 'delete':
        if (db.profiles.length > 1 && confirm(T('Bu profil silinsin mi?', 'Delete this profile?'))) {
          db.profiles.splice(db.active, 1)
          switchProfile(0)
        }
        break
      case 'backup': {
        const { plan, following, autoZone, ...rest } = p
        rest.checked = Object.fromEntries(
          Object.entries(p.checked).filter(([k]) => !/^(import-|cf-|pinned-)/.test(k)),
        )
        return download('PoeMatic.json', { format: 'poematic-1', ...rest })
      }
      case 'native':
        download('PM ' + (p.stage + 1) + ' - ' + act() + '.build', nativePlan(p.stage, db.lang))
        return toast(T('Hedef klasör', 'Destination') + ' · Documents/My Games/Path of Exile 2/BuildPlanner')
      case 'import':
        return choose(a, '.build,.poematic.json')
      case 'restore':
        return choose(a, '.json')
      case 'snapshot':
        return choose(a, '.xml,.json,.txt')
      case 'dropplan':
        if (confirm(T('Açık build bu profilden kaldırılsın mı?', 'Remove this build from the profile?')))
          clearImported()
        break
      case 'parsecode':
        useCharacter(await parsePob($('pob').value.trim()))
        break
      case 'forget':
        compare.clear()
        stopCompanion()
        character = null
        break
      case 'login':
      case 'logout':
        requestedProfile = a === 'login' ? p : null
        return host?.postMessage(a)
      case 'character':
        requestedProfile = p
        return host?.postMessage('character:' + characters[+v].name)
      case 'zone-auto':
        await toggleZones()
        break
      case 'log':
        await openLog()
        break
      case 'level':
        p.level = log.levels[+v].level
        toast('Lv. ' + p.level)
        break
      case 'unwatch':
        stopLog()
        break
      case 'gotoArea': {
        if (!detectedRoute) return
        goToRoute(detectedRoute)
        tab = 'guide'
        break
      }
      case 'copy':
        return copy('"' + targets[+v][4] + '"')
      case 'clip':
        return copy(v)
      default:
        return
    }
    save()
    render()
    if (['skill', 'expand'].includes(a) && openSkill)
      document.querySelector('[data-a="expand:' + openSkill + '"]')?.scrollIntoView({ block: 'nearest' })
    if (a === 'tab' || a === 'mini' || (mini && ['next', 'prev', 'gotoArea', 'section'].includes(a)))
      window.scrollTo(0, 0)
  } catch (err) {
    if (err.name !== 'AbortError') invalid()
  }
})
host?.addEventListener('message', async ({ data }) => {
  if (!data || typeof data !== 'object') return
  if (typeof data.zoneDefault === 'boolean') {
    if (desktopZones) return
    desktopZones = true
    if (data.zoneDefault && p.autoZone === undefined) {
      p.autoZone = true
      save()
    }
    if (p.autoZone && !watch) startNativeZones()
    zoneDirty = true
    refreshZoneView()
    return
  }
  if ('zoneSubscription' in data) {
    if (data.zoneSubscription !== zoneSubscription || zoneState === 'off') return
    const event = data.event
    if (!['watching', 'waiting', 'missing', 'unavailable'].includes(event?.zoneFeed)) return
    zoneState = event.zoneFeed
    receiveLog(zoneState === 'watching' ? { ...areaInfo(event.area), levels: [] } : null)
    return
  }
  if (detached && (data.pobXml || data.companion)) return
  if (data.companion === 'unavailable') {
    stale = true
    toast(
      T(
        'Yerel dosya okunamadı. Son veriyi koruyup tekrar deneyeceğim.',
        'Local save unavailable. Keeping last snapshot and retrying.',
      ),
    )
    return
  }
  if (data.pobXml) {
    const dest = p
    const id = ++seq
    try {
      const snapshot = await parsePob(data.pobXml)
      const plan = data.planner && inspectPlan(JSON.parse(data.planner))
      if (plan) {
        const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(data.planner))
        plan.fingerprint = Array.from(new Uint8Array(digest).slice(0, 8), (x) =>
          x.toString(16).padStart(2, '0'),
        ).join('')
      }
      if (dest !== p || detached || id !== seq) return
      stale = false
      sourcePlan = data.planner && JSON.parse(data.planner)
      sessionPlan = plan
      const repeat = !!syncedAt
      syncedAt = new Date().toLocaleTimeString()
      character = snapshot
      if (dialog.open && disposeLocator) locationDirty = true
      if (
        !dialog.open &&
        !document.querySelector('textarea:focus,input:focus,select:focus') &&
        (tab !== 'craft' || document.querySelector('.cf-shelf'))
      )
        render()
      if (repeat) toast(T('PoB dosyasından güncellendi', 'Refreshed from PoB save'))
    } catch {
      invalid()
    }
    return
  }
  if (typeof data?.mini === 'boolean') {
    mini = data.mini
    if (Number.isInteger(data.hudOpacity) && data.hudOpacity >= 65 && data.hudOpacity <= 100)
      hudOpacity = data.hudOpacity
    passAvailable = mini && data.passAvailable === true
    passClicks = passAvailable && data.passClicks === true
    render()
    return
  }
  if (typeof data.passClicks === 'boolean') {
    // A hotkey can arrive while a note or map is open. Preserve the page and focus.
    passClicks = mini && passAvailable && data.passClicks
    app.querySelector('.top')?.classList.toggle('pass-active', passClicks)
    return
  }
  if (['characters', 'detail'].includes(data.oauth) && requestedProfile !== p) return
  if (data.oauth === 'characters') {
    oauth = 'connected'
    characters = data.characters
  } else if (data.oauth === 'detail') {
    try {
      useCharacter(parseCharacter(data.character))
      save()
    } catch {
      invalid()
    }
  } else if (data.oauth === 'error') return toast(data.message || 'OAuth error')
  else if (data.oauth) {
    oauth = data.oauth
    if (oauth === 'ready') {
      characters = []
      character = null
    }
  }
  render()
})
render()
window.addEventListener('hashchange', studio.openHash)
studio.openHash()
host?.postMessage('auth-status')
if (!host && 'serviceWorker' in navigator && location.protocol === 'https:')
  navigator.serviceWorker
    .register('./sw.js')
    .catch(() => toast(T('Çevrimdışı kayıt başarısız.', 'Offline cache failed.')))
