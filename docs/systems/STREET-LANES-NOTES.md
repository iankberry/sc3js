# The game's lanes and pavements, and people's scripts

Cars drive on the lanes the game's own tables give every piece of road, highway, ramp, bridge and track, and
people walk its pavements and do what their scripts say. The way across every tile, for cars and for people, is the
game's point for point, and so is every pace. What the tables and scripts are is in
[`STREETSIM-NOTES.md`](STREETSIM-NOTES.md); this note is how the port drives and walks on them. How many cars come
out and what takes them off is in [`STREET-CARS-NOTES.md`](STREET-CARS-NOTES.md); trains, buses, boats and which
people come out of which building in [`STREET-LIFE-NOTES.md`](STREET-LIFE-NOTES.md).

Each section says where it comes from: **the game's files**, **the game's code**, **the video**, or **an
estimate**.

## What the city view does

- **Cars keep to the game's lanes.** On a straight road 47 or 48 of 256 to the right of the middle (0.185 of a
  tile). Round a corner, a wide curve, a crossing or along a diagonal they follow the lane's own points, up to 14 to
  a tile.
- **A lane has its own speed.** A road's is 0.5556 of a tile a second, which is what the longplay showed (0.555).
  Highways are faster (0.82 to 0.95), ramps 0.56 to 0.65, a road needing repair 0.33 to 0.35 on its damaged lane.
- **Highways, ramps and bridges carry cars**, at the height of the roadway in the picture: a highway's deck, a ramp
  from the deck down to the ground, a bridge's deck over the water. A straight road meeting a diagonal is crossed
  on the game's own lines.
- **A road's end turns cars round.** The game's block for a road's last piece has a loop from the lane in to the
  lane out.
- **At a crossing a car has the three ways the game gives it**: left, straight on, right.
- **Cars close up** to 28/256 of a tile (0.11) behind the one in front, plus their own lengths.
- **People follow the game's pavements**, 15 of 256 in from the tile's edge, round corners on the game's own
  paths, and cross a road where the block has a path across: at a crossing's arms and at a road's end.
- **Each kind of person runs its script**: its own pace (a hobo 0.087 of a tile a second, a jogger 0.148, a child on
  a bicycle 0.217), its own number of path pieces, and its stops. The jogger stretches before setting off, the
  tourist stops to look, the army guy drills, the sim in a business suit stops and plays its own animation. About
  one person in twelve is standing at any moment.
- **Every drawing of a person is shown for 0.3 seconds**, walking or standing.

## From the game's files

The tables and the scripts are described in [`STREETSIM-NOTES.md`](STREETSIM-NOTES.md). What driving and walking on
them adds:

- **The files read** (listed in `game-files.json`, 400 KB in all): `Apps/Res/SSimData/ENGLISH/TRBLKATT.IXF`
  (the traffic blocks), `.../ENGLISH/VPATHATT.IXF` (the lanes), `Apps/Res/SSimData/PPATHATT.IXF` (the pavement
  paths) and `Apps/Res/SIMSCRPT.IXF` (the scripts); from `PATTRIB`, `VATTRIB` and `ANSPRATT` a person's script
  number, a vehicle's length and speed, and every animation of a figure by its number. With the English (UK)
  language the left-hand set in `SSimData/English-UK` is read in place of the first two
  ([`../ui/LANGUAGES-NOTES.md`](../ui/LANGUAGES-NOTES.md)).
- **How a block sits on a tile.** A block's number is the piece's number and its quarter-turn,
  `piece << 8 | turn`, the same pair the road tables and the saved city use, so no turning is needed: the block's
  x runs along the map's x and its z along the map's y, 256 to the tile. On every road and rail tile of the 59
  cities: all have a block, and 99.7% of the points of every lane and all the points of every pavement lie over the
  piece's own artwork.
- **Leaving a tile.** A link that leaves the tile carries a heading of 32 to the turn; divided by 8 it is the side:
  0 towards smaller x, 1 smaller y, 2 larger x, 3 larger y, the order the road tables number a tile's neighbours
  in. The lane or pavement carries on from the point of the next tile's block at the same place. Nearly every join
  is exact to 1/256 of a tile. The ramps' are 16/256 off, and a few rare pieces up to 32/256 (the pieces where a
  straight road meets a diagonal); those gaps are crossed in a straight line.
- **Headings between two sides** (4, 12, 20, 28) are used by two pieces only, `36B1` and `36B2`, the middle of the
  curve between two diagonals: the pavement round the outside of that curve cuts the corner of the tile, and its
  one point there leaves by either of two sides. The diagonal pieces do not use them.
- **Heights** are in 256ths of a step of land. A block starts with the heights of the tile's four corners, in the
  order (x0, z0), (x1, z0), (x1, z1), (x0, z1), and a lane's points have heights of their own. Taking the corners'
  height under each point from the point's leaves what the lane is raised by: nothing on a road, level or sloped;
  4 steps on a highway; 2 steps falling to none along a ramp; 79/256 on a railway's lanes; about 7 on a bridge's
  deck, counted from the water. The corner heights turn with the piece.
- **A road's end** (`2BD9`, and a diagonal's `7CF` and `4654`) has a loop: the lane in runs round to the lane out,
  and the pavement on one side runs across to the other. Cars and people turn round at a road's end.
- **A crossing** (`2B`): each lane in ends on a point with three ways on. Its pavements run round the four corners
  and across each of the four arms.
- **Straight lanes** run at 80 and 175 of 256; **pavements** at 15 and 240. On a diagonal the two lanes are about
  0.13 of a tile either side of the painted line, because the same lanes are crossed aslant.
- **The wide curve between two diagonals** (`36B0` to `36B3`): two of its tiles carry both lanes, and the other two
  one lane each, the outer lane swinging over them. **The wide curve from a straight road to a diagonal**
  (`36BA` to `36BD`, `36BE` to `36C1`): three tiles carry both lanes and the fourth (`36BC`, `36C0`, the sliver
  inside the bend) none, but it does carry the pavement, so people come back round the inside of a bend that cars
  miss.
- **A pavement path does not always start on the point it leaves from** (the diagonal's end, `7CF`): the few units
  between are walked too.
- **A highway ramp is one way.** Of the four on-ramp pieces `3B22` to `3B25`, two take cars up (one lane) and two
  bring them down (one lane that ends on a choice of two points at the road). The side of a crossing or a T that
  faces a ramp coming down has a lane out with nothing to take it.
- **Lanes that leave their tile with nothing to take them**, 1,846 in the 59 cities: the map's edge (about 460),
  a straight road or a T beside the avenue piece `2BC4` (about 340), the side of a crossing or a T that faces a ramp
  (about 350), and a road that runs up to a railway with no crossing piece (about 150). A car that takes one fades
  out at the tile's edge.
- **A script's steps as they are run here.** Op 0: walk `count +-v` path pieces showing animation `anim` at
  `speed +-v`, the count and the speed picked once for that walk. Op 1: stand and play animation `anim`
  `count +-v` times. Op 2: run another script `count +-v` times. When the top script ends the person goes. A "path
  piece" is one path of a block: a tile's length of pavement, a corner, or a crossing of the road.

## From the game's code

`Apps/STRTSIM.DLL`; [`STREETSIM-NOTES.md`](STREETSIM-NOTES.md) has the addresses.

- **A speed of 115,200 is one tile a second** (a tile is 256 and times are in millionths of a second).
- **A drawing of a standing animation lasts 0.3 s too.** The handler for op 1 (`0x1000bb09`) compares the time since
  the last drawing with 300,000, the same number the walk uses.
- **A car keeps 28 units behind the one in front** (28/256 of a tile).
- A road vehicle moves at its lane's speed; its own speed in `VATTRIB` is not used on a road.

## From the video

The two paces timed on Longplay #1 part 5 agree with the tables: cars 0.555 of a tile a second against the road
lanes' 0.5556, and people 0.105 in the middle, 0.075 to 0.145, against the ordinary walker's script of 0.109,
0.065 to 0.152.

Not looked for on the video: people standing and what they do, cars turning round at a road's end, and how close
cars sit in a queue.

## Estimates

- **Which way at a crossing.** The game's own cars take any way on at random
  ([`STREET-CARS-NOTES.md`](STREET-CARS-NOTES.md)), and a vehicle on a route takes the way to the next tile of it.
  Any other vehicle takes straight on three times in five, left or right once in five each. A way that leads off
  the tile to nothing is taken only when there is no other.
- **Which way a person turns**: evenly among the ways on from where it stands, never straight back unless there is
  nothing else. This is why people cross the road at crossings and road ends.
- **How long a person stays**: no more than 40 path pieces (`WALK_MOST`); most scripts end sooner by themselves (10
  pieces for most walkers). See [`STREET-LIFE-NOTES.md`](STREET-LIFE-NOTES.md), "People".
- **When the streets first fill** each person starts at a step of its script picked at random, part of the way
  through it. Otherwise every jogger in the city would be stretching at once.
- **A vehicle's length** in `VATTRIB` is read as 256ths of a tile, and the 28 units are kept between one car's back
  and the next one's front. A vehicle with no length there is taken as 40/256 (`CAR_LENGTH`).
- **Where lanes do not quite meet**, anything within 0.15 of a tile counts as the same point (`JOIN_CARS`,
  `JOIN_PEOPLE`).
- **A pace is never slower than 2,000** (0.017 of a tile a second), in case a script's spread takes it to nothing.
- People and cars on a ramp or a highway are placed by the block's heights; nobody walks on a highway (its blocks
  have no pavements).

## How it is put together

- `src/assets/movers.js`: `Assets.addMovers` fills `blocks` (number to corner heights and the points of the
  pavements and of the lanes, each with its links), `lanePaths` and `walkPaths` (number to points, in tiles, with
  the length so far at each), `scripts` (number to steps), `personScript` (a person's type to its script),
  `vehicleInfo` (a vehicle's type to its length, speed and script) and `anims` (a figure's animations by number).
- `src/motion/streets.js`: `graph(code)` turns a block into two nets, one for cars and one for people. A net is
  the block's points, each with the **ways** on from it (along a path to another point of the tile, with its
  length, speed, and how far above the block's ground it runs) and the **sides** it lets one off the tile by. A
  railway's lanes on the pieces where a road crosses one are left out for cars. `survey()` gives every tile its
  nets (`carNet`, `walkNet`, and the railway's and subway's).
- `src/motion/cars.js`: `carNext` (where a car at the end of a way goes), `carOut` (the point of the next tile
  it arrives on), `leadsOn`, `joinLane`, `moveCars`. A car is on one way of one tile and knows the next.
- `src/motion/walkers.js`: `act` (the script engine: a stack of scripts, each with its place and its repeats
  left), `leave` (the way on from a point), `putWalker`, `moveWalkers`.
- `src/motion/motion.js`: `where(mover, out)` gives anything's place, heading and height above its tile's
  ground; `level` turns that into a height on the map (a deck, a ramp or the ground).
- `src/motion/rules.js`: the constants named above.

## Checked

`node checks/checkmotion.mjs`, over the game's 59 cities:

- **The tables load**: 862 blocks, 908 lanes, 192 pavement paths, 24 scripts; every person the producer tables can
  send out has all 16 pictures of every drawing of every animation it has (720 animations).
- **Twenty seconds in every city.** Every car and person is on a tile whose block it is moving on. On a straight
  road cars are 46 to 49 of 256 right of the middle, at the lane's 64,000; people are 15 or 16 of 256 from the
  tile's edge, at a pace their script allows (ordinary walkers 7,500 to 17,500). Nothing moves further in a
  thirtieth of a second than its pace allows. No two cars in a lane overlap.
- **Against the road artwork**: of about a million sightings of a car or a person on level road, no car is off a
  road piece's picture and about 20 people in a million are, at the game's own junctions of a straight road with a
  diagonal.
- **Highways** carry cars on lanes faster than a road's, and bridges on their decks. **People standing** are seen
  in 13 different animations.
- **Every way of every block** on a level road tile, used or not (374 ways of 142 blocks): the lane's middle and
  0.08 of a tile to either side are over road artwork.
- **Joins**: of 628,683 places where a lane leaves one tile for the next, all but 432 meet within 0.01 of a tile,
  and none is further than 0.15 (104 are over 0.07: the rare pieces above).
- **The game's 584 wide curves** carry the lanes their blocks give: both, both, and one each on the other two
  between two diagonals; both on three tiles and none on the fourth from a straight road to a diagonal.
- **A road laid in build mode** (straight, wide curve, diagonal, wide curve, the other diagonal, end): the lanes run
  0.08 to 0.18 of a tile from the painted yellow line and never on it. A car and a person sent from the first tile
  go to the far end, are turned round by it, and come back to the start along the other side, over the artwork all
  the way, without a jump: the car at 0.558 of a tile a second, turning 45 degrees and then 90 on its way out; the
  person at 0.1085, coming back round the outside of the second curve and the inside of the first.

In the browser, `tests/motion.mjs` times cars and people by the clock on the wall: a car goes its lane's 0.5556
of a tile a second, each person the pace its script gave it, and some people are seen standing.

## Open questions

- **Animation 11** (waiting?) and **script 48 / op 200** are not used. Scripts 17 and 18 are named by no person.
- **The avenue piece `2BC4`** beside a straight road or a T, and the few rare joins that are an eighth of a tile
  apart, have not been looked at one by one.
