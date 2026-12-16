import { areaInfo } from './log.js'
import { story } from './story.js'

// These areas share a checklist with another location in story.js.
// Keep unsupported side areas out of the table so they leave the route alone.
const grouped = {
  Clearfell: 'run-grelwood',
  'Mausoleum of the Praetor': 'run-cemetery',
  'Tomb of the Consort': 'run-cemetery',
  Freythorn: 'run-hunting',
  'Ogham Farmlands': 'run-ogham',
  'The Manor Ramparts': 'run-geonor',
  'Mawdun Quarry': 'run-mawdun',
  'Mastodon Badlands': 'run-bone-pits',
  Keth: 'run-keth',
  'The Lost City': 'run-keth',
  'Valley of the Titans': 'run-titan',
  Deshar: 'run-deshar',
  'Path of Mourning': 'run-deshar',
  'Infested Barrens': 'run-wetlands',
  'Singing Caverns': 'run-whakapanu',
  'Solitary Confinement': 'run-prison',
  'Volcanic Warrens': 'run-kin',
  'Halls of the Dead': 'run-hinekora',
  'Trial of the Ancestors': 'run-hinekora',
  "Journey's End": 'run-kedge',
  Ngakanu: 'run-tavakai',
  'Slums of Theopolis': 'run-cisterns',
  'Blighted Crypt': 'run-tombs',
  'Gardens of Cecilia': 'run-tombs',
  'Corrupted Expanse': 'run-expanse',
  'Domain of the Beast': 'run-beast',
}

// Town visits are ambiguous except for the two explicit cross-act handoffs.
// In particular, visiting Ziggurat Encampment does not prove Act 3 is finished.
function arrivingInTown(area, profile) {
  if (area === 'G4_town' && profile?.stage === 2)
    return ['run-black-chambers', 'run-kingsmarch'].includes(profile.zones?.a3)
  return area === 'G6_town' && profile?.stage === 4 && profile.zones?.a5 === 'run-lumerius'
}

// Use existing progress to disambiguate return trips. A load event never checks a step.
function returnRoute(area, current, checked) {
  if (area === 'G1_7' && (current === 'run-lachlann' || checked['run-cemetery-3'])) return 'run-lachlann' // Memorial Gate
  if (area === 'G1_4' && current === 'run-red-vale' && !checked['run-red-vale-3']) return 'run-red-vale' // Return to the Tree of Souls with the spikes.
  if (area === 'G3_3' && (current === 'run-sanctum' || current === 'run-matlan')) return 'run-matlan' // The Large Soul Core goes into the Jungle Ruins altar.
  if (area === 'G6_1' && ['asala', 'doryani', 'tavakai'].every((name) => checked['run-' + name + '-dream-2']))
    return 'run-oriana'
}

export function campaignTarget(area, profile) {
  const { act, zone } = areaInfo(area)
  // The first Utzaal objective happens in camp. Preview it on the Kopec
  // return without changing the saved route during a possible vendor trip.
  if (area === 'G3_town' && profile?.stage === 2 && ['run-kopec', 'run-utzaal'].includes(profile.zones?.a3))
    return { stage: 2, id: 'run-utzaal', preview: true }
  if (!zone || (area.endsWith('_town') && !arrivingInTown(area, profile))) return null
  const stage = act - 1
  const key = 'a' + act
  const current = profile?.stage === stage ? profile.zones?.[key] : undefined
  const id = returnRoute(area, current, profile?.checked ?? {}) ?? grouped[zone]
  const route = story[key].find((entry) => (id ? entry.id === id : entry.zone === zone))
  return route ? { stage, id: route.id } : null
}
