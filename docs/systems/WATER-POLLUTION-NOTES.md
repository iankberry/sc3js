# Polluted water: the pumps and the treatment plants

Each section says where it comes from: **the game's code**, **the game's files**, **the game's saved cities**,
**the longplay**, or **an estimate**. The short version: the game keeps the water's pollution for every square of
2 x 2 tiles, a saved city has it, and the port works from that figure as the game does. The rules for the
pumps, for what pollutes the water and for the treatment plants were read in the game's code and each is held
against the saved cities, most of them to the unit.

## What the port does

- **The water's pollution is the game's own figure.** A city read from a file starts with the pollution the game
  saved for each square. Each square has its turn once in 30 days, on a day of its own (the game's daily pass,
  below), and moves toward what its buildings and trees make of it: up by at most 916, down
  by at most 91. Dirty water is quick to come and slow to go.
- **Polluted water takes from a pump.** A pump, a water tower and a desalination plant give
  `(11,000 - pollution) / 11,000` of their water, by the pollution of the square they stand on: 1,489 of 1,500 at
  a pollution of 81, three quarters at 2,750, nothing at 11,000.
- **A pump must stand beside fresh water.** Beside it (the eight tiles round the pump) it gives all its water; two
  tiles off it gives a fifth; further off nothing. Salt water (the sea some maps have along their edges) does
  nothing for a pump.
- **A desalination plant must stand beside salt water**, on the ring of tiles round its nine. Fresh water does
  nothing for it.
- **Water treatment plants clean.** A plant with power and pipes takes 60,000 a day off the city's water
  pollution, 1,800,000 a month, less in its last six years. The plants clean the whole city's water, not the
  water near them: when they cannot take everything, every square is cleaned by the same share.
- **What pollutes the water is the game's rule to the unit.** Every occupied building adds its figure from
  `SC3Pollution.ini` to each tile it stands on and less with distance from its walls. A building going up, an
  abandoned one and a ruin add nothing. Garbage in the street adds a little. Trees take off (`TREES-NOTES.md`).
- **The three ordinances** that cut water pollution (Conservation Corps 7%, Industrial Pollutant Impact Fee 10%,
  Lawn Chemical Ban 8%) take their share off what the city makes each month.
- **The Query window.** A pump's "Effect of Water Pollution" is the game's own wording by the game's own bounds,
  and its capacity shows the loss. A treatment plant's "Current Water Capacity" and "Usage" are filled, and
  "Connected to pipes" follows the water network. A tile's water pollution row reads the same
  figure.
- **Everything else that reads water pollution follows**: the aura and the health of the residents.
- **It is saved.** The pollution of every square is written into the city's file where the game keeps it. A
  treatment plant read from a file has its month written back too.
- **The Building tool says what a pump's place would make of it**: idle far from fresh water, a fifth two tiles
  off, and for a desalination plant idle without salt water beside it.
- **Polluted water looks it.** The city view draws the water at a corner half-way to a muddy brown where the tile up
  and to the left of the corner is polluted (below).

## From the game's code

Addresses are as loaded at 0x10000000.

**A pump's month** (`Apps/SIMUTIL.DLL` 0x1000f771, for every pump, tower and desalination plant):

- Without power, or at the end of its life, it gives nothing.
- A pump: if a tile of fresh water lies on the ring of tiles round it (0x1000f57d walks the edge of the
  rectangle from `x-1, y-1` to `x+1, y+1`), all of it; else if one lies on the ring two tiles out, the
  setting `WaterPumpDistanceFactor` (20) percent of it; else nothing. The answer is kept with the pump: 0, 1 or 3.
- A desalination plant: salt water on the ring from `x-1, y-1` to `x+3, y+3`, or nothing.
- Whether water is salt is a bit of the pollution layer's figure for the square (`Apps/SIMECO.DLL` 0x10008d90).
- Then pollution: with `W` the water's pollution on the tile the building is listed at and `M` the setting
  `MaxWaterPolluteForUI` (11,000), `capacity = (M - W) x capacity / M` in whole numbers, nothing when `W` is `M` or
  more.
- Then age: from the month its decline starts, `capacity -= (age - decline) x capacity / (life - decline)`, with
  ages in whole months (this year and month less the year and month it was built, 0x10001757).
- A pump's life is its years from `SC3WaterLayer.ini` times 12, and its decline starts at years times 6
  (0x1000e3c5): half its life.

**The Query window's words for a pump** (`SIMUTIL.DLL` 0x10010830): "None" up to a pollution of 1, then one word
for each quarter of `MaxWaterPolluteForUI`: "Low" to 2,750, the next to 5,500, the next to 8,250, the last above.

**What a source adds** (`SIMECO.DLL`, the function round 0x10009929, called when a building is added and with the
sign turned when it is taken away). The amounts are by kind of building, from `SC3Pollution.ini`, with the kind
above it in the game's tree of kinds standing in for a kind the table does not name (a police station takes the
figures of "Police Station (parent)").

- Every tile the building stands on gets the whole amount.
- A tile outside gets `amount x (reach - d + 1) / (reach + 1)`, cut to a whole number, where `d` is its distance
  from the building's walls: the longer way plus half the shorter, in whole tiles. Nothing beyond `d = reach`.
- The air and the water are done the same way, each with its own amount and reach.
- A square's sum is the sum over its four tiles.

**The pass's day** (`SIMECO.DLL` 0x10008249, the same function that deals with the garbage).
The layer is called once a day (0x1000821a hands the daily tier to this function and the monthly one to
0x10007b5d, which closes the month's figures). It keeps a list of every square of 2 x 2 tiles in a shuffled order
(0x1000a3eb: the squares as pairs of bytes, shuffled with the C library's random numbers) and each day takes the next
`tiles / (4 x UpdatePeriod)` squares from it (0x10006031; `UpdatePeriod=30`: 546 of 16,384 on the largest map). So
every square has its turn once in 30 days. When the list is done it is shuffled anew, which is why a square can have
two turns close together. A saved city does not keep the list: a new one is made when a city is opened.

For every square whose turn it is:

- the water's sum, less each ordinance in force one after another (`x += x * percent / -100`, whole numbers):
  0xa2f6e7da by `ConservationCorpsOrdEffect`, 0x02f6e7e2 by `IndPolluteFeeOrdEffect` (the air's sum too),
  0x62f6e808 by `LawnChemBanOrdEffect`;
- for each of its tiles, garbage lying there adds `garbage x 8 / 32,767`;
- the treatment plants: with `room` what they can still take this month, if `room` and the water are above
  nothing, `take = room`, unless last month's totals are known and `room` is no more than what was cleaned last
  month, when `take = cleaned last month / made last month x water`, rounded, at least 1. Never more than the
  water or the room;
- the square is headed for a quarter of what is left, between 0 and 32,767. It moves there by at most
  `MaxWaterPolluteForUI / 12` up and `MaxWaterPolluteForUI / 120` down. (The air moves by an eighth of its own
  maximum either way.) A square that falls to nothing stays at 1 while it was above 1 or the square before it in x
  or in y is above 1.

What was cleaned is counted to the plants in the order of the city's list, each up to its room. At the end of the
month the totals made and cleaned become "last month's".

**A treatment plant** (`SIMUTIL.DLL`, the class whose tables are at 0x100203b0):

- its month (0x100025a3): worn out at `MaxLifespan` (840 months); otherwise, with power, with the water layer
  saying yes for its tile (the same question the Query window's "Connected to pipes" row asks, 0x100021b7) and
  occupied, it can take `OptimalPollutionCap` (60,000) a day, less from `DeclineAge` (768 months) in a straight
  line to the end of its life; otherwise nothing;
- its room (0x100015ac): 30 times that, less what it has taken this month;
- at the month's end (0x10002688) this month's total becomes last month's.

**The water's colour** (`SIMDIRT.DLL`, the colour of a corner of the water, 0x10013fab and 0x1001477f):

- the corner's colour is the water's by depth (`PALWATER.BMP`), lightened at the far zooms;
- then the pollution layer (the city's slot 0x16c) is asked `IsWaterPolluted` (vt+0x68, `SIMECO.DLL` 0x10008e89)
  for the tile up and to the left of the corner (x - 1, y - 1, or the corner's own row or column at the map's top
  and left edges): the square's water pollution (the low 15 bits) at `WaterPollutedThreshold` (2,000,
  `SC3Pollution.ini`, read at 0x1000529a) or more; `IsAirPolluted` (vt+0x64) is the same with
  `AirPollutedThreshold`'s 4,000;
- a polluted corner is drawn half-way (each channel's sum halved, 0x10013208) between that colour and entry 51
  (0x33) of `PALBASIC.BMP`, (110, 82, 0), lightened at the far zooms as the water is (0x10013503); the colour
  passes evenly between the corners.

The game has no palette of its own for polluted water (the module's palettes are PALBASIC, the three data
palettes, PALUNDER, PALWATER and the two edge tables). The manual has it brown on one page and black on another;
the code makes it brown, and darker where the water is deep.

## From the game's files

- **`SC3Pollution.ini`**: `MaxWaterPolluteForUI=11000`, `UpdatePeriod=30`, the three ordinance effects, and
  `[AgentIDModifiers]`, kind = air amount:reach, water amount:reach, garbage. A coal plant is `3000:12` for the
  water, dense homes `100:5`, a farm `5:5`, a landfill heap `100:15`, a big park `-20:10`, trees `-5:5`. A pump, a
  treatment plant and a desalination plant add nothing to the water.
- **`SC3WaterLayer.ini`**: `WaterPumpDistanceFactor=20`, the percentage for a pump two tiles from its water.
- **`SC3Tune.ini`, `[WaterTreatment]`**: `OptimalPollutionCap=60000`, `MaxLifespan=840`, `DeclineAge=768`.
- **`CitySim.ini`, `[AgentTypeHierarchy]`**: the tree of kinds the pollution table falls back on.

## From the game's saved cities

- **Where the pollution is.** The pollution layer (`docs/systems/GARBAGE-NOTES.md`) begins with a 32-bit number for
  every square of 2 x 2 tiles: bits 0 to 14 the water's pollution, bits 15 to 29 the air's, bit 30 salt water. The
  37 bytes follow them, then the garbage.
- **Salt water** is in 12 of the 38 files (Berlin and its scenario Fall of the Wall, Roadless Paradise,
  Separation Anxiety, Top of the World, the two tutorials and `TUTORIAL.SC3`, and four starter towns: Capitol
  City, Checkerboard City, Clocktower Center and Transitville). In the other 26 every lake, river and sea is
  fresh.
- **What a source adds.** The rule from the code gives the sums the files keep (`TREES-NOTES.md`) for the water
  and for the air, in every square, in 35 of 38 files: 540,672 squares. The three that differ are Seoul and its
  scenario, whose sums still hold things that are no longer on the map (as the trees notes found), and
  Transitville, a starter town with two subway-to-rail stations the sums do not have.
- **The trees' rule** in `TREES-NOTES.md` (`amount x (reach - distance) / reach`, rounded) was fitted to squares
  far from buildings. The game's formula is the one above; for the trees' two figures both give the same numbers.
- **How a pump stands to its water** is kept with it (figure `8351fdf5`: 0, 1 or 3). With "water" taken as a tile
  that has a corner at or under the water, the rule from the code gives the saved answer for 1,815 of the 1,889
  pumps and desalination plants. The other 74 stand in rows three tiles from a pond (a tile whose four corners lie
  at the water's own height, which is what the game's Place Water tool leaves) and are saved as beside it. With one
  more row counted as water before a pond (see the estimates) it is 1,888 of 1,889.
- **What a pump gives** is kept with it too (figure `8351fdf3`: the low half what it gives when new, the high half
  today). From the pollution the file has for the pump's square, the rule gives the saved figure to the unit for
  1,680 of the 2,013 pumps that were giving anything, and for every pump of 12 files (Europolis 256, London 119,
  Seoul 115, Madison 42 among them). Where it misses it is by 1 to 3, or 12, in a square whose pollution has moved
  since the pump was last worked out; the pumps of the starter towns are saved at nothing (those towns were never
  run).
- **London's pumps**, which give 300 of 1,500 in the game's own file, stand two tiles from the Thames. It is the
  distance, not pollution.
- **Treatment plants** keep four figures: `0351d624` what they can take in a day, `0351d625` what they have taken
  this month, `0351d626` last month's total, `0351d627` whether they are worn out. 92 plants in 8 files, all at
  60,000 or worn out but one ageing plant, at 42,500, which Berlin and its scenario Fall of the Wall both hold. Last
  month's totals are 1,800,000 for the first plants of the list, a part for one, and nothing for the rest: filled in
  order.
- **A month run here against the month in the file**: Berlin 1,300,020 cleaned (file 1,300,020), Frankfurt
  14,400,000 (14,400,000), Europolis 34,146,873 (33,811,681), Seoul 14,834,095 (15,219,386), Mount Herrang
  1,268,445 (1,376,086).
- **Where the game left the squares.** In Madison, with no plants and none of the three ordinances, a month's pass
  leaves 92 in 100 squares where the game had them.

## From the longplay

(`LONGPLAYS-NOTES.md`, 1.1 and 2.3.)

- Pumps reading "Low" gave 1,489 to 1,495 of 1,500: a pollution of 37 to 81 under them, by the rule above.
- The pump aged 82 of 110 years gave 762. Pollution and age together give 761 to 764 for the pollutions above.
- Four treatment plant windows read "Maximum Water Capacity 60,000, Current 60,000, Usage 60,000": plants at their
  limit, which is 1,800,000 a month here.

## Estimates and choices

- **The sources' sums are counted every fifth day.** The game keeps what the sources add to each square up to date
  building by building. Here the sums are added up afresh when the city has changed, no more often than every
  five days and at each turn of a month (adding them up each day would slow a large city by a third). A new
  polluter starts to count up to five days late; a square's own turn once in 30 days hides it.
- **The plants' month is the calendar's.** The room the plants have is worked out as a month begins, and what
  they took is counted to them as it ends; the squares of each day take from that room.
- **The garbage is done on the first of the month** (`GARBAGE-NOTES.md`): the game deals with it in the same
  daily pass.
- **The row before a pond.** That a pump three tiles before a pond (in y) counts as beside it is not read from
  the code: the game asks its terrain whether a tile is water, and that function was not read. It is what 74
  saved pumps in five cities ask for, all in rows along ponds, and it leaves one pump of 1,889 unexplained.
- **A treatment plant's Usage** is taken as last month's total over 30. It gives the longplay's 60,000; the Query
  window's own code for the plant was not read.
- **"Connected to pipes"** is taken as water, or a pipe that could carry it, reaching the tile the plant is
  listed at. The game asks its water layer one question of that tile, for the row and for the plant's work;
  what exactly the layer answers was not read.
- **The first month after a city is opened** has no "made last month" from the file (it was not found there),
  so what the city makes today stands in for it. What was cleaned last month is the plants' own totals.
- **Berlin's ages.** Its pumps and its one ageing treatment plant are saved a month older than its date (3
  January) makes them. It is the only file saved in a January, so whether that is the game's arithmetic at the
  turn of a year or the file's own history cannot be told. Here an age is the plain difference of months.
- **A building made here keeps its month only while the page is open**: a treatment plant read from a file has
  its figures written back into its record, one placed here has no such record, and after a reload its first
  month is worked out afresh.
- **Which water is salt** comes from the file. Nothing here makes salt water; a map without the pollution layer
  has none.
- **The air is done the same way**, with traffic added: `AIR-POLLUTION-NOTES.md`.

## Not built

- **The game's order of plants within a day.**
- **The Query window's words for a tile's air and water rows** by the game's bounds (they are the port's estimate;
  the pump's row is the game's).

The advisers' words on water pollution and treatment are in `sim/advisers/adviser-looks.js`; the ticker's line for a new
treatment plant in `docs/ui/HEADLINES-NOTES.md`; Place Water (the pond a row of pumps wants) in
`TERRAIN-TOOLS-NOTES.md`.

## Where the code is

- `src/render/look.js` `FOUL_WATER`, `FOUL_THRESHOLD`; `src/render/scene.js` (the brown copy of the water's colours,
  the threshold from the settings), `scene-draw.js` `foulCorners` (the corners drawn polluted, read again when the
  pollution changes), `surface.js` (the water's triangles pass from clean to polluted between their corners).

- `src/sim/environment/water-pollution.js`: `pollutionSums` (what the sources add, the game's rule), `standsToWater` and
  `waterTile` (a pump and its water), and the methods of `Sim`: `foulAt`, `saltAt`, `waterGiven` (what a pump
  gives today), `treatsToday` and `treatmentFigures` (a treatment plant), `foulOpen`, `foulSquare` and
  `foulClose` (a month's figures, a square's turn, the month's end), `foulMonth` (the whole map at once, for the
  checks and the first look at a city), `pumpsMoved`.
- `src/sim/environment/pollution-pass.js`: the pass's day for the water and the air (`startPollution`, `pollutionDay`,
  `pollutionTurn`, the shuffled list).
- `src/city/city.js`: `pollutionWord` and `setPollutionWord` (a square's figure in the file), `setProp` (a
  building's own figure written back).
- `src/sim/survey.js` (`flow`) asks `waterGiven`; `src/sim/sim.js` runs `pollutionDay` each day and
  `pollutionTurn` on the first of the month, and looks at the city again when a pump gives another amount.
- `src/query/query.js`: the pump's and the treatment plant's rows. `src/ui/tools.js`: `pumpNote`.
- `checks/checkwaterpollution.mjs`: the settings, the saved sums of water and air, the
  saved pumps, the saved treatment plants and a month in each of their cities, a coal plant and treatment plants
  by Farmsville's pumps, the ordinances, and the pass's day (a thirtieth of the squares from a shuffled list, a
  round in 30 or 31 days, a round square by square the same as the whole pass).
- `tests/water-pollution.mjs`: the same in the page, with the Query window and the Building tool's note.
