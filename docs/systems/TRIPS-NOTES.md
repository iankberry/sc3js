# Trips: who makes them, how many, and the last trip from every tile

The game's own trip count, as `SIMCITY.DLL`, `SimTransit.dll` and `SIMRCI.DLL` have it: which buildings make trips,
on which days, how many are counted as traffic, and how the result of each tile's last trip is kept and read. It is
held against the traffic the game saved, and nothing in it is fitted. The walk itself, the costs and where a trip is
bound are in `docs/systems/TRAFFIC-NOTES.md`. Each part says where it comes from: **the game's code**, **the game's
saved cities**, or **an estimate**.

## Who makes trips: the game's test of kind

`SimTransit.dll` 0x1000532c walks up the tree of kinds (`CitySim.ini` [AgentTypeHierarchy]) from the building's
own kind (slot 0x10) through its parents (slot 0x28) and takes the first of these it meets:

| Kind                                                                                                      | Trips as                |
| --------------------------------------------------------------------------------------------------------- | ----------------------- |
| 3000 Residential                                                                                          | 0, homes (`r`)          |
| 5000 Commercial, 10000 Government, 12310 Airport, 12350 Spaceport, 18000 Landmarks                        | 1, shops (`c`)          |
| 8000 Industrial, 12330 Seaport                                                                            | 2, industry (`i`)       |
| 1001 Arcology, 11000 Military, 12005 Garbage, 12101 Power plant, 13000 City services, 19000 Business deal | 3, "mixed or all" (`m`) |

A building of none of these (a park, a pump, a station, a tree, a road piece) makes no trip (`traffic.js`
`TRIP_KINDS`, `tripKind`).

**The ports start trips.** The game's saved cities have last-trip bits (below) on 1,659 airport tiles (390 failed)
and 1,313 seaport tiles (202 failed). They also sit on 279 power plants (38 failed), 1,226 garbage buildings, 538
buildings of the city's services, 33 of government, 41 landmarks, 7 deals and 6 military bases. Every one of these is
a trip source (`checkquerywords` section 4: of 83,822 standing buildings with a trip on record in the game's cities
that keep traffic, none is left out; one Berlin building of kind 1000 holds bits from a building before it, and
ruins keep the bits of what stood there).

**The fillers.** The small buildings that fill a lot round its main one are buildings like any other to both
layers: the valve layer writes their tiles into its map, and the traffic layer's test of kind does not tell them
apart. They are visited and make trips.

## When and how often

1. **The clock's tiers** (`SIMCITY.DLL` `0x1000aa4d`). The simulator keeps its jobs in buckets: 3 daily, 4 weekly,
   5 monthly, 6 yearly. A job names its bucket as the bucket less one (2 daily, 3 weekly, 4 monthly). The weekly
   bucket runs when the day of the week comes round to Monday (`0x100096f0`), the same weekday rule the rewards
   use: a Julian day number that is a multiple of 7 is a Monday.
2. **The traffic layer's jobs** (`SimTransit.dll`). The city pass (`0x10009242`: three quarters of the traffic
   kept, the road crews' month) is monthly. The building visitors are weekly: sixteen of them, one for each of
   four kinds of building and each of four weeks of the month (StaticInit `0x10003ae8` makes them at
   `0x10003b8b`, each by `0x10009b78`).
3. **Which visitor a building gets** (`0x10005283`). When the layer is asked for a building's visitor it tests the
   building's kind (`0x1000532c`) and hands out the visitors of that kind in turn: a counter that goes 0, 1, 2, 3
   and round again, one step for each building. So a quarter of the buildings have each week.
4. **The visitor** (`0x100097b9`). It goes on only when `day of the month / 7` is its week, 0 to 3. A visitor
   whose week has not come does nothing. So trips go out on the Mondays from the 1st to the 27th of a month and
   on no other day, and **a building is visited on one Monday a month**. (The first week has six days, so one
   month in seven it has no Monday.)
5. **A visit** (`0x100097b9` into the issuer `0x10006fe3`). A number from 0 to 99 is drawn.
   - Over `TrafficTripThresholdPercent` (20): the building makes a trip only if its layer slot `vt+0x68` says it
     has never tried, and that trip is never counted. It only finds out whether the building can get anywhere.
   - 20 or under (21 times in 100): the building makes a trip, and if it is occupied (state 1: the visitor
     reads the state only here, at `0x1000991b`) a second draw counts it as traffic when it is at most
     `TripChanceCountingBase + TripChanceDensityMultiplier / 100 x b`, that is `30 + 0.5 x b`, cut to a whole
     number. The visitor is the same code for every kind, and the adder is per tile of the lot.
   - So a building abandoned or under construction is visited and makes its trips like any other, but none of
     them is counted.
6. **The byte `b`** is read for the building's tile from the demand valves' layer (`SIMRCI.DLL` `0x1002e9da`,
   the layer's `+0x38`): last month's map. The layer's monthly manipulator (`0x1002f5af`) writes this month's
   map as it goes over the buildings, and the month's end (`0x1002efe8`) makes it last month's. A tile's byte is
   what a tile of the building there supplies in residents, commerce and industry plus the jobs it has, each
   added in turn and held at 255. A light home has about 20, a medium one 70, a dense one 150; light shops
   and industry 20 to 40, medium 120 to 130, dense about 250. So a light home's trip is counted about 41 times
   in 100, a medium home's 66, and one from any dense building every time.
7. **Transit.** The visitor's flags: homes and shops may take the railway, a bus and the subway, by
   `TrafficUseMassTransitChance` (60); industry and the fourth kind may take the railway and nothing else, always
   (+0xc to +0xf).

## The fourth kind's trips

- **Where it goes.** The destination draw 0x100099f1 for the fourth kind is the residential one with its own
  figure: `rand(100)` under `FromMixedOrAll`'s first number (33 in `STTraffic.ini`) goes home, else to the shops or
  industry as the city's jobs are divided.
- **How far from the road.** The trip function picks the walking distance by kind (0x100075d6): homes +0xc5,
  shops +0xc6, industry +0xc7, anything else +0xc8, which is `TripMaxDistanceToRoadDefault` (5). The shuttle
  service ordinance adds its tile to all four (0x10008880 to 0x100088a1).
- **Where trips end.** Only the first three kinds, and only a building in use (0x100057f6, slot 0x54 = 1), mark the
  land round them as somewhere a trip may end (0x100055b1); the fourth kind marks nothing. So government and
  landmarks are ends for trips to the shops, as the airports and the Spaceport are.

## The valve map in a saved city

A saved city keeps both of the valve layer's maps at the start of its own object, three objects before the first
valve's: a header of 8 bytes, last month's map, this month's map (always empty in a file, since a city is saved
between passes), then six tallies. A row for each x from the far side back: the byte of tile (x, y) is at
`(N - 1 - x) x N + y` (`TRADE-FREIGHT-NOTES.md`, "The valve layer's map").

Made again from the buildings that stand, the map is the file's on 97 tiles in 100 over the 22 saved cities
whose valves have run: 98.6 in 100 in the middle city, 90.6 in the worst (Madrid, built on after its month's
end). `checks/checkdemand.mjs` holds this.

## The last trip from every tile

- **The developer's test (the game's code).** An abandoned building is lived in again (or built afresh) only where
  there is power, a road in reach, demand, and a last trip from its tile that arrived. The residential developer
  reads the trip result at `SIMRCI.DLL 0x100291d7` and goes on only on 0 at `0x100292ef`; the commercial and
  industrial developers are the same code. A tile where no trip was tried (2) is not enough
  (`ZONE-DEVELOPER-NOTES.md`).
- **The result (the game's code).** SimTransit keeps two planes of a bit a tile: whether a trip was tried, and
  whether it arrived (read `0x10006965`: not tried 2, arrived 0, failed 1). The writer `0x10006a72` marks every
  tile of the building's lot.
- **Saved (the game's code and saved cities).** The two planes are part of the traffic object the city file keeps
  (`city.js`, `trafficAt`), straight after its three shown planes: first "arrived", then "tried", each N rows of N
  bits, a row in 32-bit words, low bit first, written from the last row (`0x10004e98`), so a tile's bit is row
  N - 1 - x, bit y, as in the tile planes. In the game's 25 cities that keep traffic, 44,227 of 93,074 homes, shops
  and factories have a trip on record (all of them in the cities saved after a month of play, Berlin, Craterville,
  Farmsville, Madison, Sacramento, 94 to 99 in 100), 200 of them failed, and no tile is marked arrived without
  being marked tried. The layout is sc3kre's
  ([`re/analysis/formats/CITY_SAVE.md`](https://github.com/nanofives/sc3kre/blob/8004598/re/analysis/formats/CITY_SAVE.md),
  group `0x029ca804`), checked against those cities.
- **Why it matters.** Without the saved result a city opened again would have no trip on record, and since only a
  trip that arrived lets an abandoned building be lived in again, every building abandoned before the save would
  stay abandoned for good. A player's city run two months, saved and opened again: 51 abandoned, 27 of them with a
  trip that arrived on record; six months on, 20 still abandoned (not looked at one by one; the shops among them are
  on no power grid).

## "(No Access to City)"

Text 0x1b8 of the Query texts. The status slot of four classes asks the traffic layer (city slot 0x144) for the
building's tile (slot 0x68: 2 not tried, 0 arrived, 1 failed) and adds the status on 1, only for a building in use
(slot 0x4c = 1) and before its age, which it then leaves out:

- `SIMUTIL.DLL` 0x1000a6d9: the power plants (the class's other buildings, pumps and towers, make no trips);
- `SIMECO.DLL` 0x10001787 (the class with the burner's rows, 0x10001a22): the incinerator and the waste to energy
  plant; 0x10003779 (the recycler's rows, 0x10003a14): the recycling center;
- `SIMMISC.DLL`'s two Monthly Income bases (vtables 0x1003c868, 0x1003ca80): the paying deals.

The city's services make trips too, but their windows never say it. A heap on landfill makes trips and its window
never says it either (its status is "(Decommissioned)" from `SIMUI.DLL`).

## Held against the saved traffic

Each city with traffic is emptied of it and run for a year (`checks/checktraffic.mjs` section 3, which prints
the table), with the valve map as the file keeps it. Over all 25 cities with traffic the middle ratio of the port's
road traffic to the game's is **1.04**, every one within 0.6 to 1.7 times, the tile-for-tile correlation 0.48 in the
middle city, and the subway's use 0.44 to 1.03 times the game's (0.88 in the middle). Small towns are the highest
(A Better Betterfeld 1.58, Top of the World 1.57): a power plant's trips are a big share of a small town's.

The ratios from the trips of homes, shops and industry alone:

| City | Ratio | City | Ratio |
|---|---|---|---|
| Berlin | 0.76 | London | 1.07 |
| Craterville | 0.86 | Madison | 0.70 |
| Europolis | 1.23 | Madrid | 1.01 |
| Farmsville | 1.36 | Moscow | 0.78 |
| Frankfurt | 1.23 | Mount Herrang | 1.26 |
| Liverpool | 0.92 | Sacramento | 0.84 |
| Seoul | 0.69 | | |

Two more things in the saved files agree with Mondays:

- **Today less shown.** A saved city keeps what the game shows (last month's) and what stands today. Their
  difference is what the month's trips have added so far. In Madison and Moscow, saved before their month's first
  Monday, it is zero on every tile.
- **The month's total.** Dividing each city's month-so-far by what one counted trip adds here gives 0.15 to 0.43
  counted trips a main building a month. One visit, 21 in 100, counted 43 to 67 times in 100 by the map, with
  two to four buildings in all for each main one, gives 0.2 to 0.4.

### Why the fillers

That fillers make trips rests on three things, none of them the last word:

- **The code** does not tell them apart where it was read: the test of kind walks the building's kinds, and the
  valve layer's manipulator, which uses the same kind of test, plainly takes them (their tiles are in the saved
  map). One question was not read to the end: before the counting draw the visitor asks the building a yes or
  no (`vt+0x54`, which the building passes to its description, slot `+0x30`), and what a filler answers is not
  known.
- **The game running.** The sc3kre notes (`CAR_TRIPS.md`) counted the trips a running Berlin routes: 2,800 to
  4,200 a month at the four speeds, 79 in 100 of them building trips, so 2,200 to 3,300 a month. Berlin as saved
  has 3,465 occupied main buildings and 6,191 fillers. One visit a month at 21 in 100 is 730 trips without
  the fillers and 2,030 with them.
- **The saved traffic.** With one visit a month and the true map, homes, shops and industry come to 0.64 of the
  game's in the middle city (14 of 25 within 0.6 to 1.7) without the fillers, and 1.01 (25 of 25) with them.

## Estimates and open points

- **The order of the turn.** Which building gets which week depends on the order the game goes through its
  buildings, which is not known. Here it is the order of the city's list. The count is the same either way.
- **sc3kre's 51%.** The sc3kre notes say about half the building trips carry the flag that adds traffic. By the
  map, Berlin as saved gives 67 in 100. Its figure was taken in a running game; the difference was not run down.
- **A filler's last trip.** The zone developers take a filler as having had a trip that arrived
  (`ZONE-DEVELOPER-NOTES.md`). The game keeps the result for the tile, fillers included.
- **A new city** has an empty valve map until its first month closes, as in the game.
- **Ruins.** The game's cities keep trip bits on 13 ruins (destroyed or burnt). Whether the game's visitor goes to
  a ruin (its interface test at 0x1000980c, 0xc14f8955) was not read; the port makes no trip from one.
- **A deal that does not pay** (the classes outside the four paying ones) is not given "(No Access to City)": only
  the two Monthly Income bases were seen asking. Every deal with a trip on record in the game's cities is one of the
  four (`checkquerywords` section 5).
- **The passengers a fourth-kind trip adds at a station** use the building's workers from the valve table, as
  shops and industry do; the game's figure for a power plant was not looked for.
- **A building put up on a tile** takes nothing from the bits a building before it left there until it makes a
  trip of its own (the game reads the tile, so it would see the old result); only on opening a file does a
  building take the tile's bits.
- **Where trips end.** Only a building lived in is somewhere a trip may end; whether the game's destination search
  counts an abandoned building as somewhere to go was not read.

## What is built

- `city/city.js`: `valveMap()`, the file's own bytes of last month's map. `tripAt(x, y)`, `setTrip(x, y, ok)`,
  `tripBit(x, y)`: on opening, each building takes its first tile's result as `building.trip` (true arrived, false
  failed, left out when none was tried). On saving, a building whose `building.trip` differs from what the file says
  has it written over its whole lot; tiles with no building keep their bits, so a city saved unchanged is written
  back byte for byte (`checksave`).
- `sim/growth/demand.js`: `density(x, y)` reads the valve map; `densityMonth()` makes it again from the buildings at
  each month's end, so it is saved with the city.
- `sim/rules.js`: `tripDay(day, date)`, true on a Monday (`day % 7 === 0`) in the month's first four weeks
  (`TRIP_WEEKS`), and `tripWeek(date)`.
- `sim/transport/traffic.js`: `commute(week)` hands the weeks out in turn and visits the buildings of this one; with no
  week it visits them all (the checks use that). The counting draw is `30 + 0.5 x density`. Every kind in
  `TRIP_KINDS` makes trips; fillers, abandoned buildings and lots under construction are places trips start from,
  and trips from the last two are never counted and never kept for the cars in the streets. Only a building lived
  in is somewhere a trip may end.

## Checked

- `checks/checktraffic.mjs` section 3 runs the real Mondays of a year: the middle city within 0.9 to 1.12, nine
  cities in ten within 0.6 to 1.7, and the subway about as used as the game's. The starter town in the check counts
  56 trips a month.
- `checks/checkdeveloper.mjs` section 4: the saved cities' trip figures above; Farmsville with two dozen homes
  abandoned by hand, one of them given a failed trip, saved and opened again: the trips come back as saved, and
  three passes on 1 is still empty; with the trips forgotten they make trips abandoned as they are and come back
  too.
- `checkquerywords` sections 4 and 5: every building with a trip on record is a trip source; the deals.
- `checkports` section 5: airport, seaport and Spaceport tiles start trips as shops' and industry's.
- The extra trips take draws from the same random source as growth, so a town grown on a given seed depends on
  them: `checksim` section 1b uses seed 10, `checkservices` section 3 seed 9, and the `services` browser test,
  whose page picks its own seed, asks that one police station cover two fifths of Capitol City's buildings.
