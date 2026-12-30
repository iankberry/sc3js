# Street life: trains, buses, giving way, boats and people

This page covers what the game's street code (`STRTSIM.DLL`) does with trains, buses, a vehicle that is held up,
boats and the people on the pavements, and what the port does to match. The addresses are `STRTSIM.DLL`'s, in the
build the [sc3kre](https://github.com/nanofives/sc3kre) notes read, with the image base at 0x10000000. The cars are
covered in [STREET-CARS-NOTES.md](STREET-CARS-NOTES.md), the tables the street code reads in
[STREETSIM-NOTES.md](STREETSIM-NOTES.md).

None of the street life follows the simulation's trips. The only thing the streets and the simulation have in common
is the traffic figure the cars go by.

## Where it all runs

The layer's animation tick (0x10012e46) calls, in turn:

| What | Object | Tick |
|---|---|---|
| cars (the vehicle producer) | layer+0x100 | 0x1001f44a |
| planes, a manager a runway | list layer+0x27d4 | 0x10003cc2 |
| trains | list layer+0xd8 | 0x10017a36 |
| seaports' ships | list layer+0xf0 | 0x10010211 |
| subway trains | list layer+0xe4 | 0x100171aa |
| helicopters | layer+0x104 | 0x100076f2 |
| boats | layer+0x108 | 0x10006288 |
| people: the buildings' producers, and the layer's own producer of the general record | layer+0xcc, layer+0xfc | 0x100094cf |

When a building or a piece is put in the city, 0x10013ac3 hears of it. Besides adding the
building to its district's mix of vehicles (0x1001ebac), it does the following:

- Kind 0x426a = 17002 ("Rail Endcaps") gets a train producer. Its vtable is 0x1002cb28, and it
  uses TRNPROD record 1.
- Kind 0x385e = 14430 (the marina) goes on the boat manager's list of marinas (0x10005eb5).
- Port type 1 gets a manager of planes, and port type 9 gets a seaport object (0x830 bytes,
  constructor 0x1000fe34).

The subway's producers are made in 0x10014eda, one for each piece of kind 0x440c = 17420
("SubwayEndCap"). That is the piece where the tube closes over a window, which
[the subway notes](SUBWAY-NOTES.md) call the "Zipperizer". It uses TRNPROD record 2.

## Trains

**Trains do not stop at stations.** There is no stop in the trains' scripts. The locomotive runs
script 2001, "drive 10000 path pieces", and its cars run script 2002, "follow the vehicle in
front". Nothing else ever holds a train.

**Where trains come from.** Every end of the railway is a "Train House" piece (18000 or 18002,
kind 17002), and each one has a producer (0x100175c9):

- **Its clock.** Each tick the producer adds the heartbeat's microseconds to its clock. When the
  clock comes to the producer's wait, the producer sends out a train. Its next wait is drawn
  between the two numbers that head the record, made into microseconds at 0x10017b59: 30 to 90 s
  for the railway and 60 to 120 s for the subway. The first wait is drawn from 0 to the most.
- **Which way it faces.** The first time the producer sends a train, it looks for its way out.
  It tries the four tiles beside it in the order x−1, y−1, x+1, y+1 and takes the first that has
  track. For the railway, that means occupant flag 0x20000 (0x100179ab). For the subway, it means
  kind 17415, a window piece ("Movable subway", 0x100170fc). The producer keeps the side it found
  as its heading, side × 8. If it finds no side, it waits again.
- **How a train is made up.** The record lists four trains. For the railway, the producer takes
  one train from the list and builds it from that train's four groups (kept at +4, +0x10, +0x1c
  and +0x28, in the file's order):
  - the locomotive,
  - then one car of group 1,
  - then 1 to 4 cars of group 3,
  - then 1 to 5 cars of group 2,
  - then one car of group 4.

  Each car is drawn from its group, and a group with no cars is skipped. A subway train is its
  locomotive and 1 to 4 cars of group 3 (0x10017245). The units are linked so that each follows
  the one ahead, and they are put on the tile beside the producer with its heading.
- **Where a train goes.** At a fork it takes any way, each with the same chance. It goes on until
  its lane ends, which is at an end of the track: the train is gone there. That end may be another
  Train House, or the one it came out of. A subway train runs to the other end of its window.
- **When trains run.** Trains are out only while the view is at the cars' zooms (zoom index 2,
  0x10032598 for the railway and 0x10032658 for the subway). Further out, the game takes away every
  producer and every train (0x10015381, 0x100152f0). Trains have no box of the view (+0x2c is 0),
  so they run anywhere on the map.

**What the cities have.** Berlin has 7 Train Houses, Craterville 12, Farmsville 1, Frankfurt 12,
London 12, Madison 1, Madrid 4, Moscow 5 and Roadless Paradise 7. Liverpool, Sacramento and Seoul
have railways with no Train House, so the game sends no train down them.

**In the port.** The trains are in `motion/trains.js`:

- `trainSurvey` finds the producers, and each producer keeps its clock across surveys.
- `followTrains` runs the clocks, makes up the trains and lets their units on one behind the other.
- `trainWay` picks the way at a fork. A car looks up the way its locomotive took from the same
  lane, so the cars follow the locomotive.

## Buses

The bus stop's producer (property 0x6c) is VCLPROD 18: rate 0.5, with the City Bus (29) and the
Tour Bus (95) at 500 each. In the game, that producer goes into the district's mix like any other
building's (0x1001ebac), so a bus is just one more of the cars. The bus's script is 2001 and has
no stop in it, so a bus never stands at a stop.

The port counts the bus stop in the mix (`producer.js`, `countMakers`), so buses come out as the
other cars do.

## Giving way: there is none

No movement code reads the vehicle's emergency byte (attribute +0x14). A vehicle with something
in its way runs WaitForPathClearance, action 9 at 0x1001d4f0:

- When the way clears, the vehicle goes on.
- While the way stays blocked, its wait adds up. At 40,000,000 µs (40 s, 0x1001d553) the
  vehicle is taken off.
- A vehicle with a horn (attribute +0x34) sounds it every 5,000,000 µs, with a chance of 1 in 3
  (event 6). The port has the horn (`sound/vehicles.js`).

So the game has no giving way, emergency vehicles included. **In the port**, `cars.js` takes off
a vehicle that has stood held up for `STUCK_GONE` = 40 s, and `motion.stuck` counts how many have
gone. The fire crews' own engines and the rioters' crowds are the port's own and are not taken off.

## Boats

The boat manager is built at 0x10005bf9 and ticked at 0x10006288. It keeps at most 20 boats
(+0x18).

**Open water.** On its first tick the manager looks at the points of a lattice, 8, 24, 40 and so
on in each direction (every 16 tiles). The test at 0x10005862 checks two things:

- The point's tile must be water. That is the land layer's type 4 (city vt+0x13c, then vt+0x58).
- Along its row, the manager counts the water tiles that run on from the point: up to 8 one way
  and 7 the other. It does the same along its column. Each count must be at least 4, and the two
  together at least 16.

A point that passes goes on the list of places a boat may set out from. A point that fails goes
to a queue, and the manager looks at one point of that queue again each tick.

**Setting out.** Every 2,000,000 to 6,000,000 µs (2 to 6 s), while fewer than 20 boats are out,
the manager tries to send one (0x10005b67). It takes the first point on its list that meets two
conditions:

- a marina is within `MaxMarinaToBoatDistance` = 30 tiles, which is 900 in squared distance
  (0x10005e08);
- no other boat is in the point's 16 × 16 square (0x10005e5b).

That point goes to the end of the list.

**Which boat.** On salt water the boat comes from VCLPROD 1024: the Sail Boat (73) at 300, the Tug
Boat (74) at 300 and the Tuna Boat (99) at 400. On fresh water it comes from VCLPROD 1025, the
Brady Wagon (55). Salt is bit 30 of the pollution layer's number for the square (city vt+0x16c,
then vt+0x50, which is `SIMECO.DLL` 0x10008d90).

**Sailing.**

- **Setting out** (0x10005161). The boat starts at the middle of the point's tile and draws a
  heading from 0 to 31 (steps of 2π/32). It turns on through all 32 headings until the water one
  tile and two tiles ahead is open (0x10005291). Open means in the map, water (the DirtBag's tile
  type 4, vt+0x58, `SIMDIRT.DLL` 0x10006830) and not a blocked cell (the DirtBag's IsCellBlocked,
  vt+0x160, 0x1000e4c0; the object is the city's vt+0x13c, kept at 0x10032bbc). The blocked cells
  are the pier bases and the marinas ([PORTS-NOTES.md](PORTS-NOTES.md)), so nothing else built
  closes the water: the game's boats sail under bridges and power lines and straight through
  bridge towers, pylons and piers. With no open heading, it does not go.
- **A stretch** (action 0x11 at 0x10004db0). A stretch is 256 to 0x2000 units long, which is 1 to
  32 tiles. Its pace is drawn between half the boat's own speed (the 0.5 at 0x1002a8f8) and all of
  it. The boat goes a tile at a time (0x100 units), looking ahead at the next point before each.
- **Turning** (0x100051ca). At the end of a stretch, or where the water ahead is not open, the boat
  turns by up to 4 headings either way. It draws a starting turn from −4 to 4, tries each turn from
  there up to +4, and then tries from −4 up to the drawn one. With no open heading it is taken off,
  and its point is given back (0x1000582c).

A wake comes behind a boat whose attribute +0x2c is 180 or more: vehicle 98 under 680, else 97.

**In the port.** The boats are in `motion/boats.js`. `boatSurvey` reads the open water and the
marinas again with every survey, which takes the place of the queue. `followBoats` sends boats
out and sails them. **Going round what stands in the water** is the port's own (`steerRound` in
`motion/motion.js`, on): a tile with a building on it, or with a piece that stands in the water
(`STANDING_PIECES` in `motion/rules.js`: the bridges' piers, towers and arch feet, the highway
bridge's pillars, the pylons of a power line over water), is closed to a boat too, and the boat
asks every tile its way crosses up to two tiles ahead, not the two points alone, so that it cuts
no corner of a pier or a pillar. It passes under the rest of a bridge or a power line as the
game's do. With `steerRound` off the boats sail as the game's. `craft.js` draws them with the planes and ships, with the wake by the game's rule (`rules.js`
`wakeOf`). A whirlpool catches them and sucks them under (`motion/whirled.js`, `TORNADO-WHIRLPOOL-NOTES.md`).

## People

**Who sends people out.** Every building that names a people producer (property 0x6b, PPLPROD) and
stands in the people's box gets one (0x10012257, constructor 0x10008f1d). Its target is set at
0x1000937a and its fill is 0x10008fcf.

**What a record holds.** A PPLPROD record has sections by country: "def", plus "gb" ahead of it in
the general record. The game takes them by the rule it takes the moving parts' lists by
(0x1000972e): in the record's order, the section named for its country, and "def" where none
before it was taken. The record answers from the last section taken (0x10009649 reads its index
at +0x28). So in Great Britain the general record is its "gb" section alone. Each section has a
list of choices, and each choice has:

- a weight, or a span of the year in the general record;
- a count of people;
- a rate (float);
- a reach in tiles;
- the people, each a weight, a key and a type.

**Which choice.**

- *By weight:* the record keeps each choice's weight added to those before it, less one
  (0x1000972e). The producer draws a number below 1000 and takes the first choice whose sum is at
  least that number. If there is none, it takes the last.
- *By the year:* it takes the choice whose span holds today's date.

The general record (1) is by the year. It has Halloween costumes in October and Santa in
December. No building names it: the street layer keeps a producer of it of its own (see "The
general people" below).

**How many.** A producer wants the rate's whole part out, plus one more with the chance of what
is left. A rate of 0.3 means one person three times in ten. A producer by the year draws again
when the day changes.

**Where they go.** The producer counts the road tiles (flag 0x8000) within its choice's reach of
the building, in the people's box. It puts no more than four people a tile, spread evenly over
those tiles in row order. Each person's type is drawn by a number below 1000 against the weights
added up.

**When one goes.** When a person's script ends, another comes out at once on the last of the
producer's road tiles (0x10008fae).

**Limits.** There are never more than 400 people (0x190, tested at 0x10032d78). There are no
people further out than zoom index 3 (0x10032584).

**The hobos** are producer 50, named by the litter's piles and heaps (10005, 10028). It has a rate
of 0.3 and a reach of 2, with types 36 and 37 at 500 each.

**In the port.** The people are in `motion/people.js`. The producers are made for the buildings in
the cars' box (the view and two tiles round it, the box the people are taken to share). They are
made again whenever the box changes. A producer's people go the moment the producer does.

`walkers.js` keeps the scripts. A person who walks `WALK_MOST` pieces still goes, which is an
estimate: what the game does with someone who walks out of sight was not read.

A farm town at the closest zooms shows some 25, because a home
has a rate of 0.25 to 0.5 and a farm field has no road within its reach.

## The general people

The object at layer+0xfc is a people producer like a building's (vtable 0x1002b550, constructor 0x10008f1d)
made of the general record. Its record is read once as the layer opens (0x1003304c: type
0x21fd6eef, group 0x21fd8e4c, number 1). No other code makes or uses it, and the street code
has nothing for a strike.

- **Where it stands.** In the middle of the people's box: (x0 + x1) >> 1 and (y0 + y1) >> 1,
  kept at layer+0xc0 and +0xc4 (set where the box is set, 0x10013e66). It is made when the people come out (0x10012112,
  from 0x10015164) and is moved there through its slot 0x14 (0x10008dc6) whenever the box moves.
  A move keeps the people it has and fills only the strips of road it gained, up to what it wants.
- **What it puts out.** Its choice of the day: three people (rate 3) on the road tiles within 8 of
  its tile. Most of the year they are ordinary passers-by. From 1 to 31 October they are mostly
  the five Halloween costumes (types 52 to 56, 850 in 1000). From 1 to 31 December half are
  Santa (type 57).
  In Great Britain it is one choice all year, types 28 and 24 (its span ends on 30 December, so
  on the 31st the producer keeps the last choice, the same one).
- **Its day.** Each tick it asks whether today has gone past the end of its choice (0x100094cf),
  and if so takes the choice and its count again. Those out keep walking and the new choice's
  people come as they go.
- **The parade's watchers** are drawn from the same choice of the day (`motion/parade.js`), so
  they too follow the country's section.

**In the port** (`motion/people.js`): `generalCrowd` keeps it under the key `general` beside the
buildings' producers, `followGeneral` looks at the date once a day, and `makerChoice` takes any
record's choice by the game's rule, with the country's section (`makerChoices`).

## Estimates and leads

- **The people's box.** It is taken as the cars' box. The game keeps it at layer+0x9c to +0xa8,
  set where the cars' box is set, but that was not followed through. How the game handles a
  people's box that is moved under the ground was not read: the port has no people in the
  underground view.
- **The rest of the people.** A person going `WALK_MOST` pieces was not read. On the first fill,
  people start part of the way through their scripts; that is the port's choice, so that the
  streets do not all start at once.
- **Track and water.** The game's "has track" flag (0x20000) is taken to be a tile with the
  railway's lanes. Its water (tile type 4) is taken to be all four corners under water.
- **The way out.** A train comes out on the way that starts at the facing edge of the tile beside
  the producer. Its units come on one behind the other, as room is made, where the game puts them
  out together.
- **Picture and timing.** The boats' headings are laid on the port's x and y, with heading 0 along
  x. Boats fade in and out over a second, and train units fade in.
- **Not read.** The seaport ship object (0x830 bytes, 0x10010211) was not read: ships still come as
  in [PORTS-NOTES.md](PORTS-NOTES.md). Nor was the whirlpool's message 0x6491d944 that wrecks a
  ship (`SIMDSTR.DLL` 0x1001da8f).
- **The general people's box.** The general producer takes its road tiles in the people's box as the
  buildings' producers do here (the cars' box), an estimate as above.
