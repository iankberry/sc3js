# Trade and freight by the game's count

The game asks 1.3 to 2 times as much trade and freight as the buildings' figures in its settings file seem to
give. This note gives the reason, which is in `SIMRCI.DLL` (the game reads the last number of a line with a remark
as hexadecimal), what the saved cities show, and what is built. The demand valves themselves are in
`DEMAND-VALVES-NOTES.md`.

Trade (valve 5001) is what shops need from outside the city and freight (8001) what industry needs. Each month
the game adds up what is offered and what is asked for. The share in use, in percent, is the cap on the shops'
or industry's demand bar: the bar is held under `2,000 - 20 x cap` (`0x1000ee50`, `0x10016061`).

## What the game does

1. **What buildings ask for and offer** comes from `SC3ValveLayer.ini` `[AgentValveEffects]`, a line for each
   kind of building: `5100=5000:18:0+7000:0:17+5001:0:18   Low density, low-med land value`. Each part is a
   valve, what the building supplies to it and what it asks of it, for one tile.
2. **The line is not read as it looks.** The routine that takes a line apart (`0x1002e4ad`) cuts it at each `+`
   and each `:` and hands every piece to the game's reader of numbers (`0x1003b5ce`). That reader takes a piece
   for hexadecimal when it starts `0x`, and also when it has one of the letters a to f anywhere in it, in
   either case. The last piece of a line still has the remark on it: `18   Low density, low-med land value`.
   The remark has an `e` and a `d`, so the piece is read as hexadecimal up to the first character that is not
   a hexadecimal digit: `0x18`, which is 24.
3. **So the last number of every line with a remark is hexadecimal.** For shops and industry that last number
   is the trade or freight asked for:

   | kind | the file says | the game reads |
   | --- | --- | --- |
   | 5100, 5500 light shops | 18, 17 | 24, 23 |
   | 5700, 6100 medium shops | 64, 61 | 100, 97 |
   | 6300, 6700 dense shops | 130, 128 | 304, 296 |
   | 8100, 8300, 8500 dirty industry | 20, 67, 130 | 32, 103, 304 |
   | 8700, 8900, 9100 clean industry | 17, 61, 129 | 23, 97, 297 |
   | 9300 farms | 11 | 17 |

   For a civic building the last number is its jobs. Single digits are the same either way, so only four
   change: the Courthouse, the Medical Research Center and the Science Center have 21 jobs a tile where the
   file says 15, and the Performing Arts Center 16 where it says 10. Homes' lines have no remark and are read
   as written, which is why fun (3001) always came out to the unit and trade and freight never did. The
   numbers before the last are never touched: a dense shop still supplies 130 of commerce and 123 jobs.
4. **Every tile counts.** The monthly manipulator (`0x1002f5af`) multiplies each figure by the building's two
   sides. That holds for the pieces of an airport (500 of trade and 100 of freight a tile) and a seaport (100
   and 250) and for the Spaceport, whose 30,000 a tile on 25 tiles offer 750,000 of each.
5. **Connections** are added when the month closes (`0x1002efe8`): the valve layer asks the neighbours' layer
   how many road, rail, highway and subway connections there are and adds `[ConnectionValveEffects]` for each
   (a road 12,000 of each, rail 25,000 of freight, a highway 10,000 and 7,000, a subway 25,000 of trade). The
   number is the one each neighbour keeps, not the tiles on the edge.
6. **Each month starts** with 25,000 of trade and 70,000 of freight on offer from the world outside
   (`InitialConnectionSupply` in `SC3ComLayer.ini` and `SC3IndLayer.ini`).

## What the saved cities show

`checks/checkdemand.mjs`, over the 22 distinct saved cities whose valves have run:

- **What is offered** is the game's to the unit in all 44 figures. It takes every tile of an airport, a seaport
  or a Spaceport (a Spaceport alone is 720,000), and the connections each neighbour keeps, which are fewer than
  the tiles on the edge in Berlin (6 roads for 19 tiles) and Frankfurt (no highways for 16).
- **What is asked for** is the game's to the unit in 8 figures: both in Craterville, Separation Anxiety and Top
  of the World, trade in Betterfeld and Lord of the Locusts. It is within 3 in 100 in 37 of 44 and off by 0.6%
  in the middle. The file keeps last month's figure and the buildings are today's, so a city built on after
  its last month's end is off by as much as its shops' or industry's supply is (Madrid, Mount Herrang, the
  transportation tutorial). Read as written, every city would be 1.3 to 2.1 times low.
- **The caps** on shops and industry that come of the two are the game's within 3 points in 42 of 44, and
  equal in most. Read as written they would be far off: Liverpool's shops 22 against the game's 39, Madison's
  industry 12 against 23.
- **Jobs.** With the four civic buildings read the game's way, what homes are asked for (two residents a job)
  moves closer to the game's in 7 cities, by 0.1 to 0.3 of a percent, and further in one that was changed
  after its month's end (the transportation tutorial).
- Five small towns fix the figures one by one. Lord of the Locusts has 72 tiles of light shops and asks for
  1,728 of trade: 24 a tile. Top of the World and the sea and air tutorial give two equations for medium and
  dense dirty industry, and the answer is 103 and 304 in whole numbers.

## What is built

- `gameNumber` in `src/formats/settings.js` reads a number as the game does, and `rawSection` gives a
  section's lines with their remarks kept. `tuning.js` reads `[AgentValveEffects]` and
  `[ConnectionValveEffects]` through them.
- `survey.js` counts trade and freight on every tile of a building, as it does fun.
- `linkSupply` in `sim/city-hall/neighbors.js` counts the connections each neighbour keeps. In play the two counts
  move together: `addLink` and `dropLink` change both.

## What it means in play

- Shops and industry are capped hard. A city that offers little trade runs out soon: Europolis's shops are at 100
  in 100, as in the game, which holds their bar at nothing (read as written they would be at 82).
- Dense shops and factories cost the most: one tile of dense shops asks for as much trade as 13 tiles of light
  ones. Connections, an airport and a seaport are worth correspondingly more.
- A Spaceport all but ends the limit: 750,000 of each.
- A courthouse, a research center and a science center bring 40% more jobs than their lines seem to say, and so
  ask for more residents.

## The same reader elsewhere

The reader is all through the game (19 of its programs and libraries carry a copy), and wherever a routine hands
it a piece of a line with the remark still on, a number of two digits or more is read as hexadecimal. Every file in
`SYS.PAK` was searched for lines that end in a number and a remark, and the routine that reads each such section
was read:

| Section | Read by | How the number before the remark is read | What changes |
| --- | --- | --- | --- |
| `SC3ValveLayer.ini` `[AgentValveEffects]`, `[ConnectionValveEffects]` | `SIMRCI.DLL` `0x1002e4ad` | the game's reader, remark and all | this note |
| `SC3Aura.ini` `[AgentIDModifiers]` | `SIMMISC.DLL` `0x100020a3` | the game's reader, remark and all | one line |
| `SC3Pollution.ini` `[AgentIDModifiers]` | `SIMECO.DLL` `0x1000564a` | C's `sscanf` with `%d:%d,%d:%d,%d` | nothing |
| `SC3WaterLayer.ini` `[AgentIDModifiers]` | `SIMUTIL.DLL` `0x1000d16b` | C's `sscanf` with `%d` | nothing |
| `SC3Crime.ini` `[AgentIDModifiers]` | `SIMSERV.DLL` `0x1000689e` | the reach by the game's reader from the text before the comma; the amount by C's `atol`, held to 127 either way | nothing |
| `SC3LandValue.ini` `[AgentIDModifiers]` | `SIMRCI.DLL` `0x1001c532` | the game's reader, from the text before each colon, which has no remark | nothing |
| `SC3BudgetLayer.ini` `[BuildingPlacementCosts]` | not read | decimal on film (a coal plant costs 5,000, not 20,480) | nothing |

So the pollution, water use and crime figures are read as they are written, and so does the port. The saved cities
say the same where they can: what every building adds to the air and the water comes out to the unit in 35 of 38
files and the garbage in 99.7 squares in 100, with the file's decimal figures (`WATER-POLLUTION-NOTES.md`,
`GARBAGE-NOTES.md`).

The aura is read the valve layer's way: the points of a line are read with the remark behind them. Every line's
points are a single digit, which is the same in either base, but for one: Quigley Castle (the cheat's building)
gives 48 points of aura where the file says 30. That is built (`sim/growth/aura.js`), and `checkparks` holds it.

## The valve layer's map

The same manipulator writes each building's supply and jobs, tile by tile, into a map of bytes, and the month's
end makes it "last month's". A saved city keeps it as the first of the layer's two maps, and it is full in every
city with buildings (up to 255 a tile). The second map, this month's, is always empty in a file. The trip count
reads the first ([TRIPS-NOTES.md](TRIPS-NOTES.md)).

## Where the code is

- `src/formats/settings.js`: `gameNumber`, `rawSection`.
- `src/sim/tuning.js`: `tuning.valves`, `tuning.links`.
- `src/sim/survey.js`: `stats.ask`, `stats.give`. `src/sim/city-hall/neighbors.js`: `linkSupply`.
- `src/sim/growth/demand.js`: `valveCap`, `CAPPED_BY`.
- `checks/checkdemand.mjs`: the reader, the figures, and the 22 cities.
