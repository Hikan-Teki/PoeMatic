// Campaign route for PoE 2 1.0, checked 2026-12-15. Keep route IDs and step order stable.
// Permanent bonuses and optional trials have their own completion records in quests.js.
const db = 'https://poe2db.tw/us/'
const trail = db + 'The_Trail_of_Corruption'
const vaal = db + 'Legacy_of_the_Vaal'
const search = db + 'The_Search'
const siege = db + 'The_Siege_of_Oriath'
const edge = db + 'The_Edge_of_Oblivion'
const step = (tr, en) => ({ tr, en })

export const story = {
  a1: [
    {
      id: 'run-riverbank',
      zone: 'The Riverbank',
      name: 'The Bloated Miller',
      src: db + 'Reaching_Clearfell',
      steps: [
        step(
          'Yaralı adamla konuş ve kıyı boyunca ilerle.',
          'Talk to the wounded man and follow the riverbank.',
        ),
        step(
          'The Bloated Miller’ı yen ve Clearfell Encampment’a gir.',
          'Defeat the Bloated Miller and enter Clearfell Encampment.',
        ),
        step('Renly’den ilk Uncut Skill Gem’i al.', 'Collect your first Uncut Skill Gem from Renly.'),
      ],
    },
    {
      id: 'run-grelwood',
      zone: 'The Grelwood',
      name: 'Tree of Souls',
      src: db + 'Secrets_in_the_Dark',
      steps: [
        step('Clearfell’i geçip The Grelwood’a gir.', 'Cross Clearfell into the Grelwood.'),
        step('Tree of Souls’u bul ve Una’yı çağır.', 'Find the Tree of Souls and summon Una.'),
        step('The Red Vale’e çıkan yolu bul.', 'Find the path to the Red Vale.'),
      ],
    },
    {
      id: 'run-red-vale',
      zone: 'The Red Vale',
      name: 'The Rust King',
      src: db + 'Secrets_in_the_Dark',
      steps: [
        step('Üç Obelisk of Rust’ı etkinleştir.', 'Activate all three Obelisks of Rust.'),
        step('The Rust King’i yen ve üç rünü topla.', 'Defeat the Rust King and collect all three runes.'),
        step(
          'Rünleri Renly’ye verip Runed Spikes’ı al.',
          'Give Renly the runes and collect the Runed Spikes.',
        ),
        step(
          'Tree of Souls’a dön, üç mührü aç ve Una ile konuş.',
          'Return to the Tree of Souls, break the three seals and talk to Una.',
        ),
      ],
    },
    {
      id: 'run-grim-tangle',
      zone: 'The Grim Tangle',
      name: 'The Mysterious Shade',
      src: db + 'The_Mysterious_Shade',
      steps: [
        step('Grelwood’dan The Grim Tangle’a gir.', 'Enter the Grim Tangle from the Grelwood.'),
        step('Köklerin kapattığı yolda Una’yı çağır.', 'Call Una where the roots block your path.'),
        step(
          'Ervig, the Rotten Druid’i yenip Cemetery of the Eternals’a ulaş.',
          'Defeat Ervig, the Rotten Druid and enter the Cemetery of the Eternals.',
        ),
      ],
    },
    {
      id: 'run-cemetery',
      zone: 'Cemetery of the Eternals',
      name: 'Sorrow Among Stones',
      src: db + 'Sorrow_Among_Stones',
      steps: [
        step(
          'Lachlann ile konuş ve iki mezarın girişlerini bul.',
          'Talk to Lachlann and locate both tomb entrances.',
        ),
        step(
          'Mausoleum of the Praetor’da Draven’ı yenip anahtar parçasını al.',
          'Defeat Draven in the Mausoleum of the Praetor and take his key piece.',
        ),
        step(
          'Tomb of the Consort’ta Asinia’yı yenip diğer parçayı al.',
          'Defeat Asinia in the Tomb of the Consort and take the other piece.',
        ),
        step('Memorial Gate’i aç ve Lachlann’ı takip et.', 'Open the Memorial Gate and follow Lachlann.'),
      ],
    },
    {
      id: 'run-lachlann',
      zone: 'Cemetery of the Eternals',
      name: 'Lachlann of Endless Lament',
      src: db + 'The_Mysterious_Shade',
      steps: [
        step('Lachlann’ı yen ve yüzüğünü al.', 'Defeat Lachlann and take his ring.'),
        step(
          'Clearfell Encampment’ta yüzüğü Una’ya ver.',
          'Deliver the ring to Una in Clearfell Encampment.',
        ),
        step('Hooded One iyileşince onunla konuş.', 'Speak to the Hooded One after he recovers.'),
      ],
    },
    {
      id: 'run-hunting',
      zone: 'Hunting Grounds',
      name: 'The Trail of Corruption',
      src: trail,
      steps: [
        step('Mezarlıktan Hunting Grounds’a geç.', 'Enter the Hunting Grounds from the cemetery.'),
        step(
          'İlk 30 Spirit için Freythorn’daki ritüelleri tamamla.',
          'Visit Freythorn and complete the rituals for your first 30 Spirit.',
        ),
        step(
          'Hunting Grounds’a dönüp Ogham Farmlands’a geç.',
          'Return to the Hunting Grounds and enter the Ogham Farmlands.',
        ),
      ],
    },
    {
      id: 'run-ogham',
      zone: 'Ogham Village',
      name: 'The Executioner',
      src: trail,
      steps: [
        step('Tarlaları geçip köye gir.', 'Cross the farmlands and enter the village.'),
        step('The Executioner’ı yen ve Leitis’i kurtar.', 'Defeat the Executioner and free Leitis.'),
        step(
          'Clearfell Encampment’a dönüp Leitis ile konuş.',
          'Return to Clearfell Encampment and speak to Leitis.',
        ),
        step('Köyden The Manor Ramparts’a geç.', 'Take the exit from the village to the Manor Ramparts.'),
      ],
    },
    {
      id: 'run-geonor',
      zone: 'Ogham Manor',
      name: 'Count Geonor',
      src: db + 'The_Mad_Wolf_of_Ogham',
      steps: [
        step(
          'Surlardan malikâneye gir ve alt katlara in.',
          'Enter the manor from the ramparts and descend to the lower floors.',
        ),
        step('Count Geonor’u iki aşamada da yen.', 'Defeat both forms of Count Geonor.'),
        step(
          'Kampa dönüp Hooded One ile Vastiri Outskirts’e git.',
          'Return to camp and travel with the Hooded One to the Vastiri Outskirts.',
        ),
      ],
    },
  ],
  a2: [
    {
      id: 'run-vastiri',
      zone: 'Vastiri Outskirts',
      name: 'Rathbreaker',
      src: db + 'Earning_Passage',
      steps: [
        step(
          'Hooded One ile konuş ve Hyenic Raiders’ı bul.',
          'Speak to the Hooded One and find the Hyenic Raiders.',
        ),
        step('Rathbreaker’ı yen ve Zarka ile konuş.', 'Defeat Rathbreaker and speak to Zarka.'),
        step('Ardura Caravan’a binip Asala ile buluş.', 'Board the Ardura Caravan and meet Asala.'),
      ],
    },
    {
      id: 'run-mawdun',
      zone: 'Mawdun Mine',
      name: 'Rudja, Dread Engineer',
      src: trail,
      steps: [
        step('Desert Map’ten Mawdun Quarry’yi seç.', 'Choose Mawdun Quarry on the Desert Map.'),
        step('Taş ocağından madene girip Rudja’yı yen.', 'Enter the mine from the quarry and defeat Rudja.'),
        step(
          'Risu’yu kurtarıp kervana dön ve Asala ile konuş.',
          'Free Risu, return to the caravan and speak to Asala.',
        ),
      ],
    },
    {
      id: 'run-passage',
      zone: "Traitor's Passage",
      name: 'Balbala, the Traitor',
      src: db + 'Ascent_to_Power',
      steps: [
        step('Desert Map’ten Traitor’s Passage’a git.', 'Travel to Traitor’s Passage via the Desert Map.'),
        step(
          'Mühürleri açıp Balbala’yı yen ve Barya’yı al.',
          'Break the seals, defeat Balbala and collect her Barya.',
        ),
        step('Geçidi tırmanarak The Halani Gates’e ulaş.', 'Climb the passage to the Halani Gates.'),
      ],
    },
    {
      id: 'run-halani',
      zone: 'The Halani Gates',
      name: 'Jamanra, the Risen King',
      src: trail,
      steps: [
        step('Asala’yı çağırıp üç kapıyı sırayla aç.', 'Summon Asala and open the three gates in turn.'),
        step('Jamanra ile ilk karşılaşmayı tamamla.', 'Finish the first encounter with Jamanra.'),
        step(
          'Kervana dönüp Zarka ile Horn of the Vastiri hakkında konuş.',
          'Return to Zarka and ask about the Horn of the Vastiri.',
        ),
      ],
    },
    {
      id: 'run-bone-pits',
      zone: 'The Bone Pits',
      name: 'A Theft of Ivory',
      src: db + 'A_Theft_of_Ivory',
      steps: [
        step(
          'Mastodon Badlands’e gidip The Bone Pits girişini bul.',
          'Travel to the Mastodon Badlands and locate the Bone Pits.',
        ),
        step('Ekbab ile Iktab’ı yen.', 'Defeat Ekbab and Iktab.'),
        step('Mastodon Tusks’ı alıp Zarka’ya götür.', 'Collect the Mastodon Tusks and bring them to Zarka.'),
      ],
    },
    {
      id: 'run-keth',
      zone: 'Buried Shrines',
      name: 'Azarian, the Forsaken Son',
      src: db + 'The_City_of_Seven_Waters',
      steps: [
        step(
          'Keth’ten The Lost City’ye, oradan Buried Shrines’a geç.',
          'Travel through Keth and the Lost City to the Buried Shrines.',
        ),
        step('Azarian’ı yen ve Water Goddess ile konuş.', 'Defeat Azarian and speak to the Water Goddess.'),
        step('Yakındaki Everburning Cinders’ı kullan.', 'Use the nearby Everburning Cinders.'),
        step('Essence of Water’ı alıp Zarka’ya götür.', 'Take the Essence of Water back to Zarka.'),
      ],
    },
    {
      id: 'run-titan',
      zone: 'The Titan Grotto',
      name: 'Zalmarath, the Colossus',
      src: db + 'A_Crown_of_Stone',
      steps: [
        step(
          'Valley of the Titans’taki üç Ancient Seal’ı etkinleştir.',
          'Activate all three Ancient Seals in the Valley of the Titans.',
        ),
        step(
          'Clasped Entry’den mağaraya girip Rite of Flame sunağını bul.',
          'Use the Clasped Entry and find the Rite of Flame altar in the grotto.',
        ),
        step(
          'Zalmarath’ı yen ve Flame Ruby’yi Zarka’ya götür.',
          'Defeat Zalmarath and return the Flame Ruby to Zarka.',
        ),
      ],
    },
    {
      id: 'run-horn',
      zone: 'The Ardura Caravan',
      name: 'Horn of the Vastiri',
      src: trail,
      steps: [
        step(
          'Üç malzemeyi teslim edince Zarka’dan boruyu al.',
          'Collect the horn from Zarka after delivering all three materials.',
        ),
        step('Desert Map’ten kum fırtınasına dön.', 'Use the Desert Map to return to the sandstorm.'),
        step(
          'Kervanın önünde boruyu çal ve Asala ile konuş.',
          'Sound the horn at the front of the caravan and talk to Asala.',
        ),
      ],
    },
    {
      id: 'run-deshar',
      zone: 'The Spires of Deshar',
      name: 'Tor Gul, the Defiler',
      src: trail,
      steps: [
        step(
          'Deshar’a git ve Path of Mourning’e çık.',
          'Travel to Deshar and climb to the Path of Mourning.',
        ),
        step('Yolu takip edip The Spires of Deshar’a gir.', 'Follow the path to the Spires of Deshar.'),
        step(
          'Tor Gul’u yen ve kervanda Asala ile konuş.',
          'Defeat Tor Gul and talk to Asala back at the caravan.',
        ),
      ],
    },
    {
      id: 'run-dreadnought',
      zone: 'Dreadnought',
      name: 'Jamanra, the Abomination',
      src: trail,
      steps: [
        step(
          'Desert Map’ten Dreadnought’a geçip tahta ulaş.',
          'Board the Dreadnought from the Desert Map and reach the throne.',
        ),
        step('Jamanra, the Abomination’ı yen.', 'Defeat Jamanra, the Abomination.'),
        step(
          'Kervanın kuzeybatısındaki tapınakta Hooded One ile konuş.',
          'Talk to the Hooded One at the shrine northwest of the caravan’s centre.',
        ),
        step(
          'Rampadan in ve Asala ile Sandswept Marsh’a git.',
          'Go down the ramp and travel to the Sandswept Marsh with Asala.',
        ),
      ],
    },
  ],
  a3: [
    {
      id: 'run-marsh',
      zone: 'Sandswept Marsh',
      name: 'Legacy of the Vaal',
      src: vaal,
      steps: [
        step('Hooded One ile konuş ve bataklığı geç.', 'Talk to the Hooded One and cross the marsh.'),
        step('Ziggurat Encampment’a gir ve Alva ile tanış.', 'Enter the Ziggurat Encampment and meet Alva.'),
        step(
          'Hooded One’a göldeki suyu nasıl indireceğini sor.',
          'Ask the Hooded One how to lower the water.',
        ),
      ],
    },
    {
      id: 'run-jungle',
      zone: 'Jungle Ruins',
      name: 'Stone Altar',
      src: vaal,
      steps: [
        step('Kanalın yanındaki Stone Altar’ı bul.', 'Find the Stone Altar by the canal.'),
        step(
          'Yakındaki ışınlanma noktasını aç ve Alva’yı çağır.',
          'Activate the nearby waypoint and summon Alva.',
        ),
        step('Kampta Servi’ye Large Soul Core’u sor.', 'Ask Servi in town about a Large Soul Core.'),
        step(
          'Jungle Ruins’e dönüp Infested Barrens’a geç.',
          'Return to the Jungle Ruins and enter the Infested Barrens.',
        ),
      ],
    },
    {
      id: 'run-wetlands',
      zone: 'Chimeral Wetlands',
      name: 'Xyclucian, the Chimera',
      src: vaal,
      steps: [
        step(
          'Infested Barrens’ı geçip Chimeral Wetlands’e gir.',
          'Cross the Infested Barrens into the Chimeral Wetlands.',
        ),
        step(
          'Machinarium girişini koruyan Xyclucian’ı yen.',
          'Defeat Xyclucian at the entrance to the Machinarium.',
        ),
        step(
          'Chimeral Inscribed Ultimatum’u al ve Machinarium’a gir.',
          'Pick up the Chimeral Inscribed Ultimatum and enter the Machinarium.',
        ),
      ],
    },
    {
      id: 'run-machinarium',
      zone: "Jiquani's Machinarium",
      name: 'Small Soul Cores',
      src: vaal,
      steps: [
        step('Taş kapıda Alva’yı çağır.', 'Summon Alva at the stone door.'),
        step(
          'Yakındaki Small Soul Core’u bulup sunağa yerleştir.',
          'Find a Small Soul Core nearby and insert it into the altar.',
        ),
        step(
          'Diğer kapıları da çekirdeklerle açıp Jiquani’s Sanctum’a ulaş.',
          'Use more cores to open the doors to Jiquani’s Sanctum.',
        ),
      ],
    },
    {
      id: 'run-sanctum',
      zone: "Jiquani's Sanctum",
      name: 'Zicoatl, Warden of the Core',
      src: vaal,
      steps: [
        step('Yerdeki simgede Alva’yı çağır.', 'Summon Alva at the symbol on the floor.'),
        step(
          'İki Medium Soul Core bulup iki jeneratörü çalıştır.',
          'Use two Medium Soul Cores to power both generators.',
        ),
        step(
          'Alva’nın yanındaki çekirdeğe dön ve Zicoatl’ı yen.',
          'Return to the core by Alva and defeat Zicoatl.',
        ),
        step(
          'Large Soul Core’u alıp Jungle Ruins’e dön.',
          'Take the Large Soul Core back to the Jungle Ruins.',
        ),
      ],
    },
    {
      id: 'run-matlan',
      zone: 'The Matlan Waterways',
      name: 'Canal Lever',
      src: vaal,
      steps: [
        step(
          'Jungle Ruins’teki sunağa Large Soul Core’u yerleştir.',
          'Insert the Large Soul Core into the Jungle Ruins altar.',
        ),
        step(
          'Kanallara girip ilerledikçe basınç plakalarına bas.',
          'Enter the waterways and step on the pressure plates as you go.',
        ),
        step(
          'Sondaki Canal Lever’ı çekip suyu boşalt.',
          'Drain the water by pulling the Canal Lever at the end.',
        ),
        step(
          'Ziggurat Encampment’a dön ve Alva ile konuş.',
          'Return to the Ziggurat Encampment and talk to Alva.',
        ),
      ],
    },
    {
      id: 'run-drowned',
      zone: 'The Drowned City',
      name: 'Apex of Filth',
      src: vaal,
      steps: [
        step(
          'Kampın güneybatısındaki merdivenlerden şehre in.',
          'Take the southwest stairs from camp down into the city.',
        ),
        step(
          'Şehri geçip Apex of Filth girişini bul.',
          'Cross the city and locate the entrance to the Apex of Filth.',
        ),
      ],
    },
    {
      id: 'run-apex',
      zone: 'Apex of Filth',
      name: 'Queen of Filth',
      src: vaal,
      steps: [
        step(
          'Queen of Filth’i yen ve Temple Door Idol’ı al.',
          'Defeat the Queen of Filth and pick up the Temple Door Idol.',
        ),
        step(
          'Ziggurat Encampment’a dönüp idolü Alva’ya göster.',
          'Show the idol to Alva back in the Ziggurat Encampment.',
        ),
        step(
          'Kampın altındaki tapınak kapısını idolle aç.',
          'Use the idol to open the temple door below camp.',
        ),
      ],
    },
    {
      id: 'run-kopec',
      zone: 'Temple of Kopec',
      name: 'Ketzuli',
      src: vaal,
      steps: [
        step(
          'Gölgede ilerle, köşelerdeki merdivenlerden en üst kata çık.',
          'Stay in the shade and climb the stairs in the corners to the top floor.',
        ),
        step('Ketzuli, High Priest of the Sun’ı yen.', 'Defeat Ketzuli, High Priest of the Sun.'),
        step(
          'Aktif ritüel varsa bitir, sonra Alva’yı çağırıp konuş.',
          'Finish any active ritual, then summon Alva and talk to her.',
        ),
        step(
          'Alva’nın çalıştırdığı asansörle Ziggurat Encampment’a çık.',
          'Ride the lift Alva activated back up to the Ziggurat Encampment.',
        ),
      ],
    },
    {
      id: 'run-utzaal',
      zone: 'Utzaal',
      name: 'Viper Napuatzi',
      src: vaal,
      steps: [
        step(
          'Ziggurat Encampment’ta Time Portal’dan geçmişe geç.',
          'Go through the Time Portal in the Ziggurat Encampment.',
        ),
        step(
          'Merdivenlerden Utzaal’a in ve ana yolu takip et.',
          'Descend the stairs to Utzaal and follow the main road.',
        ),
        step('Viper Napuatzi’yi yen.', 'Defeat Viper Napuatzi.'),
        step('Alva’nın peşinden Aggorat’a geç.', 'Follow Alva’s trail into Aggorat.'),
      ],
    },
    {
      id: 'run-aggorat',
      zone: 'Aggorat',
      name: 'Blood Sacrifice',
      src: db + 'Aggorat',
      steps: [
        step(
          'Sacrificial Heart yoksa Utzaal veya Aggorat’taki Vaal düşmanlarını yen.',
          'If you still need a Sacrificial Heart, fight Vaal enemies in Utzaal or Aggorat.',
        ),
        step(
          'Blood Sacrifice sunağından Sacrificial Dagger’ı al.',
          'Pick up the Sacrificial Dagger at the Blood Sacrifice altar.',
        ),
        step(
          'Kalbi sunağa koyup hançeri kullanarak iki pasif puanı al.',
          'Place the heart on the altar and use the dagger for two passive points.',
        ),
        step(
          'The Black Chambers girişini bul ve içeri gir.',
          'Find the entrance to the Black Chambers and go inside.',
        ),
      ],
    },
    {
      id: 'run-black-chambers',
      zone: 'The Black Chambers',
      name: 'Doryani, Royal Thaumaturge',
      src: db + 'The_Black_Chambers',
      steps: [
        step('Testing Pit’e kadar ilerle.', 'Work your way to the Testing Pit.'),
        step('İlk aşamada Doryani ile savaş.', 'Fight Doryani through the first phase.'),
        step('İkinci aşamada Doryani’s Triumph’ı yen.', 'Defeat Doryani’s Triumph in the second phase.'),
        step(
          'Alva kurtulunca Ziggurat Encampment’a dön.',
          'Return to the Ziggurat Encampment once Alva is free.',
        ),
      ],
    },
    {
      id: 'run-kingsmarch',
      zone: 'Ziggurat Encampment',
      name: 'Kingsmarch',
      src: vaal,
      steps: [
        step(
          'Kampta Doryani ile konuş ve Gateway’e git.',
          'Speak to Doryani in camp and head to the Gateway.',
        ),
        step(
          'Cataclysm’i atlatıp Gateway üzerinden günümüze dön.',
          'Survive the Cataclysm and return to the present through the Gateway.',
        ),
        step(
          'Doryani ve Hooded One ile kalan konuşmaları tamamla.',
          'Finish any remaining dialogue with Doryani and the Hooded One.',
        ),
        step(
          'Alva ile Kingsmarch’a giderek Act 4’e başla.',
          'Travel with Alva to Kingsmarch to begin Act 4.',
        ),
      ],
    },
  ],
  a4: [
    {
      id: 'run-charter',
      zone: 'Kingsmarch',
      name: 'The Search',
      src: search,
      steps: [
        step('Doryani ile konuşup Alva ile buluş.', 'Speak to Doryani and meet Alva.'),
        step('Rog’dan Boat Charter’ı al.', 'Collect the Boat Charter from Rog.'),
        step(
          'Belgeyi Makoru’ya ver. Adaları istediğin sırayla gezebilirsin.',
          'Show Makoru the charter. You can visit the islands in any order.',
        ),
      ],
    },
    {
      id: 'run-whakapanu',
      zone: 'Whakapanu Island',
      name: 'Diamora, Song of Death',
      src: db + 'Whakapanu_Island',
      steps: [
        step(
          'Whakapanu kıyısından Singing Caverns’a gir.',
          'Find the Singing Caverns on the Whakapanu coast.',
        ),
        step('Mağaraların sonunda Diamora’yı yen.', 'Defeat Diamora at the end of the caverns.'),
        step(
          'Silah parçasını alması için Hooded One’ı çağır.',
          'Summon the Hooded One to collect the weapon piece.',
        ),
      ],
    },
    {
      id: 'run-shrike',
      zone: 'Shrike Island',
      name: 'Scourge of the Skies',
      src: db + 'Shrike_Island',
      steps: [
        step('Makoru ile Shrike Island’a yelken aç.', 'Sail to Shrike Island with Makoru.'),
        step('Scourge of the Skies’ı bulup yen.', 'Track down and defeat the Scourge of the Skies.'),
        step(
          'Hooded One’ı çağırıp parçayı almasını bekle.',
          'Call the Hooded One and wait for the piece to be collected.',
        ),
      ],
    },
    {
      id: 'run-prison',
      zone: 'Abandoned Prison',
      name: 'The Prisoner',
      src: db + 'Abandoned_Prison',
      steps: [
        step('Hapishaneden Solitary Confinement’a geç.', 'Enter Solitary Confinement from the prison.'),
        step('Fortified Door’u aç.', 'Open the Fortified Door.'),
        step('The Prisoner’ı yen ve Hooded One’ı çağır.', 'Defeat the Prisoner and summon the Hooded One.'),
      ],
    },
    {
      id: 'run-kin',
      zone: 'Isle of Kin',
      name: 'Krutog, Lord of Kin',
      src: db + 'Land_of_the_Kin',
      steps: [
        step(
          'Matiki için Isle of Kin’e uğrayıp Volcanic Warrens girişini bul.',
          'Visit the Isle of Kin for Matiki and find the Volcanic Warrens entrance.',
        ),
        step('Krutog, Lord of Kin’i yen.', 'Defeat Krutog, Lord of Kin.'),
        step(
          'Kafesteki Matiki’yi kurtarıp Eye of Hinekora yolunu aç.',
          'Free Matiki from his cage to unlock the Eye of Hinekora.',
        ),
      ],
    },
    {
      id: 'run-hinekora',
      zone: 'Eye of Hinekora',
      name: 'Trial of the Ancestors',
      src: db + 'Trial_of_the_Ancestors',
      steps: [
        step(
          'Matiki ile konuş ve Well of Passing’e bak.',
          'Speak to Matiki and look into the Well of Passing.',
        ),
        step('Kaom, Maata ve Rakiata’nın sınavlarını geç.', 'Pass the tests of Kaom, Maata and Rakiata.'),
        step(
          'Halls of the Dead’e gir ve Yama The White’ı yen.',
          'Enter the Halls of the Dead and defeat Yama The White.',
        ),
        step(
          'Silver Coin’i alıp portaldan geç ve Navali’ye ver.',
          'Take the Silver Coin through the portal and give it to Navali.',
        ),
      ],
    },
    {
      id: 'run-kedge',
      zone: 'Kedge Bay',
      name: 'Dark Mists',
      src: db + 'Dark_Mists',
      steps: [
        step('Journey’s End’e geçip Tujen’i çağır.', 'Enter Journey’s End and summon Tujen.'),
        step(
          'Captain Hartlin’i yenip Verisium Ingots’u al.',
          'Defeat Captain Hartlin and take the Verisium Ingots.',
        ),
        step(
          'Kingsmarch’ta külçeleri Dannig’e verip Verisium Spikes’ı al.',
          'Trade the ingots to Dannig in Kingsmarch for Verisium Spikes.',
        ),
        step(
          'Journey’s End’e dön, Freya’yı kurtar ve Omniphobia’yı yen.',
          'Return to Journey’s End, free Freya and defeat Omniphobia.',
        ),
      ],
    },
    {
      id: 'run-arastas',
      zone: 'Arastas',
      name: 'Torvian, Hand of the Saviour',
      src: search,
      steps: [
        step(
          'Üç parça tamamlanınca Kingsmarch’ta Hooded One ve Makoru ile konuş.',
          'With all three pieces, speak to the Hooded One and Makoru in Kingsmarch.',
        ),
        step(
          'Arastas’a git ve Preacher’ı kiliseye kadar takip et.',
          'Sail to Arastas and follow the Preacher to the church.',
        ),
        step('Enerji bariyerini kır ve pusuyu atlat.', 'Break the forcefield and survive the ambush.'),
        step('Torvian’ı yen ve The Excavation’a gir.', 'Defeat Torvian and enter the Excavation.'),
      ],
    },
    {
      id: 'run-excavation',
      zone: 'The Excavation',
      name: 'Benedictus, First Herald of Utopia',
      src: search,
      steps: [
        step('Kanu ile First Herald’ın bulunduğu yere ulaş.', 'Find Kanu and the First Herald.'),
        step('Benedictus’u yen ve Excavated Site’a gir.', 'Defeat Benedictus and enter the Excavated Site.'),
        step(
          'Hooded One işini bitirdiğinde onunla konuş.',
          'Speak to the Hooded One once the reforging is complete.',
        ),
        step(
          'Kingsmarch’a dönüp Rhodri ile Ngakanu’ya git.',
          'Return to Kingsmarch and sail to Ngakanu with Rhodri.',
        ),
      ],
    },
    {
      id: 'run-tavakai',
      zone: 'Heart of the Tribe',
      name: 'Tavakai, the Chieftain',
      src: search,
      steps: [
        step(
          'Ngakanu’dan Heart of the Tribe’a geç.',
          'Find the way from Ngakanu into the Heart of the Tribe.',
        ),
        step(
          'Tavakai’yi yen ve Hooded One’ın müdahalesini bekle.',
          'Defeat Tavakai and wait for the Hooded One to intervene.',
        ),
        step('Kingsmarch’a dönüp Hooded One ile konuş.', 'Return to Kingsmarch and talk to the Hooded One.'),
        step('Makoru ile Oriath’a yelken aç.', 'Ask Makoru to sail to Oriath.'),
      ],
    },
  ],
  a5: [
    {
      id: 'run-oriath',
      zone: 'Oriath Harbour',
      name: 'Odyg, the Watch Sergeant',
      src: siege,
      steps: [
        step('Kıyıdan içeri ilerleyip Hooded One ile konuş.', 'Head inland and speak to the Hooded One.'),
        step(
          'Şehir surlarındaki Cedrus’u kurtarıp onunla konuş.',
          'Rescue Cedrus at the city walls and talk to him.',
        ),
        step('Cedrus’u takip ederken Odyg’i yen.', 'Defeat Odyg on the way to Cedrus’s hideaway.'),
        step(
          'The Hideaway’e girip Cedrus ve Hooded One ile konuş.',
          'Enter the Hideaway and speak to Cedrus and the Hooded One.',
        ),
      ],
    },
    {
      id: 'run-cisterns',
      zone: 'The Cisterns',
      name: 'The Vermin Lord',
      src: siege,
      steps: [
        step(
          'Slums of Theopolis’te sarnıç girişini bul.',
          'Find the Cisterns entrance in the Slums of Theopolis.',
        ),
        step('The Vermin Lord’u yen.', 'Defeat the Vermin Lord.'),
        step('Plaza of Patrons’a çıkan yolu bul.', 'Take the exit to the Plaza of Patrons.'),
      ],
    },
    {
      id: 'run-plaza',
      zone: 'Plaza of Patrons',
      name: 'The Profane Colossus',
      src: 'https://pathofexile.gg/path-of-exile-2-act-5-walkthrough/',
      steps: [
        step('The Profane Colossus’u yen.', 'Defeat the Profane Colossus.'),
        step(
          'Grand Arena görevini açmak için Cedrus’u çağır.',
          'Summon Cedrus to start the Grand Arena side quest.',
        ),
        step('Ana görev için Eternal Pantheon’a geç.', 'Continue the main quest in the Eternal Pantheon.'),
      ],
    },
    {
      id: 'run-pantheon',
      zone: 'Eternal Pantheon',
      name: 'Temple of Innocence',
      src: siege,
      steps: [
        step('Temple of Innocence’ı bul.', 'Find the Temple of Innocence.'),
        step(
          'Cedrus ve Hooded One’ı çağırıp peşlerinden git.',
          'Summon Cedrus and the Hooded One and follow them.',
        ),
        step(
          'Innocence ile konuş ve Hallowed Tombs’a gir.',
          'Speak to Innocence and enter the Hallowed Tombs.',
        ),
      ],
    },
    {
      id: 'run-tombs',
      zone: 'The Hallowed Tombs',
      name: 'Caelus, Blighted Knight',
      src: 'https://pathofexile.gg/path-of-exile-2-act-5-walkthrough/',
      steps: [
        step('Caelus’u yen.', 'Defeat Caelus.'),
        step(
          '40 Spirit için buradan Blighted Crypt’e uğra.',
          'Visit the Blighted Crypt from here for 40 Spirit.',
        ),
        step(
          'Gardens of Cecilia’yı geçerek Fallen Estates’e ulaş.',
          'Cross the Gardens of Cecilia into the Fallen Estates.',
        ),
      ],
    },
    {
      id: 'run-estates',
      zone: 'Fallen Estates',
      name: 'Cedrus & Elwynian',
      src: siege,
      steps: [
        step('Kapıya ulaş ve Cedrus ile Elwynian’ı çağır.', 'Reach the gate and summon Cedrus and Elwynian.'),
        step(
          'Cedrus ile konuşup Estate of the High Templar’a gir.',
          'Talk to Cedrus and enter the Estate of the High Templar.',
        ),
      ],
    },
    {
      id: 'run-templar',
      zone: 'Estate of the High Templar',
      name: 'Siro, the Tortured Beast',
      src: siege,
      steps: [
        step(
          'Elwynian ile konuş ve malikânedeki dört büstü topla.',
          'Speak to Elwynian and collect four busts around the estate.',
        ),
        step(
          'Yemek salonundaki kaidelere büstleri yerleştir.',
          'Place the busts on the plinths in the dining room.',
        ),
        step('Siro’yu yen ve The Undercroft’a in.', 'Defeat Siro and descend to the Undercroft.'),
      ],
    },
    {
      id: 'run-undercroft',
      zone: 'The Undercroft',
      name: 'Cradle of the Nine',
      src: siege,
      steps: [
        step('Cradle of the Nine’a çıkan geçidi bul.', 'Find the exit to the Cradle of the Nine.'),
        step('İçeride Cedrus’u çağırıp onunla konuş.', 'Once inside, summon Cedrus and speak to him.'),
        step(
          'Choosing Ceremony’yi izle ve lahde ilerle.',
          'Watch the Choosing Ceremony and approach the sarcophagus.',
        ),
      ],
    },
    {
      id: 'run-cradle',
      zone: 'Cradle of the Nine',
      name: 'Paulius, Protector of the Nine',
      src: siege,
      steps: [
        step('Essie ile konuş ve Paulius’u yen.', 'Talk to Essie and defeat Paulius.'),
        step(
          'Ancient Sarcophagus’u inceleyip Innocence ile konuş.',
          'Inspect the Ancient Sarcophagus and talk to Innocence.',
        ),
        step(
          'Transference sonrası Hooded One ve Innocence ile konuş.',
          'After the Transference, speak to the Hooded One and Innocence.',
        ),
        step('The Procession Hall’a geç.', 'Enter the Procession Hall.'),
      ],
    },
    {
      id: 'run-procession',
      zone: 'The Procession Hall',
      name: 'Nero, Pontifex of Utopia',
      src: siege,
      steps: [
        step('Salonda Nero’yu bulup yen.', 'Find and defeat Nero in the hall.'),
        step('Noble Terraces’a çıkan geçidi bul.', 'Find the passage to the Noble Terraces.'),
      ],
    },
    {
      id: 'run-terraces',
      zone: 'Noble Terraces',
      name: 'Magnus, Gavel of the Saviour',
      src: siege,
      steps: [
        step(
          'Sea Gate’i bul ve Lumerius’un konuşmasını dinle.',
          'Reach the Sea Gate and listen to Lumerius’s speech.',
        ),
        step('Magnus’u yenip kapıyı aç.', 'Defeat Magnus and open the gate.'),
        step('Square of the Saviour’a gir.', 'Enter the Square of the Saviour.'),
      ],
    },
    {
      id: 'run-lumerius',
      zone: 'Square of the Saviour',
      name: 'Lumerius, the Saviour',
      src: siege,
      steps: [
        step('Hooded One ile konuşup The Beast’e yaklaş.', 'Talk to the Hooded One and approach the Beast.'),
        step('Lumerius’un iki aşamasını da tamamla.', 'Defeat Lumerius through both phases.'),
        step(
          'Oriana’nın sahnesinden sonra All That Remains’e geç.',
          'After Oriana’s scene, continue to All That Remains.',
        ),
      ],
    },
  ],
  a6: [
    {
      id: 'run-expanse',
      zone: 'All That Remains',
      name: 'The Edge of Oblivion',
      src: edge,
      steps: [
        step(
          'Hooded One ile konuş ve Corrupted Expanse’e gir.',
          'Speak to the Hooded One and enter the Corrupted Expanse.',
        ),
        step(
          'Hooded One’ı tekrar bulup rüyalara giden yolları aç.',
          'Meet the Hooded One again to start exploring the dreams.',
        ),
      ],
    },
    {
      id: 'run-asala-dream',
      zone: "Asala's Dream",
      name: 'Saving the Sekhema',
      src: db + 'Saving_the_Sekhema',
      steps: [
        step('Rüyanın içinde Hooded One ile konuş.', 'Speak to the Hooded One inside the dream.'),
        step('Asala, the Divine Sekhema’yı yen.', 'Defeat Asala, the Divine Sekhema.'),
        step('Kozayı aç ve Asala ile konuş.', 'Open the cocoon and speak to Asala.'),
      ],
    },
    {
      id: 'run-doryani-dream',
      zone: "Doryani's Dream",
      name: 'Saving the Thaumaturge',
      src: db + 'Saving_the_Thaumaturge',
      steps: [
        step(
          'Corrupted Expanse’ten bu rüyaya girip Hooded One ile konuş.',
          'Enter from the Corrupted Expanse and speak to the Hooded One.',
        ),
        step('Doryani, the Prodigium’u yen.', 'Defeat Doryani, the Prodigium.'),
        step('Kozayı aç ve Doryani ile konuş.', 'Open the cocoon and speak to Doryani.'),
      ],
    },
    {
      id: 'run-tavakai-dream',
      zone: "Tavakai's Dream",
      name: 'Saving the Chieftain',
      src: db + 'Saving_the_Chieftain',
      steps: [
        step('Rüyaya girip Hooded One ile konuş.', 'Enter the dream and speak to the Hooded One.'),
        step('Tavakai, the Ngakuramakoi’yi yen.', 'Defeat Tavakai, the Ngakuramakoi.'),
        step('Kozayı aç ve Tavakai ile konuş.', 'Open the cocoon and speak to Tavakai.'),
      ],
    },
    {
      id: 'run-oriana',
      zone: "Oriana's Dream",
      name: 'Oriana, the Fractured',
      src: edge,
      steps: [
        step(
          'Üç kurtarma tamamlanınca Corrupted Expanse’te Hooded One’a dön.',
          'After all three rescues, return to the Hooded One in the Corrupted Expanse.',
        ),
        step('Oriana’nın rüyasına gir, onu bulup konuş.', 'Enter Oriana’s Dream and talk to her.'),
        step(
          'Oriana, the Fractured’ı yen ve kitabını al.',
          'Defeat Oriana, the Fractured and collect her book.',
        ),
        step('Domain of the Beast’e geç.', 'Enter the Domain of the Beast.'),
      ],
    },
    {
      id: 'run-beast',
      zone: 'Nexus of Nightmare',
      name: 'The Beast',
      src: edge,
      steps: [
        step(
          'Domain of the Beast’i geçip Nexus of Nightmare’a gir.',
          'Cross the Domain of the Beast and enter the Nexus of Nightmare.',
        ),
        step(
          'The Beast’i yen ve Hooded One’ın sahnesini bekle.',
          'Defeat the Beast and watch the Hooded One’s scene.',
        ),
        step('Doryani ile konuş.', 'Talk to Doryani.'),
        step(
          'Dünya haritasından The Ziggurat Refuge’a git.',
          'Travel to the Ziggurat Refuge via the world map.',
        ),
      ],
    },
  ],
  maps: [],
  end: [],
}
