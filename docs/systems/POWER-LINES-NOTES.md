# Power lines: slopes, turns and water

How the game lays a power line over rough ground, why it never runs diagonally, and how it crosses water; what the
Power line tool does; and which parts are estimates.

## Slopes and rough ground

### What the game does (from its files)

**A power line never lies on rough ground.** Every power-line tile on dry land in the 59 bundled cities, starter
towns and scenarios, leaving out crossings with a road or rail line (a tile is *level*, an *even slope* when two
neighbouring corners are up by the same amount and the other two are down, or *rough*):

| tiles | level | even slope of 1 or 2 | even slope of 3 or more | rough |
|---|---|---|---|---|
| with a power line | 5,146 | 529 | 0 | 2 |

The two rough ones are on the edge of London's map, at (69,0) and (72,0). For comparison, 17% of open land is rough.
A line does not simply span a slope from pylon to pylon: **the game reshapes the ground**, as it does under a pipe
(`PIPE-GRADING-NOTES.md`). Six cities have a terrain file of the same name (Berlin, Frankfurt, London, Madrid,
Moscow, Seoul). Under power lines with nothing else within two tiles, 146 tiles that were rough in the terrain file
are level or an even slope of 1 or 2 in the city, and none stayed rough. Frankfurt's line along y = 254 is the
plainest: over 40 tiles of hill, every cross-section brought level, the tiles left as slopes of 1 and 2.

- *Which way the ground goes.* Of 132 cross-sections (the edge between one tile of a straight line and the next)
  whose two corners differed in the terrain file and are level in the city, 82 took the height of the corner on the
  line's own row or column, 35 the other corner's and 15 neither; 70 took the higher. Pipes gave 47 of 69 and 48 of
  69, so with both counted the corner on the line's own row or column is the better reading: 129 of 201.
- *How far.* Of 3,464 corners under those lines 2,936 did not move, 504 moved by 1 to 3 and 24 by more.

**A line on a slope has two pieces.**

| piece | what it is | turns |
|---|---|---|
| `46a0`, `46a1` | a pylon on a slope of 1, running along y and along x | 0 = high side toward y-1 (x-1), 2 = the other way |
| `46a2`, `46a3` | a pylon on a slope of 2, the same | the same |
| `2bfe` | bare wire on a slope of 1 | 0 to 3 = high side toward x-1, y-1, x+1, y+1 |
| `2bff` | bare wire on a slope of 2 | the same |

`POWR_GRND_SlopeRULES.txt` names the wire pieces; the pylons are in no rules file, so the game's code puts them
there. Every one of the 527 is recorded at the height of its tile's first corner, as pipes are. The pylons are the
commoner (387 against 140).

**Where the pylons stand.**

- Where the line's next tile, either way, is not a slope too (level ground, a corner, the end of the line), the
  sloping tile has a pylon: 350 of 350. So a pylon stands at the top and at the foot of every slope.
- Between two sloping tiles it is bare wire on 140 of 177. No bundled city has more than four tiles of bare wire in a
  row on a slope (38 runs: 13 of one tile, 9 of two, 7 of three, 9 of four).
- The other 37 are pylons between two slopes. Nothing about the ground tells them apart from the wire (the share is
  about a fifth whether the neighbours slope the same way, the other way or by a different amount), and 20 of them
  stand right beside a pylon at a slope's end. They look like the ends of earlier drags: a pylon stays a pylon when
  the line is later run on.
- On level ground after a pylon on a slope the next pole comes after two tiles of wire, not three: 20 of 23. That is
  what `POWR_GRND_COMPLEXRULES.txt` would give if it does not know the slope pylon for a pole: its rule "five wires
  in a row, the middle one becomes a pole" then fires first.

### What the tool does

`planNet` in `src/edit/networks.js` plans a power line on the ground as it lies (`planNetOn`). If the only thing
against the line is the ground, it plans the ground and plans again on the reshaped ground. A line that fits the
ground as it lies is not reshaped.

- **A straight line, and each side of a turn** (below), is reshaped by the game's own planner, read from its code
  (`planProfile` in `src/edit/grading.js`; `LINE-SHAPING-NOTES.md`): no limit on how far the ground moves, ends
  pinned, the corner kept along y is the higher x, the line refused when a corner it moves touches anything built.
  The network's own pieces beside the line that move with the ground are fitted again (`refitOwn`). The rest of a
  line with a crossing or a tunnel in it is shaped a stretch at a time (`planAround`), holding the ground under the
  crossing where it is.
- **The fallback**, `planGrade`, works by the pipes' rules (`PIPE-GRADING-NOTES.md`): each cross-section level, at
  the height of the corner on the line's own row or column where that can be kept; each within 2 of the one before,
  from the start of the drag; dry land moved by 3 at most and never sunk to the water; nothing moved under a
  building, a road, rail, another power line or a pipe. The refusals are the pipes': "the ground is too steep here",
  "the shore is too uneven here", "the ground here cannot be reshaped: something is built on it". *(The limits are
  the estimates the pipe notes mark; the counts above are the power lines' own and agree with them.)*
- Tiles of the line that hold something already are left as they are, and so is water. If something else stops the
  line as well (a building, a piece it cannot cross) the line is refused for that reason and no ground is planned.
- `src/edit/power-lines.js` stands the poles (`standPoles`). On a slope: a pylon wherever the next tile either
  way is not a slope of the same line, bare wire between, and a pylon after four tiles of bare wire going along the
  drag. *(The first two are the game's, 350 of 350 and 140 of 177. "After four" is a guess that keeps to the most the
  game has in a row; the game's own extra pylons are fewer and cannot be told from the files.)* On level ground a
  pole after three tiles of wire, and after two when the count comes up against a pylon on a slope.
- A pylon or a pole that is there already stays. Bare wire on a slope takes a pylon when the tile beside it is
  bulldozed, since the wire has nothing to hang from.
- The price is the game's $5 a tile. *(Whether the game charges for the earth moved is not known.)*
- The tooltip says "the ground will be reshaped" before the click and the status line says so after it. Undo puts the
  ground back with the line.
- Drawing: `render/scene.js` sets road, rail, power-line and pipe pieces on a slope by the corner their drawing is
  made for, and the game's own sloping lines (Mount Herrang's, over its mountain) draw unbroken.
- A power line cannot cross a road or rail line that is on a slope ("crossings need level ground"); the crossing
  pieces have no slope forms (`NETWORK-ENDS-NOTES.md`).

## A power line never runs diagonally

### What the game does

- **No diagonal pieces.** `POWR_GRND_Set.txt`, `_SimpleRules`, `_ComplexRules`, `_final` and `_Convert` hold only
  straights, corners, Ts, crosses, ends, slope pieces and crossings. `DIAG_Set.txt` (the diagonal ids of all
  networks) names none of the power line's 26 ids. No bundled city has a power line running diagonally
  (TILING-NOTES.md).
- **The drag never steps diagonally.** The six line tools of SIMNTWRK.DLL (road `0x1002bef8`, highway `0x1002bfa0`,
  rail `0x1002c048`, subway `0x1002c0f0`, power `0x1002c280`, pipe `0x1002c328`) share one path object (vtable
  `0x1002c3e8`) whose compute, `0x1000488d`, walks from the first tile to the pointer's tile. Each tool's Init
  (vt+0x88) calls the path's Init `0x100106b8` with twelve arguments; the ninth is stored at path+0x64:

  | tool | Init | +0x38 | +0x60 | +0x64 | +0x65 | network |
  |---|---|---|---|---|---|---|
  | road | `0x1000e537` | 0 | 3 | 1 | 1 | 1 |
  | highway | `0x1000e9e7` | 1 | 3 | 1 | 1 | 4 |
  | rail | `0x1000ee4b` | 0 | 3 | 1 | 1 | 2 |
  | subway | `0x1000f2c7` | 0 | 0 | 1 | 1 | 6 |
  | power | `0x1000fc45` | 0 | 1 | **0** | 1 | 3 |
  | pipe | `0x100100bc` | 0 | 0 | 1 | 1 | 5 |

  At `0x100054a0` the step loop reads +0x64. With 0 (power only) the direction is chosen once at the start and again
  only when the line reaches the pointer's column (stepping along x) or row (along y): the longer side of what is
  left, the side along y when the two are equal (`0x100054d1`). So a power line runs along the longer side of the
  drag to the pointer's row or column, turns one corner there, and runs on to the pointer's tile: an L. With 1 the
  loop picks the longer side at every step and alternates once the two are equal (`0x100054ff`): a straight stretch
  then a staircase, which the tables turn into diagonal pieces for road, rail and subway and leave as corners for
  pipes.
- The game does not snap a power drag to a straight line: a pointer one tile off the line gives an L with a one-tile
  leg. (The highway, +0x38, has its own snapping at `0x10004a16`.)
- Direction numbers: the tiling rules' direction table at `0x10032134` is (-1,0), (0,-1), (1,0), (0,1), ..., the same
  as `DIRS` in `tables.js`, so the game's second coordinate is the port's y.

### What build mode does

- `NETS.power.turns` (`edit/tables.js`) makes `lineTiles(x0, y0, x1, y1, kind)` hand a power drag to `turnTiles()`
  (`edit/networks.js`): the L above, with `alongX` null and `turn` the index of the corner. A drag that needs no turn
  is a straight line. The Power line tool (`ui/tools.js`) passes its kind; callers that pass none get a staircase.
- The pieces need no rule of their own: the corner tile gets the corner piece (0x14), each leg wire with a pole after
  three tiles counted from the start of the drag (`standPoles`), so the tile before the corner may hold a pole as
  well.
- Rough ground: a line with exactly one turn is two straight stretches (`turnOf` in `edit/grading.js`), each shaped
  as a straight line is, the corner tile level. How the game shapes the ground under an L is not known; this follows
  its straight lines.
- An L that meets water is refused ("a water crossing has to run straight, from dry land to dry land"). The game's
  behaviour here is not known.
- The game's road, rail, subway and pipe drags (+0x64 = 1) are a straight stretch along the longer side until what is
  left is even, then a staircase. The port's (`TILING-NOTES.md`, "In build mode") is straight within 22.5 degrees and a
  staircase otherwise. That difference is left as it is.

## Across water

### What the game does (from its files)

**The pieces are in a table of the game's own.** `Apps/Res/TilingRules/POWR_GRND_Bridges.txt` lists, for a line along
x and for one along y, a piece for each end, a piece to fill with, and a run of six that repeats:

| | along x | along y |
|---|---|---|
| shore piece, on the last dry tile at each end | `2731`, turned 2 at the low end and 0 at the high end | `2738`, the same |
| wire over the water | `3ebf` | `3ebf` turned 1 |
| the run of six | `3ebf 3ec0 3ebf 3ebf 3ebd 3ebf` | `3ebf/1 3ec0/1 3ebf/1 3ebf/1 3ebe 3ebf/1` |

`3ec0` is a pylon standing in the water; `3ebd` (along x) and `3ebe` (along y) are the wire with red marker balls on
it. The run of six is laid `floor(tiles / 6)` times in the middle and the tiles left over are wire, half before
(rounded down) and the rest after. That is the rule the road bridges follow (`docs/systems/BRIDGES-NOTES.md`), and the
road and rail tables (`ROAD_GRND_Bridges.txt`, `RAIL_GRND_Bridges.txt`) are in the same form and agree with what is
read off the cities.

**The bundled cities hold 41 crossings, and all 41 are that table's** (292 tiles over water). They run over 2 to 38
tiles between the shore pieces. Every piece between is recorded at the height of the water, every shore piece 1 above
it, and the tile under each of the 82 shore pieces is level, 1 above the water.

**Where a crossing begins and ends is where a bridge would.** Six cities have a terrain file of the same name, with
14 crossings between them. Run over the bare terrain along the same tiles, the tool puts the shore pieces on the
game's tiles 14 times of 14: the crossing covers the wet tiles and one shore tile more at each end when that tile has
a corner at the water's level, and the shore piece stands on the first tile wholly above the water. Under those lines
872 of 896 corners then have the city's height; the rest are behind the banks of three lines in London and Seoul,
where the city's ground stands a step or two from where the tool leaves it.

**The bank.** The shore piece's tile is brought level, 1 above the water. Behind it the ground comes back to its own
height in steps of 2 a tile at most, on the ordinary slope pylons: London's line at (0,116) comes down from 5 to 1
over two tiles of `46a2`, as the tool lays it. Ground under the wire that stood above the water is cut to the water's
level (London (183,0), from 2).

**A line may turn at its shore piece.** Berlin's crossing at (153,158) has a pylon beside its shore piece, on the
line that runs on from it at a right angle. Road and rail ramps never have that (`BRIDGES.power.turns`).

### What the tool does

- A straight power line that meets water is planned by `planBridge` (`src/edit/bridges.js`), the code that plans
  road and rail bridges. `BRIDGES.power` in `src/edit/tables.js` holds the game's table and the shape of the bank
  (level at 1, where a road ramp climbs from 3 to 5).
- The tooltip names it before the click: "17 tiles, with a water crossing over 8  $85". The bulldozer takes a whole
  crossing, shore pieces included, from one click. Undo puts the banks back.
- **The price is $100 a tile of water**, the price of a road bridge, and the engineers ask before it is built, with
  the game's question for platforms for high-tension power lines (`BRIDGE-QUESTION-NOTES.md`).
- Rough ground elsewhere on the same line is reshaped as it is for a line that meets no water (above), holding the
  ground under the crossing where it is.
- Refusals, each with its reason in the tooltip: a line that starts or ends in the water, a diagonal line or an L
  across water ("a water crossing has to run straight, from dry land to dry land"), a building or another network's
  piece on the line or on a bank that would have to move, and two stretches of water with one tile of land between
  them ("there is not room on the land here for the ends of two water crossings").
- With two stretches of water close together on one line (for roads and rail too), banks are shaped after every
  bridge on the line is in place and leave the ground under a bridge alone, so the second bridge's ramp is never
  written over the first's and the bank of one is never shaped through the ground under the other; the one-tile
  island is refused.
- No crossing closes the water to ships, in the game or the port (`PORTS-NOTES.md`, "Where a ship can reach").

## Checked

- `node checks/checkpower.mjs`: the slope counts above, held as limits (no line on rough ground but London's two,
  527 of 527 slope pieces at their first corner and turned to their slope, 350 of 350 pylons at slope ends, never
  more than four wires, 146 of 146 reshaped). Then 40,178 lines of twelve tiles that the ground as it lies refuses
  (lines that meet water are left to `checkcrossing.mjs`): 32,414 are laid on reshaped ground; 3,828 are refused at a
  building, 2,588 at a piece they cannot cross or a crossing, 898 as too steep, 448 for something built beside them
  and 2 at a shore. For every one laid: each tile level or an even slope with the piece for that shape at its first
  corner, pylons at the ends of every slope, no corner moved under anything built, dry land moved by 3 at most and
  kept dry. In 57 files one is laid, saved, read back and undone to the bytes the city started with; in 45 the tile
  beside a sloping wire is bulldozed and the wire becomes a pylon. 65,564 lines that fit are laid as they lie. It
  also plans one L of 12 by 7 tiles at every grid point of every city: 8,729 laid on reshaped ground in the 59 files,
  every corner level, 8,190 with sloping sides.
- `node checks/checkrules.mjs` knows both slope pieces: 5,584 of 5,677 power pieces are the chooser's.
- `node checks/checkedit.mjs` lays an L beside the diagonal road and rail and checks its pieces (end 0x2734,
  wire, pole, corner 0x14, wire, end 0x2735).
- `node checks/checkcrossing.mjs`: the 41 crossings are the pieces, turns and heights the tool lays over the same
  tiles; each is bulldozed from one tile and run again, and the city comes out the same, ground included (41 of 41).
  The 14 on the bare terrains end where the game's do. Then 4,474 lines across water on all 59 files, each with eight
  tiles of land behind it: 2,132 are laid, 720 of them with rough ground reshaped elsewhere on the line, over 2 to
  156 tiles; the rest are refused for the reasons above. For every one laid: the game's pieces from shore piece to
  shore piece, shore pieces on level ground 1 above the water, every other tile level or an even slope with the piece
  for it, nothing built with its ground moved. 262 are laid, saved, read back, bulldozed from one tile, laid again on
  the banks the first left (the same crossing, no ground moved) and undone to the bytes the city started with.
- `node checks/checkbridges.mjs` holds the road and rail bridges.
- `node tests/power-slope.mjs`: in the browser at Retina scale, twelve tiles over a hill in Farmsville are laid
  for $60 on reshaped ground with pylons and bare wire on the slopes, match a redraw from nothing in two rotations,
  and are undone; a line over a cliff is refused as too steep.
- `node tests/diagonal.mjs` drags a power line off its line in the browser: the preview runs along the longer
  side and turns once; an even drag goes along y first; the line laid is wire and poles with one corner.
- `node tests/power-water.mjs`: in the browser at Retina scale, a line across the river in Farmsville is named
  and priced in the tooltip, laid as previewed, matches a redraw from nothing in two rotations, comes down whole
  under one click of the bulldozer and is undone; a diagonal across the water is refused with the reason.

## Not done

- The game lets a crossing run only straight; so does the tool. A line along a shore that only touches the water is
  left to the ordinary rules, as a road is.
- No city saved with one of the port's crossings has been opened in the original game.
- Roads and rail over rough ground: `LINE-SHAPING-NOTES.md`.
