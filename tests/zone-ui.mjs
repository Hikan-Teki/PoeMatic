import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { server } from '../tools/serve.mjs'

const s = server(0)
const b = await chromium.launch({ channel: process.env.PM_BROWSER || 'chrome' })
const p = await b.newPage({ locale: 'tr-TR', viewport: { width: 380, height: 600 } })
const errors = []
p.on('pageerror', (e) => errors.push(String(e)))
const click = (name) =>
  p
    .locator('[data-a="' + name + '"]')
    .first()
    .click()
const area = () => p.locator('.campaign h2').innerText()
async function visit(code) {
  await p.evaluate(async (code) => {
    window.current = code
    await window.pollLog()
  }, code)
}
try {
  // Only this test page receives a synthetic local file handle and deterministic ticks.
  await p.addInitScript(() => {
    const interval = window.setInterval
    window.setInterval = (fn, ms, ...args) => {
      if (ms === 5000) window.pollLog = fn
      return interval(fn, 60000, ...args)
    }
    let revision = 0
    window.current = 'G3_14'
    window.showOpenFilePicker = async () => [
      {
        name: 'Client.txt',
        getFile: async () =>
          new File(
            [
              '[DEBUG Client 17] Generating level 44 area "' + window.current + '" with seed 42\n',
              '[INFO Client 17] : Oak (Oracle) is now level ' + (40 + ++revision) + '\n',
            ],
            'Client.txt',
            { lastModified: revision },
          ),
      },
    ]
  })
  await p.goto('http://127.0.0.1:' + s.address().port + '/')
  await click('mini')
  await click('zone-auto')
  await p.waitForFunction(() => document.querySelector('.campaign h2').innerText === 'Utzaal')
  await click('prev')
  await visit('G3_14')
  assert.equal(await area(), 'Temple of Kopec')
  await visit('G3_16')
  assert.equal(await area(), 'Aggorat')
  await visit('G3_7')
  await p.locator('.zone-rewards[open] [data-key="a3-bog"]').waitFor()
  assert.equal(await area(), 'Aggorat')
  assert.equal(await p.locator('[data-key="a3-bog"]').isChecked(), false)
  await p.screenshot({ path: 'out/zone-side.png' })
  await visit('G3_town')
  assert.equal(await area(), 'Aggorat')
  await click('zone-auto')
  await visit('G4_3_1')
  assert.equal(await area(), 'Aggorat')
  await click('zone-auto')
  assert.equal(await area(), 'Whakapanu Island')
  await visit('G4_4_2')
  await p.locator('.zone-rewards summary').click()
  assert.equal(await p.locator('.zone-rewards .reward').count(), 4)
  for (const width of [310, 320, 360, 380, 430]) {
    await p.setViewportSize({ width, height: 640 })
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), width)
  }
  await click('settings')
  await visit('G4_2_2')
  assert.equal(await area(), 'Eye of Hinekora')
  await click('close')
  await p.waitForFunction(() => document.querySelector('.campaign h2').innerText === 'Kedge Bay')
  await click('settings')
  await click('new')
  assert.equal(await area(), 'Temple of Kopec')
  assert.equal(await p.locator('.zone-toggle').getAttribute('aria-pressed'), 'false')
  assert.deepEqual(errors, [])
  console.log('Zone UI passed: handle, auto, manual preview, rewards, settings, profiles, 310–430 px.')
} finally {
  if (errors.length) console.error(errors)
  await b.close()
  s.close()
}
