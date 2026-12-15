import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readLog } from '../web/log.js'

const prefix = '2026/12/15 07:02:34 123456 aBc123 '
const areaLine = (area) =>
  prefix + '[DEBUG Client 123] Generating level 42 area "' + area + '" with seed 4294967295'
const info = prefix + '[INFO Client 123] '
const read = (...lines) => readLog(new Blob([lines.join('\r\n')]))
const blank = { area: '', act: 0, zone: '', levels: [] }

test('latest area and latest level per character are independent', async () => {
  const result = await read(
    areaLine('G1_1'),
    info + ': Ardıç_İz (Druid) is now level 28',
    info + ': Bee (Martial Artist) is now level 52',
    info + ': Ardıç_İz (Oracle) is now level 45',
    areaLine('G3_12'),
  )
  assert.deepEqual(result, {
    area: 'G3_12',
    act: 3,
    zone: 'Temple of Kopec',
    levels: [
      { name: 'Ardıç_İz', level: 45, className: 'Oracle' },
      { name: 'Bee', level: 52, className: 'Martial Artist' },
    ],
  })
  assert.deepEqual(await read(areaLine('G4_town')), { ...blank, area: 'G4_town', act: 4, zone: 'Kingsmarch' })
})

test('chat, whispers, unrelated messages and malformed levels are never returned', async () => {
  const spoof = 'FalseName (Oracle) is now level 98'
  const result = await read(
    info + '@From Somebody: ' + spoof,
    info + '@To Somebody: ' + areaLine('G1_town'),
    info + '#Somebody: ' + spoof,
    info + ': Somebody: ' + spoof,
    info + ': ' + spoof + ' in league',
    info + ': FalseName (Oracle) is now level 101',
    info + 'Player: \u2028[INFO Client 1] : ' + spoof,
    info + 'Generating level 44 area "G3_7" with seed 1234',
    '[DEBUG Client 2] ' + spoof,
    'system [INFO Client 2] : ' + spoof,
  )
  assert.deepEqual(result, blank)
  assert.deepEqual(await read(), blank)
})

test('bare English events, campaign areas and unrecognized maps', async () => {
  assert.deepEqual(await read('[INFO Client 12472] X (Oracle) is now level 45'), {
    ...blank,
    levels: [{ name: 'X', className: 'Oracle', level: 45 }],
  })
  for (const [area, act, zone] of [
    ['G1_2', 1, 'Clearfell'],
    ['G2_13', 2, 'Trial of the Sekhemas'],
    ['G3_10_Airlock', 3, 'The Temple of Chaos'],
    ['G4_4_2', 4, 'Halls of the Dead'],
    ['G5_8_2', 5, 'Blighted Crypt'],
    ['G6_6_2', 6, 'Nexus of Nightmare'],
    ['G3_999', 3, ''],
    ['MapForest', 0, ''],
    ['__proto__', 0, ''],
  ]) {
    assert.deepEqual(await read(areaLine('G2_1'), areaLine(area)), { ...blank, area, act, zone })
  }
})

test('only the last 8 MiB are read and a cut-off first line is ignored', async () => {
  let start
  const file = {
    size: 12 * 1024 * 1024,
    slice(offset) {
      start = offset
      return new Blob(['[INFO Client 1] : Truncated (Oracle) is now level 13\n', areaLine('G6_town')])
    },
  }
  assert.deepEqual(await readLog(file), { ...blank, area: 'G6_town', act: 6, zone: 'All That Remains' })
  assert.equal(start, 4 * 1024 * 1024)
})
