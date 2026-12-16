import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { server } from '../tools/serve.mjs'

const s = server(0)
const browser = await chromium.launch({ channel: process.env.PM_BROWSER || 'chrome' })
const p = await browser.newPage({ locale: 'tr-TR', viewport: { width: 380, height: 610 } })
p.setDefaultTimeout(4000)
const errors = []
p.on('pageerror', (e) => errors.push(String(e)))
const send = (message) => p.evaluate((data) => window.receive({ data }), message)
const control = p.locator('[data-a="toggle-pass"]')
const hint = p.locator('.pass-hint')
const mode = { mini: true, passAvailable: true, passClicks: false }
async function checkHeader(locked) {
  for (const width of [300, 310, 320, 350, 380]) {
    await p.setViewportSize({ width, height: 610 })
    const fits = await p
      .locator('.top')
      .evaluate((el) => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight)
    assert(fits, 'mini header should fit at ' + width + ' px')
    assert.equal(await hint.isVisible(), locked)
    assert.equal(await control.isVisible(), !locked)
  }
}
try {
  await p.addInitScript(() => {
    window.poeMaticStartMini = true
    window.sent = []
    window.chrome.webview = {
      addEventListener(type, handler) {
        if (type === 'message') window.receive = handler
      },
      postMessage(command) {
        window.sent.push(command)
      },
    }
  })
  await p.goto('http://127.0.0.1:' + s.address().port + '/')
  assert.equal(await p.locator('body.mini').count(), 1, 'native mini startup before first message')
  assert.equal(await control.count(), 0)
  await send(mode)
  await checkHeader(false)
  assert.match(await control.getAttribute('title'), /Ctrl \+ Shift \+ F10/)
  await control.click()
  assert.equal(await p.evaluate(() => window.sent.at(-1)), 'toggle-pass')
  assert.equal(await hint.isVisible(), false, 'wait for native confirmation')
  await send({ passClicks: true })
  await checkHeader(true)
  assert.match(await hint.innerText(), /Kilidi aç/)
  await send({ passClicks: false })
  await p.click('[data-a="section:notes"]')
  await p.fill('#newtask', 'Keep this draft')
  await send({ passClicks: true })
  await send({ passClicks: false })
  assert.equal(await p.inputValue('#newtask'), 'Keep this draft')
  assert.equal(await p.evaluate(() => document.activeElement.id), 'newtask')
  await p.click('[data-a="language"]')
  await p.click('[data-a="settings"]')
  await send({ passClicks: true })
  assert.match(await hint.innerText(), /Unlock/)
  await send({ passClicks: false })
  assert.equal(await p.locator('dialog[open] .mini-help kbd').count(), 2)
  await p.click('[data-a="close"]')
  for (const view of [{ mini: true }, { ...mode, passAvailable: false }, { ...mode, mini: false }]) {
    await send(view)
    await send({ passClicks: true })
    assert.equal(await control.count(), 0)
    assert.equal(await p.locator('.pass-active').count(), 0)
  }
  assert.deepEqual(errors, [])
  console.log('Overlay UI passed for mini startup, mouse lock, drafts, shortcuts and 300–380 px headers.')
} finally {
  await browser.close()
  s.close()
}
