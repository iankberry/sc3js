# Earthquakes

An earthquake comes by itself with disasters on, with warnings in the news first, or at once from **Earthquake** in
the page's **Start a disaster** menu, paused or not. The view goes to its epicentre and shakes; the game holds its
clock. When the shaking ends, the buildings along the fault are wrecked or set alight, and a moderate or large
earthquake buckles the ground along it.

The code is `src/disasters/earthquake.js` (on `wreck.js`, shared with the other disasters), the shaking and the
status line in `src/ui/disasters.js`, and the sound in `src/sound/engine.js` and `ambience.js`.
`checks/checkquake.mjs`, `tests/quake.mjs` and part 6 of `checks/checksound.mjs` check it.

Each section says where its facts come from: **the game's code** (with addresses; image base 0x10000000 for
`SIMDSTR.DLL`, `SIMDIRT.DLL` and `AUDIO.DLL`), **the game's settings files**, **the video**, or **an estimate**,
which is the port's own.

## The settings (the game's files)

`SimTune.INI [Tunables]`, read by `SIMDSTR.DLL` at 0x10001737. Damage figures go by the damage class, the shaking and
the ground by the size class (below).

| Key | Value | What it is |
| --- | --- | --- |
| 0xe423750f | 1 | Most at once |
| 0xe4237518 | 96 | Months (of 30 days) since the last before another can come |
| 0x0423752b, 0x64237533 | 25, 85 | Size, least and most, in tenths (2.5 to 8.5) |
| 0x6423753a | 40 | Chance in 10,000 each month (the code's fallback is 83) |
| 0x64237541, 0x44237548, 0x4423754e | 5000, 6000, 7000 | Chance in 10,000 that a building is wrecked, by damage class |
| 0x44237555, 0x6423755e, 0xa4237564 | 3000 each | Chance in 10,000 that one not wrecked catches fire |
| 0x2423756a, 0x24237579, 0x6423757f | 2, 4, 6 | Tiles each way the band of damage reaches |
| 0xa423758d, 0x24237593, 0x442375aa | 1000, 3000, 5000 | The shaking, milliseconds, by size class |
| 0x442375af, 0x842375be, 0xc42375c5 | 1, 2, 4 | How hard it shakes |
| 0xe42375ca, 0x442375d3, 0xc42375d9 | 100, 500, 1000 | The foreshock, milliseconds |
| 0x842375e4, 0xe42375e9, 0x842375ef | 0, 1, 1 | How hard the foreshock shakes |
| 0x442375f6, 0x842375fb, 0xc4237602, 0x04237608 | 0, 60, 120, 180 | Ticks from the start to each warning and to the shaking |
| 0xc4237621, 0x64237626, 0x6423762b | 1, 1, 2 | How far the ground is raised, by size class (fallbacks 1, 2, 4) |
| 0x24295c2c, 0x44237637, 0x4423763d | 0, 0, 0 | How far it is lowered (fallbacks −2, −4, −6) |
| 0x44237523, 0x84237585, 0x2423760e and three more | | Read and not followed |

`SIMDIRT.DLL`: the ground runs from 0 to 255 (slots 46 and 47, 0x10006ea0 and 0x10006e90) and its most step from one
corner to the next is 4 (slot 48, 0x10006eb0).

## The rule (the game's code)

- **Monthly** (0x10001fb2, layer vtable 0x100321c4 slot 11): with fewer under way than the most, more than 96 × 30
  days since the last, and rand(10,000) < 40. About one in 29 years.
- **Start** (0x100014ec, by the menu through 0x1001bf75): the size is ((85 − 25) f + 25) / 10, f drawn from 0 to 1.
  The Earthquake Preparedness and Retrofit ordinance (0xc2bf1dd1) is asked for at the start and kept.
- **Classes** (0x10002846): a size up to 4 is class 1, up to 6 class 2, else 3. The class is kept twice, once for the
  size (+0x3c: the shaking and the ground) and once for the damage (+0x3d). With the ordinance the damage's class is
  one less (0x1000fe9a), so a small earthquake does no damage at all.
- **The fault** (0x1000203e), in the game's own way round (its x runs the other way to this map's): from x = 0 at a z
  drawn on the map, to the far side at a z drawn within three quarters of the map of the first, drawn again until the
  two are 4 tiles apart. An end beyond the map is cut back to the edge along the line. The epicentre is a point on
  the line between the two z. "Across": the line runs more along x than along z (0x100024db).
- **The path** (0x10003776): the line in tiles from end to end (0x100266e0: steps of one along the longer way and the
  slope along the other, at most 1,281 points). Each point is moved along x by a walk that adds −1, 0 or 1 a point,
  kept on the map. For a damage class of 2 or 3 each point gets 1 or 2 more on each side, along z where the fault
  runs across and along x otherwise.
- **Ticks** (0x100029fe): at tick 0 a warning (headline 0x23f + 0..3), at 60 a second (0x243 + 0..3) with a small
  foreshock, at 120 a third (0x247 + 0..3), at 180 the shaking: the emergency is registered (which holds the clock
  and starts the earthquake's sound, 61) and the shaking sprite runs for its time. From the menu the warnings take no
  time. When the shaking ends: the ground, the damage, the zones, the end.
- **The ground** (0x10002ee6), only for a size class of 2 or 3 and a fault that runs across: at each point of the
  path before widening (and one after the last), the four corners from one before the point to two after, along z,
  are raised by R, changed by L, changed by L and one more, and raised by R. Every 3 to 6 points (rand(3, 7)) one
  point is raised by 1 and lowered by half the most step, and the next raised by 0 and lowered by a quarter; L is 0
  in the shipped file, so those two only lower where L is not. A large earthquake first clears the tiles round those
  corners (0x10003dc9, everything taken off, reason 0); a moderate one leaves a point alone where anything stands
  round its corners, and takes the zones off their tiles (0x10003cf0). Each corner is changed only where nothing
  stands round it (0x10003bb7). Where the ground is lowered from above the sea to within 10 of it, the water under
  the corners about it is put 10 under the ground (slot 34, SetWaterTable).
- **The damage** (0x10003aa8): for each point of the widened path, every tile from z − band to z + band. A draw out
  of 10,000 under the wreck chance is a strong shock; else a second draw under the fire chance a weak one. Either
  acts only on a building whose own first tile is that tile (0x1000414f, vtable 0xbc). A strong shock destroys it,
  "Destroyed" (0x10003e56, reason 8), with the network pieces on the tile; 1 time in 50 with an explosion or smoke. A
  weak one sets it alight (0x10005e59, the fire's own catching rule).
- **The zones** (0x10002217): over the whole map, every zoned tile with nothing on it whose four corners are not
  level loses its zone.
- **The end** (0x100015ec): a record of the damage (buildings and cost, +0x289c and +0x28a0) for the advisors.

## The sound (the game's files and code)

`AUDIO.INI [Disaster]`: `61="DisasterEarthquake"`, heard the second way (2: as loud as the ambience, in every view),
holding `[Fading] 97` (`Sfx\Disasters\earthqke.WAV`; `EarthQke.WAV` on disk). `SIMDSTR.DLL` starts it with the
emergency and ends it at the end. At the end the engine plays a car alarm by zoom (`AUDIO.DLL` 0x1001405a): 147, 148
or 149 at zoom 3/5, 4/5 or 5/5, when its figure at +0x9d8 is over 10.

### The omens

With each of its first three warnings the earthquake sends the sound engine event 218, `kDisasterPremonition`
(`AUDIO.INI [Events] 80` to `82`: "Earthquake Premonition 1" to "3"), with its sound 61 and the omen's number
(`SIMDSTR.DLL` 0x100029fe, at the turns from state 1 to 2, 2 to 3 and 3 to 4: ticks 1, 60 and 120 in the port).
`AUDIO.DLL` takes the event at 0x1000a8f4:

- **The first** does something only for the tornado's sound (60), which no disaster sends: it stops the music.
- **The second**, only at zoom 3/5 or nearer (the engine's zoom, +0x9bc): the song stops as the music options' Stop
  does (0x100106c0, as event 1014 `kOptionsSongStopAudition`; the next comes after the usual quiet), and an animal is
  heard by the land of the ambience mix's last count (its fifteen kinds at +0x9e8): `[1ShotSfx] 59`
  "DisasterPremonitionResidential" (a dog, `PDog.xa`) where the kind is homes (2), 64 "DisasterPremonitionCommercial"
  (a cat, `PCat.xa`) where it is shops or industry (3, 4), else 58 "DisasterPremonitionNature" (a creaking statue,
  `PStatue.xa`). The kind is the first whose part of the tiles counted (+0x1c, count x 100 / total) is above the best
  so far, where the best kept is that kind's share of the mix (+0x20): the game compares the one with the other, and
  so does the page. With nothing counted (under the ground) the first kind wins, and the statue is heard.
- **The third**, with the earthquake's sound: 57 "DisasterPremonitionTremor" (`Tremor2.WAV`).

A disaster's start (event 213 with its sound: the earthquake at 0x100014ec, a fire at 0x10005000, the tornado at
0x10012c14 and two more) plays the engine's slot 102, which `AUDIO.INI` leaves empty: nothing is heard. In the port:
`SoundEngine.premonition` and `omenAnimal` (`sound/engine.js`), `quakeTick`'s `omens`, sent by `app/disasters.js`;
checks `checkquake` (7) and `checksound` (5).

## The video

- Longplay 3 part 17 (5/3/2033): grey lights for 29 seconds; the view over the river, then a heap of rubble where a
  building stood, which the player clears. "EARTHQUAKE!!! Sims Dive Into Doorways …" in red, then "Fruit-Flavored
  Gelatin Won't Set …".
- Longplay 3 part 19 (4/30/2048): grey lights for 7 seconds; the view at the map's edge over the sea. The same two
  headlines.
- Longplay 3 part 13 and longplay 1 part 22: "Earthquake Registers 4.2 On Van-Wobbler Scale …", with no grey lights
  in that part (the ordinance is on in both cities).
- Longplay 1 part 3: "Psychics Predict Earthquake Will Happen Soon" (0x247) and the ordinance offered.

## What the port does

All of the above, with: a wrecked building is left "Destroyed", written into its record; a large earthquake's
clearing takes buildings off the map with the pieces under them, at no cost; the view goes to the epicentre and the
picture shakes; the red line says "Earthquake! 5.8 on the Van-Wobbler scale"; the advisers' red headline is up while
it shakes and down as it ends (`docs/ui/EMERGENCY-NOTES.md`, "The red headlines"); after it, the status line has the
advisors' headline and says what it did. The Public Safety adviser files a report on it by its class and the
ordinance (`disasters/reports.js`), and the city's relief for what disasters destroyed is paid once the last is over
(`reliefCheck`, `sim/city-hall/year-end.js`). The menu is in the game's order: Fire, Tornado, Earthquake, Riot,
Whirlpool.

## Estimates

- **The tick**: the fires' half second (the shaking: 2, 6 or 10 ticks).
- **The advisors' headline** (`Sc3StringsAdvisorTicker.IXF`): small 0x8c, or 0x8d with the ordinance; moderate 0xc0
  or 0xc1; large 0xbe or 0xc3, by the texts. The advisors' code was not read.
- **A building's first tile**: the corner of least x in the game's own way round, this map's x + w − 1 and its y.
- **What stands round a corner**: buildings and network pieces (the game asks three occupant layers; trees are not
  counted by the port).
- **Lowered dry ground** keeps its water as far under it as it was. With the shipped file nothing is lowered.
- **The shaking**: the picture moves by up to 2 CSS pixels for each step of strength, at random each frame.
- **The car alarms**: the engine's figure at +0x9d8 is taken to be how built-up the view is.
- **From the menu while paused**: it runs, as the storms do (their sprites move in real time).

## Not built

- The track sprite (0x22a34686) and the explosion and smoke pictures: not found among the pictures.
