import { icon as I } from './icons.js'
import { classes, gems, supports, pathFor, passivesFor } from './catalog.js'
import { home, stageNames, stages, targets, leagues, passiveDirections } from './plan.js'
import { quests } from './quests.js'
import { skills as guideSkills } from './skills.js'
import { socketGroups } from './snapshot.js'
import { mountTree } from './craft-map.js'
import { locatorRoute } from './passive-locator.js'
import {
  classById,
  activeById,
  supportById,
  passiveById,
  slots,
  validateDraft,
  blank,
  emptyChapter,
  fromNative,
  fromLink,
  fromSnapshot,
  template,
  toNative,
  shareURL,
  checks,
} from './craft-model.js'

const key = 'poematic:craft:1'
const selector = (s) => document.querySelector(s)
const ids = (chapter) => chapter.passives.map((v) => v.id)
const clone = structuredClone
const titleOf = (id) => (classById.has(id) ? classById.get(id).base + ' · ' + classById.get(id).name : id)
const safeName = (name) =>
  'PM ' +
  name
    .replace(/[^\p{L}\p{N} _-]/gu, ' ')
    .trim()
    .slice(0, 70)
    .replace(/[ .]+$/, '')
const skillName = (v) => activeById.get(v.id)?.name || v.id
const skillArt = new Map(guideSkills.map((skill) => [skill.name, skill.icon]))
const legacy = (v) => /SupportGemBranchingFissures(Two)?$/.test(v.id)
const supportName = (v) =>
  legacy(v)
    ? 'Branching Fissures' + (v.id.endsWith('Two') ? ' II' : ' I')
    : supportById.get(v.id)?.name || v.id
const linked = (v) => [skillName(v), ...v.support_skills.map(supportName)].join(' · ')
const slotName = (id) => id.replace(/([a-z])([A-Z0-9])/g, '$1 $2')
const nodeNames = (asc) => new Map(passivesFor(asc).map((v) => [v.id, v.name]))

const codeOf = (text) => {
  let n = 2166136261
  for (const ch of text) n = Math.imul(n ^ ch.codePointAt(0), 16777619)
  return (n >>> 0).toString(36)
}
function match(rows, input) {
  const parts = input.trim().toLowerCase().split(/\s+/)
  return rows
    .map((v, i) => ({ v, i }))
    .filter(({ v }) => parts.every((part) => v.name.toLowerCase().includes(part)))
    .sort(
      (a, b) =>
        Number(b.v.name.toLowerCase().startsWith(parts[0])) -
        Number(a.v.name.toLowerCase().startsWith(parts[0])),
    )
    .slice(0, 12)
}
export function createCraft({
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
  redraw,
  go,
  profile,
  context,
  copy,
}) {
  const B = (a, label, icon = '', cls = 'btn') => btn('craft:' + a, label, icon, cls)
  const X = (a, icon, label) => iconBtn('craft:' + a, icon, label)

  const actionName = () => T('Build oluştur', 'Craft a build')
  const official = 'https://pathofexile2.com/my-account/builds/upload'
  const untitled = () => T('Adsız build', 'Untitled build')
  const summary = (d) =>
    E(titleOf(d.ascendancy) || T('Sınıf seçilmedi', 'No class selected')) +
    ' · ' +
    d.chapters.length +
    ' ' +
    T('aşama', 'stages')
  const row = (...parts) => `<div class="row craft-row">${parts.join('')}</div>`
  const panel = (title, icon, body, tools = '') =>
    `<section class="panel"><div class="panel-head"><h3>${I(icon, 18)}${title}</h3>${tools}</div><div class="pad craft-content">${body}</div></section>`
  const field = (key, caption, val, max = 130, rows = 0, hint = '') =>
    `<label class="cf-field"><span>${caption}</span>${rows ? `<textarea data-field="${key}" rows="${rows}" maxlength="${max}" placeholder="${E(hint)}">${E(val)}</textarea>` : `<input data-field="${key}" maxlength="${max}" value="${E(val)}" placeholder="${E(hint)}">`}</label>`
  const opt = (value, txt, selected) =>
    `<option value="${E(value)}" ${selected ? 'selected' : ''}>${E(txt)}</option>`
  const options = (rows, current) => rows.map(({ id, name }) => opt(id, name, current === id)).join('')
  let library = [],
    previous = null,
    disabled = false,
    active = '',
    incoming = null,
    mode = 'library',
    stage = 0,
    part = 'skills',
    skill = -1,
    focus = '',
    undo = [],
    redo = [],
    lastField = '',
    picker = null,
    cleanup,
    share = null,
    omitted = [],
    previewMode = false
  try {
    previous = localStorage.getItem(key)
    if (previous !== null)
      library = JSON.parse(previous).map((entry) => {
        if (!/^[a-f0-9-]{36}$/.test(entry.id)) throw Error()
        return { id: entry.id, d: validateDraft(entry.d) }
      })
  } catch {
    disabled = true
  }
  const record = (id = active) => library.find((r) => r.id === id)
  const draft = () => incoming || record()?.d
  const chapter = (d = draft(), i = stage) => d.chapters.find((c) => c.stage === i)
  const followed = () => record(profile().following || '')?.d
  const followStage = () => {
    const d = followed()
    if (!d) return
    return d.chapters.filter((c) => c.stage <= profile().stage).at(-1) || d.chapters[0]
  }
  const close = () => selector('#dialog').close()
  const playBtn = (id) => B('play:' + id, T('Takip et', 'Follow'), 'Play', 'primary')
  function status() {
    const node = selector('#cf-status')
    if (node) {
      node.textContent = disabled
        ? T('Kaydedilemedi · JSON indir', 'Save failed · Export JSON')
        : T('Cihazında kayıtlı', 'Saved locally')
      node.classList.toggle('warn', disabled)
    }
    for (const [action, stack] of [
      ['undo', undo],
      ['redo', redo],
    ]) {
      const button = selector('[data-a="craft:' + action + '"]')
      if (button) button.disabled = !stack.length
    }
  }
  function save() {
    try {
      if (disabled || localStorage.getItem(key) !== previous) throw Error()
      const json = JSON.stringify(library)
      localStorage.setItem(key, json)
      previous = json
    } catch {
      if (!disabled)
        toast(
          T(
            'Depolama dolu veya başka pencere kaydetti. JSON indirip yeniden yükle.',
            'Storage full or another window saved. Export JSON and reload.',
          ),
        )
      disabled = true
    }
    status()
  }
  function reset() {
    skill = -1
    focus = ''
    lastField = ''
  }
  function edit(id, preferred) {
    if (location.hash.startsWith('#build='))
      history.replaceState(null, '', location.pathname + location.search)
    active = id
    incoming = null
    mode = 'edit'
    previewMode = false
    part = 'skills'
    omitted = []
    const d = draft()
    stage = Number.isInteger(preferred) && chapter(d, preferred) ? preferred : d.chapters[0].stage
    undo = []
    redo = []
    reset()
  }
  function add(d, preferred) {
    const id = crypto.randomUUID()
    library.unshift({ id, d: validateDraft(d) })
    edit(id, preferred)
    save()
  }
  function checkpoint(field) {
    if (field && lastField === field) return
    lastField = field || ''
    undo.push({ stage, d: clone(draft()) })
    if (undo.length > 32) undo.shift()
    redo = []
  }
  function travel(from, to) {
    if (!from.length) return
    to.push({ stage, d: draft() })
    const old = from.pop()
    stage = old.stage
    record().d = old.d
    reset()
  }
  function openPreview(d) {
    incoming = validateDraft(d)
    stage = d.chapters[0].stage
    mode = 'preview'
    previewMode = true
    reset()
    omitted = []
    part = 'skills'
    go('craft')
  }
  function shelf() {
    const c = context()
    const pick = (a, icon, name, sub) =>
      B(a, `<span><b>${name}</b><small>${sub}</small></span>${I('ChevronRight', 16)}`, icon, 'cf-source')
    return `<section class="cf-hero"><div class="eyebrow">${I('Hammer', 18)} POEMATIC <i></i> 1.0</div>
   <h1>${actionName()}</h1><p>${T('İlk beceriden haritalara kadar kendi rotanı hazırla. Arkadaşların adımları oyun sırasında işaretleyebilir.', 'Plan a route from your first gem to maps. Friends can check off each step as they play.')}</p>
   ${row(B('new', T('Sıfırdan başla', 'Start from scratch'), 'Plus', 'primary'), B('template', 'Plants Oracle · ' + T('Şablon', 'Template'), 'Layers'))}
  </section>
  <div class="cf-shelf">
   ${panel(
     T('Build’lerim', 'My builds'),
     'Library',
     library.length
       ? library
           .map(
             ({ id, d }) => `<div class="cf-record">
    <button data-a="craft:edit:${id}"><span><b>${E(d.title || untitled())}</b><small>${summary(d)} ${profile().following === id ? ' · ' + T('Takipte', 'Following') : ''}</small></span></button>
    ${row(X('duplicate:' + id, 'Copy', T('Kopyasını oluştur', 'Duplicate')), X('remove:' + id, 'Trash2', T('Sil', 'Delete')), B('edit:' + id, T('Düzenle', 'Edit'), 'PenLine', 'btn compact'))}
   </div>`,
           )
           .join('')
       : `<div class="cf-empty">${I('NotebookPen', 32)}<b>${T('İlk taslağın burada görünecek', 'Your first draft will appear here')}</b><p>${T('Bir şablon seç veya planını içe aktar. Taslaklar bu cihazda saklanır.', 'Choose a template or import a plan. Drafts are saved on this device.')}</p></div>`,
     `<strong>${library.length}</strong>`,
   )}
   ${panel(
     T('İçe aktar', 'Import'),
     'FileUp',
     [
       pick(
         'paste',
         'Link2',
         T('Paylaşım bağlantısı', 'Shared link'),
         T('PoeMatic bağlantısını yapıştır', 'Paste a PoeMatic link'),
       ),
       pick('file', 'FileUp', T('Dosya aç', 'Open file'), '.build · .poematic.json'),
       ...(c.native
         ? [pick('linked', 'Layers', T('Açık planı kopyala', 'Copy open plan'), E(c.native.name))]
         : []),
       pick(
         c.character ? 'character' : 'get-character',
         'UserRound',
         T('Karakterden oluştur', 'From character'),
         c.character
           ? E(c.character.className) + ' · Lv. ' + c.character.level
           : T('Önce PoB veya JSON aç', 'Import a PoB or JSON first'),
       ),
     ].join(''),
   )}
  </div>`
  }
  function entries(c) {
    return [
      ['skills', T('Beceriler', 'Skills'), 'Gem'],
      ['passives', T('Pasifler', 'Passives'), 'Waypoints'],
      ['inventory_slots', T('Ekipman', 'Gear'), 'Shield'],
      ['steps', T('Rehber', 'Guide'), 'BookOpen'],
    ]
      .map(([id, label, icon]) =>
        B('part:' + id, label + ' <small>' + c[id].length + '</small>', icon, part === id ? 'active' : ''),
      )
      .join('')
  }
  function stageBar(d, readOnly = false) {
    return `<div class="stagebar cf-stages" aria-label="${T('Aşamalar', 'Stages')}">${stageNames
      .map((v, i) => {
        const filled = chapter(d, i)
        if (readOnly && !filled) return ''
        const current = i === stage ? 'class="selected" aria-current="step"' : ''
        return `<button data-a="craft:stage:${i}" ${current}>${filled ? '<span class="diamond"></span>' : I('Plus', 15)}${v}</button>`
      })
      .join('')}</div>`
  }
  function moveButtons(i, len, remove = true) {
    return `<div class="cf-tools">${i ? X('up:' + i, 'ArrowUp', T('Yukarı taşı', 'Move up')) : ''}${i < len - 1 ? X('down:' + i, 'ArrowDown', T('Aşağı taşı', 'Move down')) : ''}${remove ? X('delete:' + i, 'Trash2', T('Kaldır', 'Remove')) : ''}</div>`
  }
  function skills(c) {
    const s = c.skills[skill]
    return `<div class="cf-action"><h3>${T('Aktif beceriler', 'Active skills')}</h3>${B('find:active', T('Beceri ekle', 'Add skill'), 'Plus', 'primary compact')}</div>
   ${!c.skills.length ? `<div class="cf-empty">${I('Gem', 34)}<b>${T('Ana becerini seç', 'Pick your main skill')}</b><p>${T('Önce ana beceriyi ekle. Ardından destek taşlarını tak ve kullanımını anlat.', 'Start with an active skill. Add its supports and explain when to use it.')}</p></div>` : ''}
   ${c.skills
     .map(
       (g, i) => `<div class="cf-item ${i === skill ? 'chosen' : ''}">
    <div class="cf-action"><button class="cf-line" data-a="craft:skill:${i}" aria-expanded="${i === skill}"><span class="art ${skillArt.get(skillName(g)) || 'magic'}"><span class="cf-number">${i + 1}</span></span><span><b>${E(skillName(g))} ${activeById.get(g.id)?.meta ? '<small>Meta</small>' : ''}</b>
    <small>${E(g.support_skills.map(supportName).join(' · ')) || T('Destek seç', 'Choose supports')}</small></span></button>${moveButtons(i, c.skills.length)}</div>
    ${
      i === skill
        ? `<div class="cf-detail">
      <div class="cf-action"><strong>${T('Destekler', 'Supports')} · ${s.support_skills.length} / 5</strong>${s.support_skills.length < 5 ? B('find:support', T('Destek ekle', 'Add support'), 'Plus', 'btn compact') : ''}</div>
      ${s.support_skills.some(legacy) ? B('replace', T('Rapid Casting I ile değiştir', 'Replace with Rapid Casting I'), 'RefreshCw', 'btn compact') : ''}
      ${row(...s.support_skills.map((gem, j) => `<span class="cf-tag">${j ? X('left:' + j, 'ChevronLeft', T('Öne al', 'Move earlier')) : ''}${E(supportName(gem))}${X('unlink:' + j, 'X', T('Kaldır', 'Remove'))}</span>`))}
      ${field('hint:' + i, T('Oyun içi ipucu', 'In-game hint'), s.additional_text, 2000, 2, T('Ne zaman ve hangi sırayla?', 'When to use it and in which order'))}
    </div>`
        : ''
    }</div>`,
     )
     .join('')}
    <p>${T('Destekleri öncelik sırasına diz. Seviye, silah ve taş uyumunu oyun içinde doğrula.', 'Order supports by priority. Check level, weapon and gem compatibility in game.')}</p>`
  }
  function tree(d, c) {
    if (!classById.has(d.ascendancy))
      return `<div class="cf-empty">${I('Waypoints', 32)}<b>${T('Önce uzmanlık seç', 'Choose your ascendancy first')}</b>${classSelect(d)}</div>`
    const names = nodeNames(d.ascendancy),
      selected = c.passives.findIndex((v) => v.id === focus)
    const path = focus && selected < 0 ? pathFor(d.ascendancy, ids(c), focus) : []
    const ascend = c.passives.filter((v) => passiveById.get(v.id)?.ascendancy).length
    return `<div class="cf-action"><strong>${c.passives.length - ascend} ${T('normal', 'regular')} · ${ascend} Ascendancy</strong>${B('find:node', T('Pasif ara', 'Find passive'), 'Search', 'primary compact')}</div>
   <div class="craft-tree"></div>
   ${
     focus
       ? `<div class="cf-item chosen cf-detail"><div class="cf-action"><b>${E(names.get(focus) || focus)}</b>
   ${selected >= 0 ? B('delete:' + selected, T('Kaldır', 'Remove'), 'Trash2', 'btn compact') : path.length ? B('path', T('Yolu ekle', 'Add path') + ' · +' + path.length, 'Waypoints', 'primary compact') : B('single', T('Sadece bu düğüm', 'Only this node'), 'Plus', 'btn compact')}</div>
   ${(passivesFor(d.ascendancy).find((n) => n.id === focus)?.stats || []).map((s) => '<strong>' + E(s) + '</strong>').join('')}${selected >= 0 ? field('hint:' + selected, T('Pasif ipucu', 'Passive hint'), c.passives[selected].additional_text, 1000) : path.length ? `<p>${E(path.map((node) => names.get(node)).join(' → '))}</p>` : `<p class="warn">${T('Bağlantı bulunamadı. Sınıfı ve ön koşulları kontrol et.', 'No path found. Check the class and prerequisites.')}</p>`}</div>`
       : `<p>${T('Bir düğüme dokun veya adını ara. Puan harcamadan önce yolu incele.', 'Pick a node or search by name to preview its path and cost.')}</p>`
   }
   <div class="cf-list">${c.passives.map((node, i) => `<div class="cf-action"><button class="cf-line" data-a="craft:node:${i}"><span class="cf-number">${i + 1}</span><span>${E(names.get(node.id) || node.id)}<small>${E(node.additional_text)}</small></span></button>${moveButtons(i, c.passives.length)}</div>`).join('')}</div>`
  }
  function gear(c) {
    const open = slots.filter((id) => !c.inventory_slots.some((g) => g.inventory_id === id))
    return `<div class="cf-action"><h3>${T('Ekipman hedefleri', 'Gear targets')}</h3>${open.length ? row(`<select aria-label="Slot" id="cf-slot">${open.map((id) => opt(id, slotName(id))).join('')}</select>`, B('addslot', T('Ekle', 'Add'), 'Plus', 'primary compact')) : ''}</div>
    ${!c.inventory_slots.length ? `<p>${T('Bir yuva seç. Hangi özelliklerin önemli olduğunu ve satıcıda aratılacak ifadeyi yaz.', 'Choose a slot. Add modifier priorities and the text to search at a vendor.')}</p>` : ''}
    ${c.inventory_slots
      .map(
        (g, i) => `<div class="cf-item cf-detail">
     <div class="cf-action"><b>${E(slotName(g.inventory_id))}</b>${moveButtons(i, c.inventory_slots.length)}</div>
     ${field('hint:' + i, T('Aranan özellikler', 'Stat priorities'), g.additional_text, 2500, 2)}
     <div class="cf-pair">${field('unique:' + i, T('Benzersiz eşya', 'Unique name'), g.unique_name, 150)}${field('filter:' + i, T('Satıcı filtresi', 'Vendor filter'), g.filter, 180, 0, 'movement speed')}</div>
    </div>`,
      )
      .join('')}`
  }
  function guide(c) {
    const rewards = quests[stages[stage]] || []
    return `<div class="cf-pair">${field('clear', T('Grup rotasyonu', 'Clear rotation'), c.clear, 1200, 3)}${field('boss', T('Boss rotasyonu', 'Boss rotation'), c.boss, 1200, 3)}</div>
   <div class="cf-action"><h3>${T('Takip edilecek adımlar', 'Checklist')}</h3>${B('step', T('Adım ekle', 'Add step'), 'Plus', 'primary compact')}</div>
   ${rewards.length ? `<div class="cf-action"><select id="cf-reward" aria-label="${T('Görev ödülü', 'Quest reward')}">${rewards.map((r, i) => opt(i, r.zone + ' · ' + r.name)).join('')}</select>${B('reward', T('Ödül ekle', 'Add reward'), 'Gift', 'btn compact')}</div>` : ''}
   ${c.steps.map((step, i) => `<div class="cf-action">${field('step:' + i, T('Adım', 'Step') + ' ' + (i + 1), step, 300)}${moveButtons(i, c.steps.length)}</div>`).join('')}`
  }

  function classSelect(d) {
    const rows = classes
      .map((c) => ({ id: c.id, name: c.base + ' · ' + c.name }))
      .sort((a, b) => a.name.localeCompare(b.name))
    return `<label class="cf-field">Ascendancy<select data-cf-class>${opt('', T('Uzmanlık seç', 'Choose ascendancy'), !d.ascendancy)}${d.ascendancy && !classById.has(d.ascendancy) ? opt(d.ascendancy, d.ascendancy, true) : ''}${options(rows, d.ascendancy)}</select></label>`
  }
  function review(d, c) {
    const r = checks(d, c)
    const issues = [
      r.missing && T('Bir başlık yaz.', 'Add a title.'),
      r.empty && T('Bu aşama boş.', 'Empty stage.'),
      c.skills.some((s) => s.support_skills.some(legacy)) &&
        T('1.0 · Branching Fissures artık kesilemiyor.', '1.0 · Branching Fissures can no longer be cut.'),
      r.unknown && T('Katalog dışı kimlikler var.', 'IDs outside the catalog.'),
      r.duplicate &&
        T('Yinelenen hedef veya aynı aileden destek var.', 'Duplicate target or support family.'),
      r.overflow && T('Bir beceride 5’ten fazla destek var.', 'More than 5 supports on a skill.'),
      r.noClass && T('Bağlantı kontrolü için uzmanlık seç.', 'Choose an ascendancy to check paths.'),
      r.disconnected.length > 0 &&
        T('Bağlantısız pasifler', 'Disconnected nodes') +
          ' · ' +
          r.disconnected.length +
          ' (' +
          r.disconnected
            .slice(0, 2)
            .map((id) => passiveById.get(id)?.name || id)
            .join(', ') +
          ')',
    ].filter(Boolean)
    return `<div class="cf-feedback">${issues.length ? issues.map((v) => `<p class="warn">${I('TriangleAlert', 15)} ${E(v)}</p>`).join('') : `<strong>${I('CircleCheck', 16)} ${T('Temel kontroller geçti', 'Basic checks passed')}</strong>`}
  ${r.meta ? `<p>${T('Meta taşlar oyunun .build biçiminde desteklenmiyor. Açıklamada listelenir.', 'Meta gems are listed in the .build description because the game format does not support them.')}</p>` : ''}</div>`
  }
  const linkBtn = () => B('share', T('Paylaş', 'Share'), 'Share2', 'primary')
  const exportBtn = () => B('native', '.build', 'Download', 'btn compact')
  const libraryBtn = () => B('back', T('Build’lerim', 'My builds'), 'Library', 'textlink')
  function changes(d, c) {
    const prev = d.chapters.filter((v) => v.stage < c.stage).at(-1)
    if (!prev) return ''
    const diff = (a, b, describe) => a.filter((v) => !b.includes(v)).map(describe)
    const names = nodeNames(d.ascendancy)
    const node = (id) => names.get(id) || id
    const gear = (g) =>
      [slotName(g.inventory_id), g.unique_name, g.additional_text, g.filter].filter(Boolean).join(' · ')
    const lines = []
    for (const [key, get, display] of [
      ['skills', linked, (x) => x],
      ['passives', (v) => v.id, node],
      ['inventory_slots', gear, (x) => x],
    ]) {
      const before = prev[key].map(get),
        after = c[key].map(get)
      for (const name of diff(after, before, display)) lines.push('<p><strong>+ </strong>' + E(name) + '</p>')
      for (const name of diff(before, after, display))
        lines.push('<p><span class="warn">− </span>' + E(name) + '</p>')
    }
    return `<details class="cf-diff"><summary>${stageNames[prev.stage]} → ${stageNames[c.stage]} · ${T('Farklar', 'Changes')} (${lines.length})</summary>
   <small>${T('Taşlar, pasifler ve ekipman', 'Gems, passives and gear')}</small>${lines.join('')}</details>`
  }
  function editor(d) {
    const c = chapter(),
      seed = d.chapters.filter((v) => v.stage < stage).at(-1) || d.chapters[0]
    const size = c ? c.skills.length + c.passives.length + c.steps.length + c.inventory_slots.length : 0
    return `<div class="cf-action cf-top">
    ${row(libraryBtn(), X('undo', 'Undo2', T('Geri al', 'Undo')), X('redo', 'Redo2', T('Yinele', 'Redo')), `<small id="cf-status"></small>`)}
    ${row(B('preview', T('Önizleme', 'Preview'), 'Eye'), linkBtn())}</div>
   ${stageBar(d)}
   <div class="cf-layout">
   <aside class="stack">
    ${panel(
      T('Build bilgileri', 'Build details'),
      'PenLine',
      field('title', T('Build adı', 'Build name'), d.title, 160, 0, 'Plants Oracle') +
        classSelect(d) +
        field('author', T('Yazar · isteğe bağlı', 'Author · optional'), d.author, 80) +
        field('intro', T('Nasıl oynanır?', 'How to play'), d.intro, 32768, 3) +
        (omitted.length
          ? `<p class="warn">${T('Aktarılamayanlar', 'Skipped')} · ${E(omitted.join(', '))}</p>`
          : ''),
    )}
    ${c ? panel(stageNames[stage], 'ListChecks', `<div id="cf-review">${review(d, c)}</div>${changes(d, c)}${row(exportBtn(), B('json', T('Tümü · JSON', 'All · JSON'), 'FileDown', 'btn compact'))}${d.chapters.length > 1 ? B('cut', T('Aşamayı kaldır', 'Remove stage'), 'Trash2', 'textlink') : ''}`, `<small>${size} ${T('hedef', 'targets')}</small>`) : ''}
   </aside>
   ${
     c
       ? `<section class="panel"><div class="subtabs cf-tabs">${entries(c)}</div><div class="pad craft-content">${part === 'skills' ? skills(c) : part === 'passives' ? tree(d, c) : part === 'inventory_slots' ? gear(c) : guide(c)}</div></section>`
       : panel(
           stageNames[stage],
           'Layers',
           `<div class="cf-empty"><b>${T('Bu aşamayı nasıl başlatalım?', 'How should this stage start?')}</b>${row(`<select id="cf-from">${d.chapters.map((v) => opt(v.stage, stageNames[v.stage], v === seed)).join('')}</select>`, B('clone', T('Kopyala', 'Duplicate'), 'Copy', 'primary'))}${B('empty', T('Boş aşama ekle', 'Add empty stage'), 'Plus')}</div>`,
         )
   }
   </div>`
  }
  function trade(g) {
    const slot = g.inventory_id.replace(/2$/, '1')
    const category = targets.find((t) => t[0] === slot)?.[2]
    if (!category && !g.unique_name) return ''
    const query = { status: { option: 'online' }, stats: [{ type: 'and', filters: [] }] }
    if (g.unique_name) query.name = g.unique_name
    else if (slot !== 'Weapon1' && slot !== 'Offhand1')
      query.filters = { type_filters: { filters: { category: { option: category } } } }
    else return ''
    const url =
      'https://www.pathofexile.com/trade2/search/poe2/' +
      encodeURIComponent(leagues[profile().league] || leagues[0]) +
      '?q=' +
      encodeURIComponent(JSON.stringify({ query, sort: { price: 'asc' } }))
    return link(url, E(g.unique_name || slotName(slot)) + ' · Trade')
  }
  function read(d, c, category = '', following = false) {
    const names = nodeNames(d.ascendancy),
      ch = context().character
    const directions = passiveDirections(
      c.passives.map((v) => names.get(v.id) || passiveById.get(v.id)?.name),
      c.passives.map((v) => v.additional_text),
      T('tr', 'en'),
    )
    const tree =
      following && category === 'passives'
        ? locatorRoute(
            d.ascendancy,
            c.passives.map((v) => passiveById.get(v.id)?.hash),
            directions,
            ch,
          )
        : null
    const task = (id, title, desc, known = false, passiveIndex) => {
      const tag = following && passiveIndex !== undefined ? 'small' : 'p'
      const body = `<b>${E(title)}</b>${known ? ' <strong>✓ ' + T('Karakterde', 'On character') + '</strong>' : ''}${desc ? '<' + tag + '>' + E(desc) + '</' + tag + '>' : ''}`
      if (!following) return `<div class="cf-read">${body}</div>`
      const key = 'cf-' + profile().following + '-' + c.stage + '-' + codeOf(id)
      return passiveIndex === undefined ? mark(key, body) : passiveMark(key, body, tree, passiveIndex)
    }
    const copyBtn = (group, i) => X('copy:' + group + ':' + i, 'Copy', T('Kopyala', 'Copy'))
    const show = (name) => !category || category === name
    return [
      show('guide') &&
        panel(
          stageNames[c.stage] + ' · ' + T('Oyun planı', 'Game plan'),
          'BookOpen',
          (d.intro ? `<p>${E(d.intro)}</p>` : '') +
            [
              [T('Grup', 'Clear'), c.clear],
              ['Boss', c.boss],
            ]
              .filter(([, v]) => v)
              .map(([a, b]) => `<div><strong>${a}</strong><p>${E(b)}</p></div>`)
              .join('') +
            c.steps.map((s, i) => task('step' + i + s, s)).join('') +
            (!d.intro && !c.clear && !c.boss && !c.steps.length
              ? `<p>${T('Bu aşamadaki becerileri ve hedefleri incele.', 'Review the skills and targets in this stage.')}</p>`
              : ''),
        ),
      show('skills') &&
        panel(
          T('Beceriler', 'Skills') + ' · ' + c.skills.length,
          'Gem',
          c.skills
            .map(
              (s, i) =>
                `<div class="cf-action">${task('s' + linked(s), skillName(s), [s.support_skills.map(supportName).join(' · '), s.additional_text, ...s.support_skills.map((g) => g.additional_text && supportName(g) + ' · ' + g.additional_text)].filter(Boolean).join('\n'), ch && socketGroups(ch).some((group) => group.includes(skillName(s)) && s.support_skills.every((g) => group.includes(supportName(g)))))}${copyBtn('skills', i)}</div>`,
            )
            .join('') || '—',
        ),
      show('passives') &&
        panel(
          T('Pasifler', 'Passives') + ' · ' + c.passives.length,
          'Waypoints',
          c.passives
            .map((v, i) =>
              task(
                'p' + v.id + (v.weapon_set || 0),
                i + 1 + '. ' + (names.get(v.id) || passiveById.get(v.id)?.name || v.id),
                directions[i].text,
                ch?.passives.includes(passiveById.get(v.id)?.hash),
                i,
              ),
            )
            .join('') || '—',
        ),
      show('gear') &&
        panel(
          T('Ekipman', 'Gear') + ' · ' + c.inventory_slots.length,
          'Shield',
          c.inventory_slots
            .map(
              (g, i) =>
                `<div>${task('g' + g.inventory_id + g.additional_text, slotName(g.inventory_id) + (g.unique_name ? ' · ' + g.unique_name : ''), g.additional_text)}${row(g.filter ? B('copy:inventory_slots:' + i, E(g.filter), 'Copy', 'btn compact') : '', trade(g))}</div>`,
            )
            .join('') || '—',
        ),
    ]
      .filter(Boolean)
      .join('')
  }
  function preview(d) {
    const c = chapter()
    return `<div class="cf-action cf-top">${row(libraryBtn(), incoming ? B('keep', T('Kopyasını düzenle', 'Edit a copy'), 'Copy') : B('return', T('Düzenle', 'Edit'), 'PenLine'))}
  ${row(exportBtn(), incoming ? B('json', 'JSON', 'Download', 'btn compact') : linkBtn(), playBtn(incoming ? 'incoming' : active))}</div>
   <div class="cf-caption"><strong>${incoming ? T('Paylaşılan build', 'Shared build') : T('Önizleme', 'Preview')}</strong><h2>${E(d.title || untitled())}</h2><p>${summary(d)} · ${E(d.author)}</p></div>
   ${stageBar(d, true)}${review(d, c)}${changes(d, c)}
   <div class="cf-preview">${read(d, c)}</div>`
  }
  function followedView(tab, campaign, stageBar, extra = '') {
    const d = followed(),
      c = followStage()
    const banner = `<section class="cf-follow"><div class="cf-action"><div><strong>${E(titleOf(d.ascendancy))} · ${E(d.author)}</strong><h2>${E(d.title || untitled())}</h2></div>
   ${row(B('edit:' + profile().following, T('Düzenle', 'Edit'), 'PenLine', 'btn compact'), B('stop', T('Takibi bırak', 'Stop following'), 'X', 'btn compact'))}</div></section>`
    const info =
      c.stage === profile().stage
        ? ''
        : `<p class="cf-note">${T('Bu bölüm için ayrı aşama yok. Gösterilen plan', 'No separate stage for this act. Showing')} · ${stageNames[c.stage]}</p>`
    const aside = read(d, c, tab, true)
    const content =
      tab === 'guide'
        ? `<div class="columns"><div>${campaign()}</div><aside class="stack">${changes(d, c)}${aside}${row(B('nav:skills', T('Beceriler', 'Skills'), 'Gem'), B('nav:passives', T('Pasifler', 'Passives'), 'Waypoints'), B('nav:gear', T('Ekipman', 'Gear'), 'Shield'))}</aside></div>`
        : aside
    return banner + stageBar + info + extra + '<div class="cf-reader">' + content + '</div>'
  }
  function render() {
    const d = draft()
    return (
      '<div class="craft">' +
      (mode === 'library' || !d ? shelf() : previewMode ? preview(d) : editor(d)) +
      '</div>'
    )
  }
  function after() {
    status()
    const rail = selector('.cf-stages')
    const chosen = rail?.querySelector('.selected')
    if (chosen)
      rail.scrollLeft = chosen.offsetLeft - rail.offsetLeft - (rail.clientWidth - chosen.clientWidth) / 2
    const el = selector('.craft-tree')
    if (el) {
      cleanup = mountTree(el, {
        classId: draft().ascendancy,
        ids: ids(chapter()),
        focusId: focus,
        tr: T(true, false),
        onPick: (id) => {
          focus = id
          redraw()
        },
      })
    }
  }
  function find(type) {
    picker = type
    const caption =
      type === 'active'
        ? T('Beceri ekle', 'Add skill')
        : type === 'node'
          ? T('Pasif ara', 'Find passive')
          : T('Destek ekle', 'Add support')
    modal(
      caption,
      `<input id="cf-find" type="search" autocomplete="off" placeholder="${T('İngilizce adla ara', 'Search by English name')}" aria-label="${caption}"><div class="cf-results" id="cf-results"></div>`,
    )
    selector('#cf-find').focus()
    results('')
  }
  function choices() {
    return picker === 'node' ? passivesFor(draft().ascendancy) : picker === 'active' ? gems : supports
  }
  function results(value) {
    const c = chapter()
    const found = match(choices(), value)
    selector('#cf-results').innerHTML =
      found
        .map(({ v, i }) => {
          const chosen =
            picker === 'node'
              ? ids(c).includes(v.id)
              : picker === 'active'
                ? c.skills.some((s) => s.id === v.id)
                : c.skills[skill].support_skills.some((s) => s.id === v.id)
          const meta = picker === 'node' ? v.kind + ' · #' + v.hash : 'Tier ' + v.tier + ' · ' + v.type
          return B(
            'pick:' + i,
            `<span>${E(v.name)}<small>${E(meta)}</small></span>${I(chosen ? 'Check' : picker === 'node' ? 'Crosshair' : 'Plus', 16)}`,
            '',
            'cf-result',
          )
        })
        .join('') || `<p>${T('Sonuç yok. Farklı bir ad dene.', 'No matches. Try another name.')}</p>`
  }
  function shareSheet(d) {
    if (!d.title.trim()) return toast(T('Paylaşmak için başlık yaz.', 'Enter a title before sharing.'))
    share = validateDraft(d)
    const snapshot = share
    modal(
      T('Build paylaş', 'Share build'),
      `<div class="cf-share"><h3>${E(d.title)}</h3><p>${summary(d)} · ${E(d.author)}</p>
    <p>${T('Bağlantı tüm aşamaları, yazar adını ve yazdığın notları içerir. Kişisel bilgiler için kontrol et. Herkes kopyasını açabilir. Sonraki değişiklikler için yeni bağlantı oluştur.', 'The link includes every stage, author and notes. Check for personal details. Anyone can read a copy. Share a new link for later changes.')}</p>
    <textarea readonly id="cf-url" rows="2" aria-label="PoeMatic URL"></textarea><p id="cf-length"></p>
    ${row(B('link', T('Bağlantıyı kopyala', 'Copy link'), 'Link2', 'primary'), B('json', T('Tüm aşamalar · JSON', 'All stages · JSON'), 'Download'))}
    <p>${T('Oyun dosyası seçili aşamayı içerir. Eksiksiz düzenleme için JSON kullan.', 'The game file contains the selected stage. Use JSON for full editing.')}</p>${row(exportBtn(), B('text', T('Metni kopyala', 'Copy text'), 'Copy', 'btn compact'))}
   <p>${T('Oyun içinde güncellemeleri abonelere ulaştırmak için bir aşamanın .build dosyasını resmî siteye kendin yükleyebilirsin.', 'To deliver in-game updates to subscribers, upload one stage’s .build yourself on the official site.')}</p>
   ${link(official, T('Resmî Build Guides’a git', 'Open official Build Guides'))}</div>`,
    )
    selector('#cf-url').onclick = (e) => e.target.select()
    selector('[data-a="craft:link"]').disabled = true
    shareURL(snapshot)
      .then((url) => {
        if (share !== snapshot || !selector('#cf-url')) return
        selector('#cf-url').value = url
        selector('#cf-length').textContent =
          url.length +
          ' ' +
          T('karakter', 'characters') +
          (url.length > 1900
            ? ' · ' +
              T('Mesaj sınırı için JSON dosyasını gönder.', 'Send the JSON file for message length limits.')
            : '')
        selector('[data-a="craft:link"]').disabled = false
      })
      .catch(() => {
        if (selector('#cf-length'))
          selector('#cf-length').textContent = T('JSON dosyasını kullan.', 'Use the JSON file.')
      })
  }

  function error() {
    toast(
      T('Build okunamadı. Biçimi ve boyutu kontrol et.', 'Could not open build. Check its format and size.'),
    )
  }
  async function openHash() {
    if (location.hash === '#craft') return go('craft')
    if (!location.hash.startsWith('#build=')) return
    const hash = location.hash
    try {
      const d = await fromLink(hash)
      if (hash === location.hash) openPreview(d)
    } catch {
      error()
    }
  }
  function file() {
    const el = document.createElement('input')
    el.type = 'file'
    el.accept = '.json,.build'
    el.onchange = async () => {
      const f = el.files[0]
      if (!f) return
      try {
        if (f.size > 524288) throw Error()
        const data = JSON.parse(await f.text())
        openPreview(data.format ? validateDraft(data) : fromNative(data, profile().stage))
      } catch {
        error()
      }
    }
    el.click()
  }
  function input(el) {
    if (el.id === 'cf-find') {
      results(el.value)
      return
    }
    const field = el.dataset.field
    if (!field || mode !== 'edit' || previewMode) return
    checkpoint(field)
    const [kind, i] = field.split(':')
    const d = draft(),
      c = chapter()
    if (['title', 'intro', 'author'].includes(kind)) d[kind] = el.value
    if (kind === 'hint') c[part][+i].additional_text = el.value
    if (kind === 'step') c.steps[+i] = el.value
    if (kind === 'filter' || kind === 'unique')
      c.inventory_slots[+i][kind === 'filter' ? 'filter' : 'unique_name'] = el.value
    if (kind === 'boss' || kind === 'clear') c[kind] = el.value
    save()
    if (c && selector('#cf-review')) {
      selector('#cf-review').innerHTML = review(d, c)
      const diff = selector('.cf-diff')
      if (diff) diff.outerHTML = changes(d, c)
    }
  }
  document.addEventListener('input', (e) => input(e.target))
  document.addEventListener('change', (e) => {
    if (!e.target.hasAttribute('data-cf-class')) return
    checkpoint()
    draft().ascendancy = e.target.value
    reset()
    save()
    redraw()
  })
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.id === 'cf-find') selector('.cf-result')?.click()
    if (e.key === 'Enter' && e.target.id === 'cf-paste') selector('[data-a="craft:openlink"]')?.click()
  })
  async function action(command) {
    const [a, v, w] = command.split(':'),
      i = Number(v)
    const d = draft(),
      c = d && chapter(d),
      list = c?.[part]
    let scroll = false,
      stepFocus = false
    lastField = ''
    switch (a) {
      case 'back':
        if (location.hash.startsWith('#build='))
          history.replaceState(null, '', location.pathname + location.search)
        mode = 'library'
        incoming = null
        active = ''
        previewMode = false
        scroll = true
        break
      case 'new':
        add(blank())
        scroll = true
        break
      case 'template':
        add(template(T('tr', 'en')), profile().stage)
        scroll = true
        break
      case 'linked':
        add(fromNative(context().native, profile().stage))
        break
      case 'character': {
        const { draft: plan, omitted: skips } = fromSnapshot(context().character, profile().stage)
        add(plan)
        omitted = skips
        scroll = true
        break
      }
      case 'get-character':
        return go('profile')
      case 'edit':
        edit(v, profile().stage)
        return go('craft')
      case 'duplicate': {
        const data = clone(record(v).d)
        data.title = (data.title + ' · ' + T('Kopya', 'Copy')).slice(0, 160)
        add(data)
        scroll = true
        break
      }
      case 'remove':
        if (!confirm(T('Bu taslak bu cihazdan silinsin mi?', 'Delete this draft from this device?'))) return
        library = library.filter((r) => r.id !== v)
        save()
        return go('craft', { remove: v })
      case 'play': {
        if (v === 'incoming') {
          if (!d.title.trim()) return toast(T('Önce kopyanı adlandır.', 'Name your copy first.'))
          add(d, stage)
        }
        if (!draft().title.trim()) return toast(T('Önce bir başlık ekle.', 'Add a title first.'))
        return go('guide', { follow: active, stage })
      }
      case 'nav':
        return go(v)
      case 'stop':
        return go('guide', { follow: '' })
      case 'preview':
        if (!c) stage = d.chapters[0].stage
        previewMode = true
        scroll = true
        break
      case 'return':
        previewMode = false
        break
      case 'keep':
        add(d, stage)
        scroll = true
        break
      case 'paste':
        modal(
          T('Build bağlantısı', 'Build link'),
          `<input id="cf-paste" type="text" maxlength="751000" placeholder="${home}#build=…">${B('openlink', T('Önizle', 'Preview'), 'Eye', 'primary')}`,
        )
        return selector('#cf-paste').focus()
      case 'openlink': {
        const data = await fromLink(selector('#cf-paste').value)
        close()
        return openPreview(data)
      }
      case 'file':
        return file()
      case 'stage':
        stage = i
        reset()
        break
      case 'clone':
      case 'empty': {
        const next = a === 'empty' ? emptyChapter(stage) : clone(chapter(d, +selector('#cf-from').value))
        next.stage = stage
        checkpoint()
        // Undoing a newly created stage should return to the source chapter.
        undo.at(-1).stage = d.chapters[0].stage
        d.chapters.push(next)
        d.chapters.sort((x, y) => x.stage - y.stage)
        break
      }
      case 'cut':
        if (d.chapters.length < 2 || !confirm(T('Bu aşama kaldırılsın mı?', 'Remove this stage?'))) return
        checkpoint()
        d.chapters = d.chapters.filter((x) => x !== c)
        stage = d.chapters[0].stage
        reset()
        break
      case 'part':
        part = v
        reset()
        break
      case 'undo':
        travel(undo, redo)
        break
      case 'redo':
        travel(redo, undo)
        break
      case 'skill':
        skill = skill === i ? -1 : i
        break
      case 'node':
        focus = c.passives[i].id
        break
      case 'find':
        return find(v)
      case 'pick': {
        const item = choices()[i]
        close()
        if (picker === 'active') {
          skill = c.skills.findIndex((s) => s.id === item.id)
          if (skill < 0 && c.skills.length < 60) {
            checkpoint()
            skill = c.skills.length
            c.skills.push({ id: item.id, support_skills: [] })
          }
        } else if (picker === 'support') {
          const links = c.skills[skill].support_skills
          if (links.some((v) => v.id === item.id))
            return toast(T('Bu taş zaten takılı.', 'Already socketed.'))
          if (links.length >= 5) return
          checkpoint()
          links.push({ id: item.id })
        } else focus = item.id
        break
      }
      case 'replace': {
        const links = list[skill].support_skills
        const rapid = supports.find((g) => g.name === 'Rapid Casting I')
        if (!rapid) return
        checkpoint()
        let used = links.some((g) => supportById.get(g.id)?.family === rapid.family)
        list[skill].support_skills = links.flatMap((g) => {
          if (!legacy(g)) return [g]
          if (used) return []
          used = true
          return [{ ...g, id: rapid.id }]
        })
        break
      }
      case 'unlink':
      case 'left': {
        const links = list[skill].support_skills
        checkpoint()
        const removed = links.splice(i, 1)
        if (a === 'left') links.splice(i - 1, 0, ...removed)
        break
      }
      case 'path':
      case 'single': {
        const extra = a === 'single' ? [focus] : pathFor(d.ascendancy, ids(c), focus)
        if (list.length + extra.length > 500) throw Error()
        checkpoint()
        list.push(...extra.map((id) => ({ id })))
        break
      }
      case 'delete':
      case 'up':
      case 'down': {
        checkpoint()
        const selected = list.splice(i, 1)[0]
        if (a !== 'delete') list.splice(i + (a === 'up' ? -1 : 1), 0, selected)
        reset()
        if (a !== 'delete' && part === 'skills') skill = list.indexOf(selected)
        break
      }
      case 'addslot':
        if (list.length >= 70) throw Error()
        checkpoint()
        list.unshift({ inventory_id: selector('#cf-slot').value, additional_text: '' })
        break
      case 'step':
      case 'reward': {
        if (list.length >= 50) return toast(T('Aşama başına 50 adım.', '50 steps per stage.'))
        checkpoint()
        if (a === 'step') {
          list.push('')
          stepFocus = true
        } else {
          const q = quests[stages[stage]][selector('#cf-reward').value]
          list.push([q.zone, q.name, q.reward].join(' · ').slice(0, 300))
        }
        break
      }
      case 'json':
        return download(safeName(d.title || untitled()) + '.poematic.json', validateDraft(d))
      case 'native': {
        if (!c || !d.title.trim())
          return toast(T('Başlığı ve aşamayı seç.', 'Enter a title and choose a stage.'))
        let plan
        try {
          plan = toNative(d, c.stage)
        } catch {
          return toast(
            T(
              'En az bir normal beceri, pasif veya eşya ekle. Boyut sınırını kontrol et.',
              'Add a non-meta skill, passive or item. Check the file size limit.',
            ),
          )
        }
        download(safeName(d.title) + ' - ' + stageNames[c.stage] + '.build', plan)
        return toast(T('Hedef klasör', 'Destination') + ' · Documents/My Games/Path of Exile 2/BuildPlanner')
      }
      case 'share':
        if (!c) {
          stage = d.chapters[0].stage
          redraw()
        }
        return shareSheet(d)
      case 'link':
        return copy(selector('#cf-url').value)
      case 'text':
        return copy(
          [
            d.title,
            titleOf(d.ascendancy),
            d.intro,
            ...d.chapters.flatMap((ch) => [
              stageNames[ch.stage],
              ...ch.skills.map(linked),
              ch.clear,
              ch.boss,
              ...ch.steps,
              ...ch.inventory_slots.map((g) =>
                [g.inventory_id, g.unique_name, g.additional_text].filter(Boolean).join(' · '),
              ),
            ]),
          ]
            .filter(Boolean)
            .join('\n'),
        )
      case 'copy': {
        const part = (context().inStudio ? c : followStage())[v][+w]
        return copy(v === 'skills' ? linked(part) : part.filter)
      }
      default:
        return
    }
    if (mode === 'edit') save()
    redraw()
    if (scroll) window.scrollTo(0, 0)
    if (stepFocus) selector('[data-field="step:' + (c.steps.length - 1) + '"]')?.focus()
    if (a === 'node') selector('.craft-tree')?.scrollIntoView({ block: 'nearest' })
  }
  return {
    action,
    render,
    after,
    dispose() {
      cleanup?.()
      cleanup = null
    },
    openHash,
    openPreview,
    followed,
    followStage,
    followedView,
    error,
  }
}
