import { test } from 'node:test'
import assert from 'node:assert/strict'
import { areaInfo, readLog } from '../web/log.js'
import { campaignTarget } from '../web/zone-route.js'

const profileAt = (stage, id, checked = {}) => ({ stage, zones: { ['a' + (stage + 1)]: id }, checked })

test('desktop and selected logs resolve the same area, independent of client language', async () => {
  const line = '[DEBUG Client 12345] Generating level 42 area "G3_12" with seed 2539258090'
  const info = areaInfo('G3_12')
  assert.deepEqual(info, { area: 'G3_12', act: 3, zone: 'Temple of Kopec' })
  assert.deepEqual(await readLog(new Blob([line])), { ...info, levels: [] })
  assert.deepEqual(areaInfo('G3_999'), { area: 'G3_999', act: 3, zone: '' })
})

// The numeric suffixes here are the log codes, not the display order in the guide.
const targets = [
  {
    riverbank: '1',
    grelwood: '2 4',
    'red-vale': '5',
    'grim-tangle': '6',
    cemetery: '7 8 9',
    hunting: '11 12',
    ogham: '13_1 13_2',
    geonor: '14 15',
  },
  {
    vastiri: '1',
    mawdun: '10_1 10_2',
    passage: '2',
    halani: '3 3a',
    'bone-pits': '5_1 5_2',
    keth: '4_1 4_2 4_3',
    titan: '6 7',
    deshar: '8 9_1 9_2',
    dreadnought: '12',
  },
  {
    marsh: '1',
    jungle: '3',
    wetlands: '2_1 5',
    machinarium: '6_1',
    sanctum: '6_2',
    matlan: '2_2',
    drowned: '8',
    apex: '11',
    kopec: '12',
    utzaal: '14',
    aggorat: '16',
    'black-chambers': '17',
  },
  {
    whakapanu: '3_1 3_2',
    shrike: '7',
    prison: '5_1 5_2',
    kin: '1_1 1_2',
    hinekora: '4_1 4_2 4_3',
    kedge: '2_1 2_2',
    arastas: '8a 8b',
    excavation: '10',
    tavakai: '11_1a 11_1b 11_2',
  },
  {
    oriath: '1',
    cisterns: '2 3_1',
    plaza: '5',
    pantheon: '7',
    tombs: '8_1 8_2 9',
    estates: '10',
    templar: '11',
    undercroft: '12',
    cradle: '13',
    procession: '14',
    terraces: '15',
    lumerius: '16',
  },
  {
    expanse: '1',
    'asala-dream': '2',
    'doryani-dream': '3',
    'tavakai-dream': '4',
    oriana: '5',
    beast: '6_1 6_2',
  },
]

test('84 campaign codes select a route in the correct act, including grouped and variant areas', () => {
  const seen = new Set()
  for (const [stage, routes] of targets.entries()) {
    for (const [name, codes] of Object.entries(routes)) {
      for (const suffix of codes.split(' ')) {
        const area = 'G' + (stage + 1) + '_' + suffix
        seen.add(area)
        assert.deepEqual(campaignTarget(area), { stage, id: 'run-' + name }, area)
      }
    }
  }
  assert.equal(seen.size, 84)
})

test('the Ziggurat return previews the Time Portal without committing a new checklist', () => {
  const profile = profileAt(2, 'run-kopec')
  assert.deepEqual(campaignTarget('G3_town', profile), { stage: 2, id: 'run-utzaal', preview: true })
  assert.deepEqual(profile, profileAt(2, 'run-kopec'))
  assert.deepEqual(campaignTarget('G3_14', profile), { stage: 2, id: 'run-utzaal' })
})

test('ordinary town visits, unlisted side areas, events and maps leave the route untouched', () => {
  const profile = profileAt(2, 'run-aggorat')
  for (const area of [
    'G1_town',
    'G2_town',
    'G3_town',
    'G4_town',
    'G5_town',
    'G6_town',
    'G1_3',
    'G2_13',
    'G3_4',
    'G3_7',
    'G3_9',
    'G3_10_Airlock',
    'G3_10',
    'G4_13',
    'G5_4',
    'G5_6',
    'G3_999',
    'G3_12\n',
    'MapForest',
    'Conquerors_Picts_Village',
    '__proto__',
    'constructor',
    ['G3_12'],
    '',
    null,
    undefined,
  ])
    assert.equal(campaignTarget(area, profile), null, String(area))
  assert.deepEqual(profile, profileAt(2, 'run-aggorat'))
})

test('only explicit cross-act town arrivals open the first checklist of the following act', () => {
  for (const last of ['run-black-chambers', 'run-kingsmarch'])
    assert.deepEqual(campaignTarget('G4_town', profileAt(2, last)), { stage: 3, id: 'run-charter' })
  assert.deepEqual(campaignTarget('G6_town', profileAt(4, 'run-lumerius')), { stage: 5, id: 'run-expanse' })
  assert.equal(campaignTarget('G3_town', profileAt(2, 'run-black-chambers')), null)
  assert.equal(campaignTarget('G4_town', profileAt(3, 'run-kedge')), null)
  assert.equal(campaignTarget('G6_town', profileAt(5, 'run-oriana')), null)
})

test('return trips respect existing checklists without adding any checks', () => {
  const cemetery = profileAt(0, 'run-cemetery', { 'run-cemetery-3': true })
  assert.equal(campaignTarget('G1_7', cemetery).id, 'run-lachlann')
  assert.equal(campaignTarget('G1_7', profileAt(0, 'run-lachlann')).id, 'run-lachlann')
  assert.equal(campaignTarget('G1_9', cemetery).id, 'run-cemetery')
  assert.equal(campaignTarget('G1_4', profileAt(0, 'run-red-vale')).id, 'run-red-vale')
  const spikes = profileAt(0, 'run-red-vale', { 'run-red-vale-3': true })
  assert.equal(campaignTarget('G1_4', spikes).id, 'run-grelwood')
  const sanctum = profileAt(2, 'run-sanctum')
  assert.deepEqual(campaignTarget('G3_3', sanctum), { stage: 2, id: 'run-matlan' })
  assert.deepEqual(sanctum, profileAt(2, 'run-sanctum'))
  assert.equal(campaignTarget('G3_3', profileAt(2, 'run-matlan')).id, 'run-matlan')
  const dreams = profileAt(5, 'run-tavakai-dream', { 'run-asala-dream-2': true, 'run-doryani-dream-2': true })
  assert.equal(campaignTarget('G6_1', dreams).id, 'run-expanse')
  dreams.checked['run-tavakai-dream-2'] = true
  assert.equal(campaignTarget('G6_1', dreams).id, 'run-oriana')
})
