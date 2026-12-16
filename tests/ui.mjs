import assert from 'node:assert/strict'
import { readFile, mkdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { server } from '../tools/serve.mjs'
const s = server(0)
const b = await chromium.launch({ channel: process.env.PM_BROWSER || 'chrome' })
const ctx = await b.newContext({
  locale: 'tr-TR',
  permissions: ['clipboard-read', 'clipboard-write'],
  viewport: { width: 1366, height: 980 },
})
const errors = []
const p = await ctx.newPage()
const click = (a) =>
  p
    .locator('[data-a="' + a + '"]')
    .first()
    .click()
const input = (k) => p.locator('[data-key="' + k + '"]')
const upload = async (a, name, data) => {
  const chooser = p.waitForEvent('filechooser')
  await click(a)
  await (
    await chooser
  ).setFiles({ name, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data)) })
}
const download = async (a) => {
  const wait = p.waitForEvent('download')
  await click(a)
  const file = await wait
  return JSON.parse(await readFile(await file.path(), 'utf8'))
}
p.setDefaultTimeout(4000)
p.on('pageerror', (e) => errors.push(String(e)))
p.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text())
})
try {
  const base = 'http://127.0.0.1:' + s.address().port + '/'
  await p.goto(base)
  await p.evaluate(() => document.fonts.ready)
  assert(await p.getByText('Temple of Kopec', { exact: true }).first().isVisible())
  assert(!(await p.locator('#upload').isVisible()))
  await input('run-kopec-0').check()
  await click('boss')
  await p.locator('[data-a="skill:vines"]').waitFor()
  await mkdir('out', { recursive: true })
  await p.screenshot({ path: 'out/preview.png', fullPage: true })
  await click('next')
  await p.locator('h2').filter({ hasText: 'Utzaal' }).waitFor()
  await click('prev')
  assert(await input('run-kopec-0').isChecked())
  await click('checkzone')
  assert.equal(await p.locator('.steps .done').count(), 4)
  await input('run-kopec-1').uncheck()
  await click('section:rewards')
  await input('a3-bog').check()
  await click('section:notes')
  await p.fill('#newtask', '<i>My note</i>')
  await click('add')
  assert(await p.getByText('<i>My note</i>').isVisible())
  await p.fill('#notes', 'Keep this')
  await click('stage:3')
  await p.reload()
  await click('stage:2')
  assert(await input('run-kopec-0').isChecked())
  assert(!(await input('run-kopec-1').isChecked()))
  await click('section:rewards')
  assert(await input('a3-bog').isChecked())
  await click('section:notes')
  assert.equal(await p.inputValue('#notes'), 'Keep this')
  await click('section:story')
  await click('copy:0')
  assert((await p.evaluate(() => navigator.clipboard.readText())).includes('spell'))
  await click('mini')
  await p.setViewportSize({ width: 390, height: 630 })
  await p.screenshot({ path: 'out/mini.png' })
  assert(await input('run-kopec-0').isChecked())
  await click('mini')
  await click('language')
  await p.setViewportSize({ width: 1280, height: 850 })
  await click('tab:passives')
  await input('node5571').check()
  const plan = await download('native')
  assert.equal(plan.passives.length, 58)
  assert.equal(plan.ascendancy, 'Druid1')
  await click('settings')
  const backup = await download('backup')
  assert(backup.checked.node5571)
  await click('new')
  assert(!(await input('run-kopec-0').isChecked()))
  await click('settings')
  await upload('restore', 'backup.json', backup)
  await p.locator('dialog').waitFor({ state: 'hidden' })
  assert(await input('run-kopec-0').isChecked())
  await upload('import', 'local.build', { ...plan, name: '<svg onload=alert()>' })
  await p.getByText('<svg onload=alert()>', { exact: true }).waitFor()
  await upload('snapshot', 'character.json', {
    character: {
      name: 'Oak',
      level: 45,
      class: 'Oracle',
      equipment: [{ name: 'My Wand', inventoryId: 'Weapon' }],
      skills: [{ typeLine: 'Entangle' }],
      passives: { hashes: [50084] },
    },
  })
  await p.getByText('Oak · Oracle · Lv. 45').waitFor()
  await p.getByText('Weapon · My Wand').waitFor()
  await p.fill(
    '#pob',
    '<PathOfBuilding2><Build level="50" className="Druid" ascendClassName="Oracle"/></PathOfBuilding2>',
  )
  await click('parsecode')
  await p.getByText('PoB 2 · Oracle · Lv. 50').waitFor()
  for (const width of [360, 768, 1280]) {
    await p.setViewportSize({ width, height: 820 })
    for (const tab of ['guide', 'skills', 'passives', 'gear', 'profile']) {
      await click('tab:' + tab)
      for (const i of [0, 1, 2, 3, 4, 5, 6, 7]) {
        await p.locator('[data-a="stage:' + i + '"]').evaluate((el) => el.click())
        assert.equal(
          await p.evaluate(() => document.documentElement.scrollWidth),
          width,
          tab + ' ' + i + ' overflow',
        )
        if (tab === 'guide') await p.locator('.campaign .check').first().waitFor()
      }
    }
  }
  await click('tab:gear')
  const query = new URL(await p.locator('.gear a').first().getAttribute('href'))
  assert.equal(query.hostname, 'www.pathofexile.com')
  assert.equal(JSON.parse(query.searchParams.get('q')).query.stats[0].type, 'count')
  await click('tab:guide')
  await click('stage:2')
  await click('patch')
  await click('close')
  p.once('dialog', (d) => d.accept())
  await upload('import', 'points.build', {
    name: 'Oracle route',
    ascendancy: 'Druid1',
    passives: ['physical64', 'physical66', 'physical63', 'physical68__'].map((id, i) => ({
      id,
      additional_text: 55 + i + '. puan · Dangerous Blossom',
    })),
  })
  const chip = p.locator('.passive-next')
  await chip.waitFor()
  assert.equal(await chip.locator('.passive-point').textContent(), 'Point 55')
  assert.equal(await chip.locator('.passive-target').textContent(), 'Point 58 · Dangerous Blossom')
  assert.equal(await chip.locator('.check b').textContent(), 'Plant Skill Damage')
  await click('tab:profile')
  assert.equal(
    await p
      .locator('.panel details .check small')
      .filter({ hasText: 'Point 55 → Point 58 · Dangerous Blossom' })
      .count(),
    1,
  )
  await click('tab:guide')
  await click('mini')
  await p.setViewportSize({ width: 380, height: 591 })
  // The card replaces its own checkbox with the next target after one click.
  await chip.locator('input').click()
  await click('language')
  assert.equal(await chip.locator('.passive-point').textContent(), '56. puan')
  assert.equal(await chip.locator('.passive-target').textContent(), '58. puan · Dangerous Blossom')
  await chip.locator('input').click()
  await chip.locator('input').click()
  assert.equal(await chip.locator('.check b').textContent(), 'Dangerous Blossom')
  assert.equal(await chip.locator('.passive-target').count(), 0)
  assert.deepEqual(errors, [])
  console.log(
    'UI passed: campaign, rewards, notes, persistence, clipboard, mobile, native plans, profiles, backup, HTML safety, character, PoB, trade and 120 viewport/page/stage combinations.',
  )
} finally {
  if (errors.length) console.error(errors)
  await b.close()
  s.close()
}
