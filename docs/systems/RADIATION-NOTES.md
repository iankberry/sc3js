# Power plants that break down, and radiation

A power plant run beyond what it makes for too many months in a row breaks down. Most plants explode and
are left as rubble; a nuclear plant melts down, and the land round it becomes radioactive for good. No zone grows on
radioactive land, the people in it leave, no port grows there, and the people's aura falls. The game marks every
radioactive square with a yellow and black sign on the ground, and so does the city view.

The code is `src/sim/utilities/radiation.js` (the plants and the radiation), with the grids in
`src/sim/utilities/grids.js`, the gates in `src/sim/growth/developer.js`, `src/sim/transport/ports.js` and
`src/sim/growth/aura.js`, the signs, explosions and mushroom clouds in `src/motion/streets.js`, `paint.js` and
`pictures.js`, the sound in `src/sound/`, and the news in `src/ui/disasters.js`. `checks/checkradiation.mjs` and
`tests/blasts.mjs` check them.

A plant that reaches the end of its life is left as rubble too, quietly.

Each section says where its facts come from: **the game's code** (with addresses; image base 0x10000000), **the
game's settings files**, **the saved cities**, or **an estimate**, which is the port's own.

## The settings (the game's files)

`SC3PowerLayer.ini [MiscPowerPlantTunables]`, read by `SIMUTIL.DLL` at 0x100078db: `MinOverworkMonths=18`,
`MaxOverworkMonths=30` (the code's own fallbacks are 3 and 15). `SC3Aura.ini [TuningParameters] RadiationFactor=-100`.

## Overwork (the game's code)

- **Each month** the power layer's monthly pass (`SIMUTIL.DLL` 0x10004c1f, with its 12-month ring at +0x298) first
  ticks every plant (vt+0x48, 0x10007afb), then shares out the power.
- **The share** (0x10004e57, then 0x10004132). For each grid the plants' outputs are summed (C). With no neighbour
  connection in the grid the budget is 1.1 x C (0x10004f9c), so a grid may draw a tenth more than its plants make;
  with one, the deals' power is added instead. The demand of each tile is drained from the budget. Each plant is then
  given its output times what was drawn over C. A plant given more than its output (`SetLoad`, 0x100078c1: load > the
  output at +8) adds a month to its count (u16 at +0x10); a month within its output sets the count to 0.
- **The count is saved** in the plant's own record, key 0x2351faf8 (load 0x100077a6, save 0x1000785c). Of the 38
  saved cities, one plant (a wind farm in Craterville) has a count above nothing, 3.
- **The tick** (0x10007afb). A plant the game has given up on (byte +0x24, saved as key 0x2351fafb) only loses output.
  Otherwise the breakdown check (vt+0x68, 0x10006c27) draws a number from MinOverworkMonths up to MaxOverworkMonths,
  the top left out (0x10017047: least + rand(most - least), 18 to 29), and the plant breaks down when the number is
  below its count. So no plant breaks down before its 20th month of overwork (count 19), and every one has by its
  31st. Otherwise a plant past its life ends it (vt+0x70), or loses output with age (vt+0x74).
- **What breaks down.** All nine kinds of plant share the check. Eight explode (vt+0x6c = 0x10006c67): an explosion
  effect (class 0xe2a34505) and sound 0xc8 at the plant, the plant replaced by its rubble (0x10006dec, state 8), and
  message 0x434346e6. The nuclear plant (vtable 0x10021c70, family 12115) has its own (0x10009295): an effect of class
  0xe223be6c, the same sound, the rubble, the message, and then the radiation.
- **Disasters off** does not stop it: nothing on this way asks whether disasters are on.

The Utilities adviser's words for the two (`Sc3StringsAdvisorMessage.IXF` 27 and 483): the first says a plant ran
too hard for too long and blew up; the second that a nuclear plant has exploded, radiation is spreading and the land
round it will stay unusable for many years.

## The spread (the game's code)

`SIMUTIL.DLL` 0x100093ae; the disaster layer has the same rule as a method of its own (`SIMDSTR.DLL` 0x10007815, its
vt+0x94). Round the plant's position (its first corner, occupant vt+0xbc, the record's x and y), over the square 20
tiles to each side cut off at the map's edges:

- d = the distance in tiles, rounded to the nearest whole tile;
- beyond 20 nothing; within 10 always; from 11 to 20 a draw of 0 to 9 is made and the tile is left out on a 0, so 9 in
  10 are made radioactive.

A tile is made radioactive through the pollution layer's `SetIsRadioactive` (`SIMECO.DLL` 0x10008f65, vt+0x94), which
keeps it for the square of 2 x 2 tiles: the top bit of the square's pollution number, the same number that holds the
water's and the air's pollution (`City.pollutionWord`). It is saved with the city. `IsRadioactive` (0x10008db8,
vt+0x54) reads it back. Nothing in the game calls `SetIsRadioactive` to clear it: radiation never goes.

## The saved cities

Only A Better Betterfeld has radiation: 1,494 squares in three blobs, none under a building, most of them over the
sea. They are five meltdowns by the rule above, round tiles (162, 164), (11, 145), (41, 159), (162, 38) and
(166, 11): every radioactive square is in reach of one of them, every square within 10 tiles of one is radioactive,
and of the 1,011 squares only the ring reaches, 1,004 are radioactive; the 7 that are not each have only one or two
of their tiles in the ring, so each was missed by a 1 in 10 or 1 in 100 chance. `checkradiation.mjs` section 2
repeats this.

## What radiation stops (the game's code)

- **The zone developers** (`SIMRCI.DLL` residential 0x10028f12, commercial 0x1000fd53, industrial 0x10017fc0; read
  with sc3kre's `ZONE_REDEVELOPMENT.md`): a building in use on a radioactive tile is abandoned at once, with no chance
  drawn (a farm is taken away); an abandoned one is never lived in again; nothing is begun there. `developer.js`
  asks `radioactive(x, y)`, and `developLot` asks it too.
- **The ports** (airport 0x10004784, seaport 0x1002ca1f): radiation is the first thing asked of an empty port tile,
  and a port building that stands empty or half built is set to work only where there is none (the airport at
  0x100048c1, the seaport by sc3kre's `PORTS_AIRPORTS.md`).
- **The aura** (`SIMMISC.DLL` 0x10002d0b): RadiationFactor, -100, on every tile of a building in use that is
  radioactive (`docs/systems/PARKS-NOTES.md`). As the developers empty those buildings, it counts only until they do.
- Land value has no term for it (`SIMRCI.DLL` 0x1001deca), and the Query window shows nothing of it.

## The signs (the game's code)

`SIMSPR.DLL` keeps one sprite for each radioactive square. It listens for the pollution layer's message 0x5a6dd1d1
(posted with x << 16 | y by `SetIsRadioactive`, and once with 0 for the whole map when the city opens: 0x10021639),
goes over the squares (0x10021c2b) and makes or drops a sign for each (0x10021790). The sign stands at the middle of
the square's first tile ((x << 8) + 0x80, 0x1002176a), on the ground there, and is moved when the ground changes
(message 0xe2e6c48e, 0x10021ac9). Its pictures are `EffectSprites.dat` fffd3000 to fffd3013: the number is zoom +
5 x the view's turn (0x1002147b), 6 to 68 pixels wide. They are shown by default (+0xc set in the constructor
0x1002151c).

The city view draws them with the other things that stand still over the picture (`paint.js`), not under the ground.

## Grids (the game's code)

The share is worked out grid by grid: see [POWER-GRID-NOTES.md](POWER-GRID-NOTES.md). A plant is overworked when its
load, `trunc(output x float(given / made))`, is more than its output. Only a grid with no neighbour connected can do
that, by up to a tenth.

## The explosion and the mushroom cloud (the game's code)

- **The explosion** (`SIMSPR.DLL` class 0xe2a34505, constructor 0x10026279, placed by vt+0xc = 0x100264a4).
  - `SIMUTIL` places it at (x << 8, y << 8, height << 8) of the plant's first corner, with size 3 (0x10006d1f).
  - Its pictures are `EffectSprites.dat` strips: number 0xfffd1000 + 32 x type + 5 x size + zoom (0x10026f48), with
    the mask strip 0x200 further on. Size 3 is thirteen drawings (+0x155 = 13), 19 to 150 pixels wide each.
  - Each drawing shows until the time in the constructor's table at +0xfc (0x100268ee): 0.02, 0.1, 0.15, 0.3, 0.6,
    then every 0.3 s to 3.0 s. Its clock counts microseconds.
  - Its own clock (a second table, 0x10026279: 0.1, 0.15, 0.2, 0.6, 3.9 s) does three things. At 0.1 s, if the
    flag it was placed with is set, it sends a blast message (0x10026b08): every occupant within a
    box round it, with how far it lies, as message 0x2a5ee7c. It is not a mark on the ground. SIMUTIL places a plant's
    explosion with the flag 0, so no message goes; and the one listener of 0x2a5ee7c (`SIMSPR.DLL` 0x10037e75) only
    reads it. Nothing to build. At 0.15 s it lets go of a thing it holds. At 0.2 s it throws pieces (below).
- **The mushroom cloud** (class 0xe223be6c, constructor 0x10029514, 0xc84 bytes).
  - Pictures 0xfffd2000 + 32 x zoom + drawing, masks 0x100 further on (0x10029d24).
  - Nine drawings, each shown 200,000 microseconds (0x10029a5a). The tenth step has a mask and no picture, and the
    effect stays four seconds more for its pieces (0x3d0900).
- **The port** keeps each plant that blows up in `sim.blasts` (the latest eight). `paint.js placeBlasts` draws it
  from the moment the view first sees it, at the plant's first corner on the ground there. The explosion is gone
  after 3 s and the cloud after 1.8 s.

## The pieces

`SIMSPR.DLL`'s piece class (constructor 0x10025424, 0xfc bytes; set going by slot 0x10025734, moved by 0x10025dad,
drawn by 0x10025aa1). Built in `motion/blast-pieces.js`, drawn by `paint.js placeBlastPieces`.

- **When.** A plant's explosion (kind 0, size 3) throws them at 0.2 s (0x100266e2) while the animation level
  (`0x10072b98`) is 1 or more: half the detail level (`0x10072b90`, a byte the game takes from the machine; the
  registry's `GraphicQuality0to100` in `SC3U.exe` feeds something of the kind). A mushroom cloud throws twice the
  detail level at 0.4 s (two of its 0.2 s steps, 0x10029865) while the animation level is 2 or more.
- **An explosion's.** Each of a kind drawn from eight (0 to 7), 10 to 25 units in from the plant's corner each way (a
  tile is 256) and three steps up (0x300), flying at -0.4 to 0.4 units a millisecond each way along the ground and
  0.4 to 0.6 up. Explosions of other kinds throw other pieces (kind 4: 0x3eb, 6: 0x3ec, 8: 0x3ef, the space junk's
  flash; kind 5 a ring of eight with one big piece in the middle): no plant makes them.
- **A cloud's.** Each of a kind drawn from four, on a ring 115 to 135 units round the corner at an angle drawn
  anywhere, 1,000 to 2,000 units under the cloud's foot (so on the ground, where a piece is lifted to), flying
  outward at 1.5 to 1.9 units a millisecond, the direction (ring's x, a draw from -10 to 40, ring's y) set to that
  length (0x10023d3f).
- **Flying.** Each millisecond the up speed loses 0.0003, and height changes 8.94 times as fast as the up speed (a
  number the module sets at 0x1002121a). A piece off the map goes. The first time it is below the top of what
  stands on its tile (0x10025f7b: the surface occupant at the tile, slot 0x7c of 0x10072ba0; its top is the tile's
  ground and the occupant's height, slot 0xe8), it stops moving along the ground and falls on through at a fifth of
  its speed (0x10064b70), and does not meet the ground that step; it sends message 0x2123be6d, which no module of
  the game names. Over something whose top is still below it, it does not meet the ground either. On
  the ground it keeps a quarter of its speed along it and bounces up at four tenths of its fall; once its three
  speeds add to under 0.02 it lies still, without its shadow, and 20 seconds later it goes (0x1312d00). In water it
  goes in a splash (class 0x10024f0b, the space junk's).
- **Its drawings.** EffectSprites 0xfffd0000 + 5 x kind + zoom, a strip of eight, keyed on colour 0; the shadow
  0x100 further on (0x10025c97, 0x10025b4e). Each drawing shows 32.5 to 195 ms (drawn once for the piece), half as
  long again after each bounce; a piece lying still stops turning.
- **Its shadow** is a picture of its own (0x10025996: an object of 0xc8 bytes, vtable 0x10063c90, kept at +0xf4),
  made only while the detail level is 3 or more and fewer than 20 pieces a level over 3 are about, the piece itself
  counted (the count is 0x100729e8, one up in the constructor, one down when a piece goes). It follows the piece
  over the ground at the height of the tile under it and turns with it (0x10025e44), and is taken off when the
  piece lies still (0x1002619e). With the detail level taken as 6, up to 59 pieces have one.

**Estimates.** The detail level is taken as 6 (three pieces for an explosion, twelve for a cloud), and the animation
level as Other Animations in Preferences (pieces only while it is on). What stands on a tile is the building or the
network piece there, its top the height it stands at and the middle number of its property 0x66 in steps, as for
a blast's sound (the bridge's 0x88); that a network piece's slot 0xe8 gives the same number is not read. A long frame (the view hidden) is moved on as a quarter of a second at most.

## The sound (the game's code)

- `SIMUTIL` sends event 200 with both numbers 0 (0x10006ce8, 0x100092df), so for tile 0, 0, not the plant's tile.
- `AUDIO.DLL` 0x1000b48b picks the explosion by what stands on that tile:
  - Plants with sound 0x118, 0x11a, 0x11b or 0x11e (coal, oil, gas and the like) get the two big blasts, 134 or
    135.
  - Sounds 0x119, 0x11c and 0x11d (nuclear among them) get the nuclear blast, 76.
  - Anything else, or nothing, gets one of six small (103 to 108), four medium or two big blasts by its size figure
    (over 513 medium, over 2,500 big).
- The size figure is the occupant's height, its storeys times 256 (bridge 0x88, occupant 0xe8).
- It plays only on the surface, at the ambience volume, 300 lower when the tile is off the screen.
- So in the game a plant blowing up is heard as a small explosion, usually quieter, wherever it is. The port does
  the same (`sound/blasts.js blastSound`, `sound/engine.js blowUp`, sent from `ui/clock.js`; the rule in full is in
  `docs/sound/SOUND-NOTES.md`, "Things blowing up").

## The end of a plant's life (the game's code)

- The tick (0x10007afb). A plant not given up on whose age is more than its life (vt+0x1c > +0x1c) ends it
  (vt+0x70 = 0x1000690c, shared by every kind) instead of its usual month.
- It is replaced by the same rubble as a breakdown leaves (0x10006dec: the same kind of building in state 8). There
  is no effect, no sound and no message.
- The port: `radiation.js pastLife` and `wearOut`, in `plantsMonth`, before the breakdown draw, using the life of
  `sim/sim.js` `span` and the age in whole months.
  - No saved plant is past its life.
  - Madrid's plant at 7, 43 (929 months, 922 old) is left as rubble the month it turns 930.

## Estimates

- **A sign over water** lies on the water's surface. Where the game puts one there was not read.
- **The news.** The view goes to the plant and the status line says what happened, shortened from the adviser's
  words, and keeps saying so for ten seconds. Where the game's camera goes, and its ticker, were not read.
- **The cloud's last step** draws nothing. The game's tenth drawing has no picture.

## The disaster layer's own way

`SIMDSTR.DLL` 0x10007815 is slot +0x4c of the disaster layer's interface (`cISC3DisasterLayer`, vtable 0x100325a0,
three slots past the eighteen the SDK's header names). Given a tile, it marks radioactive (the pollution layer's
`SetIsRadioactive`, vt+0x94) every square whose rounded distance from it is 10 or less, and each from 11 to 20 by a
chance of 9 in 10 (a draw of 10 is put against half the distance on both sides, so only a draw of 0 leaves it). No
module calls it: its address is only in that vtable, nothing in `SIMDSTR.DLL` calls the slot, and no call through
the city's `DisasterLayer` (+0x168) in any module of the
game (`SCENARIO.DLL`, `SIMADV.DLL`, `SIMINIT.DLL`, `SIMSPR.DLL`, `STRTSIM.DLL`, `GZWIND.DLL`) is followed by a call
of slot +0x4c. A leftover: the power plant's meltdown makes its own radiation (above), and nothing else does.
