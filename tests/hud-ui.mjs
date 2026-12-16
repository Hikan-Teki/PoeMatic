import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { server } from '../tools/serve.mjs'

const s = server(0)
const browser = await chromium.launch({ channel: process.env.PM_BROWSER || 'chrome' })
const p = await browser.newPage({ locale: 'en-US', viewport: { width: 412, height: 268 } })
const errors = []
p.setDefaultTimeout(4000)
p.on('pageerror', (error) => errors.push(String(error)))
const send = (message) => p.evaluate((data) => window.receive({ data }), message)
const action = (name) => p.locator('[data-a="' + name + '"]:visible').first()
const passive = p.locator('.passive-next .locate-link')
const firstTask = p.locator('.campaign .steps .check').first()
const plan = {
  name: 'Demo Oracle route',
  ascendancy: 'Druid1',
  passives: ['physical64', 'physical66', 'physical63', 'physical68__'].map((id, i) => ({
    id,
    additional_text: 55 + i + '. puan · Dangerous Blossom',
  })),
}

async function checkWidth() {
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), p.viewportSize().width)
}

// Test the initial frame before Playwright can scroll an offscreen control into view.
async function onScreen(locator, name) {
  const { width, height } = p.viewportSize()
  const box = await locator.boundingBox()
  assert(box && box.width > 0 && box.height > 0, name + ' must be visible')
  assert(
    box.x >= -1 && box.y >= -1 && box.x + box.width <= width + 1 && box.y + box.height <= height + 1,
    name + ' does not fit at ' + width + 'px: ' + JSON.stringify(box),
  )
  assert(
    await locator.evaluate((el) => {
      const rect = el.getBoundingClientRect()
      return el.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2))
    }),
    name + ' must not be covered by another control',
  )
}

try {
  await p.addInitScript(() => {
    window.poeMaticStartMini = true
    window.sent = []
    window.chrome.webview = {
      addEventListener(type, fn) {
        if (type === 'message') window.receive = fn
      },
      postMessage(message) {
        window.sent.push(message)
      },
    }
  })
  await p.goto('http://127.0.0.1:' + s.address().port + '/')
  await send({ mini: true, passAvailable: true, passClicks: false, hudOpacity: 85 })
  await send({ zoneDefault: true })
  const subscription = await p.evaluate(() => window.sent.find((m) => m.startsWith('zones-start:')))
  await send({
    zoneSubscription: Number(subscription.split(':')[1]),
    event: { zoneFeed: 'watching', area: 'G3_12' },
  })
  await send({
    companion: 'saved',
    planner: JSON.stringify(plan),
    pobXml:
      '<PathOfBuilding2><Build level="45" className="Druid" ascendClassName="Oracle"/>' +
      '<Tree activeSpec="1"><Spec nodes="46628,44872,49363"/></Tree></PathOfBuilding2>',
  })
  await passive.waitFor()
  await p.evaluate(() => document.fonts.ready)
  assert.equal(await p.locator('.campaign .area .picker h2').textContent(), 'Temple of Kopec')
  assert.match(await passive.innerText(), /Plant Skill Damage/)
  for (const width of [412, 310]) {
    await p.setViewportSize({ width, height: 268 })
    await checkWidth()
    await onScreen(passive, 'Tracked passive')
    await onScreen(firstTask, 'First campaign task')
    if (width === 412) await onScreen(p.locator('.steps > .check').last(), 'Fourth Kopec objective')
  }
  await passive.click()
  assert.equal(await p.locator('dialog[open] .passive-locator').getAttribute('data-hash'), '20848')
  await p.keyboard.press('Escape')
  assert.equal(await p.locator('.passive-next input').isChecked(), false)
  const task = firstTask.locator('input')
  const key = await task.getAttribute('data-key')
  await task.click()
  assert.equal(
    await p.evaluate((id) => {
      const db = JSON.parse(localStorage.getItem('poematic:1'))
      return db.profiles[db.active].checked[id]
    }, key),
    true,
  )
  await p.locator('.passive-next input').click()
  await passive.click()
  assert.equal(await p.locator('dialog[open] .passive-locator').getAttribute('data-hash'), '16721')
  await p.keyboard.press('Escape')

  // A vendor visit from Kopec can also be the return for the Time Portal.
  // Surface that objective while keeping the saved route until the next load.
  const enter = (area) =>
    send({
      zoneSubscription: Number(subscription.split(':')[1]),
      event: { zoneFeed: 'watching', area },
    })
  await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
  await p.setViewportSize({ width: 412, height: 268 })
  await enter('G3_town')
  await onScreen(firstTask, 'Time Portal after scrolling')
  await onScreen(p.locator('.steps > .check').last(), 'Fourth Utzaal objective in camp')
  assert.match(await p.locator('.zone-hint').innerText(), /Ziggurat Encampment/)
  assert.match(await firstTask.innerText(), /Time Portal/)
  const route = () => p.evaluate(() => JSON.parse(localStorage.getItem('poematic:1')).profiles[0].zones.a3)
  assert.equal(await route(), 'run-kopec')
  await enter('G3_12')
  assert.equal(await p.locator('[data-key="run-kopec-0"]').isChecked(), true)
  await enter('G3_town')
  await enter('G3_14')
  assert.equal(await route(), 'run-utzaal')
  assert.equal(await p.locator('[data-key="run-utzaal-0"]').isChecked(), false)
  await action('section:notes').click()
  await p.locator('#newtask').waitFor()
  await checkWidth()
  await action('section:rewards').click()
  await checkWidth()
  const reward = p.locator('.campaign .area .reward').first()
  await reward.waitFor()
  assert(
    await p.evaluate(() => {
      const root = document.scrollingElement
      const bar = getComputedStyle(root, '::-webkit-scrollbar')
      return getComputedStyle(root).scrollbarWidth === 'none' || bar.display === 'none' || bar.width === '0px'
    }),
    'Mini mode hides the scrollbar on a long page',
  )
  await p.mouse.move(148, 196)
  const top = (await reward.boundingBox()).y
  await p.mouse.wheel(0, 180)
  await p.waitForFunction(
    (y) => document.querySelector('.campaign .area .reward').getBoundingClientRect().y < y,
    top,
  )

  await action('settings').click()
  const slider = p.locator('dialog[open] #hud-opacity')
  assert.equal(await slider.inputValue(), '85')
  assert.equal(await slider.getAttribute('min'), '65')
  assert.equal(await slider.getAttribute('max'), '100')
  await slider.press('Home')
  await p.waitForFunction(() => window.sent.includes('hud-opacity:65'))
  await slider.press('End')
  await p.waitForFunction(() => window.sent.includes('hud-opacity:100'))
  await action('close').click()
  await p.locator('select[data-select="tab"]').selectOption('1')
  await p.locator('.skillcard').first().waitFor()
  await checkWidth()
  assert.deepEqual(errors, [])
  console.log('HUD passed for short windows, linked passive, checklist, wheel, notes, rewards and opacity.')
} finally {
  await browser.close()
  s.close()
}
