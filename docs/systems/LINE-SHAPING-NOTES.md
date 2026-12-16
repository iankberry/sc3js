# Lines over hills: how the ground is reshaped under a line

The game sets no limit on how steep the ground under a straight line may be. For roads, rail, power lines, pipes
and the subway it cuts and fills the ground under the line until no tile slopes by more than 2, however far that
moves it, and eases the ground round the cut to a slope of at most 4 a step. What it refuses is moving ground beside
something built, and a line whose two ends lie too far apart in height for its length. A refused run is painted red
together with everything after it in the drag. Highways have a planner of their own. The port follows the game's
planner for every line (`src/edit/grading.js`).

## What the saved cities show

**A road or a rail line never lies on rough ground.** Every road and rail piece on dry land in the bundled cities,
starter towns and scenarios, leaving out bridges and crossings with another network (a tile is *level*, an *even
slope* when two neighbouring corners are up by the same amount and the other two are down, or *rough*):

| tiles | level | even slope of 1 or 2 | even slope of 3 or more | rough |
|---|---|---|---|---|
| road | 213,013 | 3,363 | 32 | 8 |
| rail | 15,797 | 598 | 4 | 0 |

The steeper ones are all tunnel mouths (road `3f` and `40`, rail `4663`). The eight rough road tiles are in Seoul and
its scenario (three each) and in Separation Anxiety (two). For comparison, 17% of open land is rough.

**On an even slope the piece is the slope piece, and nothing else is ever on one.** 3,359 of the 3,363 road tiles and
598 of the 598 rail tiles hold the slope piece for their rise, running straight up or down the slope, at the height
of the tile's first corner. Diagonal pieces, wide curves, junctions and crossings are on level ground every time:
all 16,841 diagonal pieces in the game's cities lie on level ground.

**The game reshapes the ground to make that so.** In the six cities that have a terrain file of the same name
(Berlin, Frankfurt, London, Madrid, Moscow, Seoul), of the tiles that were rough in the terrain file and have a road
on them now, 1,514 of 1,519 are level or an even slope of 1 or 2 in the city; for rail 236 of 236.

- *How far.* Of 1,235 corners under straight roads with nothing else within two tiles, 989 did not move, 216 moved
  by 1 to 3 and 30 by more; of 755 under rail 573, 175 and 7. Tubes on open ground (nothing built over them, no
  pipe): 86 of 1,274 lie on ground that has moved since the terrain file (rough there, level or an even slope now).
  Most moved 1 to 3; one Seoul tube (191,94) sits on ground cut down by 10, one Moscow tube (136,255) on ground
  raised by 6. No limit of 3 holds.
- *Which corner is kept.* Counted over every network tile on an even slope in those six cities where the terrain's
  two corners of a cross-section differed: along x the lower-y corner 359 times against 102, along y the higher-x
  corner 299 times against 134 (the rest moved both). This is the code's choice (below).

## What the game's code does

### The path

The subway's drag tool (SIMNTWRK.DLL vtable `0x1002c0f0`, set up at `0x1000f2c7`) builds its path with the same
path object as the other networks (`0x1000488d`; per-tile test `0x10010731`). For the subway the path's flag
`+0x65` is 1 (pushed at `0x1000f3d3`), so the per-tile slope test (`0x100108da`, level or an even slope of 1 or
2) is skipped, and `+0x60` is 0, so water is not tested. A tile is refused at that stage only for what lies in its
way, and the subway's test (`0x1001ad4f`) refuses only what cannot be bulldozed.

Slopes come in where the path is checked as a whole (`0x1000938b`, network manager slot `+0xc0`). It cuts the
path into straight runs where the direction changes and hands each to slot `+0x110` (`0x10008064`). It hands a
straight run to the planner only when it has 3 points or more, or 2 at the end of the drag; the steps of a
diagonal and a single tile go the other way (below).

### The straight-line planner

1. If every tile of the run is level or an even slope of 1 or 2 (`0x10016d00`), the run is fine as it lies.
2. Otherwise it is passed to slot `+0x150` (`0x100077e7`), which asks SIMDIRT.DLL's `CanPrepareForRoad`
   (cISC3DirtBag slot `+0x104`, `0x1000add0`) for a plan of the ground, the same call for roads, rail, power
   lines, pipes and the subway. The planner is `0x10007dc0`:
   - A run that is not straight is refused.
   - Each end is pinned. A level end tile keeps its height and is left alone (the walk starts at its far edge).
     Any other end is pinned at the mean of its four corners, rounded down, at its open edge.
   - From the end with the lower x or y, cross-section by cross-section: the height of one of its corners, held
     within 2 of the cross-section before and within 2 a tile of the far end's pin; the other corner of the
     cross-section is set to the same height. The corner read is the one with the lower y on a line along x, and
     the one with the **higher x** on a line along y (`0x1000817d`).
   - The only refusal is an empty window: the two ends too far apart in height for the run's length. Nothing
     limits how far a corner moves, and water is not looked at.
   - It also prices the earth moved: cut times price-list entry 10 plus fill times entry 9, over 4
     (`0x1000ae2f`). Whether that price is charged was not followed further.
3. **The ground round it is eased.** After the planner, CanPrepareForRoad runs SIMDIRT.DLL `0x100076e0` until
   nothing changes, as do CanPrepareForHighway (`0x1000af40`) and CanLevelTerrain (`0x1000a750`). It walks outward
   ring by ring from the corners the plan set; each corner of the next ring is held within 4 of the corners next to
   it (all eight round it) in the ring inside it (`0x10009920`: the highest less 4, the lowest plus 4), and a ring
   goes on only where a corner changed. So a deep cut leaves a slope of 4 a step on each side, not a cliff. It stops
   once a ring holds 1,020 corners, which a line does not reach. The easing does not look at the water. The cost
   the planner prices covers these corners too.
4. Back in SIMNTWRK (`0x100077e7`), every corner the plan and the easing move (DirtBag `ChangedByLastOperation`,
   slot `+0x144`) is looked at on the four tiles that meet at it. On the ground an occupant passes if it is a tree
   (kind 5) or if slot `+0x14c` says it belongs to the network being laid **and** its id is in that network's list
   of pieces (`0x1001a7f7`, lists at `0x10032394`-`0x100323a8`, id from `0x1001a93d`). Under the ground (`+0x40`,
   `+0x44`) an occupant passes only if it is the network's own. Anything else refuses the run.
5. **Own pieces are fitted again.** `0x10008474` then goes over the area that changed, up to 100 rounds: each tile
   whose ground changed, outside the run, holding a piece of the same network and no longer level or an even slope
   of 1 or 2 (`0x10016d00`), is queued as a run of one tile (`0x1001a1f3` reads its shape, `0x10004136` queues it),
   and each queued tile is reshaped by the same grading routine (`+0x150`); any refusal refuses the whole.
6. A refused run sets the count of good points (`0x1000938b`), and the drag paints every point from there to the
   end of the drag red (`0x10005dfb`).

### Single tiles and diagonals

The drag tool's path builder (SIMNTWRK.DLL `0x100050c9`) asks GetOptimalLevel (DirtBag slot `+0x100`,
`0x1000ac50`) for a tile that is neither level nor an even slope of 1 or 2: the mean of the corners round it rounded
to the nearest (`(sum + n/2) / n`), and CanLevelTerrain levels it there, with the easing. When the line is built,
`0x100086c8` (network slot `+0x118`) does the same for two steps of the line at a time where either does not fit.

### Highways

The game shapes highways with `CanPrepareForHighway` (slot `+0x108`), a planner of its own (`0x10008be0`): each end
is pinned at the mean of the eight corners round its 2-by-2 block, and the walk goes two tiles a step, each
cross-section of three corners held within 2 of the last and near enough the far end. The easing follows.

### Lines with a bridge or a tunnel

**A bridge's banks are eased.** The bridge routine (`0x1000122a`) sets lines 0, 1, 3 and 4 behind each ramp with
its corner setter (`0x10009613`), as `BRIDGE-QUESTION-NOTES.md` has it, and then hands four points behind the ramp
to the network's grading routine (slot `0x150`, `0x100077e7`) with the first point's height pinned at `h` and the
last at the ramp's top (`0x10001d19`; the far bank at `0x1000210e`). That routine is CanPrepareForRoad's planner
and easing: line 2 comes out of the planner, and the ground round the four tiles is eased to within 4 a step,
refused ("Bridge construction was discontinued …") where an eased corner touches anything built. The highway
bridge (`0x10002693`) does the same with three corners across both lanes and the highway's routine (slot `0x154`).
The tunnel routine (`0x1001c102`) sets the mouth corners only; it calls no planner, so nothing is eased round a
mouth.

**A highway bridge's banks** follow the same rule as a road's (`0x10002c23` to `0x10002f86`): rows 0 and 1 at 2
above the water, rows 3 and 4 at the mean of row 3's three corners rounded toward zero and kept within 4 of the
bank (`0x10002d12`), row 2 from the highway planner.

**The rest of the line goes through the planner as any line.** After the bridge routine, the drag routine
(`0x10014a23`) drops the bridge's pieces from the path (`0x10014dba`, `0x10009af9`) and sends what is left through
the run splitter (`0x10014e21`, slot `0xc0`); after the tunnel routine it drops the mouth (`0x1001b47e`) and adds
the tile beyond the far mouth. So every dry stretch is planned and eased as a line without a bridge is.

**Fits in the saved cities.** In the six cities that have their terrain file, easing from the corners behind each
road and rail ramp puts 155 of the 163 corners beside the banks that it moves where the city has them (none it would
move is left unmoved), and it moves corners under the water as well (159 of 169 of those fit). It fits best eased
from lines 1 to 5. The 28 power-line ends give nothing either way: their banks are 1 above the water and the easing
moves almost nothing there. At 39 of 46 highway bridge ends rows 3 and 4 stand where the rule puts them (the other 7
on ground changed since); row 2 is where the road's rule puts it at 43.

## What the port does

- **Every straight line** of any network but the highway goes through `planProfile` (`edit/grading.js`): pipes and
  the subway through `planLine` (`edit/underground.js`), roads, rail and power lines through `planNet`
  (`edit/networks.js`). The steps are the planner's above. A power line's single turn makes two straight legs,
  each a run of its own. A line is split into runs at tiles that already have something on them, each run taking
  that tile as its end. After the planner the ground round each run is eased (`easeCorners`), and the run is refused
  where a moved or eased corner lies under or beside something held (`cornerHeld()`: buildings, roads, rail, power
  lines, pipes and tubes, but not the plain pieces of the network being laid). A refused run makes the whole line
  from that run on refused and red. Where a power line turns, the ground round both legs is eased once more at the
  end so no corner keeps an easing the second leg made needless.
- **Own pieces.** `editor.gradeOwn` names the network while `planNet` reshapes; `cornerHeld` lets that network's
  plain pieces through (`ownPiece`: not a bridge's, tunnel's or highway's); `refitOwn` queues the network's tiles
  beside the line whose ground moved and no longer fit, reshapes each as a one-tile run, and the line's `planNetOn`
  chooses their pieces again (`refit`).
- **A single tile** (`planSteps`) that no piece fits is levelled at the rounded mean of its four corners, with the
  easing.
- **A diagonal** (`planSteps`): each stretch between tiles that already have something on them is levelled as one
  at the rounded mean of all its corners, with the easing; a stretch that meets such a tile along a level edge takes
  that height. Over a long rise a diagonal is therefore often refused as too steep.
- **Highways** keep their own shaping (`planGrade` with the tiles a highway piece needs level, `edit/highways.js`)
  and ease the ground round it (`easeLand`). It keeps to the same limits as the game's highway planner; replacing it
  means rebuilding how the highway's pieces are fitted.
- **Banks** of road, rail and power-line bridges (`planBridge`) and of highway bridges (`planHighwayBridge`) are
  eased from lines 1 to 5 (`easeBanks`), whether the corners are wet or dry; the ground under another bridge on the
  line is not moved. A highway bank is shaped by the road's rule with its own heights. The refusal is the game's
  words where an eased corner touches anything built.
- **The rest of a line with a bridge or a tunnel** (`planAround`): each stretch of tiles that follow one another
  goes to `planProfile`, one after another. The two tiles behind each ramp are left as the bank has them (the game
  lays them with the bridge, `0x10002213`). A stretch that meets a mouth or a ramp takes it as its end, so it is
  pinned at the edge it shares with it.
- **Water.** Under the ground nothing is checked, as in the game. The ground eased beside any line, highways
  included, may be under the water, as the game's easing leaves it. On the ground (roads, rail, power lines) the
  line's own corners keep out of it (an estimate, below).
- Tiles that hold something already are left as they are, so a new road joins an old one at the old one's height.
- The refusals: "the ground is too steep here", "the shore is too uneven here", "the ground here cannot be
  reshaped: something is built on it". If something else stops the line as well (a building, a piece it cannot
  cross) it is refused for that and no ground is planned.
- The price is $10 a tile of road; the earth moved is not charged.
- The tooltip says "the ground will be reshaped" before the click and the status line says so after it. Undo puts
  the ground back with the line.

## The preview during a drag

A preview carries the plan's reshaped corners (`land`, `landOf` in `app/tool-marks.js`) for the Road, Rail, Power,
Highway, Pipe and Subway tools, and `drawPreview` (`app/draw.js`) draws its pieces and tint inside `Scene.onLand`,
which sets those heights for the moment of drawing and puts them back. So the strip is drawn where the laid line
will be drawn, and a slope piece is placed from the reshaped corners (`Scene.onSlope` reads the tile's corners to
find the corner its picture is drawn from). The hill itself is drawn as it lies until the click.

*What the game shows (Longplay #1 part 20 at 9:10, part 16 at 9:58):* a drag is a solid teal strip of tiles with no
road pieces, and an old piece it joins is washed teal. Both films are on level ground, so whether the game's strip
follows the ground before or after reshaping is not seen. The port draws faint pieces over the tint.

## Estimates

- **Where the runs break:** at tiles that already have something on them, ends included; an end like that whose
  edge toward the run is level counts as level at that height, so a piece the line joins is not touched. The game's
  split (`0x10014939`, slot `+0x158`) was not read through.
- **A tile on an even slope across the line** counts as one no piece fits, so the run is reshaped. The game's test
  lets it through; no piece runs across a slope, and no saved line lies on one.
- **The shore.** On the ground (roads, rail, power lines) a line is refused ("the shore is too uneven here") where a
  corner of its own at or under the water would move or one above it would go down to it. The game's planner does
  not look at water; without this a road would be sunk into a river, and no saved road, rail or power line has
  ground under water moved.
- **Corners an earlier run set** are left as they are; the game may move them and fit its own pieces again.
- **Diagonals.** The game levels two steps at a time, and on a hill those levels differ, yet every diagonal piece
  in the game's cities lies on level ground. How the game's steps come out level together was not read; levelling
  the stretch as one keeps to what the cities show.
- **A stretch beside a mouth or a ramp** is pinned at the edge it shares with it; the game plans the run with its
  own end tile's pin and fits its pieces again after.
- **Which tiles a bridge's four points stand for:** lines 1 to 5 fit best; not settled from the code.
- **Own pieces.** A queued tile beside a tile of the line takes the height of the level edge they share
  (`planSteps` with the line's tile as the one already built), so the line's ground is not moved again; a tile of
  the line whose ground a neighbour's reshaping still moves must end up level, or the line is refused. After the
  one-tile runs, the ground round the line and them is eased once more from where it started, as where a line's own
  runs meet.

## Not built

- The game's own highway planner (`0x10008be0`); the port's highway shaping keeps to its limits.
- A road or rail line cannot cross another network on a slope ("crossings need level ground"), and a side road
  cannot join a road on one of its sloping tiles: a slope piece only joins along its own line. The game is the same
  as far as the files show (no junction or crossing is on a slope).
- Whether the game charges for the earth moved.
- What a slope does to traffic: cars take a sloping road at the speed of a level one.
- Tunnels through a hill are their own tool: [TUNNEL-NOTES.md](TUNNEL-NOTES.md).

## Checks

- `node checks/checkgrading.mjs`: the saved-city counts above, held as limits. Then lines of twelve tiles,
  straight each way and diagonal, planned all over all 59 files with each tool. For every one laid: each tile level
  or an even slope along the line with the slope piece for it at its first corner, every tile of a diagonal level,
  no corner moved under anything built, the line's own corners kept out of the water, and every moved corner off
  the line held to the easing (`checks/eased.mjs`: it moved only where it was more than 4 from a moved corner
  next to it, and ends within 4 of it). The line's own pieces count as movable and their reshaped tiles as part of
  the line; it reports the lines that reshaped pieces beside them. In each file with room one road and one rail line
  is laid, saved, read back and undone to the bytes the city started with.
- `node checks/checksubway.mjs`, section 1b: in Madison, WI, lines of 16 tiles over rough ground, some laid on
  ground moved by more than 3, others refused for something built, each refused from its start to its end; each
  laid tile level or an even slope along the line; no moved corner beside anything built.
- `checkpower.mjs`, `checkwater.mjs` and `checktunnels.mjs` hold the same for power lines, pipes and tunnels.
  `checkhighways.mjs` plans highway tunnels and bridges with the easing.
- `checkbridges.mjs` lays bridges on the terrains and lays each again on its own banks without moving any ground;
  of the cities' 272 road bridges 262 are laid again the same: at Liverpool 163,89 and in Lord of the Locusts the
  city has a corner beside the bank more than 4 from it next to a building, which the game's easing would move, so
  the game would refuse there too. `checkcrossing.mjs` lays 40 of the 41 power crossings again the same (Separation
  Anxiety 181,221 has a corner under the water 5 below its bank, which the easing raises).
- `tests/road-slope.mjs` (in the browser): twelve tiles of road over a hill in Farmsville are laid for $120 on
  reshaped ground with slope pieces on the slopes, match a redraw from nothing in two rotations, and are undone; the
  Rail tool lays the same line; a diagonal road is laid on ground brought level; the preview's pieces and tint are
  drawn where the laid road's pieces and tiles are drawn. `tests/pipe-slope.mjs`, `road-slope.mjs` and
  `power-slope.mjs` each refuse a line of four tiles whose ends lie too far apart.
