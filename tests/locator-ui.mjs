import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { server } from '../tools/serve.mjs'

const s = server(0)
const browser = await chromium.launch({ channel: process.env.PM_BROWSER || 'chrome' })
const full = { width: 1280, height: 850 }
const p = await browser.newPage({ locale: 'en-US', viewport: full })
const errors = []
p.setDefaultTimeout(4000)
p.on('pageerror', (error) => errors.push(String(error)))
const click = (action) =>
  p
    .locator('[data-a="' + action + '"]')
    .first()
    .click()
const saved = () => p.evaluate(() => localStorage.getItem('poematic:1'))
const next = p.locator('.passive-next')
const locate = 'button[data-a^="locate:"]'
const dialog = p.locator('dialog[open]')
const tree = dialog.locator('.passive-locator')
const plan = {
  name: 'Locator fixture',
  ascendancy: 'Druid1',
  passives: [
    ...['physical64', 'physical66', 'physical63', 'physical68__'].map((id, i) => ({
      id,
      additional_text: 55 + i + '. puan · Dangerous Blossom',
    })),
    // Even a valid display name is insufficient when the planner ID is unknown.
    { id: 'unknown_fixture', additional_text: 'Plant Skill Damage' },
  ],
}

async function explore(canvas) {
  const tool = (name) => tree.getByRole('button', { name, exact: true })
  const step = async (name, hash) => {
    await tool(name).click()
    assert.equal(await tree.getAttribute('data-hash'), String(hash))
    assert.equal(await tree.locator('h2').innerText(), 'Plant Skill Damage')
  }
  assert(await tool('Previous passive').isDisabled())
  await step('Next passive', 16721)
  await step('Next passive', 34187)
  await step('Previous passive', 16721)
  await step('Previous passive', 20848)

  // Compare rendered views within this session, independent of device scale or theme.
  const ink = () =>
    canvas.evaluate(async (el) => {
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
      const pixels = el.getContext('2d').getImageData(0, 0, el.width, el.height).data
      let hash = 0
      for (let i = 0; i < pixels.length; i++) hash = (Math.imul(hash, 31) + pixels[i]) >>> 0
      return hash
    })
  await canvas.click()
  assert.equal(await tree.getAttribute('data-hash'), '20848')
  assert.deepEqual(errors, [], 'a canvas click in preview mode must not invoke an editor action')
  await tool('Show full tree').click()
  const fullTree = await ink()
  await tool('Zoom in').click()
  const zoomed = await ink()
  assert.notEqual(zoomed, fullTree, 'zoom redraws the full tree')
  await tool('Center target').click()
  const centered = await ink()
  assert.notEqual(centered, fullTree, 're-centering restores a local view')
  assert.notEqual(centered, zoomed, 'target centering moves the viewport')
  assert.equal(await tree.getAttribute('data-hash'), '20848')
  await canvas.focus()
  assert(await canvas.evaluate((el) => document.activeElement === el))
}

async function inspect(trigger, hash, escape = false) {
  const before = await saved()
  const mini = await p.locator('body.mini').count()
  await trigger.click()
  await tree.waitFor()
  assert.equal(await tree.getAttribute('data-hash'), String(hash))
  const text = await dialog.innerText()
  assert.match(text, hash === 7128 ? /Dangerous Blossom/ : /Plant Skill Damage/)
  assert.match(text, hash === 7128 ? /10%/ : /12%/)
  const canvas = tree.locator('canvas').first()
  await canvas.waitFor()
  const bounds = await canvas.boundingBox()
  assert(bounds.width > 0 && bounds.height > 0)
  assert(bounds.x >= -1 && bounds.x + bounds.width <= p.viewportSize().width + 1)
  assert.equal(await p.locator('body.mini').count(), mini)
  if (hash === 20848) await explore(canvas)
  if (escape) await p.keyboard.press('Escape')
  else await dialog.locator('[data-a="close"]').click()
  await dialog.waitFor({ state: 'hidden' })
  assert.equal(await saved(), before, 'viewing a location must not change the plan or its checks')
}

try {
  await p.goto('http://127.0.0.1:' + s.address().port + '/')
  const picker = p.waitForEvent('filechooser')
  await click('import')
  await (
    await picker
  ).setFiles({
    name: 'locator.build',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(plan)),
  })
  const rows = p.locator('details').filter({ has: p.locator('[data-key="import-passives3"]') })
  await rows.locator('summary').click()
  assert.equal(await rows.locator(locate + ':enabled').count(), 4)
  await inspect(rows.locator(locate).nth(3), 7128, true)
  await click('tab:guide')
  await click('mini')
  await p.setViewportSize({ width: 380, height: 591 })
  await inspect(next.locator(locate), 20848, true)
  assert.equal(await next.locator('input').isChecked(), false)

  // Ticking the card explicitly moves to the second identically named node.
  await next.locator('input').click()
  await click('language')
  assert.equal(await p.locator('html').getAttribute('lang'), 'tr')
  await p.setViewportSize({ width: 320, height: 590 })
  await inspect(next.locator(locate), 16721, true)

  // A snapshot can cover two nodes even when only the first was manually checked.
  await click('mini')
  await p.setViewportSize(full)
  await click('tab:profile')
  await p.fill(
    '#pob',
    '<PathOfBuilding2><Build level="45" className="Druid" ascendClassName="Oracle"/>' +
      '<Tree activeSpec="1"><Spec nodes="20848,16721"/></Tree></PathOfBuilding2>',
  )
  await click('parsecode')
  await p.getByText('PoB 2 · Oracle · Lv. 45').waitFor()
  await click('tab:guide')
  await click('mini')
  await p.setViewportSize({ width: 380, height: 591 })
  await inspect(next.locator(locate), 34187)
  await next.locator('input').click()
  await inspect(next.locator(locate), 7128)
  await next.locator('input').click()
  assert.equal(await next.locator(locate + ':enabled').count(), 0, 'unknown ID has no inferred location')
  assert.deepEqual(errors, [])
  console.log('Locator UI passed for three same-name nodes, checkpoint, XML, manual checks and unknown ID.')
} finally {
  await browser.close()
  s.close()
}
