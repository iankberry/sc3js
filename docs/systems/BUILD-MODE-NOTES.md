# Build mode in the viewer

The viewer (`SC3JS-Viewer.html`) changes a city with the game's own pieces, tables and prices. The engine is the
`Editor` in `src/edit/` (shared by the page and the Node checks); the page's tools are in `src/ui/tools.js`,
`ui/input.js`, `app/tool-preview.js` and `app/tool-marks.js`. The game page has its own toolbar over the same engine
(`docs/ui/`). How each kind of piece is chosen is in [`TILING-NOTES.md`](TILING-NOTES.md), what it costs in
[`PRICES-NOTES.md`](PRICES-NOTES.md), and how the file is written in
[`../formats/CITY-WRITING-NOTES.md`](../formats/CITY-WRITING-NOTES.md).

## The tools

**Look** (the plain viewer), **Query**, **Road**, **Rail**, **Highway**, **Power line**, **Water pipe**,
**Subway**, **Zone** (pick a zone, drag a rectangle), **Trees** (click or drag a rectangle; planting again
thickens them), **Building** (pick from a searchable list with pictures, click to place), **Bulldoze** (click or
drag a rectangle), and the emergency units and crop duster of the disasters. **Undo / Redo** go back 60 changes.
**Save city** downloads the city as `<name> (edited).sc3`, which "Open city file" reads back.

- **Lines and zones take two clicks**, as in the game: the first click starts the stretch, it follows the pointer
  with no button held, the second click lays it. The right button or `Esc` gives the stretch up. Holding the button
  and dragging works too. Trees, Building and Bulldoze act on one click.
- **The preview**: while a tool is out, the tiles it would take are tinted in the game's teal (or red where it is
  refused, with the reason beside the pointer), the pieces that would be laid are drawn faintly on the ground they
  will lie on, and the price is shown beside the pointer.
- **Keys**: `1` to `9` pick Look, Road, Rail, Power line, Zone, Trees, Building, Bulldoze, Water pipe; `0` Query,
  `S` Subway, `H` Highway; `Esc` puts the tool away (or gives up a stretch, or closes the Query window); Cmd/Ctrl+Z
  undo, Shift+Cmd/Ctrl+Z redo, Cmd/Ctrl+S save; `P` pauses and resumes the clock. With a tool out the map moves by
  scrolling, the arrow keys, Space-drag or a right-button drag.
- The Water pipe and Subway tools turn the view underground, as the game's do; there the bulldozer takes up pipes and
  tubes and the water buildings the view shows, and leaves what is above alone
  ([`WATER-NOTES.md`](WATER-NOTES.md), [`SUBWAY-NOTES.md`](SUBWAY-NOTES.md)).
- Undo and redo are emptied whenever time changes the city (a lot starts or finishes, a building is abandoned):
  time does not run backwards ([`CLOCK-NOTES.md`](CLOCK-NOTES.md)).

## What build mode refuses

- **Water**: no building on a wet tile (any corner under water, or three or four corners level with it). A straight
  road, rail, power or highway line across water becomes a bridge ([`BRIDGES-NOTES.md`](BRIDGES-NOTES.md)); a line
  that starts or ends in the water is refused.
- **Uneven ground**: buildings need level tiles; lines accept level tiles and even slopes of one or two units and
  reshape rougher ground as the game does ([`LINE-SHAPING-NOTES.md`](LINE-SHAPING-NOTES.md),
  [`PIPE-GRADING-NOTES.md`](PIPE-GRADING-NOTES.md)); a line may
  only run straight up or down a slope; a crossing and a diagonal need level ground.
- **Crossings**: only on a straight stretch at right angles; three networks on one tile are refused.
- **Something in the way**: a building on a tile a line, a zone or another building wants; a road, rail or power
  line under a new building.
- **Money**: anything the city cannot pay for, with the reason.
- Kinds of building not yet invented, rewards not on offer, and a historical building under the bulldozer
  ([`INVENTION-NOTES.md`](INVENTION-NOTES.md), [`REWARDS-NOTES.md`](REWARDS-NOTES.md)).

## The zone plane under what is built

Network tiles are unzoned (all but 13 of 268,367 in the saved cities). Homes, shops and factories stand on their own
kind of zone; everything else on zone 22 (a civic lot) or 0. Build mode writes 22 under a placed building unless the
tile already has the building's own kind of zone, clears 22 when the building is bulldozed, and clears the zone and
any tree under a new network piece.

## Checked

- `checks/checkedit.mjs`: on every bundled file with a clear patch it lays two crossing roads, a rail line and a
  power line (with a pole), zones, plants, places a 3 x 3 building and bulldozes; the pieces it inspects are the ones
  the game's tables give; the saved file reads back as exactly what was built; undoing everything returns the
  original bytes; it also lays a road up an even slope, diagonals and wide curves ([`TILING-NOTES.md`](TILING-NOTES.md))
  and checks the payments ([`PRICES-NOTES.md`](PRICES-NOTES.md)).
- Browser tests at device scale 2 with part-pixel pointer positions: `every-tool.mjs` (every tool once on
  Farmsville, then save and reopen with identical buildings, pieces, zones and trees), `place-mode.mjs` (the two
  clicks), `every-view.mjs` (in every rotation and zoom a dragged road and a dragged zone change exactly the intended
  tiles; wheel, Space-drag, right-drag and arrow keys move the map without changing the city; undo restores it; a
  road into a lake is refused with the reason shown), `money.mjs`, `diagonal.mjs`.
