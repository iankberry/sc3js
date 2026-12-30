# Airports and seaports

The two port zones grow by the game's own rules: an airport lays a runway with its tarmac and landing strip, then a
control tower, terminals along the strip, hangars and the odd shed, walkway or parked plane; a seaport builds sea
walls and piers out into water a ship can reach from the map's edge, and cranes, loading bays, cargo yards and stacks
of crates on the land the piers serve. In the city view planes come in, land, taxi, park and take off, and ships sail
in from the map's edge towards a pier, lie off it a while, turn about and sail out again, by the game's own way over
the water and its ship's states. An airport is somewhere a trip to the shops may end, and a seaport one to work in
industry.

The code is `src/sim/transport/ports.js` (growth, the port map, the sea), `src/motion/craft.js` (planes and ships) and
a few lines in `sim/sim.js` (the daily turn), `sim/transport/traffic.js` (trips), `motion/paint.js` (drawing) and
`assets/movers.js` (the air traffic manager's file). `checks/checkports.mjs` checks them.

Each section says where its facts come from: **the game's code** (with addresses; image base 0x10000000, the build
sc3kre reads), **the saved cities**, **the game's files**, or **an estimate**, which is the port's own. The sc3kre
project's
[`re/analysis/PORTS_AIRPORTS.md`](https://github.com/nanofives/sc3kre/blob/8004598/re/analysis/PORTS_AIRPORTS.md) and
`PORT_PICK.md` (nanofives, MIT) pointed to most of the addresses; the rules below were read again from the DLLs and
checked against the saved cities. No code was copied.

## When a port tile is looked at (the game's code)

- The zone layer goes over N × N / 30 tiles a day, so each port tile has its turn once in 30 days. Which tiles fall
  on which day is an **estimate**: the map is taken row by row, a thirtieth of it a day.
- On its turn a tile is handed to its zone's UpdateCell (`SIMRCI.DLL` airport 0x10004784, seaport 0x1002ca1f), which
  reads: a road within 6 tiles (the zone's `IsNearTransport(cell, 6)`, 0x100330b7, which looks one tile further than
  the number it is given, so 7 here), water, power, radiation and what stands on the tile.
- **An empty tile** grows only with water, power and a road near (and no radiation:
  `docs/systems/RADIATION-NOTES.md`). The game then takes the rectangle of like tiles round it (0x100332e4 with
  0x10033525 and 0x10033611): it grows a column to the left, else to the right, and a row up, else down, while every
  tile of the new column or row is of the same zone, at the same height, has power and a road near, and is empty
  (0x10033368). The game sets the rectangle no size. Then up to five of the zone's rules (the port has two) are tried
  in a random order until one builds something.
- **A tile with a building on it** is looked at only from the tile the building's corner stands on. An airport
  building abandoned or unfinished is set to work again when it has water, power and a road near; one at work is left
  as it is. A seaport building at work with no pier serving it is abandoned; one abandoned is set to work again with
  water, power, a road and a pier, and otherwise taken off the map.
- Every piece is placed by the zone's slot 26 PlaceBuilding at work at once (`(attrib, cell, 1, turn, 1)`): a port
  has no building site.

## The port map (the game's code)

`SIMGEOM.DLL`'s port layer (vtable 0x1002a404) keeps a byte for every square of 4 × 4 tiles, read every 4th tile:

- **AddRunway** (vt+0x58, 0x10011a4f): refused where any square from 4 tiles before the runway's start to 4 after its
  end, both ways, already has a runway; otherwise each of them gets bit 1.
- **AddControlTower** (vt+0x5c, 0x10011bc4): refused where a tower already reaches a square within 4 tiles (vt+0x48);
  otherwise the 3 × 3 squares round it get bit 2.
- **AddPier** (vt+0x60, 0x10011c71): refused where a square within 8 tiles is already reached by 15 piers; otherwise
  each of the 5 × 5 squares round it counts one more pier (bits 2 to 5). A tile is served by a pier where its
  square's count is not 0 (vt+0x54).

The game keeps this map as it builds. A city read from a file has it made again from its runways, towers and piers,
each added as a new one would be; the check finds every one of the 1,326 dock buildings in the saved cities served.

## The airport's rules (the game's code)

**The runway** (0x1002b04c, laid by 0x1002b2f0). The rectangle must be at least 3 × 3 and 5 along one side. Each side
it can use is scored by the strip of tiles outside it (0x1002b225): the first ten buildings and pieces there add
twice their size if they are part of an airport and take their size off otherwise, and each tile zoned for an airport
adds 1; a side it cannot use scores −20. The best wins, a tie by a coin; a 5 × 3 rectangle whose best is below 0 is
refused. The runway is laid on the rectangle's edge away from that side, from its first corner, at most 10 long, if
AddRunway allows: the runway row; then the crossings at both ends with tarmac between; then the landing strip. The
pieces and turns come from family 2 by their part (property 0x1f4) and flags (0xca): along y the start (11012), the
middle (11010) and the end (11011) unturned and the strip a quarter turn; along x the start and middle turned three
quarters, the end piece 11012 again turned a quarter, the strip unturned. **The saved cities:** all 41 runways are
laid so.

**The airpark** (0x100032d1), on the rectangle's first 10 × 10 tiles:

- **A control tower** (0x1000368a) on the first tile round the rectangle's edge (left column, bottom row, right
  column, top row) that a runway reaches and no tower does, with open ground or a landing strip outside it, if
  AddControlTower allows.
- Else, 55 times in 100, **terminals** (0x100037ea): along the side with the most tiles that a runway and a tower
  reach and a landing strip lies outside (at least 2), one terminal of one kind on each such tile, at most 6.
  Otherwise a **hangar** (0x10003407): on the first side with two tiles in a row that have a runway or a landing
  strip outside them, its 2 × 2 tiles inside the rectangle.
- If neither built: a shed, walkway, grounds control centre, parked plane or terminal connector, drawn at random, on
  a tile drawn at random, if a runway reaches it.

**The saved cities:** 33 of 33 towers, 140 of 152 terminals, 2,061 of 2,113 sheds and 96 of 97 hangars stand where
the rules put them. Seoul (and Seoul World Cup) keeps a second landing strip with no runway beside it, as if a runway
was taken off: its 6 terminals and 26 sheds are out of every runway's reach. Sacramento's other hangar is the game's
own 11016, of no port family.

## The seaport's rules (the game's code)

**Piers** (0x1002d27f). Along each side of the rectangle (y0, y1, x1, x0 in that order) the longest run of edge tiles
with five tiles of open water beyond each, none built on, the last of them one a ship can reach. The run must be at
least 5 long; 12 of it are used. Along it, on the first water tile out from each edge tile, a sea wall, or now and
then a pier base with four piers out beyond it: a pier comes when at least 4 tiles have passed since the last one and
a draw of 0 to the run's length is at least `length − done + piers − 1`, so piers come more often towards the run's
end; never on two tiles in a row, and only where AddPier allows. Pieces on water stand at the water's level. The
bases and piers that run along y are one drawing (9276, 223), those along x the other (9277, 9278); the sea wall
(9279) is turned to face the water. The game's rule always reports that it built nothing, so the dock rule is tried
after it. **The saved cities:** all 71 piers and 346 sea walls are so.

**Water for the pier rule**: each of the five tiles is asked the DirtBag's **IsWater** (0x1002d2f0; `SIMDIRT.DLL`
0x100065f0: the water at or above the land at any corner) and must have no occupant (0x1002d302). So the half-drowned
shore tile beside the land counts: the saved cities' sea walls stand on such tiles (corners two up and two at the sea
in Frankfurt, Liverpool, Sacramento and Berlin). The port asks `editor.touchesWater` (not `wet`, a corner under water
or three at its level, which would leave a zone ending at the top of an ordinary shore slope without a pier); on
Munich's terrain a 6 × 6 zone behind such a shore grows 32 pieces in 60 days, on Bonn's, where the shore tile is wet
anyway, 33.

**Where a ship can reach** (`SIMDIRT.DLL` RecomputeSeaportMap 0x1000e010, 0x10001834). The routine makes two maps of
a bit a tile from the ground alone: water (at every corner the land under the water, or level with it at the sea's
level, the byte at +0x3c) and deep water (at every corner the land 8 or more under the water). It then takes out of
both the tiles of a third map, the **blocked cells** (+0x5c; `BlockCell(x, y, on)` 0x1000e470, `IsCellBlocked`
0x1000e4c0), and measures the way to every water tile from the water at the map's four edges (0x10001834: steps
through any water and steps through deep water in turn, so deep water counts for less). `Distance` (0x1000e300),
which the pier rule asks of the fifth tile out (0x1002d32e), is true wherever the way was found. **Nothing in it
looks at what is built**: no bridge, power line, pier or sea wall closes water.

The blocked cells are kept in the city file: after the water heights one byte, the sea's level (the same as the level
most corners have, in all 59 files), then a bit a tile, row by row in building coordinates (`City.blocked`,
`blockedAt`). In the 40 cities, scenarios and starter towns they are 836 tiles: every pier base (9276, 9277) and
every tile of every marina (248), 827 in all and none of either left out, and 9 tiles of open water in one file (a
marina's square with no marina). None of the 3,287 tiles with a road, rail or power line over water is blocked, and
Frankfurt's six piers all lie on a river behind bridges. So the port's sea map is a walk from the edge through open
water, tile to tile, closed only on pier bases and marinas (`seaMap`). 1,963 of those 3,287 crossing tiles are on the
sea map. A sea map closed by every tile with a building or a piece of a network on it would shut every river behind
its first bridge (in a test city, 695 tiles of sea where the game has 9,654), refuse piers there and keep ships from
piers already built.

`BlockCell` is called with "on" in two places read: `SIMGEOM.DLL` AddPier (0x10011d9d), at the pier base's tile, and
the placing of a building (0x10007cd7, over its whole rectangle, on a condition not followed further: by the saved
bits, the marina). Both agree with the saved bits. The port sets the bits as the game does, where the pier rule puts
down a pier base and where a marina is built (`City.setBlocked`; undo takes them back), and the sea map reads them
(with the pier bases and marinas standing, for a city put together without them).

**The game's way over the water** (`seaDistance`, `seaWay` in `sim/transport/ports.js`). The measure (0x10001834, with
0x10001070, 0x10001234, 0x10001403, 0x10001555, bit by bit a row of 32 tiles at a time): the water on the four edges
is 1; then, in rounds, every tile already reached spreads one step across (x) into water, figure d; then one step
down (y) into water, d + 1; then across into deep water, d + 2; then down into deep water, d + 3; d starts at 2 and
goes up by 4 a round, and the rounds end when the first two steps reach nothing new. Deep water (every corner's land
8 or more under the water, 0x1000e0a8) is thus crossed at twice the pace. `GetWaterPath` (0x1000e350, 0x10001730)
goes down the figures from a tile: of the four neighbours, asked in the order x + 1, x - 1, y + 1, y - 1, the one
with less than the best so far, until the figure is 1, and gives the first `most` tiles (the seaport asks for 256).
The game keeps the rows it last changed to skip the rest; the port spreads from every tile reached since a step last
ran, which reaches the same tiles. In Sacramento 20 edge tiles start it and 44 tiles are reached by a deep step. The
way goes along the rows and columns, never diagonally.

**Docks** (0x1002c12a), on the rectangle's first 7 × 7 tiles, column by column: each tile a pier serves, with a road
near, takes a building from the first list (crane, loading bay, car park: family 27's members without flag 0x100) 35
times in 100, else from the second (cargo yard, Queequeg's ship, stack of crates), if it fits. The rule has worked if
any tile was served.

## Planes and ships

**The game's code and files.** `STRTSIM.DLL`'s air traffic: one manager to each group of runway tiles (0x10003317); a
runway is used when it is at least 5 long and 9 tiles of map lie beyond its far end (0x10003376). `AIRTRMGR.IXF`
record 1: at most 3 planes, of the DC-3, prop plane, military jet and bomber (vehicles 75, 77, 78, 79); record 2 is
the helicopter (below). When the city opens from 1 to a third of the runway's length of planes stand parked
(0x10003a3b); the first comes in after 10 seconds, the next every 20 to 40 (0x10003cc2). Ships: `STRTSIM.DLL`'s
seaport (0x1000fe34, 0x830 bytes), one to each pier tile with no other seaport's tile in its row or column within 10
tiles (0x1000fba1, asked as each pier is listed, 0x10013d8c), so the parallel piers of a long quay each have one. Its
berth (0x1000fece): from its pier tile it walks over pier pieces, at most 9 tiles, to the pier base, trying the ways
x - 1, y - 1, x + 1, y + 1 in turn; the berth is 5 tiles out from the base past the 4 piers and 1 to the side (x + 5,
y + 1; x - 1, y + 5; x - 5, y - 1; x + 1, y - 5 by the way found), and its way the sea's from there, at least 10
tiles or none. Its clock (0x10010211): the first ship 120 to 360 seconds after it is made (0x1000fe62); then, when
the time is up, a way is looked for if it has none (none: 360 seconds more), else a ship is sent if its own is gone
(the producer's figure, 1, 0x1000fd82) and the next time is 120 to 360 seconds on. When it is made, one time in two a
ship already lies at the 7th tile of the way ready to leave (0x100100c5, 0x1000f635). The producer is picked by two
bits (0x1000fcf0): 1 while the city ships its garbage out (a neighbour deal of type 4 or 5), 2 while a Military Base
(kind 11002, `push 0x2afa` to the building layer's count) stands. `VCLPROD.IXF` 1020 gives the tanker, 1021 the
tanker and the garbage barge, 1022 the tanker and the battleship, 1023 all three. The ship (0x1000f436, 0x1000f88c):
it starts at the far end of the way and comes in, 6 steps a tile, to the tile 6 plus its length in tiles (`VATTRIB`
+0x2c, 256 to a tile, rounded down) from the berth; lies there 6 to 12 seconds (0x1000fab9); turns about at the 7th
tile (0x1000f237) and lies 6 to 12 seconds more; then sails out to the far end of the way, where it is gone
(0x1000f761, 0x1000f1af). It is drawn where a window of four tiles of the way puts it (0x1000f125). A wake goes
behind a ship 180 long or more, the small one (98) under 680, the large one (97) from there (0x1000f2fe; the boats
the same, 0x1000539f): the barge (299) has the small one, the tanker (162) and the battleship (126) none. A boat
sails at between half its speed and all of it. Speeds are the vehicles' own (`VATTRIB`), 115,200 to a tile a second:
planes 1.3 to 1.7, ships 0.26 to 0.43.

**Estimates.** How a plane comes in (from 9 tiles before the runway's start, 24 steps of land up), lands, rolls to
the far end, taxis back along the strip at half a tile a second to its place (every third tile of the strip), and
leaves (taxis to the start, takes off along the runway and climbs away beyond the far end) is the port's: the game's
flight paths have not been read. One place is kept free when the city opens, so that the first plane can come in.
After the first, a plane leaves as often as one comes in. The ship's pace, between half its speed and all of it (as a
boat's); the window of four tiles taken as the middle of a tile eased towards the next three (the game's sub-steps,
0x1000f017, were not read). The order the piers are listed in is the city's list of buildings. The byte the game also
compares before it counts a pier near another seaport (0x1000fba1, the occupant's slot 0xa0 then 0x1c) was not
followed. The wake's five drawings change every fifth of a second. Runways and strips lie flat and hide no
plane or ship; a pier, a pier base and a sea wall stand up out of the water and hide a ship or a boat behind them, as a
building does. A ship, a boat or a wake passes under the bridges (road, railroad and highway) and the power lines over
the water: where a bridge's picture covers it and both its front edges are nearer than where it is, the bridge hides
it, so it is out of sight under the deck and behind it; what rides on a bridge is hidden by none (`render/scene.js`
`SPAN_FAMILY`, `motion/paint.js`). A vehicle's place is its bow: the game's drawings of ships and boats trail back
from that point, a tanker's about two and a half tiles. So what is on the water is judged pixel by pixel along its
length (`axis` in `motion/paint.js`, by the picture's columns, or its rows for one that runs up and down the picture),
and a ship half under a bridge or half behind a pier goes under it only so far. The order the game draws its craft in
with the bridges was not read.

**Going round what stands in the water** (the port's own; `steerRound` in `motion/motion.js`, on). The game's way
over the sea looks at nothing built but the blocked cells, and its boats ask the same blocked cells
([STREET-LIFE-NOTES.md](STREET-LIFE-NOTES.md)), so in the game ships and boats sail through bridge towers, pylons and
piers. Here a ship's way is looked for again over the same water with more tiles closed: every tile with a building on
it (the piers among them) and every tile with a piece that stands in the water (`STANDING_PIECES` in `motion/rules.js`:
the pieces whose picture reaches the water inside their own tile in some turn, measured from the game's pictures by
`checks/checkports.mjs`). The game's way is still what says whether a seaport has ships at all; where the way round
finds nothing, the game's is taken. In the saved cities 13 of the seaports' ways go round (8 in Liverpool, round the
ends of piers; 4 in Frankfurt, beside a railroad bridge's piers rather than along them; 1 in Sacramento), and none has
to fall back on the game's. The sea map the pier rule asks is unchanged.

## Helicopters

**The game's code and files.** `STRTSIM.DLL` loads `AIRTRMGR.IXF` record 2 (5 / 1 / 76: at most 5, of vehicle 76, the
helicopter, 1.3 tiles a second, four sets of 144 drawings for its rotor) beside record 1 (0x10014a75) and makes one
helicopter manager for the whole city (0x1001501b). No building is needed.

- **How many (0x100150fc):** one from 3,000 people, two from 20,000, and one more for each 30,000 over 20,000, never
  more than 5. The figure is the residential layer's vt+0x78, the population (as sc3kre's `LANDMARK_LOCKS.md` reads
  it).
- **When (0x100076f2, 0x100074e4):** the manager tries for a new one every 1,000,000 to 3,000,000 time units (1 to 3
  seconds) while there are fewer than allowed, and not before 1936 (`cmp 0x790`).
- **Coming in (0x100072dc):** at a point just inside one of the four map edges, picked at random (0x1000705f), flying
  to a point at least 10 tiles inside the map.
- **Each time it gets there (0x100073a4):** one time in five it leaves for the map edge in the direction it is
  heading (0x10007283) and is gone when it gets there; otherwise, half the time, it flies to a point at least 4 tiles
  inside the map (0x1000722a), and half the time circles a point 2 to 8 tiles off towards the middle of the map for
  between pi and 6 pi (half a turn to three turns, 0x10007174 -> 0x10018c70).
- The manager also has a call that flies one helicopter from one point to another and circles there once (0x10012e14
  -> 0x10007605, state 0x12). Nothing in the city calls it in what was read; it is not built.

**Estimates.** The height (the game passes 0x1400 to its flight routine 0x1001a440; read as 20 steps of land over the
ground, kept as the ground rises and falls at 4 steps a second), which way it goes round (either, by a coin), how
near counts as there (0.3 of a tile), and the rotor's pace (a drawing every 0.06 second). It fades in over the edge
and out as it leaves.

## Trips (the game's code)

`SimTransit.dll` 0x1000532c sorts the buildings for trips: an airport is kind 1 (commercial) and a seaport kind 2
(industrial), so their tiles are ends for trips to the shops and to work in industry. Trips start at the ports too,
as from shops and industry: the game's saved cities keep a last trip for 1,659 airport and 1,313 seaport tiles
(`TRIPS-NOTES.md`). The Spaceport (0x303e) is kind 1 as well, and is an end for trips to the shops in the same
way. With the ports as ends of trips the fit against the 25 cities with traffic is a middle ratio of 1.08, 24 within,
a middle correlation of 0.41.

## What the check shows

`node checks/checkports.mjs`: the parts from the game's families; the saved ports against the rules (above); in
Riverfront an airport of 55 pieces grows in 60 days, and in Checkerboard City and Railroad Town seaports of 44 and
41, every piece at work, every dock building served; no water, no airport; Liverpool's and Madrid's full ports stay
as they are for 30 days; a seaport with its piers taken off has all its dock buildings abandoned within 30 days;
Sacramento's port tiles are ends of trips and start them; Sacramento's runway brings planes in and out (never more
than 3) and its three seaports each bring a ship in to lie off its berth, drawn from zoom 3/5 in; Moscow's Spaceport
is a trip end; the number of helicopters by population is the game's, none fly before 1936, and over ten minutes over
Sacramento (316,812 people, 5 allowed) they come in at the edges, circle, wander and leave, never more than 5, with
the rotor turning; ships include the battleship only while Sacramento's Military Base stands. Section 8: the sea's
figures in Sacramento (1 on the edge, every other tile with a neighbour of less, deep steps), its three seaports one
to a row of piers, each berth on the sea and its way going down the figures to the edge; a ship's life (in to 6 tiles
and its length off the berth, berthed, turned about at the 7th tile facing out, out and gone); about one seaport in
two with a ship ready as it is made (59 of 120 over 40 seeds); the wakes by length; a marina built by the port closes
its water in the city's bits and undo opens it again. Section 9: a ship under and behind a bridge of each kind the saved cities hold
over open water (road, arch, long suspension, railroad, highway, power line over water) is hidden by it, one in front
of it is not, and what rides on it shows.

## Sounds

Planes, helicopters, ships and the marinas' boats carry their `VATTRIB` sounds (`SOUND-NOTES.md`, "Aircraft and
ships"); a plane or helicopter is heard only 100 or more above the ground (a parked plane is silent), a ship always.

## Not built

- The advisors' messages for a port that cannot grow (codes 9, 10, 0xe, 0xf, 0x10, 0x11 in UpdateCell).
- The helicopter's point-to-point flight (0x10012e14 -> 0x10007605): it sits in the street layer's interface (vtable
  0x1002c660) and no caller was found in any shipped module: unused.
- What the game does when slot 26 places over a building of another zone.
