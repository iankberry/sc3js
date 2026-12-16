# The city view: how a city is drawn

The viewer page `SC3JS-Viewer.html` (built by `python3 build.py viewer` into `dist/`) and the game page
`SC3JS.html` draw a city the same way, with the code in `src/render/`. This note covers how pieces are placed
and drawn; the colours of the ground, water and zones are in [`GROUND-NOTES.md`](GROUND-NOTES.md), what moves over
the picture in [`MOVEMENT-NOTES.md`](MOVEMENT-NOTES.md), and the file formats behind it in
[`../formats/SPRITES-NOTES.md`](../formats/SPRITES-NOTES.md) and
[`../formats/SAVED-CITY-NOTES.md`](../formats/SAVED-CITY-NOTES.md).

## The viewer

Open the page, click "Choose the game folder" and pick the game folder: the page reads the artwork and the cities
from it on this computer. Drag or scroll to move, pinch or `+` / `-` for the five zoom levels, `Q` / `E` to turn the
view, `Z` zones on and off, `G` the grid, `U` the underground view (pipes and subway), `M` movement; hover for
building and zone names; "Open city file" for any other `.sc3`, `.st3`, `.sct` or `.snr`. The build tools are in
[`BUILD-MODE-NOTES.md`](BUILD-MODE-NOTES.md).

`checks/render-node.mjs` draws the same picture from Node into a PNG:

    node checks/render-node.mjs game "game/Cities/Farmsville.sc3" out.png 2 0     # zoom 0-4, rotation 0-3
    node checks/render-node.mjs game "game/Cities/Berlin, Germany.sc3" out.png 3 0 crop=6000,2500,1400,900 underground=true

## How a picture is made

- Everything is drawn in software into one buffer (`render/surface.js`), back to front by tile row, so hills hide
  what is behind them (`render/scene-draw.js`). `Scene` (`render/scene.js`) turns the city's grids to the view's
  rotation and lists everything that stands on the ground in drawing order.
- The camera is always at a whole pixel. On a high-density screen pointer positions arrive in fractions of a pixel;
  a fractional camera made every pixel write miss its place. Small moves reuse the last picture.
- **The ground** of each tile is two smooth-shaded triangles, split along the diagonal whose corners differ less;
  the water uses the same split as the land under it.
- **A piece** goes from its building record through its picture table to a sprite and its anchor
  ([`../formats/SPRITES-NOTES.md`](../formats/SPRITES-NOTES.md), "From a placed piece to a picture"). The drawing
  used is the piece's quarter-turn less the view's; screen x runs along `(y - x)`. The sprite is drawn at
  `left corner - x origin`, with its y origin row on the footprint's centre; flag 2 in the table doubles it.
- Building rotation uses the same two `pos` bits as roads: right for roads (checked by eye on curves and
  diagonals), and assumed for buildings.

## Where a sloped piece is drawn

The file gives a piece on sloping ground the height of its tile's first corner, `(x, y)`, whichever way the piece
faces: the top of the slope for turn 0, the bottom for turn 2. The artwork is not drawn from that height. Its origin
row is the height of the corner the piece's own turn points to: for the sprite shown at turn 0, 1, 2, 3 (after the
view's rotation is taken off) the tile's left, front, right and back corner on screen. On level ground all four are
the same.

So every sprite of one piece hangs from the same end of the slope: road `0x1F`, `0x2BC1` and rail `0x2F`, `0x3E89`
from the top; `0x20`, `0x2BC2`, `0x2E`, `0x3E88` from the bottom. Highways (`0x370E`, `0x3AFB` to `0x3B01`), power
lines (`0x46A0` to `0x46A3`, `0x2BFE`, `0x2BFF`; the steep `0x2BFF` is used in all four turns), water pipes and the
subway follow the same rule.

`Scene.onSlope` applies it to pieces of the road, highway, rail, power line, pipe and subway families (16000, 16001,
17000, 12103, 17100, 17300, 17400) that lie on an even slope of one or two steps with the file height equal to the
first corner's. Bridges, bridge ramps, rail ramps (`0x3B`, `0x3C`) and tunnel mouths keep the height in the file:
theirs do not follow that convention, and they look right as they are.

## Checked

- `checks/checkall.mjs`: all 59 bundled files parse with building and network counts matching the file's own;
  824,825 placed pieces, 2 with no building record, none without artwork; and whatever stands in front of a building
  of several tiles is drawn after it.
- `checks/checkjoins.mjs`: each road, rail and highway piece's artwork meets the piece on the next tile. Over
  all 59 files 2.81% miss, almost all highways, whose raised artwork this simple check cannot judge.
- `checks/checkslopes.mjs`: the artwork of every sloped road and rail piece laid over the outline of its tile in
  all four rotations: 3,957 pieces in 53 files, none more than 3 pixels off at the largest zoom. Highways and power
  lines stand above their tile and were checked by eye; pipes in `docs/systems/PIPE-GRADING-NOTES.md`.
- `tests/drag-redraw.mjs`: 144 drags in quarter-pixel steps at three zooms at device scale 2 match a redraw from
  nothing exactly, with no blank pixels.
- `tests/every-view.mjs`: in all 16 combinations of four rotations and zooms 2/5 to 5/5 the tile under the
  pointer is the one aimed at (64 of 64). A point on steep, folded ground can pick the tile in front of the one it
  belongs to.

## Not drawn

Water waves, shore foam and the ground's textured detail.
