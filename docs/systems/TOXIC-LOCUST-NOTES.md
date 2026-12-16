# Plagues of locusts and toxic clouds

The plague of locusts, then the toxic cloud (below, from "Toxic clouds").

A plague of locusts comes by itself with disasters on, with two warnings in the news first, or at once from **Plague of
Locusts** in the page's **Start a disaster** menu, paused or not. Swarms fly in from one edge of the map to the farms'
crop fields and eat them; the game holds its clock while they are out.

The code is `src/disasters/locusts.js` (on `wreck.js`, shared with the other disasters), the swarms drawn in
`src/motion/paint.js`, the page's words in `src/ui/disasters.js`, and the sound in `src/sound/engine.js`
and `ambience.js`. `checks/checklocusts.mjs` and the locust part of `tests/storms.mjs` check it.

Each section says where its facts come from: **the game's code** (with addresses; image base 0x10000000 for
`SIMDSTR.DLL` and `SIMSPR.DLL`), **the game's settings files**, **the video**, or **an estimate**, which is the
port's own.

## The settings (the game's files)

`SC3DisasterLayer.ini [LocustDisasterTunables]`, read by `SIMDSTR.DLL` at 0x1000aa59, each with the value the code
falls back on:

| Key | Shipped | Use |
| --- | --- | --- |
| MaxLocustInstances | 1 | plagues at a time |
| MinMonthsBetweenLocustAttacks | 120 | months with no plague before one may come |
| MaxMonthsBetweenLocustAttacks | 480 | months after which one surely comes |
| PercentageChanceOfLocustAttack | 500 | chance a month, in 10,000 |
| TimeBeforeFirstPremonition, TimeBeforeSecondPremonition | 0, 60 | ticks to the two warnings |
| TimeBeforeLocustAttack | 180 | ticks to the swarms |
| Min/MaxLocustSwarmsPerInstance | 1, 20 | swarms |
| SwarmToCropRatio | 100 | crop fields to a swarm |
| MaxNumCropsToAttack | 250 | crop fields looked at |
| YearOfFirstPossibleVisitationAppearance | 0 | no first year (1920 only when the key is missing) |

`SwarmSpeed` and a third warning's time are read and never used.

## When a plague comes (the game's code)

- Once a month (0x1000b798), with disasters on and no plague out, a counter of months runs. Past 120 a plague comes
  with a chance of 500 in 10,000 a month, and surely past 480, but only to a city with a crop field.
- A **crop field** is the farms' 1x1 crop filler, building 0x13c6 (0x1000b80e: an occupant whose lot class is the
  farm's, 0x2454). An eaten one is put in state 32, "Eaten 1x1 Crops Filler" (`SC3BuildingLayer.ini`), by the disaster
  layer with reason 0x20 (0x10007bb3).
- The ticker (`SC3MBEStringsNewstickerTriggered.IXF`) carries the two warnings, 0x78 or 0x79 and then 0x7b or 0x7c,
  and at the end 0x81 to 0x83 (crops saved by the dusters) or 0x85 to 0x87 (crops eaten) (0x1000bde7, 0x1000c147).
  The red "LOCUSTS!!!" headline as they come (0x7e to 0x80) is the advisers', up while they are out
  (`docs/ui/EMERGENCY-NOTES.md`, "The red headlines").

## The swarms (the game's code; how they end is an estimate)

- One swarm for each 100 crop fields of the 250 looked at, at least 1 and at most 20 (0x1000bfd8); a city with none
  gets one or two that fly to places at random. All come in from one edge of the map, chosen at random, each from its
  own point along it (`SIMSPR.DLL` 0x1003a9e3, 0x1003abc8).
- The fields are shared out a field at a time: each swarm in turn takes the nearest field left. A swarm flies to each
  of its fields and eats it.
- A swarm flies at 0.4 of a step (256 to a tile) a millisecond, about 1.6 tiles a second (`SIMSPR.DLL` 0x10065c68).
- **Estimates:** a swarm stays 4 ticks on a field while it eats; with its fields eaten it wanders up to 5 tiles each
  way (the game's wander, 0x10039ca1) for 40 ticks, then fades over 18 ticks (the game's fade, about 9 seconds).
- **How long (the video):** the code ends a plague at the latest 600 of its counts after it came, in a unit not
  settled. Longplay 3 holds the clock 140 seconds (part 8, 4:48 to 7:08) and 144 seconds (part 10, 2:14 to 4:38) for a
  plague, so here the swarms start to fade 262 ticks after they came and are gone 140 seconds after. Farmsville's
  three swarms eat about 50 of its 250 fields in that time.
- The tick is the fire's, half a second, as for the other disasters.

## The picture (the game's files)

- The swarm is `EffectSprites` 0x3fac0000 + zoom, a strip of six drawings, with its mask strip 5 further on (0x3fad
  and 0x3fae are two more swarm strips of the same size, not used here). At zoom 4 of 5 a drawing is 416 by 254
  pixels, about six tiles across.
- **Estimates:** the drawings change every tenth of a second, as a tornado's; a swarm flies 30 steps of land over the
  ground (the game keeps it 0x1e00 up, read as 30 as the helicopter's 0x1400 is read as 20); it is drawn over raised
  pieces as a craft in the air is.
- **Its shadow** (`SIMSPR.DLL` 0x1003a397 gives the swarm a second sprite): `EffectSprites` 0x3fcb0000 + zoom, a dark
  smudge on the ground under the swarm. Its values are the light left, in fifteenths, as the toxic cloud's shadow.
- **The single locusts** (`SIMSPR.DLL` 0x10039eed) are not round the swarm: as a plague comes a few locusts fly up
  across the whole screen in front of everything, with sound 254 once. The first is 0x3fb10000, each other one of
  0x3fb10001 to 4 at random (masks 5 further on); 3 of them at the game's zooms 1 to 3, 8 at zoom 4, 10 to 19 at zoom
  5. Each starts under the bottom edge at a place drawn at random and leaves by the top at 0.2 to 0.4 of a pixel a
  millisecond, leaning by its drawing's angle (30, 60, 20, -20, -60 degrees). Here `src/ui/flyby.js`.
- **The first swarm waits** (longplay 3, part 10): it hovers where it came in for about 5 seconds before it flies, so
  it can be seen. **Estimate:** 10 ticks.
- **The view:** the page goes to the first swarm as it comes (not to its field), lifted by half the swarm's height so
  the swarm and its shadow are both on the screen.
- **Not built (leads):** longplay 3 shows trees under a swarm turning white and the swarm swelling as it ends.

## Crop dusters (the game's code; speed and path from the video)

- **Plane Dispatch** in the game's emergency menu sends a crop duster while a plague is attacking; the game takes the
  order only then (message 0x45356db9) and plays one-shot 246. At most three are out; a fourth calls back the first
  (`SIMDSTR.DLL` 0x1000c5b0).
- The plane (`STRTSIM.DLL` 0x1000153c) comes in from the nearest map edge 10 steps over the ground, sprays five times
  2 tiles apart in a line on from the tile picked, then flies home the way it came. Each spray keeps swarms off
  the crop fields within 3 tiles each way (`SIMDSTR.DLL` 0x1000c72d): a swarm that reaches a sprayed field is sent away
  without eating, and the plague counts as saved, so the ticker ends with 0x81 to 0x83 ("crops saved").
- **The video** (longplay 3, part 10, 3:00 to 3:20): small red-winged planes about 3.7 tiles a second; the spray is
  `EffectSprites` 0x3fb90000 + zoom, ten drawings (mask 5 further on), an aqua puff that turns green and falls,
  gone in 1.5 to 2 seconds. **Estimates:** the plane drawn is the street sim's Prop Plane (occupant 11503), the game's
  own plane was not read; a spray drawing lasts 0.2 s; three planes in the video may be one order each.
- **The page:** the **Crop duster** tool next to Police unit. A click sends a plane to that tile; it says so when no
  plague is out or the tile is water. The tool goes back to Look when the plague ends. Dusters fly in the view at zoom
  3 of 5 and closer.
- **The port's own, beyond the game:**
  - A click on a swarm's picture sends the plane after that swarm: it follows the swarm on the way in and sprays where
    the swarm is, and water under the swarm does not refuse it. A click elsewhere sends it to that tile.
  - The plane flies in three times as fast as it flies on and home (estimate; the game's own crossing is the slow one).
  - The plane flies 36 steps up, above the swarm's 30, not the game's 10, so its spray falls on the swarm.
  - A swarm is checked against the sprays every tick, so one a spray falls on goes at once. The test is the game's
    (`SIMDSTR.DLL` 0x1000c78a): a box 3 tiles each way round the swarm against each spray's box of 3 tiles each way.
    The game makes that test where a swarm comes to a field (code); making it every tick is ours.
- **Drawing over water:** swarms, dusters, sprays and toxic clouds stand on the water's surface, not the river bed, and
  something up in the air is hidden only where a hill or a bank in front covers it, so a swarm over deep water or
  near a bank stays in sight.

## The sound (the game's files)

`AUDIO.INI [Disaster]` 233 "DisasterLocustSwarm" (loop 234, `LocustSw.WAV`) plays while swarms are out, and 235
"DisasterLocustsEat" (loop 236, `LocustEa.xa`) while a swarm eats a field; both heard 0, louder with one on the
screen, as the tornado's. The disaster layer's own section names no sound; the swarm names them. The plague counts as
a disaster under way for the music.

The swarm sound is quiet while the swarms are off the screen, by the game's rule (`GZSOUNDD.DLL`: 3/5 of the
ambience, 250 less off the screen, never under half). It is "on the screen" here when its drawing meets the view, as
the game's event 5 does, so with the view on a swarm it plays at the full on-screen level. `LocustSw.WAV` is as loud
as the other loops (-17.7 dBFS against the tornado's -15.8 and the riot's -16.9).

## The page

- **Plague of Locusts** in the **Start a disaster** menu. The red line reads "Locusts! N swarms over the city"; the view
  goes to the swarms as they come. The swarms fly with the clock stopped too.
- When the last swarm is gone the status line has the ticker's last word or, when there is none, how many crop
  fields have been eaten since the city was opened.

## Checks

- `node checks/checklocusts.mjs`: the settings; the crop fields; a plague from the menu in Farmsville (3 swarms,
  one edge, fields shared, clock held, fields eaten, its length and last word); a plague by itself (the months, the
  warnings, none with disasters off or without crops); a city with no crops; the drawings at every zoom and the fade;
  the sound numbers; the shadow, the single locusts, whether a swarm is in sight; crop dusters (none without a
  plague, five sprays 2 tiles apart, a swarm sent away from a sprayed field, the saved headline, a fourth plane).
- `node tests/storms.mjs`: a plague from the menu in Farmsville in the browser, paused, to its end: the view on
  the first swarm, the single locusts, a swarm eating, the Crop duster tool and its spray.

# Toxic clouds

A toxic cloud comes by itself, with disasters on, to a city whose air is foul enough, with three warnings in the news
first, or at once from **Toxic Cloud** in the page's **Start a disaster** menu, paused or not. It forms over industry,
drifts slowly, and rains: under its rain buildings are destroyed and homes, shops and works abandoned. The game holds
its clock while it is out.

The code is `src/disasters/toxic.js`, the clouds drawn in `src/motion/paint.js`, the page's words in
`src/ui/disasters.js`, and the sound in `src/sound/engine.js` and `ambience.js`. `checks/checktoxic.mjs`
and the toxic part of `tests/storms.mjs` check it.

## The settings (the game's files)

`SC3DisasterLayer.ini [ToxicCloudDisasterTunables]`:

| Key | Shipped | Use |
| --- | --- | --- |
| Min/MaxCloudsPerInstance | 1, 4 | clouds, more the higher the level |
| Min/MaxToxicCloudSpeed | 1, 3 | tiles a minute (the code: value x 256 / 60,000 steps a millisecond) |
| TimeBeforeFirst/Second/ThirdPremonition | 0, 20, 40 | ticks to each warning, each counted from the one before |
| TimeBeforeToxicCloudVisible | 60 | ticks from the third warning to the cloud |
| Min/MaxHeightAboveTerrain | 1, 7 | steps of land over the ground (the code shifts them by 8) |
| Min/MaxCloudDuration | 75, 150 | ticks it is out |
| AverageDurationBetweenOccurrences | 48 | months between clouds (**estimate** of its use) |
| WeightForPollution | 675 | the score's air weight |
| WeightFor...Ordinance (three) | 30 each | taken off the score for each in force |
| WeightForEachToxicWastePlant | 60 | added for each |
| ThresholdScoreForToxicCloud, ScorePerLevelIncrement | 120, 20 | a cloud over 120; a level for each 20 over |
| Min/MaxTimeForRainStart | 5, 10 | ticks to the first rain |
| Min/MaxRainDuration, MinGapBetweenRains | 75, 175; 125 | how long it rains, and the dry spell after |
| Abandon/DestructionRadiusIncrementPerLevel | 3, 2 | the reach of the rain, a level at a time |
| Destruction/AbandonLikelihood | 1000, 1000 | in 1,000, each rain tick |

## When one comes (the game's code)

- Once a month (`SIMDSTR.DLL` 0x100168bb), with disasters on and no cloud out, the months are counted. From 48 on the
  city's **score** is taken (0x10014c98): 675 times the average of the air pollution layer over the most the game
  expects (`MaxAirPolluteForUI`), less 30 for each of Clean Industry (0xe2f6e7ea), Industrial Pollutant Fee
  (0x02f6e7e2) and Toxic Waste Disposal (0xa2f917cf) in force, plus 60 for each toxic waste plant (family 0x4a39).
  Over 120, a cloud comes at level (score - 120) / 20, at most 4. From the menu the level is drawn at random, 0 to 4
  (0x100149ee). Of the saved cities, Berlin, Liverpool, Madrid and Moscow score over 120.
- **Its site** (0x10014ac1) goes by tile weights (0x1001534d): light, medium and dense industrial zones 2, 3 and 4, and
  4 more where a building stands; the game grows a site out in four directions until the weights pass 79, else takes
  the best. Farms stand on light industrial zones, so in a farm town such as Farmsville the cloud comes over the
  fields, which look like open land; the extra clouds may sit up to 6 tiles from the site. **Estimate:** here a
  square grows out from up to 64 industrial tiles drawn at random, to 5 tiles each way.
- **The ticker** (`SC3MBEStringsNewstickerTriggered.IXF`, 0x1001721b): the warnings 0x64 to 0x66 ("Sims Question
  Unusual Smells ..."), 0x6a to 0x6c ("Local Industry Baron Asks Sims To Store Unknown Chemicals For Cash") and 0x6d to
  0x6f, and as it goes 0xc8 or 0xc9 ("Toxic Cloud Leaves. Canaries Breathe Sigh Of Relief"). The red "TOXIC CLOUD!!!"
  headlines as it comes (0x67 to 0x69) are the advisers', up while it is out (`docs/ui/EMERGENCY-NOTES.md`, "The red
  headlines").

## The cloud (the game's code)

- The clouds (0x10016a9e): 1 + 3 x (level + 1) / 5 of them, each within 6 tiles of the site and no nearer the map's
  edge, each 1 to 7 steps over the ground. They drift together at 1 to 3 tiles a minute in a direction drawn at random;
  **estimate:** they turn back at 6 tiles from the edge.
- It rains 5 to 10 ticks after it comes, for 75 to 175 ticks, then stays dry for 130 to 135 (0x10017400). It lasts 75
  to 150 ticks, so it mostly rains once. **Estimate:** it thins away over 10 ticks when it goes.
- **Every tick of rain** (0x1001690c), with 1000 in 1,000: a building on a tile drawn at random in the box the clouds
  cover, grown by 2 x (level + 1) tiles, is destroyed (the disaster layer's reason 0x10, here state 16, rubble); and a
  home, shop or works on a tile drawn in the box grown by 3 x (level + 1), not in zone 0x16, is abandoned. **Estimate:**
  each cloud covers 2 tiles each way of its middle.
- The tick is the fire's, half a second. Longplay 3 holds the clock 58 and 77 seconds for a cloud (part 4, 12:16;
  part 5, 0:28), within the 37 to 75 seconds of 75 to 150 ticks plus the warnings' wait; the works under it go to
  rubble and the block is left bare. A level 2 cloud destroys 13 to 62 buildings and empties 6 to 54 in the saved
  cities.

## The picture (the game's files)

`SIMSPR.DLL` builds the cloud at 0x1001f374 (class 0x92a34b4f):

- The cloud: `EffectSprites` 0xfffc1400 + zoom, five drawings, with its mask 0x100 further on (0x1001f725); a
  yellow-brown and olive cloud about five tiles across. Its shadow, 0xfffc1600 + zoom, lies on the ground under it.
- The rain: 0x48590005 + zoom (0x1002061b), yellow-green streaks, here stood on the ground under the cloud.
- The specks the rain leaves on the ground: three strips of four drawings, 0x48580000, 0x4858200a and 0x48584014 + zoom,
  with masks 0x48581005, 0x4858300f and 0x48585019 (the table at 0x10071820): coming, going on, going. Longplay 1 shows
  them as white specks on the grass under the cloud.
- The shadow's values are the light left, in fifteenths; it is drawn at that strength.
- **Estimates:** the drawings change every tenth of a second; the rain's two other pictures (0x4859000a and
  0x4859000f) are not drawn.
- **The pale green patch** longplay 1 shows where a cloud stood (part 4, 8:40) is the cloud itself in its last two or
  three seconds as it thins, framed by the buildings drawn in front of it; the game leaves nothing behind (no sprite
  or layer for it was found), so nothing more is built. **Not built (leads):** the cloud's fade-in of 3 to 6 seconds
  and its drift, slower in the video than the code's figure here.

## The sound (the game's files)

`AUDIO.INI [Disaster]` 175 "DisasterToxicCloud" (loop 176, `ToxCloud.wav`) while the cloud is out, and 231
"DisasterToxicRain" (loop 232, `ToxRain.xa`) while it rains (`SIMDSTR.DLL` 0x10016ebd), louder with a cloud on the
screen.

## The page

- **Toxic Cloud** in the **Start a disaster** menu, between Riot and Whirlpool as in the game's menu. The view goes to
  the site. The red line reads "Toxic cloud! N clouds over the city", with ", raining poison" while it rains.
- When it goes the status line has the ticker's word.

## Checks

- `node checks/checktoxic.mjs`: the settings; the score in Madrid and Roadless Paradise, with the ordinances and a
  toxic waste plant; a level 4 cloud from the menu in Liverpool (over industry, 4 clouds, the clock held, rain,
  buildings destroyed and emptied, its length and last word); a cloud by itself in Madrid (month 48, the warnings at
  ticks 1, 21 and 61, the cloud at 121); the pictures at every zoom, the clouds and their rain in the view; the sound
  numbers.
- `node tests/storms.mjs`: a cloud from the menu in Farmsville in the browser, paused, to its end.
