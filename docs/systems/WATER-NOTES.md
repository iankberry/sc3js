# Water: pipes, pumps and what water does

Pumps, water towers and desalination plants that supply water, pipes that carry it, the underground view that shows
it, and water as what lets a zone build past its smallest buildings. How a short supply is shared, and what each
building wants, is in [`WATER-SHARING-NOTES.md`](WATER-SHARING-NOTES.md); what pollution does to a pump, where a pump
and a desalination plant must stand and what the treatment plants clean, in
[`WATER-POLLUTION-NOTES.md`](WATER-POLLUTION-NOTES.md); pipes over rough ground in
[`PIPE-GRADING-NOTES.md`](PIPE-GRADING-NOTES.md); water with the neighbours in
[`NEIGHBOR-NOTES.md`](NEIGHBOR-NOTES.md). The pipe pieces are chosen by the game's tables
([`TILING-NOTES.md`](TILING-NOTES.md)).

## What the port does

- **The Water pipe tool** (key `9` in the viewer) turns the view underground, as the game's does. A pipe is laid
  like a road: click, move, click. It costs $5 a tile and passes under buildings, roads and water. In the underground
  view the bulldozer takes up pipes ($5 a tile) and the water buildings, and leaves everything above alone. Undo,
  redo and Save city cover pipes.
- **The water buildings** are in the building list: a pump supplies 1,500, a tower 600, a desalination plant 5,000.
  They need power. They are pieces of the pipe network: the pipes beside one join it (`rejoinPipes`).
- **A pipe waters seven tiles to each side**, in a square, once it is joined to a working source, and so does the
  source itself.
- **Water decides density.** A medium or dense zone without water grows only the smallest kind of building, however
  many people the city has (`Sim.stageAt`: 3 on a watered tile, 1 on a dry one). Where water reaches, it grows what
  the zone allows, and blocks of small buildings are cleared and built again taller
  ([`ZONE-DEVELOPER-NOTES.md`](ZONE-DEVELOPER-NOTES.md)). A light zone is not changed by any of this: its list has only
  the smallest kind. A denser building without water may be abandoned; the smallest kind lives on without it.
- The page shows "Water 829 of 1,200" beside the population, and "City Needs Water" or "City Needs More Water"
  among the city's needs. The pointer names land as Watered, Unwatered or Insufficient Water, the words of the game's
  own water map.
- **The water map is worked out again whenever the city changes** (`Sim.flow` in `sim/survey.js`), so the player sees
  what a pipe will water as it is laid. `sim.watered` is 1 for a tile with water, 2 in reach but the supply ran out
  first, 0 out of reach.
- **The underground view** shows bare ground brown, bare ground with water grey, roads grey, zoned land without water
  orange (paler while it is empty), zoned land with water teal while empty and blue once built on, with pipes, pumps,
  towers and plants drawn in it. The colours are in [`GROUND-NOTES.md`](GROUND-NOTES.md), "The underground view".

## From the game's files

**`SC3WaterLayer.ini`** (in `Apps/Sys/SYS.PAK`, `[TuningParameters]`):

| Setting | Value | Used as |
|---|---|---|
| `WaterFromPipe` | 7 | tiles a pipe waters to each side |
| `WaterPumpCapa` | 1500 | what a pump supplies |
| `WaterTowerCapa` | 600 | what a tower supplies |
| `DesaltPlantCapa` | 5000 | what a desalination plant supplies |
| `[AgentIDModifiers]` | one number for each kind of building | what it uses a tile: 2 for a light home, 5 to 8 for a medium one, 11 to 14 for a dense one, 1 to 10 for shops, 1 to 11 for industry, 10 for a farm, 10 for a coal plant, 15 for a small park (`WATER-SHARING-NOTES.md`) |
| `WaterPumpDistanceFactor` | 20 | the share a pump two tiles from fresh water gives (`WATER-POLLUTION-NOTES.md`) |
| `WaterPumpLife`, `WaterTowerLife`, `DesaltPlantLife` | 110, 130, 100 | the years each lasts; a pump's decline starts at half its life (`sim/rules.js`, `PUMP_DECLINE`) |
| `WaterConservationFactor`, `WaterMeterFactor` | 10, 5 | what the two ordinances save (`WATER-SHARING-NOTES.md`) |

Prices (`SC3BudgetLayer.ini`): pipe $5 a tile, pump $300, tower $150, desalination plant $1,500, treatment plant
$15,000, a pipe to the map's edge $2,000.

**What the game says about itself** (`Apps/Res/Text/ENGLISH`, the advisers' messages and the building catalogue):
zones without water develop only low-density buildings whatever they are zoned for; a pumping station must be next to
fresh water, a tower pumps the same anywhere, a desalination plant must be next to salt water; pumps need
electricity; zones must be piped to a main "or close by" one; buildings are abandoned for lack of water and people
may move back once it is restored; pumps wear out.

**The underground soil** is `PALUNDER.BMP` ([`../formats/PALETTES-NOTES.md`](../formats/PALETTES-NOTES.md)).

## From the game's saved cities

- **Pipes.** 36 of the 59 bundled files have pipes, 123,194 in all. They are list 1 of the save (8 bytes each, as
  roads are), all with the high word `0x3000` and a height equal to their tile's first corner. 39% lie under a
  building, 44% under a road, rail or power line, and 609 under water. There are next to none on uneven ground: the
  game reshapes it under a pipe, and so does the tool (`PIPE-GRADING-NOTES.md`). No bundled city has a pipe under a
  water building, and the pipes next to them are the pieces that join them.
- **Water and density.** For every building of a denser kind (the second or third density of a zone's list in
  `SC3ZoneLayer.ini`, fillers left out), the distance to the nearest pipe or water building, counting a diagonal
  step as one:

  | Tiles from a pipe | 5 or less | 6 | 7 | 8 | 9 | 10 and more |
  |---|---|---|---|---|---|---|
  | Second density (occupied, abandoned or being built) | 18,824 | 340 | 49 | 3 | 2 | 1 |
  | Third density | 8,445 | 148 | 20 | 1 | 0 | 0 |
  | Smallest kind, for comparison | 69,818 | 2,217 | 827 | 66 | 39 | 295 |

  Of 27,833 denser buildings, 69 stand exactly seven tiles off and 7 stand further. That is the rule the adviser
  states, and it puts the reach at seven tiles with a diagonal step counted as one.
- **Pumps stand by the water.** Of the 1,865 pumps in the bundled files, 1,134 are beside a wet tile, 637 two tiles
  off, 93 three and one four. None is further.
- **The scenario London Fires** opens with most of its pipes cut off from its pumps: water reaches 305 of its 859
  denser pieces.

## From the longplay

Part 5; the times are in `docs/video/longplay-01/part-05.md`.

- **The shape of watered land is a square**: the grey and blue round a pipe have straight edges along the tile rows
  and square corners (13:42, 3:02, 11:04). At 13:42 a corner of the grey lies seven tiles out both ways from where the
  pipe then ended, and the far edge of a built block, more than seven tiles from its pipe, is still orange.
- **What the colours mean**, read by putting the underground view at 3:02 beside the same ground above it at 3:03:
  a ballpark and built residential blocks are blue; empty residential and commercial zones inside the pipes' reach
  are teal; unzoned grass inside it is grey; a single empty tile inside a built block is teal (13:42). Outside the
  reach, empty zoned blocks are pale orange and the built edge of a block a darker orange. Streets are grey whether or
  not there is water (13:42, between two dry blocks).
- **Pumps and the other water buildings are drawn in the underground view**, with the pipes curling into them (6:28,
  11:00). The walled works with a pool at 10:35 is a water building: it is drawn there at 11:00, with a pipe to it.
- **Water is slow to arrive.** A pipe laid across open ground between 12 and 25 September 1942 has no grey round it at
  11:02 and has it by 6 October (11:04). At 6:29 a pipe is drawn on 25 February 1939 and the blocks beside it are blue
  in the next second, dated 2 March. Both times the month had turned in between, so the game very likely works the
  water out on the first of the month (its water layer's month, `WATER-SHARING-NOTES.md`). Two cases.
- **A block is rebuilt about two months after its pipes arrive** (13:54), and a block that has no water grows nothing
  bigger than a tile.

## Estimates and choices

- **Water arrives at once** here, where the game works it out on the first of the month: a choice of the port's, so
  that the player sees what a pipe will water as it is laid.
- **A denser lot keeps to watered land**: when a block is rebuilt, tiles the water does not reach are left as they
  are. At 13:54 a few lawns and two tiles of the second block were left; whether that was the water's edge cannot be
  told.

## No sign for no water

No sign stands over a dry building in the city view: the game has none ([`MOVEMENT-NOTES.md`](MOVEMENT-NOTES.md)). Water
counts toward a building's fire risk (`NoWaterEffect=25` under flammability, `disasters/fire.js`).

## Where the code is

- `src/edit/pipes.js` and `edit/underground.js` (the pipe tool, shared with the subway): `pipePiece` (level or
  slope), planning and laying, `rejoinPipes` (when a water building is built or bulldozed), the bulldozer's cost and
  work underground. `PIPE` and `WATER_NODE` are in `edit/tables.js`.
- `src/sim/tuning.js`: `tuning.water` from `SC3WaterLayer.ini`. `src/sim/survey.js`: `flow` makes
  `sim.watered` and `sim.stats.water` (`made`, `used`, `wanted`, `short`, `sources`, `idle`, `networks`).
- `src/render/scene.js` and `render/scene-draw.js`: the underground view's washes and the water buildings.
- `game-files.json` lists the pipe tables.

## Checked

- `checks/checkwater.mjs`: the pipe pieces against the saved cities ([`TILING-NOTES.md`](TILING-NOTES.md)); all
  1,865 pumps are within four tiles of water; water reaches 75,222 of the 75,228 occupied pieces of the denser kinds
  in the files with pipes; a pipe is laid for $60, saved, read back, half taken up and undone to the starting bytes.
  A town with homes, shops and industry at medium and dense zoning runs with no water and grows nothing denser than
  the smallest kind; towers and pipes laid under its west half: the water stops exactly seven tiles from the pipe,
  and denser buildings grow on the watered half and none on the dry half; with the towers bulldozed the denser
  buildings are abandoned and the small ones live on; a pump beside water makes its water once it has power, one far
  from water or without power makes nothing. The underground view of that town is drawn and its six colours held
  against the video's.
- `tests/water.mjs` (browser): key 9 takes out the tool and turns the view underground; the tooltip prices ten
  tiles at $50 and the pieces laid are the ones previewed; the zone turns from orange to teal; ground seven tiles from
  the pipe is grey and eight is brown; the readout, the pointer's words, the bulldozer underground, undo; with water a
  medium zone grows buildings bigger than a tile; the picture matches a redraw from nothing at each step.
