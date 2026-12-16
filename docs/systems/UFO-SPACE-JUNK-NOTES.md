# UFOs and space junk

The UFO, then space junk (below, from "Space junk").

A UFO comes by itself with disasters on, with three warnings in the news first, or at once from **UFO** in the page's
**Start a disaster** menu, paused or not. What it does depends on the year: a visit, an abduction, crop circles in the
farms' fields, or an attack that bombs buildings and sets them alight. The game holds its clock while it is out.

The code is `src/disasters/ufo.js` (on `wreck.js` and `fire.js`), the saucer drawn in `src/motion/paint.js`
with its pictures in `pictures.js` and `rules.js`, the page's words in `src/ui/disasters.js`, and the loop in
`src/sound/engine.js` and `ambience.js`. `checks/checkufo.mjs` and the UFO part of `tests/storms.mjs`
check it.

Each fact says where it comes from: **code** (the game's, with addresses; image base 0x10000000 for `SIMDSTR.DLL`
and `SIMSPR.DLL`), **files** (the game's settings), **video** (the longplays), or **estimate** (the port's own).

## The settings (files)

`SC3DisasterLayer.ini [UFODisasterTunables]`, read by `SIMDSTR.DLL` at 0x10018316, each with the value the code falls
back on:

| Key | Shipped | Use |
| --- | --- | --- |
| MaxUFOInstances | 1 | UFOs at a time |
| MinMonthsBetweenUFOAttacks | 300 | months with none before one may come |
| PercentageChanceOfUFOAttackEachMonthTimes100 | 33 | chance a month, in 10,000 |
| TimeBeforeFirst/Second/ThirdPremonitionMessage | 0, 60, 120 | ticks to the three warnings |
| TimeBeforeUFOAttack | 180 | ticks to the saucers |
| PercentageChanceOfUFOExplosionOnExitTimes100 | 1000 | one in ten blows up as it leaves |
| MaxAbductionsMadePerAttack, MaxCropCirclesMadePerAttack | 3, 3 | |
| MaxLowTech/HighTech/Power/Spaceport/LandmarkBuildingsDestroyedPerAttack | 6, 3, 2, 3, 3 | caps by class |
| MaxTotalBuildingsToDestroy | 12 | |
| YearOfFirstPossibleVisitation/Abduction/CropCircle/AttackAppearance | 1900, 1950, 1975, 2000 | |
| PercentageOfBuildingsCatchFireByUFOBombs | 100 | every bomb sets a fire |

## When it comes and what it is (code)

- Once a month with disasters on: more than 300 months since the last, then 33 in 10,000 (`SIMDSTR.DLL` 0x1001959c).
  None before 1900.
- The kind by the year (0x100180ca): from 2000 an attack unless 10 in 100; from 1975 crop circles unless 30 in 100;
  from 1950 an abduction unless 5 in 100; else a visit.
- The tick (0x10019aed): the three warnings at ticks 0, 60 and 120 (ticker 0x225, 0x229, 0x22d, each one of four), the
  saucers at 180, the last word as it goes (0x237, one of three). The game gives up on the saucers 600 ticks after
  they came. From the menu the timers are set to 0, so the saucers come at the next tick (0x100196d1).
- An attack (0x10019cf6, 0x10019c66) walks the buildings and counts each in a class by its family, up the family tree:
  power (12101), high tech (13870, 1001, 9100, 12310 airport, 12330 seaport, 19001 toxic waste plant), spaceport
  (12350), landmark (14160, 18000), else low tech. Each class is kept to its cap, all of them to 12. **Estimate:** the
  order the buildings are looked at is drawn at random here.
- A bomb (0x1001b3a9): with the shipped 100, every bomb sets its building alight.
- Crop circles (0x1001a52c, 0x1001a560, 0x1001b099): a 4 by 4 block of the farms' fields (family 9300) becomes
  building 0x13ce, "Crop Circle", up to three.
- How many saucers (0x1001abdf, 0x1001ac07): an attack 3 x (2 + level), crop circles 5 + 3 x level, a visit or an
  abduction one; never more than one for every 16 tiles across the map and one more (0x1001abf3: 13 on a map 192
  across), nor MaxUFOsPerInstance (20). The level is 0 but for a cheat (0x100181cb), so an attack has six and crop
  circles five on any map 80 or more across.
- What the saucers are given (0x1001aca1 to 0x1001ad8e), each to the saucer with the fewest things to do
  (`SIMSPR.DLL` 0x10035389): five abductions unless it is a visit, then an attack's buildings, then the blocks of fields
  (an attack looks for crop circles too); when it is a visit, or there are two buildings or two blocks or fewer, two
  flights to places drawn anywhere on the map for each saucer.
- An abduction takes someone within 0x200 steps (two tiles) of where the saucer is (`SIMSPR.DLL` 0x10033473), one a
  tick, up to three for the visit (0x1001b1c2). **Estimate:** the game takes a person or a car from the streets, which
  the city here does not keep: here someone is taken when a building stands within two tiles.

## The saucer (code, video, estimates)

- `SIMSPR.DLL` 0x1003161a: each saucer comes in at a place drawn on the map and flies 20 to 100 steps over the ground
  (0x1400 to 0x6400, read as the swarm's 0x1e00 is 30), or 20 to 40 when it is given places to go.
- It flies at 2.6 steps a millisecond (0x100313f6: 0.6 + 2; the tick's time is in microseconds, scaled by 0.001 at
  0x10031c97), about ten tiles a second, straight to each thing it was given in turn (the jobs at 0x10032305). At a
  building it plays 77 "UfoVaporizeBuilding" (0x100329f3) and lasers it for 5000 ms (0x10032be2), the laser's five
  drawings 300 ms apart, then the disaster hits the building; at a block of fields it plays 78 "UfoMakeCropCircle"
  (0x1003267f), lasers it for 5000 ms (0x10032860), and the circle is pressed. With nothing left to do it wanders up
  to five tiles each way (0x10033b37) and leaves after its sixth place (0x10031dfc). The 10 to 20 seconds at
  0x100315ed are the time to its next idea of its own while it wanders, not a wait at a place (not built).
- **Estimates:** the crop circles' headline (0x231 to 0x233) as the first is pressed; the green beam shows while it
  lasers, and for 3 seconds when it takes someone up.
- Pictures (code: pushed at 0x1003429c to 0x10033811), all EffectSprites + zoom: the saucer 0xfffe1040, five drawings
  keyed on colour 0 (90 by 49 at zoom 3); its shadow 0xfffe1050 (light left in fifteenths); the beam 0xfffe1070, five
  drawings of only how solid each pixel is (75 by 128, hanging from the saucer); four smoke strips of sixteen at
  0xfffe1000, 1005, 100a and 100f with masks 0x20 on. **Video:** the beam is green. **Estimates:** the beam's green,
  the drawings at a tornado's pace, the smoke over 3 seconds.
- Sound (code): the tick sends sound 74 as the saucers come and says each tick whether one is on the screen (messages
  (1, 0x4a) and (5, 0x4a, on)). Here it is a disaster loop, louder with the saucer in sight (AUDIO.INI [Disaster] 74,
  its loop [Fading] 100, "DisasterFadingLoopUfo", `ufo.WAV`). The rest are the saucer sprite's (`SIMSPR.DLL`, not read
  further), all in AUDIO.INI (files): [Disaster] 75 "DisasterUfoSuckUpPeople" (`UfoSuck.xa`), [1ShotSfx] 77
  "UfoVaporizeBuilding", 78 "UfoMakeCropCircle", 79 "UfoExplodes", 80 "UfoFireLaserBomb", 95 "UfoLaserBombHit".
  77 and 78 as the laser starts (code, above). **Estimates:** the suck as it takes someone up, 80 and 95 as the
  laser ends on a building, 79 as it blows up.
- The loop is heard as the tornado's and the fire's are (AUDIO.INI [Disaster] 74 is heard 0, volume 1024): three fifths
  of the ambience volume, less with no saucer on the screen (`AUDIO.DLL` 0x10013f02).

## The page

- **UFO** in the **Start a disaster** menu, between Riot and Toxic Cloud. The red line counts the saucers ("UFO! 6
  saucers over the city"); the view goes to the saucer as it comes; the line under the map counts the buildings
  bombed, crop circles
  and abductions since the city was opened when it goes.

## Space junk

Space junk comes by itself with disasters on, after three warnings in the news, or at once from **Space Junk** in the
**Start a disaster** menu, paused or not. Pieces of a satellite fall all over the map, one every 3 seconds; each sets a
fire, wrecks a square of the city, digs a crater and leaves a scorch mark, flashes and does nothing, or splashes into
the water. The game holds its clock while they fall.

The code is `src/disasters/junk.js` (on `wreck.js` and `fire.js`), drawn in `src/motion/paint.js` with its
pictures in `pictures.js` and `rules.js`. `checks/checkjunk.mjs` and the space junk part of `tests/storms.mjs`
check it.

### The settings (files)

`SimTune.INI [Tunables]`, read by `SIMDSTR.DLL` at 0x10010d2f, each with the value the code falls back on
(`[SpaceDebrisDisaster]` in `SC3DisasterLayer.ini` is empty):

| Key | Shipped | Fallback | Use |
| --- | --- | --- | --- |
| 0x44860901 | 1 | 1 | junk at a time |
| 0x44860902 | 120 | 16 | months with none before more may come |
| 0x44860904, 0x44860905 | 1, 99 | 1, 99 | how bad it can be |
| 0x44860906 | 20 | 83 | chance a month, in 10,000 |
| 0x4486090e to 0x44860910 | 0, 60, 120 | | ticks to the three warnings |
| 0x44860911 | 180 | | ticks to the first piece |
| 0x44860912 | 300 | 750 | tick of the last piece |
| 0x44860913 | 3,000,000 | 750,000 | microseconds, given to the pieces' sprite: taken as the time between two pieces |
| 0x44860914, 0x44860915 | 30, 50 | 30, 80 | the marks of the draw for a fire and a big hit |
| 0x44860916 | 300,000 | | the scorch mark's time (units not read; not used) |
| 0x44860917 | 10 | 10 | how far apart a dug square's opposite corners may stand for the scorch mark |
| 0x44860918 | 1960 | | none before this year |

### When it comes and what it does (code)

- Once a month with disasters on (0x10011320): from 1960, more than 120 months since the last, then 20 in 10,000. The
  game counts days, 30 to a month; here months.
- How bad (0x10010aef, 0x10010b23): s drawn between 0.1 and 0.9, then ((99 - 1) s + 1) / 10, kept as a figure from 10
  to 89.
- The tick (0x10011847): the warnings at ticks 0, 60 and 120 (the MBE ticker 0x89 or 0x8a, 0x8b or 0x8c, 0x89 to
  0x8c), the pieces from 180 to 300, then up to 250 ticks for the last pieces to land, then the last word (0x8f or
  0x90). From the menu (0x1001146a) the warning timers are set to 0 but the end is not, so the pieces fall from the
  next tick to 300. **Video:** longplay 1 part 26, "Galactic Hail" from the menu for 155 seconds; part 8, 70 seconds
  held by itself; both fit a tick of half a second (`FIRE_TICK`).
- Where a piece lands (0x10011e52): in the water a splash and sound 250, nothing else. On land a draw of 100 against
  the two marks, both 20 lower from a figure of 80, 10 lower from 60, 10 higher under 40 and 20 higher under 20:
  - at or over the big mark, a big hit of strength f = 10 (r - big) / (100 - big): it wrecks a square (0x10012330,
    in the game's own x and z: over 6.7, from 2 tiles before to 3 after; over 3.3, 2 each way; else from 1 before
    to 2 after, so 6, 5 or 4 tiles a side; the game's x runs the other way to the page's), digs a crater and leaves
    a scorch mark, one of four sizes by f (0x10038197) (both below); from 9 the screen shakes for 1000 ms with
    sound 244 (0x10011f7a);
  - over the fire mark, a fire on the tile;
  - else only the flash.
  Every hit on land plays sound 243 and sends event 200 for the tile, as a blast does.
- **The crater.** After the square is wrecked (0x100122b5, every tile through 0x10011ba1, which
  says whether each wreck went through), and only when all of it went and no tile of the square is water
  (`IsWater`, DirtBag slot +0x54, 0x1001063f), the game digs (0x100123ff):
  - By the size of the square, the corners of its ground (as x, z from its least corner) move by a draw each
    (0x10022c1c: from the first figure up to but not including the second): a large square raises the twelve
    corners round (2, 1) to (4, 5) by 2 or 3 and lowers the middle corner (3, 3) by 1 or 2; a medium one raises
    eight round (1..4, 1..4) by 1 or 2 and lowers the four middle ones (2..3, 2..3) by 1 or 2 each; a small one
    raises (2, 1), (1, 2), (3, 2), (2, 3) by 1 or 2 and lowers (2, 2). The middle is the far corner of the tile hit.
  - A square that reaches past the map's edge is dug a size smaller: a large one as a small one (the game sets f to
    4, finds that square past the edge too, and falls to the small one), a medium one as a small one; a small one
    at the edge is not dug. The edge test holds the square's far side in z against the map's x size only, so a
    square past the far side in z counts as inside.
  - Each corner (0x10012760) is the ground's own height (`GetVertexAltitudeDirt`, +0x4c) plus its draw, kept within
    the least and greatest heights allowed (`MinAltitudeAllowed`/`MaxAltitudeAllowed`, here 0 and 255), and set
    (`SetVertexAltitude`, +0x84) only where it ends above the sea (`GetGlobalSeaLevel`).
  - The scorch mark (class 0xc504a44f in `SIMSPR.DLL`, 0x1001224a) is left only after a dig, and only where the
    square's opposite corners (its least and greatest tiles taken as corners) stand within SimTune.INI's 0x44860917
    (10) of each other, by `GetVertexAltitude` (+0x48; here the ground or the water over it), both pairs
    (0x10010674).
  - Here: `junkSquare`, `junkDig`, `junkCorner` and `junkLevel` in `junk.js`. A tile counts as not gone when a
    network piece is still on it after the wreck (the port's wreck takes a building whatever its state). Lowered dry
    ground keeps its water as far under it as before, as the earthquake's does. `checkjunk` part 4b.

### The pieces (code, video, estimates)

- Pictures (code: `SIMSPR.DLL`, all EffectSprites + zoom): a falling piece 0xfffd0080, eight drawings keyed on colour
  0, a bigger one 0xfffd0085, each with its shadow 0x100 further on (0x10025b37); the flash, the game's explosion of
  kind 8, 0x3fb70000 with masks 0x14 on, thirteen drawings (0x10026567); the splash 0xfffe0000 with masks 0x100 on,
  eight drawings (0x10024f21); the scorch marks 0x3fc80000, 0x3fc90000, 0x3fca0000 and 0x3fc50000 (0x10038197).
- **Video:** longplay 1 parts 8, 23 and 25: the pieces land anywhere on the map, and the view goes from crater to
  crater, a splash in the bay among them; part 25 shows a burning piece coming down with its shadow; the headline
  as they start is "GALACTIC HAIL!" from the menu, "Do Not Look Directly Into Falling Debris!" by itself.
- **Estimates:** where a piece lands, anywhere on the map at random; a piece falls for 2 seconds from 60 steps up,
  slanting in from the north-west over three tiles; the bigger piece when the junk's figure is 50 or more; the view
  goes to where each piece will land as it starts to fall; the flash and the splash last 3 seconds, a scorch mark
  fades over 4 seconds; the drawings at a tornado's pace.
- The red headlines of both are the advisers' (`docs/ui/EMERGENCY-NOTES.md`, "The red headlines"): "ALIENS!!" 0x234
  to 0x236 at random whatever the visit, space junk's 0x8d or 0x8e at random (under the whirlpool's key, so the two
  share one).
- Sound (files): the loop AUDIO.INI [Disaster] 237 "DisasterSpaceJunk" (loop [Fading] 238 `SpJunk.WAV`), heard in the
  surface view only; one-shots [1ShotSfx] 243 "SpaceJunkHits", 244 "SpaceJunkShakesScreen", 250 "SpaceJunkHitsWater".
  **Estimate:** the loop plays from the first piece to the last word.

### The page

- **Space Junk** in the **Start a disaster** menu, after Plague of Locusts. The red line says "Space junk! Pieces of a
  satellite falling on the city"; the line under the map counts the buildings wrecked and the fires since the city was
  opened when it is down.
