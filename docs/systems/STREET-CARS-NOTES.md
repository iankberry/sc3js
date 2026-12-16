# The cars on the roads: how many, where, and what takes them off

**The game's cars are a picture of its traffic and nothing more.** They follow no trip and have nowhere to go. There
are cars only in the part of the city that is looked at, as many as 0.008 of the traffic of the roads there added
up, **never more than 200**. A new car comes out on a road picked by its traffic, drives on, turns at random at a
crossing, and is taken off again when it has driven a few stretches of road quieter than the average of the roads in
view. So busy roads carry cars and quiet ones lose them. The port's city view does the same. This is the rule as read
from the game's code, what is built, and which parts are estimates. Trains, buses, boats and people are in
[STREET-LIFE-NOTES.md](STREET-LIFE-NOTES.md).

## Where the rule is

`STRTSIM.DLL` (image base 0x10000000), the object that makes the vehicles, kept by the street layer at +0x100. The
sc3kre project had named and described these functions
([`re/analysis/CAR_TRIPS.md`](https://github.com/nanofives/sc3kre/blob/8004598/re/analysis/CAR_TRIPS.md) and section
8 of `STRTSIM.md`); each was read again in the disassembly before it was used. The traffic it asks for is
`SimTransit.dll`'s.

| What | Where | The rule |
| --- | --- | --- |
| The part of the city the cars are in | 0x10013e66 | The view's box of tiles, grown by 2 each way and kept on the map. |
| When it moves | 0x10015415 | Cars are made only from the third zoom of five inwards, and only in the surface view. The first time the whole box is filled. When the box moves, the cars on the strips it has left go, and the whole new box is filled once for each strip it has gained. |
| A tile's traffic | SimTransit 0x10006c18, 0x10006d17 | Only tiles with a road or a highway count. A road's own figure, a highway's own, the greater where a tile is both: the figures the game shows (the three "shown" planes of a saved city), not today's. |
| How many cars | 0x1001f556 | The traffic of the box added up x 0.008 (the float at 0x1002d1c8), 200 at the most; a fifth of that (0x1002d1cc) while the emergency vehicles have the streets. The same call keeps the average: the sum over the number of road and highway tiles. Called from a timer (0x100155a0). |
| The producer's turn | 0x1001f44a | With every tick of the street animation: if fewer cars are out than there should be, a tenth of what is short comes out (0.1 at 0x1002d1e8), one at the least. |
| Where one comes out | 0x1001ef25 | From a tile of the box picked at random, tile after tile along the rows and round to the start. At each road or highway tile a number is drawn from 0 to the average less 1; if it is not above the tile's traffic the car comes out there. So a tile as busy as the average always takes the car, and a quieter one as often as it is busy. |
| Putting it on the tile | 0x1001f112 | Stops when more cars are out than there should be, or 200. The car starts on one of the tile's lanes, picked at random. One that cannot be placed is dropped. |
| Filling a box | 0x1001f040 | Every road and highway tile, row after row, gets 0.008 of its traffic in cars; the part of a car left over is a chance of one more. |
| Which vehicle | 0x1001ed36, 0x1001eda7, 0x1001ebac, 0x1001eaa1, 0x1001f497 | The map is cut into districts of 32 by 32 tiles. Every district starts with the game's general list (`VCLPROD.IXF` producer 1: twelve vehicles, rate 7). Each building that comes to the city adds the list its line of the building table names (property 0x6c) to its district's, by that producer's rate. A car is drawn from its tile's district by those weights. In an emergency it is one of the emergency vehicles instead (0x10013124). |
| Taken off a quiet road | 0x1001eec4 | At the end of every stretch of lane: on a tile with less traffic than the average the car's count goes up by one, and it goes if a number drawn from 0 to 39 is below the count; on any other tile the count starts again at nothing. A car lasts 6.6 stretches of quiet road on average. |
| Which way at a fork | 0x1001c290 | Each way on is weighed by the traffic of the tile it leads to: the next tile for a way that leaves this one, this tile for a way that stays on it. The weights are added up one after another and the first whose sum is not below a number drawn under the total is taken. Trains take any. |
| Also taken off | (the car's own step) | Where the next tile is outside the box, where the lane leads nowhere, and all of them on zooming out. |

Two things follow that are worth knowing.

- **A fork is a coin toss.** In the game's traffic blocks the ways on from one point all stay on the tile, so all
  weigh the same and the car takes any (the first a little more often, always when the tile's traffic is 1, by the
  way the sums are compared). The traffic steers cars by where they come out and where they are taken off, not by
  where they turn. (24 of the blocks' 3,472 points, on two highway pieces, have a way off the tile beside ways on
  it, where the next tile's traffic would count.)
- **200 is not many on a large screen.** The game drew to 640 x 480 or 1024 x 768. A Retina window shows several
  times as many tiles, and in a busy city its roads add up to far more than the 25,000 of traffic that 200 cars
  stand for; the cars are then as many as in a small window but spread over more road. The port keeps the game's
  limit as a design choice. It is one figure, `CARS_MOST` in `src/motion/rules.js`, and a `Motion` can be made
  with another (`mostCars`).

## What the city view does

- **Cars are only where you look**, in the tiles under the window and two round them, from the third zoom inwards
  and in the surface view. Scrolling takes the cars left behind off and fills the new ground; zooming out past the
  third zoom takes them all off, and zooming in again fills the view at once.
- **Their number is the traffic's.** An industrial corner of a player's city with light traffic (average 27) has
  about 110 cars in a window of 1440 x 900 at zoom 4/5. The busiest part of the same city stands at the 200.
- **They are on the busy roads.** In two minutes of Farmsville, Madison and the transport tutorial the number of
  cars seen on a tile goes with its traffic (correlation 0.39 to 0.52). A tile at or above the average of the view
  takes a new car seven times as often as one at under a quarter of it.
- **They drive on and turn at random**, at the pace of the game's lanes, and fade out on quiet roads.
- **Which cars** follows the district: near a police station some of the ordinary cars are police cars, near a
  hospital ambulances, near a bus stop buses, as the buildings' own lists have it.
- **With no simulation** (a page that only shows a city) the cars go by the traffic the city's file holds.
- **The port's own, beyond the game:** the garbage trucks and fire engines drive their rounds, and the emergency
  vehicles gather at the fires, a dozen at the most (`FIRE-ENGINES-NOTES.md`).

## Held against the longplay

Longplay 1, part 5 at 0:40 (a town of 66,000, zoom 4/5, the view over a dense quarter): some thirty cars on about
150 road tiles in sight, most roads with none or one, the two through roads with a few each. That is what the rule
gives for a town with traffic of 30 to 40 a tile (0.3 of a car a tile), and nothing like the three cars a tile at
the most a trip-driven street would put there. No Query window was open, so the traffic itself cannot be read off
the film; the comparison
is by eye.

## Estimates

- **How often the producer takes its turn**: 30 times a second (`PRODUCER_TICK`). The game takes it with every
  frame of its street animation, whose rate was not read.
- **How often the traffic of the view is counted again**: every second (`TARGET_EVERY`). The game's timer was found
  (0x100155a0, a callback the street simulation hands the framework as timer 0x61190076 of kind 3, 0x100131ea).
  The kind names the framework's bucket: 2 daily, 3 weekly, 4 monthly (the ordinances' pass, SIMMISC 0x1001b035, and
  the advisers' look are 4). So the game counts again once a game week, which at the fastest speed is under a
  second; the traffic it counts changes only when the trip count runs (monthly) or the box moves, and both are
  counted again here at once, so the two agree in practice.
- **Where on its lane a new car starts**: anywhere along it. The game picks a point of the tile's block and a way
  from it; how far along was not read.
- **Fading.** The game takes a car off a quiet road there and then. Here it fades over a third of a second as it
  drives on, as everything in the streets does. A car that drives out of the box is gone at once, as it is out of
  sight.
- **The view's box on hilly ground**: the tiles under the picture's corners taken at the lowest and the highest
  ground of the city, so that a hill's roads are not left out. How the game deals with heights was not read.
- **The districts' lists are counted from the buildings that stand.** The game adds a building's list when the
  building comes and never takes it out again, so a district that has lost its police station keeps its police
  cars until the city is loaded again. Here they go with the building.

## Not built

- **The 24 points with a way off the tile beside ways on it**: the way off is taken only when there is no other.
- **Tunnels.** A car that comes to a tunnel's mouth goes under the arch and is gone, and others come out on the
  mouth's tile as on any tile. That follows from the rule (the lane ends in the hill); it was not seen on film.

## The sound of traffic

The same call (0x1001f5e7 to 0x1001f608) sends the sound engine event 1026 (0x402) with
`trunc(cars wanted x 100 / 200)`, so the figure is half the number of cars the view should have, after the cut to a
fifth in an emergency. The game's would put the traffic script at its top from 30 cars wanted. The page's ambience
keeps its own scale for the figure, set by ear (`SOUND-NOTES.md`, "Estimates").

## The Query window's words for traffic

They are the game's (`docs/systems/TRAFFIC-NOTES.md`, "The Query window by the game's rule"): "Congested" starts at
180. The 39, 80 and 100 of sc3kre's list of functions belong to a station's Service Quality.

## The code

- `src/motion/producer.js`: the rule. `lookAt` and `setView` (the box), `carTarget` (how many),
  `produce`, `putOne`, `putOnTile`, `fillRect` (coming out), `districtMix` and `vehicleFor` (which vehicle),
  `quietGoes` and `wayByTraffic` (going, turning).
- `src/motion/rules.js`: the figures, each with its address.
- `src/motion/cars.js`: a producer's car (`car.prod`) asks `wayByTraffic` at a fork and `quietGoes` at the end
  of a lane. `streets.js` counts the districts' producers. `motion/motion.js` calls `produce` with every tick.
- `src/app/draw.js` tells the `Motion` what the window shows with every frame; `render/scene.js` keeps its
  highest ground (`top`) for that.

## Checked

- `node checks/checkcars.mjs`: the figures; the number of cars for the whole map and for
  the busiest part of three cities, kept to the box for a minute; an emergency's fifth; nothing with nothing in
  view; filling Madrid with no limit puts 0.008 of each tile's traffic on it, band by band (13,316 cars for
  13,754); new cars on busy tiles 6.9 times as often as on quiet ones; the quiet road's chances worked out and
  held against 40,000 cars; the fork; every district's list of Madison worked out from the game's tables; the
  box under a window in all four turns of the view.
- `checkmotion`, `checktraffic` and `checkengines`, and the browser tests `traffic` and `engines`, hold the cars to
  the rule. `checkmotion` drives every kind of lane with 6,000 cars a city (`mostCars`), as 200 are too few to meet
  them all in twenty seconds.
