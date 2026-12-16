# Water pipes over rough ground

Pipes follow changes of elevation: a pipe drawn down a river bank to a pumping station is laid, on reshaped ground.
This is what the game does, what the tool does, and which parts are read from the game's files and which are
estimates.

## What the game does (from its files)

**A pipe never lies on rough ground.** Counted over every dry tile of the 59 bundled cities, starter towns and
scenarios (a tile is *level*, an *even slope* when two neighbouring corners are up by the same amount and the other
two are down, or *rough*):

| tiles | how many | level | even slope of 1 or 2 | even slope of 3 or more | rough |
|---|---|---|---|---|---|
| with nothing on or under them | 1,105,786 | 75.6% | 5.5% | 1.7% | 17.2% |
| with a pipe | 122,420 | 120,801 | 1,614 | 0 | 5 |
| with a pipe and nothing above it | 19,769 | 18,848 | 916 | 0 | 5 |
| with a pipe and nothing above ground within two tiles | 4,660 | 4,481 | 179 | 0 | 0 |

A sixth of open land is rough, and pipes cross none of it. The five exceptions are two tiles at (28,144) and (28,145)
of Madrid (and again in Rags to Riches, which is the same city) and one at (224,179) of Separation Anxiety: ground
that changed after the pipe was laid.

**The game reshapes the ground to make that so.** Five cities have a terrain file of the same name (Berlin,
Frankfurt, London, Madrid, Moscow), so the ground before and after can be compared. Under pipes with nothing built
above them, 142 tiles that were rough in the terrain file are level or an even slope of 1 or 2 in the city (Berlin 5,
Frankfurt 28, London 53, Madrid 30, Moscow 26), and none stayed rough. London's pipe along y = 4 shows it plainly:
for 25 tiles the ground on one side of the pipe dipped by 1 or 2 and was raised to meet the other side, and further
east, where the pipe goes down into a valley and up again, each cross-section was brought level and the tiles left as
slopes of 1 and 2.

This is how the game treats a road, and the manual says as much without going into the ground: pipes are "built in
the same manner as roads" (printed page 52, see `docs/reviews/manual-index.md`). The slope pieces are the same idea
too: `2d81` and `2d82` for a rise of 1, `2d7f` and `2d80` for 2, and nothing steeper (`docs/systems/TILING-NOTES.md`).

**Which way the ground goes.** Along a straight pipe each cross-section (the edge between one tile and the next) has
two corners. Where the terrain file had them at different heights and the city has them level, 69 cross-sections
under pipes with nothing built beside them:

- 47 took the height of the corner on the pipe's own row or column, that is the lower x or y, the corner the game
  also records the pipe's height at; 16 took the other corner's; 6 neither.
- 48 took the higher of the two. The two readings agree on 38, so this sample cannot tell them apart.

**How far.** Of 5,141 corners under those pipes, 4,912 did not move, 223 moved by 1 to 3 and 6 by more (4 of them by
8, which looks like the terrain tools rather than a pipe).

**Water.** 74 corners that were under water in the terrain file are dry in the city: Berlin's pipe along y = 68
crosses four dips at 29, one below its water at 30, and all four are at 32 in the city, level with the land beside
them. 56 dry corners came down to exactly the water's height and 4 went under.

## What the tool does

`planLine` in `src/edit/underground.js` (for `planPipe` in `pipes.js`) reshapes the ground only when the ground
as it lies has no piece for some tile of the line; a line that fits is planned as it lies. Undo puts the ground back
with the pipe; the tooltip says "the ground will be reshaped" before the click and the status line says so after it.

- **A straight pipe** is reshaped by the game's own planner (`planProfile` in `edit/grading.js`;
  `LINE-SHAPING-NOTES.md`): no limit on how far the ground moves, ends pinned, the corner kept along y is the higher
  x, the line refused when a corner it moves touches anything built, water not looked at.
- **A diagonal pipe** (a staircase) or a single tile goes to `planSteps`: the game levels a tile no piece fits on its
  own (`GetOptimalLevel`, `SIMDIRT.DLL` 0x1000ac50: the mean of its corners, rounded), and a diagonal piece lies only
  on level ground, so each stretch of a staircase between tiles that already have something on them is levelled as
  one at the mean of all its corners (an estimate: the game levels two steps at a time).
- **The fallback**, `planGrade`, for a line `planProfile` cannot take (and for the highway's and the networks' own
  cases, `HIGHWAY-NOTES.md`, `LINE-SHAPING-NOTES.md`), works by the figures above:
  - on a straight stretch the two corners of each cross-section are brought to one height: the corner on the pipe's
    own row or column where that can be kept. *(Estimate: 47 of 69.)*
  - from the start of the line each cross-section is held within 2 of the one before, so every tile ends level or an
    even slope of 1 or 2. *(The pieces are the game's; that the game works from the start of the drag is a guess, no
    file records the drag.)*
  - a tile at the turn of a staircase, and a single tile, are made level, since the corner and diagonal pieces exist
    only for level ground.
  - a corner is left where it is if a building, a road, rail or power line, or another pipe is on any of the four
    tiles that meet at it. If that leaves no piece that fits, the line is refused: "the ground here cannot be
    reshaped: something is built on it". *(The game's own answer here is not known. No bundled city has a pipe
    crossing under a sloping road, which suggests it refuses too.)*
  - dry land moves by 3 at most. Past that the line is refused: "the ground is too steep here". *(Estimate, from the
    223 against 6 above. The manual says only that an incline can be "too steep to simply cross over", of roads.)*
  - dry land is never lowered to the water or under it. The bed under water may be lowered any distance, or raised by
    up to 3 even if that brings it out of the water, as at Berlin. Where a shore cannot be made to fit inside those
    limits the line is refused: "the shore is too uneven here". *(Estimate, and on the cautious side: the game did
    bring 60 dry corners down to the water.)*
- **The price** is the game's $5 a tile. *(Whether the game charges for the earth moved is not known; the longplay's
  pipe tags are all multiples of $5.)*

## Checked

- `node checks/checkwater.mjs`: in the 59 files, 72,544 lines of twelve tiles that the ground as it lies refuses
  are planned. 63,942 (88%) are laid on reshaped ground; 5,234 are refused for something built, 1,926 as too steep
  and 1,442 at a shore. For every one laid: each tile under it is level or an even slope of 1 or 2 with the pipe at
  its first corner, no corner moved under anything built, dry land moved by 3 at most and stayed dry. In 58 files one
  is laid, saved, read back and undone to the bytes the city started with. A line that fits the ground as it lies is
  never reshaped. Against the game's own pipes: 121,130 of 121,414 level, 1,772 of 1,780 sloped.
- `node tests/pipe-slope.mjs`: in the browser at Retina scale. A pump is built beside Farmsville's river where
  the way to it runs down the bank; ten tiles of pipe are drawn to it, laid for $50 on reshaped ground, join the
  pump, and match a redraw from nothing underground and on the surface; undo restores the ground; a line over a cliff
  is refused as too steep.
- In Farmsville, of 675 dry ten-tile approaches to a pump on each of 282 level sites within two tiles of the river,
  640 are laid (457 fit the ground as it lies); the other 35 are held by something built beside them.

## Drawing a sloping pipe

The file gives a piece on a slope the height of its tile's first corner, but its artwork hangs from the corner the
piece's own turn points to (`docs/systems/CITY-VIEW-NOTES.md`, "Where a sloped piece is drawn"). The renderer
(`render/scene.js`) allows for that for pipes (family 17300) as for roads, highways, rail and power lines. *(From the
game's artwork: with the rule every sloping pipe in the test below meets its neighbours, and so do the 1,780 sloping
pipes in the game's own cities.)*

`tests/pipe-slope.mjs` lays eight lines of twelve tiles, toward each side of the map over dry ground and across
Farmsville's river, and in each of the four rotations holds the picture with the pipe against the picture without it:
what differs must be one unbroken shape (without the rule three of the eight are in two or three pieces).

## Not done

- Roads, rail and power lines reshape rough ground too (`POWER-LINES-NOTES.md`, `LINE-SHAPING-NOTES.md`); tunnels,
  the manual's answer to a slope too steep for a road, are in `TUNNEL-NOTES.md`.
- Which corner wins, the limit of 3 and the order along the drag are estimates, as marked above. A recording of a
  pipe or road being dragged over a hill in the game would settle them; the longplay's city is nearly flat.
- A pipe along a crooked shore can still be refused, where the game would move the shore.
