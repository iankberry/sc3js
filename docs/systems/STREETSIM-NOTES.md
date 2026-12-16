# The street sim's tables: scripts, lanes and producers

`SIMSCRPT.IXF` and the tables around it, which the street sim (`Apps/STRTSIM.DLL`) works from. `tools/ssim.py` reads
all of them. Each section says where it comes from: **the game's files** (what the bytes hold), **the game's code**
(read from the disassembly of `Apps/STRTSIM.DLL`, with its address), **the video**, or **an estimate**. Things not
settled are under "Open questions". What the street sim does with them is in
[STREET-CARS-NOTES.md](STREET-CARS-NOTES.md) (the cars) and [STREET-LIFE-NOTES.md](STREET-LIFE-NOTES.md) (trains,
buses, boats and people).

**The short version.** `SIMSCRPT.IXF` is small: 24 scripts of one to four steps that say how each kind of person
walks (how far, how fast, which animation, when to stop and do something) and that a car simply drives. Two tables
next to it, `TRBLKATT.IXF` and `VPATHATT.IXF`, hold **the lane of every road, rail, subway and highway piece, point
by point, how the lanes join at each crossing, and the speed on each lane**. The road speed in them is 64,000, which
is 0.5556 of a tile a second: the 0.555 measured on the video. The port drives on these lanes and runs people from
these scripts.

## The units

**The game's code.** Three constants make every number below readable:

- **Place:** a tile is 256 across. A point is three whole numbers, x, height, z (the middle one is 0 on flat pieces).
- **Speed:** the code multiplies a speed number by 2.22222e-9 to get units a microsecond, so **a speed of 115,200 is
  one tile a second** (`tiles a second = number / 115200`). Read as metres an hour with a 32 m tile, the numbers are
  sensible: a walker's 12,500 is 12.5 km/h, a road's 64,000 is 64 km/h.
- **Time:** microseconds. A person's walk shows each drawing for 300,000 (0.3 s); a vehicle's own animation shows
  each for 20,000.

## `Apps/Res/SIMSCRPT.IXF`: the scripts

**The game's files.** 24 entries of text, 22 KB in all. An entry's group number is the script's number. The text is a
count of steps, then for each step a line `op <tab> number of arguments` and one argument a line:

    1
    0	5
    10
    0
    1
    12500
    5000

**The game's code** (the reader is at `0x10016186`; people's steps are run at `0x1000adb2`, vehicles' at `0x10019c70`).
`n +-v` below is a whole number picked evenly between `n - v` and `n + v`, new for every person.

| op | for a person | for a vehicle |
|---|---|---|
| 0 | walk `count +-v` path pieces showing animation `anim` at speed `speed +-v`. Arguments: count, v, anim, speed, v | drive `count +-v` path pieces showing animation `anim`. Arguments: count, v, anim |
| 1 | stand and play animation `anim` `count +-v` times. Arguments: anim, count, v | play an animation |
| 2 | run another script `count +-v` times. Arguments: the script's key (two fixed numbers and its number), count, v | the same |
| 3 | | follow the vehicle in front showing animation `anim` (a train's cars) |
| 200 | | only script 48, for the parade-like vehicles (below) |

When a person's top script ends, the person is taken off the map. A "path piece" is one stretch of pavement or lane
in the tables below; along a straight road tile a pavement piece is 0.88 of a tile.

**What the 24 scripts say** (`python3 tools/ssim.py game scripts` prints them all with who uses them):

| script | who | what |
|---|---|---|
| 1 | most walkers (26 kinds) | walk 10 pieces at 12,500 +-5,000: **0.109 +-0.043 of a tile a second**, then gone |
| 2 | Cops & Robbers | run 4 +-1 pieces at 0.174, run 2 +-1 at 0.208, stop and play an animation once, walk off 6 +-2 at 0.069 |
| 3 | Jogger | stretch (animation 12) 5 +-2 times, then jog 8 +-4 pieces at 0.148 |
| 4 | Teacher ringing a hand bell | stands and rings 2 +-1 times; never walks |
| 5 | Army guy drilling | march 10 +-6, drill animation 30 +-10 times, another 40 +-10 times, march off 15 +-3 at 0.156 |
| 6, 10 | Tourist | script 10 a hundred times: walk 5 +-2 pieces, stop and look (animation 10) 2 +-1 times |
| 8, 9 | Kid with backpack | script 9 two hundred times: walk 6 +-2 at 0.104, then skip 6 +-2 at 0.148 |
| 10 | Walking conversation, toga party, sweeping the sidewalk | walk 5 +-2 pieces at 0.104, stop and act 2 +-1 times |
| 11 | Kid on bicycle, skateboarder | ride 12 +-5 pieces at 0.217 |
| 12 | slow walkers: carrying boards, luggage, hobos, hand trucks | 5 pieces at 0.087 +-0.026 |
| 13 | Sim in business suit, Ed Koch | walk 10 +-5 pieces at 0.104, then play animation 14 10 +-1 times |
| 15 | Swaggering sim | walk 5 +-2 at 0.087, swagger animation 2 +-1 times |
| 16 | Bike messenger | ride 25 +-5 pieces at 0.234 +-0.087, then an animation once |
| 14 | (named by nothing in these tables) | 10 +-5 pieces at 0.26, the fastest on foot |
| 17, 18 | (no person type names them) | built from animations 17 and 18 |
| 19 | Jailbird | run 5 +-2 at 0.226, stop and look 2 +-1 times |
| 20, 21 | December's figure (person 57) | script 20 three times: walk 2 +-1, then three different animations |
| 7 | (named by nothing in these tables) | two walks, the second with animation 19 |
| 48 | vehicle 84 and the Holidays vehicles 100 to 109 | one step, op 200, no arguments |
| 2001 | every road vehicle, the locomotive, the subway's front car | drive 10,000 pieces showing animation 20: in effect, drive until there is nowhere to go |
| 2002 | every other train and subway car | follow the one in front |

So a car has no script worth the name. What a car does is in the traffic blocks.

## The tables the scripts work with

All in `Apps/Res/SSimData`; one record an entry, named by the entry's group number.

**The game's files**, layouts checked by parsing every record to its last byte (`python3 tools/ssim.py game check`):

- **`PATTRIB.IXF`** (and `PAttrib_Holidays.IXF`), 52 kinds of person, 28 bytes: `BIN\r`, the sprite's key (its
  number at byte 12), the script's key (its number at byte 24).
- **`ANSPRATT.IXF`** (and `AnSprAtt_Holidays.IXF`), 128 sprites: `BIN\r`, 8 bytes, sprite number at 12, **a count of
  animations at 16**, then for each: its number (u32), a count (u8), that many drawings (u16 each). The scripts'
  `anim` is this number: 1 is the ordinary walk, 13 riding, 6 jogging or marching, 10, 12, 14 and so on the things
  done standing.
- **`VATTRIB.IXF`** (and `VAttrib_Holidays.IXF`), 77 vehicles, 49 bytes: `BIN\r`; a flag at byte 4 that is 1 only
  for the police car, ambulance and fire engine; three sound numbers at 5, 9 and 13; a length at 17; the sprite's
  key (number at 29); the script's key (number at 41: 2001, 2002, 48, or 0 for boats and aircraft); a speed at 45.
  Speeds: most cars 123,999; police car, ambulance and sports cars 169,999; buses and limousines 140,000; bulldozer
  70,000; moped 60,000; Brady Wagon 24,999; everything on rails 130,000; boats 30,000 to 50,000; aircraft 150,000
  to 200,000.

**The game's code.** The third sound is the siren (114 police, 130 ambulance, 113 fire): it is played at random,
checked every fourth path piece with an even chance (`docs/sound/SOUND-NOTES.md`, the vehicles). The length is
doubled when the record is loaded (`0x1001d8ea`).
A road vehicle's speed on a piece is the lane's speed, taken from the traffic block (`0x1001b12f`). The record keeps
the vehicle's own speed as a float at +0x18 (`VATTRIB` speed x 2.2222e-9, 0x1001d9c4), and in `STRTSIM.DLL` only the
boat's start (0x100053fe: half to all of it) and the record's writer (0x1001daaa) read it, so the moped and the
Brady Wagon go at a road's pace. Boats and aircraft use theirs: a boat sails at a pace picked between half its speed
and all of it, and the long ones get a wake (vehicles 97 and 98).

**The video** agrees: every car, whatever its kind, measures 0.555 of a tile a second.

## The traffic blocks: lanes, crossings and speeds

**The game's files.** Two tables in `SSimData/ENGLISH` (and again in `SSimData/English-UK`).

**`TRBLKATT.IXF`**, 862 "traffic blocks". A block's number is `piece << 8 | rotation`, where piece is the network
piece's number in the building table (29 is a straight road), so there is one for every way round every piece of
road, rail, subway, highway, bridge, tunnel mouth and ramp. A block is the map of one tile for whoever crosses it:

    BIN\r
    4 x i32    the heights of the tile's corners (a slope's rise)
    u8         a flag
    BIN\r      the pavements
    u32 count of nodes, each: u32 number, i32 x, height, z, u32 count of links,
               each link: u8 node it goes to (255: it leaves the tile), u8 flag, u32 path, u32 1 if the path is
               walked backwards
    BIN\r      the lanes (not in every block)
    u32 count of nodes, each: u32 number, u8, i32 x, height, z, u32 count of links,
               each link: u8 node it goes to (255: it leaves the tile), u8 flag, u32 path, u32 SPEED

A link that leaves the tile names no path, and its flag is the way out: a heading of 32 to the full turn (0, 8, 16
and 24 are the four sides; 4, 12, 20 and 28 lie between two sides, and only the pavement of the pieces `36B1` and
`36B2` uses them, where it cuts a tile's corner). A node with two links inside the tile is a choice: that is how a
crossing offers straight on, left and right. The block of a road's last piece loops the lane in round to the lane
out, so a car turns round there.

**`VPATHATT.IXF`**, 908 lanes, and **`PPATHATT.IXF`** (in `SSimData` itself), 192 pavement paths: `BIN\r`, a count of
points, the points (x, height, z), then six bytes for a lane (the headings it starts and ends on, of 32, and a u32)
or eight for a pavement path. A straight lane is two points; a curve has up to 14.

What they say:

- **A straight road's two lanes run at z = 80 and z = 175**, 48 and 47 of 256 from the middle: 0.185 of a tile.
  Pavements run 15 of 256 in from the tile's edge (at 15 and 240). On a diagonal the lanes are about 0.13 of a tile
  from the painted line.
- **Speeds on the lanes.** Every road, road bridge, rail and subway piece: **64,000, which is 0.5556 of a tile a
  second**. Straight highway: 94,000 and 95,999 (0.82 and 0.83), with a faster lane of 110,000 (0.95) on some
  pieces; other highway pieces 60,000 to 70,000; on-ramps 65,000 and 74,999; interchanges up to 79,999; highway ends
  49,999. "Road Needing Repair" has lanes at 37,999 and 39,999 (0.33 and 0.35): cars slow down on a damaged road.
  Some rail pieces are 55,000. `python3 tools/ssim.py game speeds` lists every piece.
- **The UK set drives on the left.** In `English-UK` the same block has the same nodes and paths, with the links
  turned round: the lane at z = 80 runs the other way. The two folders are otherwise alike piece for piece. The port
  takes the set of the game's language folder (`app/language.js`), so English (UK) keeps to the left.

**The game's code.** A vehicle on a block asks its lane for its speed and moves `speed x time` along the lane's
points (`0x1001a411`); the lane's speed is the link's last number (`0x1001db50`). A car keeps 28 units (0.11 of a
tile) behind the one in front.

## Who is sent out: the producers

**The game's files.**

- **`PPLPROD.IXF`** (and `PplProd_Holidays.IXF`), 63 people producers: `BIN!`, a count of countries, each a name
  (`def`, and `gb` in producer 1), a count of modes, each: a mode number, a count, a rate (float), a small number,
  and the list (weight, key, person type). A building names its producer in property `0x6b`.
  - Most producers have two modes numbered 600 and 400, or 700 and 300, or one numbered 1000. They always add up to
    1000: they are the choices' weights, drawn below 1000 (`STREET-LIFE-NOTES.md`, "Which choice").
  - **Producer 1 goes by the calendar.** Its modes are date ranges packed as month, day, month, day: 1 January to
    30 September and all of November the ordinary mix; **1 to 31 October five figures from the Holidays files**
    (persons 52 to 56, the Halloween costumes); **1 to 31 December person 57** (Santa) half the time. No building
    names producer 1: it is the street sim's general crowd (`STREET-LIFE-NOTES.md`, "The general people").
- **`VCLPROD.IXF`**, 31 vehicle producers: a rate and a weighted list of vehicles. Producer 1 is general traffic
  (rate 7); 1020 to 1024 are boats; 1025 the Brady Wagon. Of the 1,043 records in `OccupantAttribs.IXF`, 341 name a
  vehicle producer (property `0x6c`) and 373 a people producer (`0x6b`).
- **`Apps/Res/TRNPROD.IXF`**, text. Record 1 starts `30 90` and lists four trains, each a locomotive (59), cars
  (coal, box, hopper, passenger, tanker, flat bed, compressed gas) and a caboose (87). Record 2 starts `60 120` and
  is the subway train (89 and its cars 92).
- **`Apps/Res/AIRTRMGR.IXF`**, text. Record 1: `3`, then four aircraft (DC-3, prop plane, military jet, bomber).
  Record 2: `5`, then the helicopter.

## How the port uses them

`assets/movers.js` reads `TRBLKATT`, `VPATHATT`, `PPATHATT` and the attribute and producer tables; `motion/rules.js`
holds the figures (`CAR_GAP` 28 of 256, `STEP_TIME` 0.3 s a drawing); vehicles drive every piece's lanes at the
lane's speed, and cars close up to 0.11 of a tile behind the one in front. People run from their scripts
(`motion/walkers.js`), each kind at its own pace, for its own distance, with the stops and actions, showing every
animation by number. The emergency vehicles' flag in `VATTRIB` and what the street code does in an emergency are in
`docs/systems/FIRE-ENGINES-NOTES.md`. How many cars there are and where is in `STREET-CARS-NOTES.md`; the trip model
that `STTraffic.ini` drives is in the traffic notes.

## Open questions

- **The small number after a producer's rate** in `PPLPROD`. (How the rate becomes a number of people or cars is in
  `STREET-LIFE-NOTES.md` and `STREET-CARS-NOTES.md`.)
- **Animation 11**, which many figures have (4 drawings) and no script names. A guess: the person waiting.
- **Script 48 and op 200**, used by one Unlimited vehicle (84) and the Holidays vehicles; their classes move at a
  fixed 13,500 and were only partly read. Scripts 17 and 18 are named by no person type.
- **Small fields:** the first two sounds in `VATTRIB` (the second looks like the engine: 113 to 125 by kind); the
  flag and the byte in a traffic block's nodes and links inside the tile; the last numbers of a lane and a pavement
  path.
- **A pavement piece in tiles** is 0.88 along a straight tile but shorter round corners, so "10 pieces" is about 9
  tiles at most. Not checked against the video.

## For the tile query

Nothing here is about a building: `SIMSCRPT.IXF` has no building attributes. What a query window needs stays in the
building tables. Two things that may help it: `Occupant.ini` in `SYS.PAK` gives a readable name for every number in
those tables (`ssim.names` reads it), and a building's properties `0x6b` and `0x6c` name the people and vehicles it
sends out.

## How to check any of this

    python3 tools/ssim.py game check        # parses every record of every table to its last byte, both lane sets
    python3 tools/ssim.py game scripts      # the 24 scripts in words
    python3 tools/ssim.py game people       # each kind of person: sprite, script, pace, animations
    python3 tools/ssim.py game vehicles
    python3 tools/ssim.py game speeds       # lane speeds by piece
    python3 tools/ssim.py game block 0x1d00 # one block in full (a straight road); add --uk for the left-hand set
    python3 tools/ssim.py game paths
    python3 tools/ssim.py game producers

The code was read with capstone and pefile from `Apps/STRTSIM.DLL` (image base `0x10000000`). Where to look: the
script reader `0x10016186`; a person's steps `0x1000adb2` (walk `0x1000b256`, stand `0x1000bb09`, sub-script
`0x1000acee`); a vehicle's steps `0x10019c70` (drive `0x1001b280`, speed from the lane `0x1001b12f`, distance
`0x1001a411`); the `VATTRIB` reader `0x1001d8ea`; the lane's speed `0x1001db50`; boats `0x1000539f`. The files are
listed in `Default.ini` in `SYS.PAK`, which is how the tables were found.
