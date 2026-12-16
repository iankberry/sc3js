# The zone developers

The game's own zone developers, read in `SIMRCI.DLL` with sc3kre's notes
([`re/analysis/ZONE_REDEVELOPMENT.md`](https://github.com/nanofives/sc3kre/blob/8004598/re/analysis/ZONE_REDEVELOPMENT.md),
`BUILDING_PICK.md`, `LOT_SHAPES.md`; the same DLL build, so their addresses open directly).

Each section says where it comes from: **the game's code**, **the game's files**, **the game's saved cities**, **the
longplay**, or **an estimate**. The short version: once every 30 days the game looks at every tile of the map, in a
shuffled order. On empty zoned land with demand, power and a road it begins a lot at once, no chance drawn, until the
lots begun this pass have supplied as much as the demand bar asks for. A lot under construction is finished at three
looks in four (fewer for a wider lot). An occupied building is abandoned by a chance when it lacks power, a road,
water it needs or a trip that arrives, or when demand is below nothing; otherwise it may be rebuilt richer, denser or
for no reason at all. An abandoned building is filled again or built afresh at the next look where nothing keeps it
empty.

## What the port does

- **One look at every tile a pass.** The game hands its zone developers W x H / 30 tiles a day, every tile once in a
  shuffled order, so a pass over the map takes 30 days (a few tiles more where W x H is not a multiple of 30). A
  building is looked at on its first tile.
- **New lots without a chance.** An empty zoned tile with demand above nothing, power, a road within reach and a land
  value some class of the zone is built for begins a lot then and there. The class is the one built for the highest
  land value this land has, and only a class of the least density where water does not reach.
- **The pass's cap.** A lot is begun on empty land only while this pass has not yet supplied what the bar asks for.
  Every building put up, taken down, abandoned or occupied again adds or takes its supply to that figure: the
  valve's figure a tile from `SC3ValveLayer.ini` (23 residents for a cottage, 18 jobs for a small shop), times its
  tiles. The figure starts from nothing at each pass. This is what holds a new town to a few lots a month.
- **The lot.** From the tile the block grows a column left or else right, then a row up or else down, while every
  tile of the new line is of the same zone and height, has power, a road in reach and enough land value, and is empty
  or holds a filler, an abandoned building or the building being replaced. Up to four of the zone's developer rules
  are tried on it, at random, each once. A block rule wants a share of demand (2, 10 or 25 in 100 of the bar's top)
  and a block of at least its smallest side, cuts the block to its largest side (3 for light zones, 4 or 6 for
  denser), keeping the end with more road beside it, and fills it tile by tile, column by column: a building by its
  chance (33 in 100 for light homes, 50 to 80 for denser), else a filler. The corner rule fills what its corner pieces
  leave the same way, by its own chance.
- **Construction.** A lot under construction with power and a road is finished at a look by 75 in 100 divided by its
  side: three looks in four for a lot one tile wide, three in eight for two.
- **Abandonment**, in the game's order:
  - without power, without a road within reach, after a trip that failed, or without water for a class denser than
    the least: by `NoServicePercentage` over its side, a look (homes 15 in 100, shops 35, industry 30; farms go on);
  - with demand below nothing: by (what this pass has not met) over its side, in 2,000;
  - on land worth less than half what its class is built for: at once (the game's picker of a cheaper class always
    gives nothing, so `LowerLandValueRedevelopmentPct` never comes into play).
- **Rebuilding**, only with demand above nothing: to a richer class where the land has risen to one (30 in 100 a
  look); with water, to a denser class, tried more often the higher demand stands (demand in 2,000 over the side),
  then 30 in 100; and failing both as the same class for no reason (`AnarchyFactor`: 3 in 100 a look for homes, 1 for
  shops and industry).
- **Abandoned buildings** come back at the next look where there is power, a road, a last trip that arrived, demand
  above nothing and demand still unmet this pass: the same class moves back in, another class (the land or the water
  has changed) is built afresh. A lot under construction of a class the zone no longer builds is cleared. The last
  trip is the city file's (read on opening, written on saving: [TRIPS-NOTES.md](TRIPS-NOTES.md)), and an abandoned
  building goes on making trips, so one with no trip on record learns at its next visit whether it can get anywhere.
- **Farms** are industry's own: a farm in air or water fouler than the game's limit (451) is taken away, and one on
  land worth too little too.
- **Radioactive land** (`RADIATION-NOTES.md`): a building in use there is abandoned at once and nothing is begun
  there.
- **Make Historical.** The flag `0x200` the developers test is Make Historical, honoured with the reason each look
  answers with (`docs/ui/QUERY-ROWS-NOTES.md`).

## How it was checked

- `checks/checkdeveloper.mjs`: the rules' numbers and the developers' figures as the game's files give
  them; Farmsville run for four passes and watched from inside (every tile looked at once a pass, a lot begun on empty
  land only while the pass has demand unmet, the demand met always the supply begun, filled again and lost since the
  pass began, a lot one tile wide finished at 402 of 547 looks (0.73), two wide 14 of 38); the figure each saved city
  keeps (25 of 38 keep one).
- `checks/checkdeveloper.mjs` part 6: the corner rule fills by its own chance (50 for the rich medium homes, 40
  for the rich shops), and two-tile buildings are drawn beside the fillers in 300 rich blocks of each class; the
  fillers' share of these classes' tiles in the game's cities is printed beside it (46%, 33%, 40%).
- `checks/checksim.mjs`: a new town on Bonn grows its first lots 30 days in and shows 322 people on 1 March 1900,
  1,127 on 1 April, 2,139 on 1 May, 2,829 on 1 June. The longplay's town shows 71 on 3/1, 677 on 4/4, 1,112 on 5/4
  and 2,048 on 6/19: this one runs a few weeks ahead (it is four times the zoned land, and the longplay's first
  valves are not known), then gains about as much a month. A power cut takes it from 5,336 to 3,151 after three
  passes and 759 after a year; with the plant back it is at 5,359 a year on. Two dozen industrial buildings abandoned
  by hand with demand for industry are all occupied again two passes on.
- `checks/checkwater.mjs`: without water the denser homes are abandoned a few a pass and built afresh as the
  smallest kind; all 17 had gone a year on, and 16 denser buildings stood a year after the water came back.
- `checks/checkvalue.mjs`: no occupied building stands on land worth less than half its class (0 of 617 after
  Suburbia's two years with parks).

The checks' bounds follow the game's code: a lot may have holes (the block fill skips tiles out of a road's reach and
tiles a building does not fit), lots started on a day may be finished the same day (a building whose first tile comes
later in the day's walk), a power cut empties a town over months and not in two, abandoned buildings with demand come
back at once, and Farmsville's bars are taken over the second year (they swing more, as a pass's worth of lots is
begun at a time).

## Where it is

- `src/sim/growth/developer.js`: the pass (`zoneDay`), the look at a tile (`zoneTile`), the pickers, the lot
  (`developLot`, `buildableRect`), the rules (`applyRule`, `fillBlock`, `cornerLots`, `rowHouses`, `largeLot`,
  `threeLot`, `farmLot`, each fixed layout's family sorted by `rowPlaces`, `largePlaces`, `threePlaces`, `farmPlaces`),
  `placeBuilding` and the demand met (`fillDemand`).
- `src/sim/growth.js`: a draw by weight, and `setState`, which also changes the demand met.
- `src/sim/tuning.js`: `tuning.rules` (the rules of each zone with their families and numbers) and
  `tuning.developer` (each developer's figures).
- `src/city/city.js`: `filledDemand()`, the figure a saved city keeps.

## The game's code (SIMRCI.DLL)

| What | Address |
|---|---|
| The day's share of the pass, W x H / 30 tiles; the walk; the end of a pass | `0x100314f0`, `0x1003372a`; reshuffle `0x100318e8` (Fisher-Yates `0x10033d91`); `0x10033897` zeroes the demand met |
| The residential developer's look at a tile; commercial; industrial with farms | `0x10028f12`; `0x1000fd53`; `0x10017fc0` |
| Pickers: new class, richer, cheaper (always 0), denser | `0x100295dc`, `0x1002971a`, `0x100297fb` (industrial `0x10018e45`), `0x100298af` |
| Develop: the buildable block, then up to four rules at random | `0x10029666`; ZoneLayer `FindBuildableRect` `0x100332e4`, its tile test `0x10033368`; `0x10029962` |
| The block rule; the same without the road test; corners | `0x10020762`; `0x10026b01`; `0x10027699` (its strips `0x10027bcc`) |
| The row houses: the family sorted by layout flags, the check of its places, the rule | `0x10029dea`, `0x1002a0bd`, `0x1002a1af`; a road in reach of a tile: ZoneLayer slot 27, `0x100330b7` |
| Road along a side (transport pieces on the line outside it) | ZoneLayer `0x100331a1` |
| The large lot: its family's loader, the check of it, the rule; a piece put up | `0x10011078`, `0x100114be`, `0x10011721`; `0x100133ac` (state 4, turned 0 or 180 degrees) |
| Three of a kind: its family's loader, the rule, its three layouts | `0x100124e6`, `0x10012661`; `0x10012715`, `0x10012ab3`, `0x1001305a` |
| A rule's reach for a road test, set as each rule is added to its developer | rule `+0x10` (`0x10029d3c`), from the developer's MaxDistFromTransport (`0x1000fb03` for shops) |
| The farm: its family's loader, the check of it, the rule; the rule's figures where SC3Tune lacks them | `0x1000138f`, `0x10001572`, `0x100015ab`; `0x100571d0` to `0x100571dc` (8, 18, 450, 450) |
| Industry's picker of a new class; where farms may go; asked again without farms; after a farm the block refused | `0x100188d3`; `0x100180db` (MinAg figures `0x100576fc`, `0x10057700`); `0x10018212`; `0x10018cb0` |
| The picker's chances: farms, then the ordinances' points (defaults the settings replace) | `0x100576f8`; bytes `0x1005770c` to `0x10057717` |
| Re-post of a building (a new occupant in the new state) | `0x10029a38` (industrial `0x100191fe`), ZoneLayer `PlaceBuilding` slot 25, `0x10032dfc` |
| The demand met: `GetFilledDemand`, `AddToFilledDemand` (no caller found) | ZoneLayer slots 30 and 31, `0x100336fc`, `0x10033711`, a map of valve to figure |
| What changes it: a building added or taken away, in state 1 or 4, by its supply times its cells | `0x10032ca9`, through the occupant notices at `0x10032dd5` (added) and `0x10032de6` (taken away) |
| Construction, no service, the developer's figures | `DAT_1005801c` (ConstructionTimeFactor), `DAT_10058014` (homes' NoServicePercentage), `DAT_1005753c` (shops') |
| The trip result the developer reads | SimTransit.dll `0x10006965` (a bit grid of tiles: none tried, arrived, failed); an abandoned building is filled again only on 0, arrived (`0x100292ef`) |

The map `GetFilledDemand` reads is the zone layer's at `+0x2b8` (the interface it is called through sits at `+0x10`,
so `+0x2a8` there). The notice of an occupant added or taken away walks that map and adds, for each valve, the
building's figure for it (through the object at `+0x268`, `vt+0x1c`) times the product of its two sides, negated for
a building taken away, and only for a building in state 1 (occupied) or 4 (under construction). A change of state is
a taking away and a putting up (sc3kre measured the re-post: always a new object). So the figure counts what the
pass has begun and filled again, less what it has abandoned and cleared. sc3kre saw it follow the industrial valve in
Berlin (-1,602 to -1,687 against a bar of -1,680) and took it to be written elsewhere; it is this.

## The game's files (SYS.PAK)

- `SC3Tune.ini [ZoneDeveloperRules]`: smallest side, largest side, demand wanted (percent of the bar's top), chance of
  a building: `a22653c0` 1,3,2,33; `222c9d00` 1,4,10,50; `822c9d13` 1,6,25,66; `422b55f2` 1,3,2,33; `822c9d24`
  1,4,10,50; `c22c9d34` 1,6,25,60; `422c9d52` 1,3,2,50; `622c9d42` 1,4,10,40; `822c9d62` 1,6,25,80; `e2d3fd92`
  1,7,5,35; the farm `a2c1eda3` 8,18 and its pollution limits 450,450.
- `SC3Tune.ini [ResidentialZoneDeveloper]` and the others: NoServicePercentage 15/35/30, MaxDistFromTransport 3/2/4,
  ConstructionTimeFactor 75, HigherLandValueRedevelopmentPct 30, LowerLandValueRedevelopmentPct 30/30/10 (never
  used), HigherDensityRedevelopmentPct 30, AnarchyFactor 300/100/100; farms MinAg 450, MaxAg 451, PctChanceAg 90.
- `SC3ZoneLayer.ini [ZoneDeveloperRules]`: each zone's rules and the building families each builds from;
  `[ZoneDeveloperDescriptions]`: each zone's classes and the land value each is built for.
- `SC3ValveLayer.ini [AgentValveEffects]`: the supply a tile of each class gives its valve.

## The game's saved cities

Each keeps the demand met for valves 3000, 5000 and 8000 at `gridMark + 16 + 2 x N x N`: a count, then pairs of valve
and figure. 25 of the 38 keep one. Small figures are whole lots: in the sea and air tutorial 46 for homes (two
cottages at 23), 18 for shops (one small shop) and 57 for industry (three small works at 19). The figure is read
(`city.filledDemand()`) but not used: a city starts on a new pass with nothing met, as sc3kre's run of Berlin did
(it abandoned industry from the first day, which it
could not have done with the saved -2,189 against a bar of -1,680).

## Estimates

- **Where a lot may go.** The tile test reads a byte of the zone layer at `+0x258` against the seed tile's; taken as
  the land's height. Tiles must also be flat and dry here, which the game's test does not show (the port cannot
  draw a building on a slope).
- **A road along a side** counts road tiles beside it, not every transport piece.
- **Industry's richer and denser pickers** were not read: they keep to the lot's group (farm, clean, dirty).
- **The corner rule** (`222c9d00`, `622c9d42`) puts a large building in each corner with road along both sides, then
  a strip beside it (`0x10027bcc`): 4 in 10 a row on the block's inner side across its depth, 4 in 10 a column
  across its width, else none; one filler is drawn for the whole strip and put up on each of its tiles still free
  where it fits in the block. The rest of the block is then filled as the block rule fills it, a building of the
  family (any size) by the rule's fourth number (50 in 100 for homes, 40 for shops) and else a filler: that part is
  the game's code (`0x1002713c`, `0x10027699`; sc3kre `BUILDING_PICK.md`). The rule builds the medium homes (3700,
  3900, 4100) and the shops 5700 and 6100, so these classes grow mostly as two-tile buildings among their fillers, as
  in the game's cities (46% of the rich medium homes' tiles fillers there). The fixed layouts (the row houses, the
  large lot, three of a kind and the farm) are read (below).
- **A member is drawn by its weight** in the family. The game's rules draw an index into their lists at random
  (`RandomUint32Uniform`); the farm's and three of a kind's loaders put a member in their lists as many times as the
  family gives it, the large lot's once whatever its weight; the block rules' loaders are taken to do as the farm's.
  The row houses' and the large lot's families weigh every member 1, so it makes no difference there.
- **Short of power**, no lot is begun while the city uses more than it makes; the game was not seen to do this.
- **A filler's last trip.** Fillers make trips ([TRIPS-NOTES.md](TRIPS-NOTES.md)), but a filler is taken here as
  having had a trip that arrived; the game keeps the result for the tile, fillers included.
- **A city starts on a new pass**, the walk shuffled afresh at each pass.
- **The demand met** counts only what the developers do (and the hand-made changes of the checks); a building the
  player puts up or bulldozes, or one a fire takes, does not change it here.
- **A building's anchor** is taken as its corner of least x and y.

## The row houses

The rule `61f44687` (`0x1002a1af`) builds only the medium homes 3900, from family 1. Its loader (`0x10029dea`)
sorts the family by each member's layout flags (property `0xca`): a 2 x 2 member with bit 1 goes in the top left
corner (least x and y), 2 the bottom right, 4 the bottom left, 8 the top right; 0x10 along the top edge, 0x20 the
left, 0x40 the right, 0x80 the bottom; a 1 x 1 member with 0x100 (a filler) in the middle. A place left empty takes
its opposite's members (`0x1002a0bd`); a family short of both, or of middle pieces, is left out, and the rule then
finds nothing to build. In the game's family 1, Pinky's Plaza (`0x8c`, flags `0xff`) may stand anywhere on the rim;
Middletown Row Houses and Brownstone (`0x480`, `0x680`) only along the bottom, Kevin Way Row Houses and Row House
(`0xa40`) only along the right; Concrete and Trees and Lawn in Concrete in the middle. So the top and left edges are
always plazas.

- **The block**: the rule asks the demand to be at least a fiftieth of the bar's top (net x 50 / top >= 1), the block
  6 or more each way and even each way (an odd side refuses it, it is not cut), then cuts it to 8 from its first
  corner (least x and y).
- **The corners**, in the order top left, bottom right, bottom left, top right: each 2 x 2 goes up (state 4, turned
  0) if the two tiles of it beside the block's corner have road in reach. The zone layer's test (`0x100330b7` with 0)
  looks for any transport piece among the eight tiles round a tile; the page takes a road at a distance of 1
  (`roadDist <= 1`). A corner counts as up when its building was put up.
- **The edges**: between two corners up, 2 x 2 buildings along the edge they share, two tiles apart, from the edge's
  own list, each drawn afresh.
- **The middle**: with all four corners up, a garden on every tile two or more from the rim, put up at once (state
  1, through the zone layer's other placing slot, `vt+0x64`).
- The rule has taken the lot when any corner went up; with none, it has not.

Built in `rowHouses` and `rowPlaces` (`sim/growth/developer.js`); `checkdeveloper` part 7.

## The large lot

The rule `e22f4a83` (`0x10011721`) builds only the rich homes 3500, from family 10: a house in a fenced garden. Its
loader (`0x10011078`) puts each member in one list by its layout flags, once whatever its weight:

- a one-tile member with a corner bit in that corner's list (1 top left, 2 bottom right, 4 bottom left, 8 top
  right), and nowhere else;
- else a member with 0x100 inside the fence, of any size: with 0x400 the common inside piece (the lawn), without it
  the rare one (the tennis court, the pool);
- else a one-tile member with an edge bit along that edge (0x10 top, 0x20 left, 0x40 right, 0x80 bottom): the
  edge's common piece where it also has the edge's mark (0x400 for the top and bottom, 0x800 for the left and
  right), its once-only piece where it has not (the gate, the garage, the fence's corner posts);
- else a member of three tiles a side or less is a centre building (the six houses).

An empty list takes its opposite's members and turns them half round (`0x100114be`): top left and bottom right,
bottom left and top right, left and right, top and bottom, for the common and the once-only pieces alike. In family
10 only the bottom right and top right corners, the right and bottom edges have pieces of their own, so the fence's
top and left sides are its bottom and right turned. A pair both empty, or no centre or inside pieces, leaves the
rule no family.

- **The block**: the demand at least a tenth of the bar's top (net x 10 / top >= 1), the block 4 or more each way,
  cut to 6 each way from its first corner (least x and y).
- **The centre building**, drawn from its list, at a random place clear of the block's edges, under construction.
- **The corners**, in the order top left, bottom right, bottom left, top right: a piece where a transport piece lies
  within the developer's MaxDistFromTransport + 1 of the corner tile (`0x100330b7` with the rule's reach, which the
  developer sets to its MaxDistFromTransport; here `roadDist`), under construction, turned where its list was taken
  from the opposite one.
- **The edges**, left, top, bottom, right, each without its corners: every tile a piece, the common one, but for a
  draw in 100 under 20 at each tile until the edge's once-only piece has come up once. Under construction, turned
  as the corners are.
- **Inside**, every tile but the centre building's: an inside piece put up at once (state 1, not turned), the rare
  one at 5 in 100.
- The rule has taken the lot once the demand, the family and the block allow, whatever then fits.

The game's cities have the fence's sides turned about half the time and the lawns, pools and courts never, as this
gives. Built in `largeLot` and `largePlaces` (`sim/growth/developer.js`); `checkdeveloper` part 9.

## Three of a kind

The rule `630ea608` (`0x10012661`) builds the medium homes 3700, 3900, 4300 and 4500, from families 16, 28, 29 and
30: two or three copies of one apartment block. Its loader (`0x100124e6`) puts a one-tile member with 0x100 in its
layout flags among the fillers and a member of two tiles or more without it among the buildings, each as often as
the family gives it; a family short of either is left out.

The rule asks the demand to be at least a hundredth of the bar's top (net x 100 / top >= 1), draws one building,
then a layout by a draw in 100: under 33 the first, under 66 the second, else the third. A layout first tests the
block, then tries the four sides or corners starting from one drawn at random (0 the top or top left, then round by
the right), and is laid at the first where the road allows; with none the rule has not taken the lot. The road
along a side is counted as the game counts it (`0x100331a1`): road tiles on the line just outside the side, between
two tiles of the block. Everything is put up under construction; n is the building's side.

- **An L of three** (`0x10012715`): the block 2n or more each way. At a corner with road along both its sides for 2n
  tiles, the building in the corner and beside it along both sides; fillers on the n x n square inside the L.
- **A row of three** (`0x10012ab3`): the block 3n long one way and n + 1 the other. Along a side with road all along
  its 3n tiles, three copies in a strip n + 1 deep: against the top or right road the middle one stands against the
  road turned half round and the two beside it a tile back; against the bottom or left road the two beside it stand
  against the road and the middle one, turned, a tile back. Fillers on the strip's other tiles.
- **Two with a gap** (`0x1001305a`): the block 2n + 1 long one way and n the other. Along a side of 2n + 1 tiles with
  road on exactly 2n of them, the building at one end, the second turned half round at the other, a line of fillers
  between. A straight road along all 2n + 1 refuses it: that is the game's code, and in the game's cities the 24
  such pairs have road along 2n of a side in 15 and along all of one in none.

The game's cities hold all three: about 80 Ls, 200 rows (the middle copy turned) and the 24 pairs. Built in
`threeLot`, `threePlaces` and `THREE_LAYOUTS` (`sim/growth/developer.js`); `checkdeveloper` part 9.

## The farm and industry's picker

**Industry's picker** (`0x100188d3`) first picks a group, then a class of it:

- **A farm** if the zone's developer has farm classes (only light industry, 9300), the farm chance is above nothing,
  farms may go on the tile (its air and water no fouler than MinAgAirPollution and MinAgWaterPollution, 450 each,
  worked out by the caller at `0x100180db`) and a draw in 100 falls under the chance: PctChanceAg (90), less
  LawnChemBanOrdEffect with the lawn chemical ban, plus FarmersMarketOrdEffect with the farmers' market.
- Else **clean industry** with the "nerdz rool" cheat on.
- Else **clean industry** if a draw in 100 falls under its chance (the workers' education, 85 to 150 read as 0 to
  100, held between the year's two limits, plus eight ordinances' points); else **dirty** while 100 less the
  education's share less three ordinances' points is above nothing; else nothing (`ordinances.js`
  `industryChances`).
- Then, of that group's classes the land value and water allow (without water only those of the least density), the
  one built for the highest land value, the first of equals. **If none fits, the answer is nothing**, whatever the
  other groups would give. On empty land the developer then asks once more with farms left out, when farms might
  have gone there (`0x10018212`); and when a farm's block refuses it, it asks with farms left out and begins what
  comes unless that is a farm (`0x10018cb0`).

**The farm** (rule `a2c1eda3`, `0x100015ab`, family 25). Its loader (`0x1000138f`) sorts the family: buildings of
three tiles a side or more are farmhouses (the Barn), of two outbuildings (Farm House, Greenhouse), of one yard
pieces (Chicken Coop, Tool Shed, Silo, Windmill), fillers of one fields (Plowed Field, Wheat Field); without all
four the rule has no family (`0x10001572`). The rule's four numbers are SC3Tune's `8,18,450,450`.

- **The block** must be 8 or more each way. Every tile of the ring just outside it (rows above and below, columns
  left and right, not the ring's corners, nothing past the map's edge) must be unzoned or of zone 1, 5, 9 or 22.
- **Its four edges inside** (top, right, bottom, left, each without its corners): every tile's air and water no
  fouler than 450, and a count of the tiles with a transport piece among the nine round them (`0x100330b7`, here
  `roadDist <= 1`). One or two edges must have such tiles; none or three or more refuse the block.
- **Cut to 18**: a block wider keeps its right end if the right edge counted any, else its left; deeper, its top if
  the top edge counted any, else its bottom. The counts are not taken again.
- **The farmyard** goes against the edge that counted most (the first of top, right, bottom, left): against the
  top or bottom it is half the block wide (3 to 8) and a third deep (3 to 4) at a random place along it; against the
  left or right a third wide (3 to 4) and half deep (3 to 8).
- In the yard **the farmhouse** at a random spot; then five draws of an outbuilding at a random spot, put up where
  it overlaps nothing, until two are up; **a yard piece** on every tile of the yard still free. All under
  construction (state 4), not turned.
- **The fields** on every tile of the block still free, finished at once (state 1): a draw in 100 above 50 lays them
  column by column not turned, else row by row turned a quarter (rotation 1). One kind until a draw in 100 under 30
  after each, or a tile already taken, draws the kind again. Farmsville's fields are turned 574 of 1,193, its farm
  buildings never.

The game places through the zone layer with its own check of each spot; the page's `placeBuilding` refuses tiles off
the zone, sloped or wet. Built in `pickIndustry`, `industryGroup`, `farmPlaces` and `farmLot`
(`sim/growth/developer.js`); `checkdeveloper` part 8.

## What is not built

- The game's own cities saved mid-pass keep their walk position nowhere the port reads; the pass starts afresh.
- `LowerLandValueRedevelopmentPct`, which the game never uses either.
