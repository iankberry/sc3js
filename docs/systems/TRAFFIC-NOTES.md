# Traffic: trips and the traffic they leave

The game's traffic is readable from end to end. Its settings are in `STTraffic.ini`, every saved city holds the
traffic of every tile, and the rule that ties the two together is in the game's own traffic code
(`Apps/SimTransit.dll`). Run from empty roads, that rule gives the game's own cities about the traffic the game saved
in them. This note has the trip itself: where it is bound, how it walks the roads, what it costs and what a counted
one leaves, and the Query window's words for traffic.

Elsewhere: how often a building makes a trip and when one is counted, and the fit against the saved traffic, in
[`TRIPS-NOTES.md`](TRIPS-NOTES.md); which buildings make trips and "(No Access to City)" in
[`TRIPS-NOTES.md`](TRIPS-NOTES.md); the last trip from every tile, which the zone developers read, in
[`TRIPS-NOTES.md`](TRIPS-NOTES.md); trips to and from neighbours in
[`NEIGHBOR-NOTES.md`](NEIGHBOR-NOTES.md); road wear and the transport departments' upkeep in
[`ROAD-WEAR-NOTES.md`](ROAD-WEAR-NOTES.md); what the ordinances do to traffic in
[`ORDINANCE-RULES-NOTES.md`](ORDINANCE-RULES-NOTES.md); traffic's air pollution in
[`AIR-POLLUTION-NOTES.md`](AIR-POLLUTION-NOTES.md). The cars, buses, trains and people in the streets follow no trip:
[`STREET-CARS-NOTES.md`](STREET-CARS-NOTES.md) and [`STREET-LIFE-NOTES.md`](STREET-LIFE-NOTES.md).

Each section says where it comes from: **the game's files**, **the game's code**, **the game's saved cities**,
**the manual**, or **an estimate**.

## What the port does

- **Trips.** When a building's turn comes ([`TRIPS-NOTES.md`](TRIPS-NOTES.md)) it makes a trip to a place
  of the kind it is looking for: from a home mostly to work, from a shop mostly to homes, from industry to homes,
  shops and other industry. The trip walks the road network the way the game's does: from where it stands it takes
  the busiest tile beside it that is not jammed, a jammed one only when there is nothing else, and a stop or station
  it may use before any road. It ends when it is within walking distance of what it wants, or gives up when it has
  cost too much.
- **Traffic.** A counted trip adds to the traffic of every tile it drove. At the end of each month all traffic falls
  to three quarters. So the busy roads are the ones the trips use, and a road nobody needs stays empty.
- **A city opens with the traffic the game saved in it**, and saves it back in the same place.
- **Buses, trains and the subway.** A trip from a home or a shop may ride 60 times in 100 (less when the mass
  transit department is paid less than in full, never while its workers are on strike). It boards a bus at a bus
  stop and gets off anywhere; it takes a train or the subway from a station to a station. A bus rider adds no
  traffic to the road. Industry, and the city's own buildings, may use the railway only. Each tile ridden pays a
  fare, and the fares are a line of income in the budget ("Transit Fares").
- **Tunnels** carry trips from one mouth to the other.
- **The Query window** says how busy a road or a railway is and how many passengers a day a stop or station has, by
  the game's own rule (below).
- **The viewer's budget window** has a line on the traffic (the average, the share of road tiles congested, the
  share of trips by transit and the share that get nowhere) and "Traffic" in its small map.

## From the game's files

- **`STTraffic.ini`** in `Apps/Sys/SYS.PAK`, section `[TrafficLayer]`. What each setting does was read from the
  code (next section); the names alone would not have told.

  | setting | value | what it does |
  |---|---|---|
  | `TripCellCostBase...` | Road 4, RoadBus 3, Highway 2, HighwayBus 1, BusStop 8, the three stations 6, Rail 2, Subway 1 | what a step on to a tile costs a trip |
  | `TrafficDensityTripCostDivisor...` | Road 25, RoadBus 30, Highway 100, HighwayBus 120, stop and stations 10, Rail and Subway 255 | the tile's traffic over this is added to the step's cost |
  | `TripMaxDistanceToRoad...` | Res 4, Com 3, Ind 5 | how many tiles a building may be from the road or stop its trips use |
  | `TripDensityAdder` | 3 | what a counted trip adds to a tile, for each tile of the building it came from |
  | `MonthlyDensityDecrement` | 75 | the percentage of its traffic a tile **keeps** at the month's end |
  | `TrafficMaxDensity` | 255 | the most a tile can hold |
  | `TrafficAnnoyanceLevel` | 165 | traffic from which a trip avoids a tile while it has another |
  | `TrafficTripThresholdPercent` | 20 | of 100 visits to a building, the ones on which it makes a trip whatever its last one did |
  | `TripChanceCountingBase`, `TripChanceDensityMultiplier` | 30, 50 | the chance in 100 that such a trip is counted: 30 + 0.5 x the density at the building |
  | `TrafficUseMassTransitChance` | 60 | the chance in 100 that a trip may ride |
  | `PerTileTransitIncome...` | Rail 10, Subway 10, Bus 5 | the fare for each tile ridden; the code multiplies by 0.001 |
  | `[TrafficTripDestinationThresholds]` | FromResidential 10,40,100; FromCommercial 70,80,100; FromIndustrial 50,70,100 | where a trip is bound, of 100: up to the first a home, up to the second a shop, else industry |

  The same section has the ordinances' figures ([`ORDINANCE-RULES-NOTES.md`](ORDINANCE-RULES-NOTES.md)), the road
  and transit departments' (`DamagedCostAddToStep`, the efficiencies and the upkeep a tile:
  [`ROAD-WEAR-NOTES.md`](ROAD-WEAR-NOTES.md)) and the transit crews' strike
  ([`BUDGET-DEPARTMENTS-NOTES.md`](BUDGET-DEPARTMENTS-NOTES.md)).
- **The lanes** (`TRBLKATT.IXF`, [`STREET-LANES-NOTES.md`](STREET-LANES-NOTES.md)). A traffic block says by which
  sides of its tile a lane leaves it. A railway's lanes are in the same list as a road's, 79/256 of a tile above the
  ground. Both are what says whether a trip can step from one tile to the next here (see "Not the game's").
- **Tunnel pieces**: road `0x3f`, `0x40`; rail `0x4663`, `0x4668`; highway `0x466b` to `0x466e` and `0x46a8` to
  `0x46ab`. A mouth's lanes leave it on the side that runs into the hill; the other mouth is the next one straight
  ahead (up to 18 tiles in the game's cities).

## From the game's code

`Apps/SimTransit.dll` (image base `0x10000000`), disassembled and its traffic layer read.

- **Settings** are read at `0x100015fb` to `0x10002e00` into bytes from `0x1001f0b0`: that is how each name in the
  table above was tied to its use.
- **Who makes a trip** and when: [`TRIPS-NOTES.md`](TRIPS-NOTES.md) (the visitors at `0x100097b9`,
  `0x10009b78`). Homes and shops may use bus, rail and subway if a draw is within the transit chance; industry may
  use rail only, always.
- **Where it is bound** (`0x100099f1`): by the thresholds in the table. From a home only the first is used (10 in
  100 to another home); the rest are split between shops and industry in the proportion of two city figures, taken
  here as the city's jobs of each kind.
- **The walk** (`0x100070d0`, the step at `0x1000755e`, the arrival test at `0x10008a94`). It is a walk with
  backtracking, not a search for the shortest way. It keeps a stack of where it has been and a map of the tiles
  this trip has visited, marked with how it was travelling when it came to them.
  - From the building it looks at every tile within the kind's walking distance (the corners left out), in an
    order it shuffles. From anywhere else it looks at the four tiles beside it and the one it is on.
  - A tile at or over the annoyance level is taken only if nothing has been found yet. Under it, a stop or station
    the trip may use is always taken; otherwise the tile is taken if its traffic is at least the best so far. So
    the walk follows the busiest road that is not jammed, and of equals takes the last it looked at.
  - How it may go on depends on how it is travelling. By car: on to road; on to a highway only by a ramp; into a
    bus stop if it may ride a bus, a station if rail or subway. From a bus stop: on to the road as a bus, and never
    back to a car. By bus: into a rail or subway station. From a station: on to its track, unless it came by that
    track. By rail or subway: along the track, and into any station beside it.
  - **A subway station reached by subway that is not where the trip is going is ridden through** (`0x100071f8`: the
    stop is turned into a piece of the line). This is why the game's subway tiles under stations hold far more
    traffic than the stations' own tiles (in Europolis a station's subway byte stands at 191 where its road byte is
    21).
  - It has arrived when a tile it stands on is within reach of a building of the kind it wants (a bitmap for each
    kind), tested for the building it starts from too: a home beside shops "arrives" at once and makes no traffic.
    On a highway, a railway or the subway it arrives only on a tile flagged as connected to a neighbour, one bit
    for each way of travelling ([`NEIGHBOR-NOTES.md`](NEIGHBOR-NOTES.md)).
  - A step costs the base figure for how the tile is travelled plus its traffic over the divisor (truncated), times
    0.7 rounded up on a flagged tile (taken as a diagonal piece), plus `DamagedCostAddToStep` (32) on a damaged one
    (the piece's own flag, `0x1000819d`). A station costs the station's figure unless the trip arrives by its own
    track. The trip may not go on once it has cost more than the road figure (4) x the longer side of the map.
  - A dead end sends it back to the last place that had another tile to try. With none left the trip has failed.
- **What a counted trip leaves** (after `0x100072b6`): the building's tiles x 3, as one signed byte, on every tile
  of the trip: on the road plane for a car, the highway plane on a highway, the road plane for rail (road and rail
  share a plane), the subway plane for the subway, both planes for a subway station. A bus rider adds nothing to
  the road and only pays the fare; so do the tiles of rail and subway. A signed byte means a building of more than
  42 tiles would take traffic away; the largest zoned building in the saved cities has 16.
- **The month** (`0x100093e9`): every byte x 0.75, truncated, becomes what is shown and what the next month starts
  from. Ordinances change the 0.75. The city's averages are kept for about 32 months.
- **Fares**: the settings x 0.001 for each tile ridden.
- The code also colours a trip's tiles as it walks (blue, yellow for a bus): a debugging picture, it seems.

## From the game's saved cities

- **Where the traffic is.** The object after the grid that also holds the funds
  ([`SAVED-MAPS-NOTES.md`](SAVED-MAPS-NOTES.md)): 8 bytes in, three planes of N x N bytes, **what is shown**: roads
  with rails and stations, highways, the subway. Then N x N / 4 + 145 bytes: two bitmaps of N x N bits (whether a
  trip from the tile arrived and whether one was tried, [`TRIPS-NOTES.md`](TRIPS-NOTES.md)), three
  whole numbers, and a history of about 32 averages, newest first. Then three more planes, **today's** traffic. Then
  20 bytes, then the funds and the budget's record. A tile's byte is at `(N - 1 - x) * N + y`.
  `City.trafficPlanes()` returns both sets.
- **They confirm the code.** In all 59 files today is never less than what is shown, and the difference is a
  multiple of 3 wherever today is under 255: whole trips of `TripDensityAdder`. Nothing shown is over 191 (255 x
  0.75) in most cities and 204 (255 x 0.80) in the rest. The starter towns have none.
- **Ordinances show in the planes**: the busiest road tile of most cities stands exactly at the ceiling their
  ordinances give ([`ORDINANCE-RULES-NOTES.md`](ORDINANCE-RULES-NOTES.md)).
- **The rule held against them**: [`TRIPS-NOTES.md`](TRIPS-NOTES.md), "Held against the saved traffic".
  Tile for tile the same roads are busy (correlation 0.43 in the middle city).

## From the manual

The manual agrees with the code and adds nothing the code does not have (`docs/reviews/manual-index.md`, pp. 93 to
97): Sims walk only so far to a road or a stop; they board a bus only at a stop and get off anywhere; rail and subway
are used only between stations, and a station must touch its track; with bad traffic trips get shorter; with the
transit budget low fewer ride; "if commuting gets too hard they leave" (the zone developers abandon a building after
a trip that failed: [`ZONE-DEVELOPER-NOTES.md`](ZONE-DEVELOPER-NOTES.md)).

What the code shows besides: a home within walking distance of what it is bound for makes no traffic at all, so
mixing zones is what keeps a city's roads empty. The walk is short-sighted: it sees only the tiles beside it, so a
jam ahead on a road with no turning is driven into, and only at a crossing does traffic steer a trip. A station is
always taken before a road by a trip that may ride, whatever lies beyond it.

## The Query window by the game's rule

`SimTransit.dll` `0x1000b2c2`; the texts are the Query table's.

- **One row a tile.** A piece that has a road on it gets "Traffic:" from the roads' traffic; or else one with a
  highway gets "Traffic:" from the highways' traffic; or else one with rails gets "Rail Usage:"; or else the tube
  gets the second "Rail Usage:" (texts 0x49 to 0x4e, the subway's set). So a level crossing reads as a road and says
  nothing of its trains, and a road never takes a highway's figure. The figure is the traffic the game shows on that
  tile, 0 to 255 (`0x10006d17` picks the plane by what the tile has).
- **The words.** Road, highway and railway: "None" at 0, "Light" under 65, "Medium" under 130, "Heavy" under 180,
  "Congested" from 180. The subway: "None" at 0, "Light" under 72, "Medium" under 129, "Heavy" under 187,
  "Congested" from 187. The annoyance level (165) is where a trip starts to avoid a road, so a road can be avoided
  while it reads "Heavy".
- **On strike** (the transit state byte at +0x108 is 1) the rails and the tube read "None" whatever they held, and a
  stop or a station has 0 passengers. Roads and highways read as ever.
- **Passengers Per Day** at a bus stop, a rail station, a subway station and the joint station (`0x1000c49c`): the
  traffic shown on the tile asked about, which a stop or a station keeps in the roads' plane, times 4.3 (the double
  at `0x1001a670`) and cut to a whole number. At most 1,096. The longplay's one figure, 490 at a subway station
  (`video/longplay-01/part-09.md`, 7:04), is 114 times 4.3.
- **Service Quality** of a subway station: `0x1000cd1d` (the function sc3kre's list calls a congestion query) reads a
  byte of the station's record at +0x3c: "Poor" under 40, "Fair" under 80, "Good" under 100 and "Excellent" from
  there (texts 0x185 down to 0x182), and "Poor" whatever it is while the transit workers strike (`0x1000d047`). The
  byte is 100 from the station's making and never changes
  ([`../ui/QUERY-ROWS-NOTES.md`](../ui/QUERY-ROWS-NOTES.md)).

## Not the game's

- **A trip only steps where the lanes go.** The game's walk steps between any two road tiles that lie side by side,
  joined or not (the code tests only what is on the tile). Here a step from one tile of road, highway or track to the
  next needs a lane that leaves the one for the other (`TRBLKATT`), so that every trip is one a car or a train could
  drive. It moves the traffic figures little (Farmsville 1.08 to 1.00, Berlin 1.25 to 1.26, in a year's run).
  Two things keep it from stopping trips the game lets through:
  - On a tile of railway alone every lane is the railway's. The blocks tell a track's lanes from a road's by their
    height over the ground (79/256 of a tile), which a bridge's deck and the top of a two-step slope do not keep;
    read so, every railway bridge and many slopes had no way on for a train (32 tiles in Berlin, 129 in Frankfurt),
    and a station whose line crossed one was cut off from the rest of the line.
  - A tile a lane does not lead to is passed over without being marked as tried, as the game marks a tile it cannot
    use. Marked, a track met side-on (where a line ends at a crossing beside another line's curve) was closed to the
    trip when it came to it again along its own lane.

## Estimates

- **The order the walk looks at the tiles beside it**: the game's first axis is taken to run against x. It decides
  which way a trip turns among equally busy roads.
- **Highways.** Which pieces are highway, and that a ramp piece is the only way between a road and a highway, is by
  their families (16001, 17202 to 17209); the lanes then say where one can drive. The game uses each highway piece's
  own connections. Highways carry about twice the game's traffic here in two cities and a third of it in another.
- **The flag that makes a step cost 0.7** is taken as a diagonal piece of road or rail.
- **The two city figures** that split a home's trips between shops and industry are taken as the city's jobs of
  each kind.
- **The fares' size**: the settings x 0.001 is the code's; that the result is dollars is a reading.
- **Tunnels** are one step of a trip.
- **A trip that comes back over a tile** (the game's walk may, once, over the first road tile it took) is kept
  without the loop.

## How it is put together

- `src/sim/transport/traffic.js`: the settings (`readTraffic`), the city as a trip sees it (`network()`, `pieceFlags`),
  a week's trips (`commute()`), where a trip is bound (`boundFor`), the walk (`trip()`), what a counted trip leaves
  (`countTrip()`), the month (`trafficMonth()`), and what others ask (`trafficAt`, `passengersADay`,
  `passengersAt`, `trafficReport`). Methods of `Sim`. `sim.paths` remembers the latest 600 counted trips, which the
  checks follow.
- `src/sim/sim.js`: `step()` makes the day's trips and the month's end; the books have `fares`.
- `src/city/city.js`: `trafficAt`, `trafficPlanes()`.
- `src/assets/movers.js`: gives each traffic block `roadOut` and `railOut`.
- `src/query/query.js`: the traffic rows (`STEPS.traffic`, `STEPS.subway`).

## Checked

`checks/checktraffic.mjs`: the settings; the planes in all 59 files; the rule against the game's planes in 25
cities (the table, [`TRIPS-NOTES.md`](TRIPS-NOTES.md)); the walk on a ring road laid for the purpose (takes
the busier way, avoids a road at the annoyance level, costs what the settings make it, adds 3 a tile, keeps three
quarters, boards a bus at a stop, rides free of the road, pays the fare, nobody rides with transit unpaid); a
starter town over two years (traffic only on roads and rails, the same seed the same traffic, saved and read back);
the Query rows (every bound, the order of the rows, the strike, and the passengers against Madrid).
`tests/traffic.mjs` runs Farmsville for two months in the browser: traffic on roads and rails, the Query words,
the budget's fares line, traffic sentence and map.
