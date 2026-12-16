# Tornadoes and whirlpools

Tornadoes and whirlpools come by themselves with disasters on, with warnings in the news first, or at once from
**Tornado** and **Whirlpool** in the viewer's **Start a disaster** menu (which holds every disaster), as the game's
Disasters menu does. While one is in sight the game holds its clock. A tornado wrecks what it crosses; a whirlpool
swallows the marinas and seaport buildings near it, wrecks bridges and sucks ships and boats under.

The code is `src/disasters/tornado.js`, `src/disasters/whirlpool.js` and `src/disasters/wreck.js` (what
disasters leave, shared with fire and riots), the pictures in `src/motion/paint.js` (`placeStorms`) and
`pictures.js`, the caught ships and boats in `src/motion/whirled.js`, and the page in `src/ui/disasters.js`.
`checks/checkstorms.mjs` and `tests/storms.mjs` check them.

Each section says where its facts come from: **the game's code** (with addresses; image base 0x10000000 for both
`SIMDSTR.DLL` and `SIMSPR.DLL`), **the game's settings files**, **the video**, or **an estimate**, which is the
port's own.

## Which disaster is which (the game's code and files)

`SIMDSTR.DLL` holds twelve disaster classes. `SC3DisasterLayer.ini [DisasterDescriptions]` names nine of them, which
with the constructors gives:

| Disaster | Id | Constructor |
| --- | --- | --- |
| Fire | 0x621cda33 | 0x100051e2 |
| Tornado | 0x02963821 | 0x10012de1 |
| Earthquake | 0x42963812 | 0x1000121c |
| Riot | 0x4296380e | |
| UFO | 0xe2963828 | 0x10017c9a |
| Toxic cloud | 0x22963800 | 0x10014d61 |
| Whirlpool | 0x13873254 | 0x1001bd9d |
| Plague of locusts | 0x13873255 | 0x1000a325 |
| Space junk | 0x13873256 | 0x100106fe |
| Parade | 0xc4c90997 | |

The earthquake's id is inferred (it is the one left with a class of its own). The in-game Disasters menu (longplay 1,
part 26) lists fire, tornado, earthquake, riot, UFO, toxic cloud, whirlpool, plague of locusts and space junk.

## Tornado

### The settings (the game's files)

`SimTune.INI [Tunables]`, read by `SIMDSTR.DLL` at 0x1001367e. The code's own fallbacks are the same.

| Key | Value | What it is |
| --- | --- | --- |
| 0xe48381bc, 0x048381c8 | 48, 360 | Months between two tornadoes that come by themselves, least and most |
| 0xa48381d2, 0x84838207 | 60, 120 | Speed, least and most, in tiles a minute: the code takes it × 256 / 60,000 for steps (1/256 tile) a millisecond (0x100139c2). 1 to 2 tiles a second |
| 0x4483820f, 0x84838216, 0x8483821d | 50, 70, 95 | Chance in 100 that a tile it enters is wrecked, for strength 0, 1, 2 |
| 0x24838224, 0x0483822a | 30, 60 | Tiles it enters before it ends, least and most (least at least 1, most above least) |
| 0x44838230, 0xc4838239, 0x0483823f, 0x6483824b, 0xe4838253 | 0, 60, 60, 60, 60 | Ticks before each of four warnings and before it touches down |

`SC3DisasterLayer.ini [TornadoDisaster] 0x02963821=5,60`: at most 5 out at once (a new one is refused while more than 5
are), and a headline number.

### The rule (the game's code)

- **Monthly** (layer vtable 0x100330a0 slot 11, 0x10013a45): a counter goes up by one; when it reaches the wait it goes
  back to 0, a new wait is drawn (48 to 360) and a tornado is started (0x10012c47, self = 1). The Disasters menu
  (slot 10, 0x10012c14) starts one with self = 0.
- **Start** (0x10012c47): a tile drawn at random (x < width − 1, z < height − 1); a heading (a, 0, √(1 − a²)) with a
  drawn from −1 to 1, so it always heads into the half of larger z (larger y on the port's map, whose x runs the
  other way to the game's); a speed drawn between the two; a strength drawn from 0 to 2; a number of tiles drawn
  between the two.
- **Ticks** (0x100142ec, instance vtable 0x1003314c slot 7): one by itself waits 0 ticks and shows warning group 1
  (headline 0x24e + 0..3), 60 more and group 2 (0x252 + 0..3), 60 more and group 3 (0x256 + 0..3), 60 more and group
  4 (0x25a + 0..2), 60 more and it touches down: the funnel (SIMSPR sprite 0x5223be6c) is made and the emergency
  registered, which holds the clock. One from the menu starts at the last stage and touches down at the next tick.
- **Moving** (SIMSPR.DLL 0x1002fe84): a straight line at its speed; its height eases toward the ground by an eighth a
  step. Its spray depends on what is under it: water, a building or dirt.
- **Each tile it enters** (message 0x62a343a0, 0x10013ca8): counted; then (0x10013b70) if rand(100) ≤ the chance of its
  strength, the occupant on the tile is destroyed with reason 8, "Destroyed", with debris and an explosion. Over land,
  separately, a puff of debris by chance 40, 70 or 100 (0x10013a8c).
- **The end**: when it has entered its tiles, or the funnel leaves the map (message 0x42a343a0). The headline is
  0x260 + 0..2.
- **The funnel's drawings** (SIMSPR.DLL 0x10030970): EffectSprites.dat 0xfffe5000 (touching down; backwards, rising),
  0xfffe5200 and 0xfffe5400 (two funnels), each with its mask strip 0x100 further on, 8 drawings at five zooms (the
  number + zoom); dirt spray 0xfffe5600 and water spray 0xfffe5800, 11 drawings. At the end of each round of drawings
  the next is from the second funnel when rand(10) > 6 (0x10030119). The funnel's clock waits 100,000 microseconds a
  drawing (0x1003140e).

### What is built

All of the above, with: a building on a wrecked tile is left "Destroyed" (state 8), written into its record so the
city saves as the game's would; a network piece on a wrecked tile is taken up at no cost (`wreck.js`). The headlines
show in the line under the map ("In the news: ..."), from `SC3StringsNewstickerTriggered.IXF`, loaded with the
game's files.

### The video

Longplay 1 part 11 (7/7/1983): a grey funnel with debris crosses a district, leaving brown wrecked lots, under grey
lights for 48 s. Part 14 (5/30/2008): it tears down a power line's pylons and leaves the incinerators beside them.
Part 7: over the sea, with white spray at its foot. Longplay 3 part 27: "Gale-Force Winds In Area Alarm..." and
"Almanac Warns This May Be Hailed As 'Year Of The Tornado'" in the months before the tornado of 2/27/2106, which
fits warnings 60 ticks apart in the player's own time.

### Estimates

- **The tick**: the fires' half second (`FIRE_TICK`). It also fits the warnings above: about half a minute apart.
- The red headline as it touches down is the advisers', up while the tornado is in sight and down as it goes
  (`docs/ui/EMERGENCY-NOTES.md`, "The red headlines"); not an estimate.
- **A network piece**: the game destroys "the occupant" on the tile; here a piece of road, rail, power line or pipe is
  taken up as the bulldozer would, with the whole of a bridge, tunnel or highway it belongs to. Trees are left.
- **Debris**: the game's debris and explosion are effects (0x92b5a0da, 0xf2a34505) not found among the pictures; none is
  drawn. The spray at the foot is.
- **The tiles it enters** are looked at every quarter tile of its way; the game looks at every frame.
- **Rising**: its touching-down drawings backwards, two ticks.
- **In front of what it hits**: the buildings within a tile of its foot do not hide the
  funnel or its spray (`near` in `motion/paint.js`), so it is drawn over the block it is tearing into rather than
  cut off behind it. Buildings further in front still hide it. How the game orders its sprites against buildings
  was not read.
- **The blast**: each thing it wrecks makes the game's explosion sound (code; `docs/sound/SOUND-NOTES.md`, "Things
  blowing up").

## Whirlpool

### The settings (the game's files)

`SimTune.INI [Tunables]`, read by `SIMDSTR.DLL` at 0x1001c110.

| Key | Value | What it is |
| --- | --- | --- |
| 0x24860901 | 1 | Most at once |
| 0x24860902 | 24 | Months (of 30 days) since the last before another can come |
| 0x24860903 | 96 | Not used here (not followed) |
| 0x24860904, 0x24860905 | 25, 85 | Size, least and most, in tenths (2.5 to 8.5) |
| 0x24860906 | 83 | Chance in 10,000 each month |
| 0x24860907 | 7 | Tiles each way it reaches |
| 0x2486090E, 0x2486090F, 0x24860910, 0x24860911 | 0, 20, 40, 60 | Ticks from the start to each of three warnings and to its opening |
| 0x24860912 | 100 | How long it lasts, in ticks, times a share drawn from 0.8 to 1.25 |
| 0x24860914 | 120 | Speed, thousandths of a step a millisecond (the code's fallback is 60) |
| 0x24860913, 0x24860915 to 0x24860917 | 30000, 250000, 1000, 2400 | The splash's time and others not followed |

### The rule (the game's code)

- **Monthly** (0x1001c6fd, slot 11): with fewer out than the most, and more than 24 × 30 days since the last, a
  whirlpool comes when rand(10,000) < 83: about one in twelve years. Longplay 1 had about 20 in 190 years.
- **Start** (0x1001bf75, 0x1001bfa1): size = (85 − 25) × f + 25, over 10, f drawn from 0 to 1. A picture class by size
  (≤ 4, ≤ 6, more: 0x1001cf6f).
- **Site** (0x1001c924): it looks for stretches of open water at least 8 by 8 (0x1001e2ab), takes one holding a marina
  or a seaport building where it can (0x1001c789, 0x1001c7f0), and a point inside it shrunk by 5, at the water's level +
  6; up to 16 tries.
- **Ticks** (0x1001d156): warnings at ticks 0 (headline 0x70), 20 (0x71) and 40 (0x72) of
  `SC3MBEStringsNewstickerTriggered.IXF` (0x1001d38c); at 60 the swirl (SIMSPR sprite 0x9223be6c) appears and the
  emergency is registered. From the menu the warnings take no time. When it has lasted its ticks it fades; it is gone
  when the swirl is, with the headline 0x76 or 0x77.
- **Moving** (SIMSPR.DLL 0x100360e9, 0x10036496): first heading (0.5, 0.125) × its speed in the game's x and z; it
  moves only where the 9 by 9 tiles round it are water (0x100363e1), and otherwise tries 14 other headings
  (0x10036317). About a quarter of a tile a second.
- **Swallowing** (message 0x6491d943, posted by the swirl every fourth frame after its 15th and at its 128th;
  0x1001d589): every tile from 7 back to 6 on, each way, whose building is in the seaport (12330) or marina (14430)
  group has everything on it destroyed (0x1001dfed, reason 0), with debris (0x48640000, 0x2d490000) and a splash
  (0x44bec831). No chance is drawn.
- **Terrain**: no terrain edit within 5 tiles of it (callback 0x1001cec9).
- **Pictures**: `disaster_WHIRLPOOL.dat`, the swirl opening 0x48590000 (mask 0x48591005) and turning 0x4859200a (mask
  0x4859300f), 11 drawings at five zooms (the number + zoom); the splash 0x48640000 (mask 0x48640005), 10 drawings.

### The video

Longplay 1 shows about twenty: a white ring that opens, drifts while the game is paused, and shrinks away (parts 2, 4,
7, 11, 13, 14, 16, 18, 20); 27 to 41 s of grey lights. "WEATHER ALERT! Whirlpool Off The Coast Of JoJo City!", "Ships
Devoured By Whirlpool!", "Motion Sickness Pills...", "Sailor Sims Complain..." and "Whirlpool Wishy-Washy After All".
In part 20 (4/9/2054) a whirlpool turns about 14 tiles from a marina, which stands after; the frames do not show one
within 7 tiles. Longplay 3 part 27: "Sim Spectators Gather By The Waterfront To Watch Dolphins Swim Endlessly In
Circles" (0x70) before "WEATHER ALERT!!".

### Bridges, ships and boats

- **Bridges** (`SIMSPR.DLL` 0x10037b73; `SIMDSTR.DLL` 0x1001da8f, message 0x6491d944): the swirl looks over the tiles
  within 1200/256 tiles of its middle each way (400 x 3, set at 0x10035e14 into 0x10072a0c), column by column, for an
  occupant that is a network piece (slot 0x54 = 2) on a tile the DirtBag calls water (IsWater: the water at or above
  the land at a corner), and sends the message for the first only. The disaster layer finds the span (0x1001d7c8: the
  tiles of network over water along x, or along y), destroys the occupant at the tile as its disasters destroy
  (0x1001dfed, counted with its cost), plays 239 "WhirlpoolDestroysBridge" there, and puts splashes and debris along the
  span (at most 10). Message 0x6491d944 is this, not a ship wrecked. Here (`whirlBridge`):
  every tick, after the swallowing, the first such tile is wrecked by `wreckTile` (the bulldozer's rule takes the
  whole bridge), with splashes along the span and sound 239.
- **Ships and boats** (`SIMSPR.DLL` 0x1003702c, 0x10036f8c, 0x1003717a, 0x10037395, 0x100372bd): the swirl catches up to
  128 of the sprites in a square of its figure each way (SimTune.INI 0x24860917, 2400 in 256ths of a tile, about 9.4
  tiles; given to the sprite by `SIMDSTR.DLL` 0x1001d2e0) that stand on water and are ships or boats (flags 0x2001000 or
  0x4001000) or floating debris; it stops each and keeps it in a list. Each frame (0x10037395, in the game's
  microseconds): one 800 or more from the middle is drawn straight in at 0.12 a millisecond (0x10072a08); nearer, in at
  0.06 a millisecond, at least 2.5 a frame (0x10072a04, 0x10066a0c), and round at a pace between the swirl's own
  (SimTune.INI 0x24860916, 1000, times 1e-8 radians a microsecond, 0x10035f83) and 4e-7, by how near it is (1 at 80,
  falling to 0.05 at 800: 0x10072a10, 0x10072a14, 0x10066a08); inside 80 it goes round at the swirl's pace and fades by
  0.0853 of 255 a millisecond (0x100718a4); when none is left the message 0x6491d945 makes the disaster layer play 251
  "WhirlpoolSucksUpBoat" there, and the ship or boat is taken off. When the whirlpool goes, those still caught are taken
  off (0x100372bd). Here (`motion/whirled.js`): the ships and the marinas' boats in the view, caught while the swirl is
  open; a ship's seaport sends another when its time comes. The game's frame is taken as a thirtieth of a second for
  the 2.5 a frame (an estimate); the floating debris is not caught.

### What is built

All of the above but the picture class: a swallowed building is taken off the map with the pieces under it, at no
cost; its splash is drawn; bridges are wrecked and ships and boats sucked under (above). Terrain edits within 5
tiles of an open whirlpool are refused ("a whirlpool is too close", `edit/terrain.js`, `TERRAIN-TOOLS-NOTES.md`).

### Estimates

- **The tick**: the fires' half second. 80 to 125 ticks are 40 to 62 s; the video's grey lights last 27 to 41 s.
- "WEATHER ALERT!" (0x73 to 0x75, one at random) as it opens is the advisers' red headline: up as it opens, down
  as it goes (`docs/ui/EMERGENCY-NOTES.md`, "The red headlines"); not an estimate.
- **The site**: an open tile (9 by 9 of water round it) within 16 tiles of a marina or seaport building, where there is
  one, else any open tile. The game's stretches of 8 by 8 are not followed.
- **The other headings** it tries: even turns of 1/15 of a circle, nearest first, both ways in turn.
- **How often it swallows**: every tick; the game posts its message several times a second.
- **The picture**: one size of swirl, whatever its size; the game's picture class is not followed.
- **Opening and closing**: its 11 opening drawings, forwards and backwards; closing takes two ticks.

## While paused, and the sound

- **Paused** (the video and an estimate of the code): the game's storms are sprites that move in real time, so a storm
  from the menu, or one in sight, runs with the clock stopped. Longplay 1 shows whirlpools opening, turning and
  drifting while paused (parts 1, 2 and 10). Here one from the menu comes at the next tick, paused or not
  (`wreck.js stormsRunning`), and the view goes where it will appear as it is picked. One that comes by itself still
  gives its warnings only while the clock runs.
- **The loops** (the game's files and code): `AUDIO.INI [Disaster]` `60="DisasterTornado"` holds `[Fading] 96`
  (`Trnado.WAV`) and `229="DisasterWhirlpool"` holds `230` (`WhirLoop.wav`), both heard the first way, by how bad it
  is. The tornado's number is `[TornadoDisaster] 0x02963821=5,60`; the whirlpool's is in its code (0x1001d21a). The
  tornado's loop starts as the first touches down and ends with the last (0x10012fb2, 0x10012efe); the whirlpool's as it
  opens (0x1001d21a) and ends as it goes (0x1001ce63). Each says when it is on the screen (event 5) and neither says
  how bad, so the loop is three fifths of the ambience volume on the screen and half off it. A storm in sight counts
  as a disaster: the music stops and buildings are not heard by chance.
- **A swallowed marina or seaport building** plays 240, `WhirlpoolDestroysMarina` (0x1001d64a).
- A bridge wrecked by a whirlpool (239) and a ship or boat sucked up (251) are played as one-shots, not at their tile.
- The relief money after a costly disaster is in [YEAR-END-NOTES.md](YEAR-END-NOTES.md).

## Not built

- The omen at a tornado's start (event 213 with 60, 0x10012c39).
- The whirlpool's picture class by size; the floating debris it catches.
