import { server } from '../tools/serve.mjs'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { inspectPlan } from '../web/plan.js'

const s = server(4189)
const b = await chromium.launch({ channel: process.env.PM_BROWSER || 'chrome' })
const errors = []
try {
  const ctx = await b.newContext({
    locale: 'en-US',
    viewport: { width: 1410, height: 920 },
    permissions: ['clipboard-read', 'clipboard-write'],
  })
  const p = await ctx.newPage()
  p.setDefaultTimeout(3700)
  const base = 'http://127.0.0.1:4189/'
  p.on('pageerror', (e) => {
    errors.push(e)
    console.error(e.message)
  })
  p.on('dialog', (d) => d.accept())
  const action = (name) => p.locator('[data-a="' + name + '"]').first()
  const click = (name) => action('craft:' + name).click()
  const field = (name) => p.locator('[data-field="' + name + '"]').first()
  async function find(kind, keyword) {
    await click('find:' + kind)
    await p.fill('#cf-find', keyword)
    await p.locator('.cf-result').first().click()
  }
  await p.goto(base)
  await action('tab:craft').click()
  await click('new')
  await field('title').fill('Thorns & Rain <script>')
  await field('author').fill('Forest')
  await p.locator('[data-cf-class]').selectOption('Druid1')
  await find('active', 'Entangle')
  await find('support', 'Rapid Casting I')
  await field('hint:0').fill('Rain first. <img src=x onerror=alert(1)>')
  await click('part:passives')
  await find('node', 'Dangerous Blossom')
  await click('path')
  const nodes = p.locator('.cf-list .cf-line')
  assert.equal(await nodes.count(), 17)
  await click('undo')
  assert.equal(await nodes.count(), 0)
  await click('redo')
  assert.equal(await nodes.count(), 17)
  await click('part:inventory_slots')
  await click('addslot')
  await field('hint:0').fill('Life and casting speed')
  await field('filter:0').fill('cast speed')
  await click('part:steps')
  await field('clear').fill('Entangle → Thunderstorm')
  await click('reward')
  await click('step')
  await field('step:1').fill('Collect the reward')
  await click('stage:1')
  await click('clone')
  assert.equal(await field('step:1').inputValue(), 'Collect the reward')
  await field('step:1').fill('Pick up the gem')
  await click('stage:0')
  assert.equal(await field('step:1').inputValue(), 'Collect the reward')
  await click('share')
  await p.waitForFunction(() => document.getElementById('cf-url')?.value.includes('#build='))
  const url = await p.locator('#cf-url').inputValue()
  assert.ok(url.startsWith('https://hikan-teki.github.io/PoeMatic/#build='))
  const dl = p.waitForEvent('download')
  await p.locator('dialog [data-a="craft:native"]').click()
  const plan = inspectPlan(JSON.parse(await readFile(await (await dl).path(), 'utf8')))
  assert.equal(plan.gems[0].links[0], 'Rapid Casting I')
  assert.equal(plan.nodes.length, 17)
  await p.reload()
  await action('tab:craft').click()
  assert.match(await p.locator('.cf-record').innerText(), /Thorns & Rain <script>/)
  const q = await b.newPage({ locale: 'tr-TR', viewport: { width: 400, height: 900 } })
  q.setDefaultTimeout(3700)
  q.on('pageerror', (err) => errors.push(err))
  await q.goto(base + new URL(url).hash)
  await q.locator('.cf-preview').waitFor()
  assert.equal(await q.locator('.cf-preview img').count(), 0)
  assert.equal(await q.evaluate(() => localStorage.getItem('poematic:craft:1')), null)
  await q.click('[data-a="craft:play:incoming"]')
  await q.locator('.cf-reader [data-key^="cf-"]').first().click()
  await q.reload()
  assert.ok(await q.locator('.cf-reader [data-key^="cf-"]').first().isChecked())
  await q.click('[data-a="tab:skills"]')
  assert.match(await q.locator('.cf-reader').innerText(), /Rapid Casting I/)
  await q.click('[data-a="tab:passives"]')
  const blossom = q.locator('.cf-reader .locate-link').filter({ hasText: 'Dangerous Blossom' })
  await blossom.click()
  assert.equal(await q.locator('dialog[open] .passive-locator').getAttribute('data-hash'), '7128')
  await q.keyboard.press('Escape')
  assert.equal(await q.locator('.cf-reader .locate-row input:checked').count(), 0)
  await q.click('[data-a="craft:stop"]')
  assert.match(await q.locator('h1').textContent(), /Plants Oracle/)
  await click('template')
  for (const part of ['skills', 'passives', 'steps', 'inventory_slots']) {
    await click('part:' + part)
    for (const width of [360, 768, 976, 1100, 1280]) {
      await p.setViewportSize({ width, height: 820 })
      assert.equal(
        await p.evaluate(() => document.documentElement.scrollWidth),
        width,
        part + ' width ' + width,
      )
    }
  }
  await click('preview')
  await click('return')
  await action('tab:guide').click()
  await action('section:notes').click()
  await p.fill('#newtask', 'Stairs by the corner')
  await p.check('#pinzone')
  await action('add').click()
  await action('section:story').click()
  await p.getByText('Stairs by the corner').waitFor()
  await action('next').click()
  assert.equal(await p.getByText('Stairs by the corner').count(), 0)
  await action('section:rewards').click()
  await p.locator('[data-key="a3-bog"]').click()
  assert.match(await p.locator('.cf-bonuses').innerText(), /30 Spirit/)
  await action('tab:gear').click()
  await action('compare:demo').click()
  assert.match(await p.locator('.compare-layout').innerText(), /Gale Tread/)
  assert.deepEqual(errors, [])
  console.log(
    'Studio passed: search, route cost, undo, redo, equipment, stage isolation, link preview, follow, durable checks, game download, desktop and mobile.',
  )
} finally {
  await b.close()
  s.close()
}
