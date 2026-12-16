# Land value

Land value as the game's layer keeps it: the map, the pass that works through it, and the formula, all read in the
game's code (item 8 of `../reviews/COMPLETION-INVENTORY.md`, which also asks the tax puzzle answered below).

Each section says where it comes from: **the game's code**, **the game's files**, **the game's saved cities**, or
**estimate**. Addresses are in `Apps/SIMRCI.DLL` as loaded at 0x10000000 unless another file is named.

## The short version

- **The game keeps a map and works through it slowly.** One figure, 1 to 255, for every square of 2 x 2 tiles. Each
  day the layer works out a sixtieth of the squares afresh, so the whole map takes 60 days. Everything that asks what
  land is worth (the zone developers, the Query window, the data map) reads the map. The port reads the map from the
  city file, goes on from where the file's pass stood, and saves it with the city.
- **Land just zoned is cheap until the pass comes round.** Empty country is worth 1 to 4, and a new zone keeps that
  figure for up to 60 days (30 on average). So new zones start with the cheapest buildings and are rebuilt later, as
  in the game. A park's effect likewise arrives within 60 days, not at once.
- **The tax's average moves once in 60 days.** When a round of the map ends the layer takes the average of the round
  and keeps it until the next ends. The tax sum reads that figure (`SIMMISC.DLL` 0x100090a7). A city in its first
  round has none, which is what `MinAverageLV` (35) is for.
- **The formula has no estimate in it**: the centre, the water's distance and the hills are read in the game's code.
  It fits the saved maps: homes off by 3.7 points a building, shops 6.6, industry 1.6; the city's average off by 3.0,
  with no lean either way.

## How the game keeps the map (the game's code)

- **The pass** (0x1001deca; set up at 0x1001dc60 to 0x1001de14; run once a day, the manipulator made at 0x1001d7bd
  asks for the daily tier). Squares a day: the map's tiles over `4 x UpdatePeriod` (`UpdatePeriod=60` in
  `SC3LandValue.ini`): 273 on the largest map, 153 on Farmsville's.
- **The order**: 16 sweeps. A sweep starts at a tile from the table at 0x10057a00 and takes the square there and
  every fourth square after it along x, then along y. The 16 starts, in order: (4,4) (0,6) (2,0) (4,6) (6,4) (0,0)
  (2,2) (6,2) (2,6) (0,2) (6,0) (2,4) (4,2) (6,6) (4,0) (0,4). After a few days every block of 8 x 8 tiles has had
  some of its squares done, so a change shows everywhere near it quickly and fills in over the 60 days.
- **The round's end** (0x1001d616), when the 16th sweep is done: the value at the centre for today's population
  (0x1001d2fa), the maps of what stands around built anew and smoothed (0x1001d3f1), the city's average (the round's
  sum over its count, not under nothing, kept in a byte), the hill height from the terrain. The same is done as the
  simulation starts (0x1001d25c), with the water map (0x1001e6f6), which is also made anew each month.
- **Between two round's ends** a building, tree or piece of road put down adds its figure to its own square of 4 x 4
  tiles as it is, unsmoothed, and one removed takes its figure off (0x1001d840).
- **Who reads it**: the layer's map interface hands out the square's byte as it is (slot 0x34, 0x1001d720, through
  0x1001f50c; the average is slot 0x44, 0x1001b3b7, the byte at +0xa4). Nobody works a 0 out afresh. The developers
  compare it with the classes' land values, which all start at 1 or more (`[ZoneDeveloperDescriptions]`): empty land
  on a square the pass has not been to is too cheap for every class (0x1002908a), the lot's tile test refuses it
  (ZoneLayer 0x100333e3: the byte under the lot's least), and a building of a class built for 2 or more is abandoned
  there (0x100293e4: under half its class's least). So a starter town (and the tutorial's town, Roadless Paradise)
  builds only where the pass has been, a sixteenth of the squares every four days or so, all of them within 60 days.
  The port does the same.
- **In the file**: the map is a version-1 object after the tile grid (the 18th in a city, the 13th in a starter
  town), a byte a square, then 154 bytes: the sweep (byte 0), the tile the next square starts at (x at 1, y at 5),
  the average (byte 9), the last round's sum (10), this round's sum (14) and count (18), then the average's history.
  A starter town's map is all zeros: the layer has never gone over it.

## The formula (the game's code)

For each of a square's four tiles, then the square is the mean of the four, cut to a whole number and held between 1
and 255. The game's x and y are the port's (only the file's planes are stored turned).

1. **The kind** (0x1001e2dd): homes for zones 1 to 3; shops for 5 to 7, the airport (14) and zone 22; industry for 9
   to 11 and the seaport (15). A tile with no zone takes the kind of its square's zoned tiles, shops before homes
   before industry. A tile of no kind (empty country, a landfill) starts from 1 and has a map of its own (below).
2. **The centre** (`SIMGEOM.DLL` 0x100039a8, 0x10003adf): the average place of every building by the tile, whatever
   its state, in whole tiles; the middle of the map while there are none. For a building of odd width or depth the
   game adds part of a tile more, which is copied.
3. **The base** (0x1001df6b). `ResCityCenterEffect=45+80 ...`: 45 in empty country, reached at 80% of the map's width
   from the centre (shops `45+60`, industry `10+100`); the steps give the value at the centre by population, with a
   straight line between steps cut to a whole number (0x1001d344). The population is the residents valve's, the one
   the bar shows. Distance is the longer way plus half the shorter. The value falls in a straight line (rounded to
   the nearest, a half to the even number) and 1 is added.
4. **Water** (0x1001e6f6, 0x1001e15c). The loader halves `WaterEffectRadius` (0x1001b54d), so the reach is 3 squares.
   A square is on the water if any of its four tiles has a corner at or under the water; the distance `d` is counted
   in squares, corner to corner too. The bonus is `WaterEffect x (3 - d + 1) / 4`: 50, 37, 25, 12, then nothing.
5. **Hills** (0x1001e1c9; `SIMDIRT.DLL` 0x1000eab0). The height `T` a square must pass is the mean height above the
   sea of the map's dry corners, cut to a whole number. A square whose first corner is higher gets `HillEffect x
   min(h, 8T) / 8T` (30% at eight times `T`).
6. **Raised**: the base times `1 + (water + hills) / 100`, rounded.
7. **What stands around** (0x1001d3f1). Four maps, for homes, shops, industry and land of no kind (the R, C, I and A
   columns of `[AgentIDModifiers]`), a figure for each square of 4 x 4 tiles. Every building in use adds its row once
   for each tile it covers; every tile of trees and every piece of road, rail, highway, power line and pipe adds its
   own always. A kind without a row takes the row of the nearest kind above it in `CitySim.ini`'s tree. Each map is
   smoothed twice in place (x upward, then y upward within it; summed in 16 bits, divided toward nothing). The
   figure, held between -150 and 150, is a percentage. Among the rows: power lines (-15 for homes and shops),
   highways (-8 for homes, +4 for shops and industry), rail (-4 for homes), dirty industry, the airport, seaport and
   landfill zones, and the whole A column.
8. **Pollution, garbage and crime** (0x1001e3c1 to 0x1001e5a4). Each setting is `threshold, worst, best` in
   thousandths. Under the threshold a tile gets `(threshold - figure) / threshold x best`; over it `(figure -
   threshold) / (top - threshold) x worst`, `top` being 32,767 for pollution and garbage, 255 for crime. A
   radioactive tile loses the whole (`RadPolluteFactor=0,-1000,0`). The garbage is the tile's own figure whether it
   lies in the street or on a landfill.
9. **The value**: raised times `1 + around + radiation + air + water + garbage + crime + 5% with homeless shelters`,
   rounded. It is not held to 1..255 at this point: the round's sum takes it as it is, below nothing too.
10. **The city's average**: the sum of every tile that has a zone or lies in a square with one, over their count.

Oddities of the game that are copied:

- **The air's threshold is held in a byte**, so 400 is 144, for the air's own bonus and loss (0x1001dd35).
- **The water's loss starts above the air's threshold**, not its own: nothing between 100 and 144 (0x1001e4bc).
- **A landfill drags the average down.** Its tiles are zoned, start from 1 and lose up to 400 times their value to
  garbage, so each adds a large figure below nothing to the round's sum. A Better Betterfeld's sum is below nothing
  and its average 0 (taxed at the floor of 35).
- **The average is a round behind**, and 0 in a city's first 60 days.

One is not copied, a choice of the port's: the game keeps the average in a byte without a cap, so a true 259 would be
kept as 3. The port stops it at 255. No saved city comes near (the highest is 145).

## The fit (the game's saved cities)

`checks/checkvalue.mjs` works every zoned square out afresh and holds it against the square the game saved, in the 22
distinct cities that keep a map (125,184 zoned squares):

| | |
| --- | --- |
| Homes, off by (a building) / correlation | 3.7 / 0.99 |
| Shops | 6.6 / 0.98 |
| Industry | 1.6 / 0.98 |
| The city's average against the byte the game kept | off by 3.0 |
| Zoned squares the same as the game's, with the crime the game saved | 47.3% |
| ... within 2 | 73.2% |
| ... with the port's own crime | 39.7% |

- **The map is a mosaic of 60 days**: each square was worked out when the pass last came by, from the city as it was
  then. Squares done in the day before the save are the same in 78 of 100 (nearly all the rest off by 1); the share
  falls with a square's age to about 40 at 45 to 60 days. So the formula is nearer the game's than the 47% says, and
  what is left in the youngest squares is a matter of 1 point.
- **Averages**: Berlin 88 (the game kept 89), Europolis 133 (133), Madison 91 (92), Moscow 63 (63), Seoul 105 (105),
  Sacramento 100 (99), Frankfurt 62 (63). Off: Madrid 62 (52), Craterville 76 (81), London Fires 114 (145: saved as
  the fires began, the map is from before them).
- **Crime is the largest difference left.** With the crime map the game saved the squares fit as above; with the
  port's own crime fewer do (39.7%), most in Madrid, where the port's crime is too low. The crime rule is the game's
  (`SERVICES-NOTES.md`, "Crime as the game keeps it"), and crime is the game's kept map, so a city opened by the port
  works its land value from the crime the game saved. Land value reads the kept crime of the square, as the game's
  layer does.
- **Poor fits**: London (12%; its hill height reads 4 where the map fits 5 or more), Mount Herrang (19%), Top of the
  World (32%): hilly maps. The hill rule as read is the best-fitting height in nearly every other city (Moscow 53% at
  the rule's 1 against 12% at 2), so what is off there was not found. `SIMDIRT.DLL` 0x1000eab0: every point whose
  height is over its water adds its height less the sea's, and the sum is divided by their count as whole numbers, as
  in the port; London's mean is 4.88, cut to 4 by the game as by the port (with the map's last row and column left
  out it is the same). What the square's own height is (0x1001e1c9) was not read further.

## The tax puzzle

Both longplays need an average land value above anything the saved cities hold. Three things answer it:

- **Which average.** The tax sum (`SIMMISC.DLL` 0x100090a7) reads the land value layer's byte: the last whole round's
  sum over its count. It is the average worked out above, which matches the byte the game saved to 3. It is not
  weighted by buildings or people, and the code has no other constant for a large city.
- **The constant.** The monthly sum is `trunc(trunc(rate x n / 100) x average x transmogrifier x 0.0001)`, checked to
  the dollar by sc3kre in a running game. By the game's sum longplay 1's town needs 40, 40, 55 and 74, and the two
  big cities 122 to 182 (a yearly constant of 100,000 would make them a fifth higher, 147 to 218).
- **The range.** The saved cities' bytes run from 38 to 145. The average is not the mean of the map: it adds every
  tile as it works out, **not held to 255 and not held above nothing**. In the game's own cities that pulls it down:
  landfills and foul land add figures far below nothing (Madrid's map has a mean of 90 over its zoned tiles, its byte
  is 52; Berlin 99 and 89; Liverpool 90 and 74). In a city a player keeps clean it pulls up: a tile of shops at the
  centre of a city of half a million starts from about 150, and parks, clean air and water and no crime can more than
  double it, so tiles of 300 to 500 are ordinary there (the Query window's "Astronomical"), where the map shows 255.
  Berlin already has 5.5% of its zoned tiles over 255. An average of 150 to 180 is what such a city has; no bundled
  city is one.

So the puzzle is closed as far as the code and the files can close it: one average, one constant, and a sum that a
well-kept city lifts above anything Maxis saved. A saved city from a longplay would be the last proof, and there is
none.

## Estimates

- **Between two round's ends** the port adds what stands now less what stood at the last round's end. The game adds
  and takes single figures as things are built and removed; the two agree but for a building whose state changes
  without its being built or removed (the game counts it from the next round, the port at once).
- **The scale settings** `ResModMapFactor`, `ComModMapFactor`, `IndModMapFactor` and `AllModMapFactor` are all 100 in
  the file and were taken as leaving the maps as they are.

## The average's history

The numbers after the sums in the file are the land value figure of the Graphs window, read and written with the
other fifteen (`city/history.js`, `sim/history.js`; `docs/ui/HISTORY-NOTES.md`).

## How it is checked

- `checks/checkvalue.mjs`: the fit above; the file's pass stands on a square of one of its sweeps in every city; a
  day's squares are the next of the 16 sweeps, are written as they work out and no other square is touched; land just
  zoned is 2 on the map and 80 worked out afresh, and 80 on the map after a round; the average moves only at a
  round's end and the tax is worked out from it; the map and the pass are saved and read back; Suburbia given a
  police station and six parks, whose homes go from 61 to 77 and are rebuilt as better houses within two years.
- The checks that look at land value right after a change (services, ordinances, trees, the services browser test)
  ask for the square worked out afresh (`sim.squareValue`), since the map follows within 60 days.

## Where the code is

- `src/sim/growth/land-value.js`: `startValues`, `valueStock` (a round's end), `valueRaw` and `valueAround` (what stands
  around), `valueCentre`, `valueWater`, `waterAndHill`, `tileValue(kind, x, y, parts)` (the formula; `parts` says
  what each step adds, in points), `squareValue(sx, sy)` (a square afresh), `valueDay` (the pass), `valueRound` (a
  whole round at once), `landValue(kind, x, y)` (the map), `averageValue()` (a round's average today); `LAND_KIND`,
  `VALUE_SWEEPS`.
- `src/city/city.js`: `valueSquare`, `setValueSquare`, `valueState`, `setValueState` (the map and the pass in the
  file).
- `src/sim/tuning.js`: `tuning.land` (the base and reach of each kind, the centre's steps, water, hills, the five
  factors, the period and the four columns of every row).
- `src/sim/sim.js`: `step()` calls `valueDay` each day and `valueWater` each month; `sim.average` is the last
  round's average.
