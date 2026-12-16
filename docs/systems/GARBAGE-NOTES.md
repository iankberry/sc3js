# Garbage

Garbage is readable from end to end. What each kind of building throws away is a column of `SC3Pollution.ini`. The
order in which garbage is got rid of, the recycling rule, how a burner ages, how a landfill tile fills and rots, and
the pace of all of it were read from the game's code. Every saved city keeps the garbage of every tile and what
every square of four tiles makes, and both bear the rules out: the rule gives the game's own figure in 99.7 of 100
squares of its cities. The piles of garbage on lawns and the garbage trucks are in
[`LITTER-TRUCKS-NOTES.md`](LITTER-TRUCKS-NOTES.md); the deals to send garbage to a neighbour or take a neighbour's in
[`NEIGHBOR-NOTES.md`](NEIGHBOR-NOTES.md); the garbage chart in [`../ui/HISTORY-NOTES.md`](../ui/HISTORY-NOTES.md).

Each section says where it comes from: **the game's files**, **the game's code**, **the game's saved cities**, **the
recorded play-through**, **the manual**, or **an estimate**.

## What the port does

- **Every occupied building makes garbage**, by its kind and its size. A small home's tile makes 0.4 tons a month, a
  dense one's 6; a town makes about a ton a person a year.
- **Square by square, day by day.** The pollution layer's daily pass goes over a thirtieth of the map's squares of
  2 x 2 tiles a day in a shuffled order, and at a square's turn its month of garbage is made and got rid of there and
  then. So each square makes a month's worth once in 30 days.
- **Getting rid of it**, in the game's order: recycling centers take their share first; then the Waste to Energy
  plants and the incinerators burn up to their month's capacity (4,500 and 5,250 tons, less as they age, nothing
  without a road; an incinerator also needs power); then the landfill takes what it has room for; then a neighbour
  that takes the city's garbage, without limit; then the first 500 tons of the month simply vanish (so a town of up
  to about 5,500 people needs nothing). What is left stays on the tile it was made on and is picked up again at the
  square's next turn.
- **Landfill zones work.** Garbage waits for the landfill and is buried when the landfill's developer visits a
  landfill tile, a thirtieth of the map's tiles a day. Only tiles that have a road within reach and are part of a
  block of 2 by 2 landfill tiles take garbage (a strip one tile wide takes nothing, as in the game). Each tile holds
  3,276.7 tons. A landfill fills from a start in its middle outwards, ring by ring in the game's order, each tile to
  the brim before the next. What a tile holds rots away at 4.9 in 100 at each visit, once in 30 days. A heap (the
  game's own picture) appears on a tile as soon as it holds anything, and goes when the tile is empty. A heap
  cannot be bulldozed or zoned over, as the manual says; cut the road and the landfill empties by itself.
- **The six garbage ordinances do what the game's code does with them** (five lessen garbage, landfill gas recovery
  cleans the landfill's air).
- **The Query window** gives an incinerator's and a Waste to Energy plant's capacity today and what it burned last
  month, a recycling center's verdict on the city's recycling and its milk containers, and a landfill's capacity for
  the whole city and how full it is.
- **The viewer's budget window** has a line on last month's garbage (made, recycled, burned, buried, sent away, left
  over, how full the landfill is) that turns red when garbage lies in the streets, and its small map can show
  garbage.
- A city opens with the garbage the game saved in it and saves it back in the same place.
- **Garbage lying in the street** takes land value down by the game's formula
  ([`LAND-VALUE-NOTES.md`](LAND-VALUE-NOTES.md)), adds the game's `StandingGarbageFactor` to the aura
  ([`PARKS-NOTES.md`](PARKS-NOTES.md)), and adds up to 8 to the square's water pollution
  ([`WATER-POLLUTION-NOTES.md`](WATER-POLLUTION-NOTES.md)).

**There is no garbage department in the budget, and there is none in the game.** Garbage buildings have a price and
no upkeep (`SC3BudgetLayer.ini` and `SC3Tune.ini` give them none, and the play-through's Query windows on them show
no "Monthly Cost" row). The money in garbage is the price of the buildings, the deals and the ordinances.

## From the game's files

- **`SC3Pollution.ini`, `[AgentIDModifiers]`**: `kind = air:reach,water:reach,garbage`. The third is what one tile
  of an occupied building of that kind makes in the game's garbage month, in units of a tenth of a ton:

  | Kind | Light | Medium | Dense |
  | --- | --- | --- | --- |
  | Residential (3100 to 4700) | 4 | 28 | 60 |
  | Commercial (5100 to 6700) | 8 | 28 | 60 |
  | Dirty industry (8100, 8300, 8500) | 8 | 28 | 60 |
  | Clean industry (8700, 8900, 9100) | 4 | 28 | 60 |

  Farms 8, a recycling center 8, power plants 50, the city's own buildings 30 to 144; incinerators, Waste to Energy
  plants and the landfill 0. The landfill's own line is `75:10,100:15,0`: air pollution 75 over 10 tiles and water
  pollution 100 over 15 from every heap.
- **`SC3Pollution.ini`, `[TuningParameters]`**: `UpdatePeriod=30` (the garbage month is 30 days),
  `GarbageAbductionAmount=5000` (what vanishes), `GarbagePollutedThreshold=1`, `MaxGarbagePolluteForUI=30000`, and
  the ordinances' percentages: `TrashPresortOrdEffect=3`, `TireRecyclingOrdEffect=3`,
  `BackyardCompostingOrdEffect=2`, `PaperReductionOrdEffect=2`, `IndWasteDisposalOrdEffect=5`,
  `LandfillGasRecoveryOrdEffect=3`.
- **`SC3Tune.ini`**: `[Incinerator] OptimalGarbageCap=1500, MaxLifespan=960, DeclineAge=768`;
  `[RecyclingCenter] OptimalPopServed=50000, OptimalPctReduction=45, MaxLifespan=900, DeclineAge=810`;
  `[LandfillZoneDeveloper] LandfillDecayRate=490`.
- **`SC3PowerLayer.ini`**, `[WasteToEnergyPowerPlant]`: `OptimalGarbageCap=1750`, a life of 840 months declining from
  672, 15 percent either way, and 5,000 MW-h a month.
- **`NeighborDeals.ini`**: the garbage deals' settings ([`NEIGHBOR-NOTES.md`](NEIGHBOR-NOTES.md)).
- **`SC3LandValue.ini`**: the landfill takes 80 from residential land value, 60 from commercial and 20 from
  industrial around it, and `GarbagePolluteFactor=0,-400000,0`. **`SC3Aura.ini`**: `StandingGarbageFactor=20`.
- **`SC3BudgetLayer.ini`**: recycling center $5,000, incinerator $7,500, Waste to Energy plant $25,000, landfill zone
  $50 a tile. **`SC3BuildingLayer.ini`** has stand-in pictures ending `:G` for small lots "with accumulating
  garbage" (10005 and 10028); **`Occupant.ini`** has a garbage truck (11506) and a recycling truck (11507).
- **The units.** The Query window's 4,500 Tons/Month for an incinerator is its 1,500 a day for 30 days in tenths of
  a ton; 5,250 for the Waste to Energy plant is 1,750 the same way. A full landfill tile, 32,767 units, is 3,276.7
  tons.

## From the game's code

Read from the disassembly of `Apps/SIMECO.DLL` (the pollution layer), `SIMRCI.DLL` (the landfill) and `SIMMISC.DLL`.
Addresses are as loaded at 0x10000000.

- **What is made** (`SIMECO.DLL` 0x100095e7). The layer keeps one number for every square of four tiles. Each
  occupied building adds its kind's figure to the square of every tile it covers.
- **The day** (0x10008249). The pollution layer's day takes the next squares of 2 x 2 tiles from its shuffled list
  (a thirtieth of the map a day). At a square's turn its water and air move, and its garbage is dealt with there and
  then, in this order:
  1. A tile that is not landfill (zone 17) but is still marked as landfill in use loses its mark, and the
     landfill's free room loses 32,767.
  2. Trash Presort and Tire Recycling, when in force, each take their percentage off the square's figure (a 16-bit
     number; `g += g * percent / -100`, in whole units).
  3. For each tile that is not landfill, in the order of the four tiles, with `count` the tiles of the square that
     are not landfill: the ordinance of its kind of zone takes `g * percent / (100 * count)` off the square's figure
     (Backyard Composting on light and medium residential, zones 1 and 2; Paper Reduction on commercial, 5 to 7;
     Industrial Waste Disposal on industrial and seaport, 9 to 11 and 15), so the second tile's share already counts
     the first tile's ordinance. The tile's share is the figure over `count`; the recycling centers take
     `round(share x rate)`, half a unit less past the square's first tile (`fVar3 -= 0.5` when the product is over
     0.5), rounded half to even as the x87 does; what lies on the tile is added; the tile is cleared and the sum got
     rid of. What is left lies on the tile, at most 32,767; anything above that goes to wait in the landfill. On a
     landfill tile Landfill Gas Recovery takes its percentage off the square's air pollution.
  4. Garbage lying on a tile adds `lying x 8 / 32,767` to the square's water pollution.
- **Whole numbers.** All of it is whole-number arithmetic on a 16-bit figure, so **small squares lose nothing**:
  four small homes make 16 units and 3 in 100 of that is nothing. Composting, which is for the two lighter kinds of
  home, takes nothing off anywhere (four medium homes make 112, and 2 in 100 of a quarter of that is nothing). In
  Farmsville Trash Presort takes 1.2 in 100 off, not 3. Paper Reduction and Industrial Waste Disposal take next to
  nothing; Trash Presort and Tire Recycling about 1 in 100 in a small town and nearer their 3 in a dense one.
- **Getting rid of it** (0x100094a2): the Waste to Energy plants, then the incinerators, then the landfill while it
  has room, then a neighbour that takes the city's garbage (any amount), then what is left of the month's
  `GarbageAbductionAmount` (5,000 units), which vanishes. Burners are filled one after another in the order of the
  city's list. A burner's room is 30 days of its setting less what it took this month (0x100013b3), so the burners
  fill square by square through the month; the count starts again at the turn of the month.
- **An incinerator's capacity** (about 0x10002353): nothing unless it is occupied, has power and a road; full until
  `DeclineAge`, then falling in a straight line to nothing at `MaxLifespan` ([`AGEING-NOTES.md`](AGEING-NOTES.md)).
- **Recycling** (0x10007fd4): a center needs power and a road; its percentage (45) and the people it serves (50,000)
  both fall in a straight line after month 810 to nothing at 900. Centers are counted until they serve the whole
  population, and the city's rate is the sum of `percent x served / 100` over `max(population, people served)`,
  worked out again at the turn of the month (0x10007a9e -> 0x10007fd4). The Query window's "Citywide Recycling
  Capacity" reads Adequate when the rate in whole percent is at least 45. "Milk Containers Processed" is the
  children of 0 to 4 in the residents layer ([`RESIDENT-NOTES.md`](RESIDENT-NOTES.md)) times the center's
  percentage.
- **The landfill only takes garbage in.** It counts what waits (+0xc) and its free room (+0x10, the room of the
  tiles marked in use); the room it offers is free less waiting (0x1000a344).
- **The landfill's pace** (`SIMRCI.DLL`). The zone layer's daily step (0x1003372a, called from its tick at 0x10031499
  on the same daily tick the pollution layer uses) visits `width x height / 30` tiles (worked out at 0x100316d4). The
  tiles come from a list of all tiles in an order made by chance (0x100318e8, 0x10031a78), gone through from end to
  end and then shuffled again. For each tile the step calls the developer of the tile's zone; number 17 of
  `[ZoneDeveloperDescriptions]` is the landfill's. So every tile has its turn once in 30 days, on a day made by
  chance.
- **A visit to a landfill tile** (0x10019de1), in this order:
  1. Whether the tile can be used (0x1001aa11, below).
  2. The rot (0x1001a549): `g -= max(1, round(g x LandfillDecayRate / 10000))`: 32,767 becomes 31,161, then 29,634,
     28,182, 26,801. A tile that reaches 0 loses its heap and is taken off the list of starts. The free room grows by
     what rotted.
  3. The tile's in-use mark is set or cleared (0x1001accb), and its room (32,767 less what it holds) is added to or
     taken from the free room.
  4. If garbage is waiting and the list of starts is empty and the tile can be used, a start is made (0x1001a447):
     the developer asks the zone layer for the rectangle of landfill around the tile, which must be at least 2 tiles
     each way, and takes its middle, `x0 + (x1 - x0) / 2, y0 + (y1 - y0) / 2` in whole numbers.
  5. For each start in turn, while garbage waits: the landfill the start belongs to is marked out (0x1001a900, tiles
     of zone 17 side by side), and the next tile with room is taken from 0x1001a62f: the start itself, then the
     square ring at distance 1 around it, then at 2 and so on. Each ring is gone through down its west side
     (`x = cx - r`, y from `cy - r + 1` to `cy + r`), along the south (`y = cy + r`, x upwards), up the east and back
     along the north. A tile counts if it belongs to that landfill, is in use and has room. It is filled to the brim
     (`min(room, waiting)`) and gets a heap (10006) if it has none. The search ends at the first ring with no tile of
     that landfill.
  6. If garbage still waits after the last start and the tile can be used, another start is made around it.
  7. The heaps' pictures come from the landfill's tiling rules (0x1001a074): `Apps/Res/TilingRules/LandfillRules1.txt`
     to `LandfillRules6.txt` (72, 300, 300, 300, 300 and 107 rules) and `LandfillStartRule.txt` (one), loaded by the
     developer (0x100198b3) in the layout of the roads' complex rules: "1,256" opens a rule, "3,<direction>,<heap>"
     is a condition, "5,<direction>,<heap>" a write, a heap given as `id << 8 | quarter-turn` and a direction as in the
     complex rules (255 the tile itself, 0-7 the eight around it, 8-23 the ring two tiles out; table 0x10058340).
     The visited tile goes into a list at every visit, before anything is buried (0x10019e2c), and every tile
     buried into after it (0x1001adaa); the list is sorted by x, then y (0x10019dba), and a tile on it twice is
     gone through twice. So each landfill tile has its heaps looked at again once in 30 days.
     For each tile in that order the heaps within two tiles are gathered (0x1001a25d), each as its picture and its
     turn in its direction. The rules of set 1 are tried in the file's order, then set 2 and so on (0x100409eb); the
     first rule whose every condition finds that heap in its direction is used. When no set has one, or it writes
     nothing, the start rule is tried: four new heaps in a block of 2 by 2 (the tile, x-1, y-1 and the corner between)
     become 10007 turned 0, 1, 3 and 2. A rule's writes put a heap of that picture and turn on the tile in each
     direction (0x1001a186), in place of the heap there. Every condition asks for a heap, never for empty ground, and
     a rule writes only where it looked. The new heap is 10006 (0x2716) unturned; the rules make the rest: 10007,
     10009 to 10011, 10054 to 10057 and 18049, in four turns.
     Held against the game's saved cities: on 1,108 of the 1,110 heaps of the ten cities with a landfill no rule
     fits any more, so the game left each where its rules end (two in Moscow, at 2,39 and 3,39, would still change).
     An emptied Berlin filled again for a year by these rules shows the shares the game's cities show (10056 on
     about half the tiles, 10055 at every turn round it, the rest at the edges).
- **Which tiles can be used** (0x1001aa11): the tile has a landfill neighbour to the west or east and one to the
  north or south, and the tile on the corner between them is landfill too. That is: **a landfill tile is used only
  as part of a block of 2 by 2**. The tile and those neighbours must also pass a question to the zone layer
  (`[0x6c](tile, 10)`), and the tile a second one (`(x, y, 3, ...)`); they look like the road tests, but the
  functions behind them were not found.
- **A neighbour's garbage** comes a thirtieth a day. It is got rid of like the city's, and whatever finds no room is
  put to wait in the landfill all the same. The landfill then owes room (free less waiting is below nothing), and
  each tile visited while it owes takes part of the debt: its share of the square's garbage, or the whole debt if
  that is less (one unit if the square makes nothing). At the day's end what is still owed is got rid of where it
  can be, and the landfill keeps no more than 655,340 units of debt. Imports are burned first and then buried.
- **The books of the layer** (0x10007b5d): for each of the last 12 months, the sums of the days of what was made,
  imported, exported, recycled, burned by incinerators, burned for power and buried. The export figure is what a
  deal is billed on.

## From the game's saved cities

- **Where garbage is kept.** The pollution layer is the thirteenth object after the tile grid in a city (the eighth
  in a starter town; found as the first version-3 object after the grid that is long enough;
  [`SAVED-MAPS-NOTES.md`](SAVED-MAPS-NOTES.md)). It starts with 37 bytes, or with a label in files made by the
  terrain editor. Then: one 32-bit number a square holding the water's and the air's pollution and whether the water
  is salt ([`WATER-POLLUTION-NOTES.md`](WATER-POLLUTION-NOTES.md)); **a 16-bit number for every tile**, a tile's at
  `(N - 1 - x) * N + y`; 1,029 bytes of totals and the 12 months' books; a list of squares; the air and water figures
  of every square (32-bit); and at `4.5 x N x N + 1029` bytes after the tiles' numbers **a 16-bit number for every
  square of four tiles**, a square's at `(N/2 - 1 - x) * N/2 + y`: what it makes.
- **A tile's number**: the low 15 bits are the garbage on it, the top bit marks a landfill tile in use. So the same
  number is what a landfill tile holds and what lies in the street elsewhere.
- **What squares make** is what the rule above gives in 355,164 of 356,352 squares of the cities and scenarios that
  have run (99.7 in 100; no city under 98.6).
- **A heap stands on every landfill tile that holds something and on no other** (all 38 files, but for three tiles
  in Moscow and its scenario that hold garbage under something else). The ten heap pictures (10006, 10007, 10009, 10010,
  10011, 10054, 10055, 10056, 10057, 18049) are found at every level of fill, so they are looks, not levels, which
  the tiling rules pick by the heaps around: 10055 and 10056 are on 84 in 100 of Berlin's tiles.
- **Which landfill tiles are in use**: 3,442 of the 3,444 tiles the game marks are landfill-zoned tiles within 6
  tiles of a road, in a block of 2 by 2, or tiles that still hold garbage; the rule here marks 4 more. Tiles further
  from a road are not marked (Roadless Paradise has 9 zoned and none in use). Starter towns have none marked: they
  were saved before the game went over them.
- **The block of 2 by 2**: every one of the landfill tiles in use in the 38 files is part of such a block. The only
  landfill tiles outside one (Mount Herrang 28,7; Seoul 175,3 and 186,5) are not in use.
- **Reach**: tiles in use lie up to 6 tiles from a road, counting diagonal steps as one, in every city but Berlin,
  where one row of 14 tiles is 7 from its road and in use. In Seoul the hole of unused tiles in the middle of the
  landfill is exactly the tiles more than 6 from any road. Rail does not count (Roadless Paradise).
- **The order of the rings**, tile for tile, three times:
  - London, around 208,15: the ring's tiles in the game's order hold 17,931, 17,052, 17,052, 17,052, 17,052, 17,931,
    then 12,814 and 228. Six topped up, the seventh part filled, the eighth not reached.
  - Farmsville, around 21,165: the start and the first six of its ring hold 32,767, the seventh 28,651, the eighth
    nothing.
  - Seoul, around 191,13: the start and the first of its ring hold 19,826 and the second 19,120. An older fill
    reached the whole square of 11 by 11 around the start and stopped two tiles into the sixth ring, on its south
    side, where the order says it would (the west side of that ring is a road).
- **The middle of the rectangle**: London's landfill is 18 by 7 tiles and its fuller start, 203,15, is the middle as
  the code works it out; Seoul's 191,13 is too. London's other start, 208,15, is the middle of the nine columns east
  of 203, and the seven columns at the west end hold nothing: the landfill was most likely made bigger after it had
  started. Farmsville's start is one tile east of today's middle.
- **How full they are**: Farmsville 20%, Liverpool 54%, Berlin 43%, Madrid 68%, Moscow 89%, Mount Herrang 68%,
  London 4%, Frankfurt 0% (9 incinerators and 7 recycling centers take everything).
- **The rot bears out the pace.** Three cities with a landfill, no recycling and no growth to speak of hold 17.7
  (Mount Herrang), 18.0 (Liverpool) and 18.3 (Moscow) times what they bury in a month. A landfill losing 4.9 in 100
  once in 30 days settles at 20.4 months' worth; losing it once a year it would settle at 245 and all three would be
  full. Farmsville's tiles agree: the ones at 28,182 and 26,801 have rotted three and four times since they were
  full, while about 84,000 units came in (seven tiles topped up, two part filled), which at its 31,000 a month is
  under three months. The commonest figure on Berlin's tiles is 31,161: saved just after a visit.
- **No saved city has garbage lying in its streets.**
- **A burner's own figures** in the building list: an incinerator has its daily 1,500 (key `e352c57c`), what it has
  taken so far this month (`e352c57d`) and 45,000 (`e352c57e`); a Waste to Energy plant 1,750 (`a352179a`), its usage
  (`a352179b`) and 52,500 (`a352179c`); a recycling center 45 (`4352c330`) and 50,000 (`4352c331`).
- **The objects round the pollution layer**: the 660-byte object after it is the electricity chart (12 months by 10
  kinds of plant), and the 717-byte one before it the population and jobs histories.

What this means in play: a landfill is not a place that fills up for good. At 4.9 in 100 a month a full tile gets rid
of 160 tons a month, so 28 full tiles do the work of an incinerator, for $1,400 and no ageing. A city needs about 20
months' worth of landfill and never more, as long as it does not grow. A full landfill keeps taking what its tiles
rot away, so in a city whose landfill is full the garbage left in the streets is what the rot does not make room
for. The 500 tons a month that vanish may be why the play-through's town went nine years before its first landfill.

## From the recorded play-through

- A landfill is zoned in 1909 (part 2, 0:35, "$130") and has a heap within months; a second lot beside it in 1920
  has junk on it within a month (part 3, 3:00).
- The incinerator is built in 1921 for $7,500 (part 3, 4:10). Query windows on incinerators read 4,475 and 4,500 of
  4,500 Tons/Month, and a second one 0: they fill one after another. In 2003 three read 4,500, 3,780 and 0.
- A Waste to Energy plant: $25,000, 5,250 tons, 5,000 MW-h; "(Aging)" at 54 of 64 years with a capacity of 4,065.
- Recycling centers: $5,000, first offered in 1970, "Inadequate" and "Adequate"; jugs 6,576 to 20,158, and 2,491 at
  one 73 of its 75 years old (parts 19 and 20).
- The Waste Management menu lists Recycling Center, Incinerator and Waste to Energy Incinerator.
- Garbage deals are offered in the news ticker (parts 3, 5 and 21).

## From the manual

- A landfill is a zone, needs a road and no power, holds an amount for each tile, shows garbage piling up and
  decomposes slowly; it cannot be demolished while it holds garbage and can be de-zoned once empty (pp. 18, 47, 99,
  103). Cut its road and it empties itself.
- With nowhere to go, garbage piles up in the city, visibly, and cuts health and happiness (pp. 102 to 103).
- Exporting: the neighbour takes whatever the city's landfills and incinerators cannot, for a price by the amount,
  with a smallest fee even for none and a large penalty to cancel. Importing: a fixed amount each month for a
  payment (p. 104). The Neighbors window on p. 62 shows one: 4,500 tons at $8 for 100 tons, $360 a month.

## Estimates

- **Within reach of a road** is taken as 6 tiles, for landfill tiles, burners and recycling centers alike. In the
  saved cities landfill tiles in use lie up to 6 tiles from a road, and incinerators 5 tiles from one are burning.
  For a landfill tile the game asks its zone layer two questions that were not followed to their end.
- **Which tiles are marked in use**: a landfill tile in a block of 2 by 2 within reach of a road, or one that still
  holds garbage, as the saved cities show, not the two zone-layer questions the game asks.
- **The rectangle around a tile**: the tile's row of landfill, and the rows above and below for as long as they are
  landfill from end to end.
- **The start of a landfill read from a file.** The list of starts was not found in the file, so each landfill gets
  one start: among its fullest tiles (within one month's rot of the fullest), the one from which the most tiles in
  the game's order are as full. That gives 21,165 in Farmsville, 203,15 in London and 191,13 in Seoul. A landfill the
  game filled from two starts (London) goes on from the fuller one.
- **What waits, and the landfill's free room, after opening a city.** The file keeps both (the landfill object's +0xc
  and +0x10); where in the file was not found. A city opened here starts with nothing waiting and the free room of
  the tiles marked in use.
- **The first month after a city is opened** is part of a month: its figures are the sums of the days that were run.
  Until the first month is closed, a city just opened (or a deal just begun) reads the figures of a month worked out
  at once (`garbageMonth()`, which changes nothing).
- **The bounds on the landfill's room** (+0x24 and +0x28 in 0x1000a344) were not read; the room is free less waiting
  with no bound.
- **The order of the layers' days**: the pollution layer's before the zone layer's.
- **Heaps and litter marks.** The game's developer puts a heap on a tile when it buries garbage there and takes it
  away when the tile rots to nothing; so does the port. A filler's litter mark follows its tile as soon as the
  square's turn writes the tile's garbage (the game does it at the zone developer's next visit, a few days later at
  most), so the mark and the garbage never disagree.
- **The heaps of a landfill do not burn.**

## Not built

- **Garbage and health**: the manual's "cuts health"; garbage in the streets does not change the residents' health
  here ([`RESIDENT-NOTES.md`](RESIDENT-NOTES.md) has what does).
- A burner's and a recycling center's own saved figures are not updated in the file.

## How it is put together

- `src/sim/utilities/garbage-pass.js`: the day. The pollution pass calls `garbageDayOpen()`, `garbageSquare()` for each
  square (after its water) and `garbageDayClose()`; `garbageDispose()` gets rid of a tile's garbage in the game's
  order; the zone pass hands landfill tiles to `landfillVisit()`, which rots, marks and buries (`buryWaiting`,
  `buryFrom`); `garbageClose()` turns the month's sums into `sim.trash` at the turn of the month; `heapUp` and
  `heapGone` put heaps up and take them away, `heapTiles()` gives them their pictures by the tiling rules; `landfillReread()` after writing tiles' words.
- `src/sim/utilities/garbage.js`: `garbageMonth()` works out a month's figures without changing anything;
  `burnerRoom()`, `recycling()` and `recyclerFigures()` are what the windows ask; `lyingAt` and `heldAt` read a tile.
- `src/sim/utilities/landfill.js`: `landfillState()` and `landfillNow()` say which tiles take garbage and how full they
  are; `landfillBlock()` is the rule of the 2 by 2 block; `landfillRing()` the game's order; `landfillMiddle()` finds
  a new start and `landfillStartsOf()` the start of a landfill read from a file.
- `src/assets/assets.js` reads the tiling rules into `assets.landfillRules`.
- `src/city/city.js`: `garbageWord()` and `setGarbageWord()` read and write a tile's number in the file's own
  bytes.
- `src/sim/tuning.js` reads the garbage column and the settings; `src/sim/city-hall/ordinances.js` gives landfill gas
  recovery a group of its own (`landfillAir`), which `survey.js` applies to heaps only.
- `src/edit/land.js` and `editor.js`: the bulldozer leaves heaps alone and does not charge for them.
- `src/query/query.js`, `src/ui/budget.js`: the windows.

## Checked

- `checks/checkgarbage.mjs`: the settings; every city, scenario and starter town (38 files) against the game's
  own figures as listed above, with the rule of the 2 by 2 block; whole months in Farmsville (all of it buried, the
  rot, what the landfill holds and what waits adding up day by day), Frankfurt (recycled a little under the rate:
  30.3 in 100 against a rate of 32.4), London and Europolis; the order a landfill fills in (the rings, the starts of
  Farmsville, London and Seoul, an empty landfill starting from its middle, a strip one tile wide); a full landfill
  (what is made, got rid of and left adding up), an export that clears the streets and an import that comes a
  thirtieth a day; the ordinances; the Query rows; the bulldozer and the zoning tool; the tiling rules (the game's
  heaps are where its rules leave them, and an emptied Berlin filled again gets the game's pictures in its shares).
- `tests/garbage.mjs`: the budget window's line and map, the Query window on a heap, an incinerator and a
  recycling center, heaps appearing, garbage left in the streets and taken by a neighbour.

## Open questions

- The two questions the game asks about a landfill tile's road, how it cuts the rectangle around a tile, where a
  saved city keeps its list of starts and what waits.
- The two heaps in Moscow (2,39 and 3,39) that a rule would still change.
- Where the garbage trucks drive in the game ([`LITTER-TRUCKS-NOTES.md`](LITTER-TRUCKS-NOTES.md)).
