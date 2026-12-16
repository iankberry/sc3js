# How the pieces of a line are chosen (TilingRules)

Every tile of a road, railway, power line or water pipe holds one piece, and which piece and turn depends on its
neighbours. The game keeps the rules in plain-text tables in `Apps/Res/TilingRules`; build mode reads them
(`assets.rules`) and applies them in `src/edit/networks.js` (the piece chooser, the simple rules), `edit/curves.js`
(the complex rules) and `edit/underground.js` (pipes and subway). The numbers are in `edit/tables.js`. Related notes:
[`AVENUE-NOTES.md`](AVENUE-NOTES.md) (two roads side by side), [`POWER-LINES-NOTES.md`](POWER-LINES-NOTES.md) (power
lines never run diagonally), [`LINE-SHAPING-NOTES.md`](LINE-SHAPING-NOTES.md) (rough ground), [`NETWORK-ENDS-NOTES.md`](NETWORK-ENDS-NOTES.md) (the
map's edge), [`SUBWAY-NOTES.md`](SUBWAY-NOTES.md), [`HIGHWAY-NOTES.md`](HIGHWAY-NOTES.md).

## The tables

A piece code in these files is `id << 8 | quarter-turn`. For each network (`ROAD`, `RAIL`, `POWR`, `PIPE`, `HWAY`,
`SUBW`):

- **`<NET>_GRND_Set.txt`**: the ids that count as that network. `PIPE_GRND_Set.txt` lists the pump (220), the tower
  (235), the treatment plant (244) and the desalination plant (250) beside the pipes: the water buildings are pieces
  of the pipe network. `DIAG_Set.txt` lists the diagonal ids of all networks.
- **`<NET>_GRND_final.txt`**: blocks `1,<mask>` ... `5,255,<code>` giving the piece for each 4-bit neighbour mask on
  level ground. Mask bits, calibrated against the saves: **bit 0 = x-1, bit 1 = y-1, bit 2 = x+1, bit 3 = y+1**.
  - Road: straight `0x1D` (turn 0 along x, 1 along y), corner `0x2BC3`, T `0x27`, crossroads and lone tile `0x2B`,
    dead end `0x2BD9`.
  - Rail: straight `0x2C`, curve `0x3EA4`, T `0x36`, cross `0x3A`, dead end `0x4650` / `0x4652` ("Train House": the
    shed is the game's own).
  - Power: straight `0x5C`, corners `0x14` / `0x17`, T `0x18` / `0x1A`, cross `0x1C`, end `0x2734` / `0x2735`.
  - Pipe: straight `0x14E` (along y) and `0x14F` (along x), corners `0x2D56` and `0x2D57`, tees `0x158` and `0x15B`,
    the crossing `0x15C`, ends `0x465C` and `0x4660`. On its own it gives 95.6% of the level pipes in the saved cities.
  - Read backwards, the final table says which sides each plain piece is for: it maps each set of joined sides to
    one piece and turn, and no piece and turn to two sets (but the crossing, which also stands for a lone tile).
- **`<NET>_GRND_SlopeRULES.txt`**: pieces for an even slope (two neighbouring corners 1 or 2 units above the other
  two; masks are 2 bits a corner). Build mode uses what the saves show on such tiles, which agrees with the file
  for 2-unit slopes and names the 1-unit pieces by direction:

  | Network | 1 unit, along y / along x | 2 units, along y / along x |
  |---|---|---|
  | road | `0x2BC1` / `0x2BC2` | `0x1F` / `0x20` |
  | rail | `0x3E89` / `0x3E88` | `0x2F` / `0x2E` |
  | power | `0x46A0` / `0x46A1` | `0x46A2` / `0x46A3` |
  | pipe | `0x2D81` / `0x2D82` | `0x2D7F` / `0x2D80` |

  Turn 0, stored at the top height, when the high side is toward y-1 (or x-1); otherwise turn 2 at the bottom
  height. A line may only run straight up or down a slope. 1,772 of the 1,780 pipes on sloping ground in the saved
  cities are these pieces.
- **`networkIntesection.txt`** (sic): two networks crossing at right angles share one piece: road x rail `0x45`, road
  x power `0x43`, rail x power `0x47`. Turn 0 = the first-named network runs along x.
- **`<NET>_GRND_SimpleRules.txt`** (ROAD 430 rules, RAIL 334, POWR 54, PIPE 163): `0,<count>`, then per rule
  `1,<mask>`, `2,<k>`, k lines `3,<dir>,<code>`, `4,1`, `5,255,<code>`. The mask is 8 bits and must match exactly:
  bits 0 to 3 are the sides as in the final table, **bit 4 = (x-1, y-1), bit 5 = (x+1, y-1), bit 6 = (x+1, y+1),
  bit 7 = (x-1, y+1)**, each set when that tile holds a piece of the network. A `3,dir,code` line says the neighbour
  in direction dir (the same 0 to 7) must be exactly that piece and turn. The first rule that fits gives the piece;
  if none fits, the final table decides from the four sides.
- **`<NET>_GRND_Convert.txt`**: pairs `code,code`. A neighbour is looked up here before it is compared with a
  condition (a road crossing under a power line, `0x4300`, counts as plain road `0x1D00`; for pipes a water building
  reads as a crossing and a slope piece as a straight one).
- **`<NET>_GRND_ComplexRules.txt`** and `_Complex_Convert.txt` (below).

## Diagonals

- **How one is stored**: as a staircase of single steps (x, y, x, y ...), one half-width piece on every tile, so
  each diagonal step is two tiles. Road `0x23` (turn 0 joins x-1 and y+1, turn 2 joins y-1 and x+1, turn 1 joins
  x-1 and y-1, turn 3 joins x+1 and y+1), endings `0x7CF` and `0x4654`, junctions with straight road `0x2BC7` to
  `0x2BCA` (`0x2BC8` and `0x2BCA` are where two diagonals cross). Rail `0x32`, with `0x33`, `0x2D83`, `0x2D84`,
  `0x3EA8`, `0x3EA9`. Pipes `0x2D79`, `0x2D7A` and their endings. Subway `0x2D65`, `0x2D66`. **Power lines have
  none**: their tables hold only straights, corners, Ts and crosses, and no bundled city has a power line running
  diagonally.
- **What the simple rules do**: a corner tile whose two diagonal neighbours along the line also hold the network
  becomes the diagonal piece at once; an end of a staircase becomes diagonal only when the next two tiles already
  are. So a staircase of 3 tiles stays curve, diagonal, curve, and one of 4 or more is diagonal throughout. The rules
  fire again whenever a neighbour changes, so a tile can change several times while a line is laid.
- **A diagonal's end pieces** (`0x7CF`, `0x4654`) hold a quarter tile, which fits either diagonal; build mode's
  diagonals end on `0x7CF` at their far end along x and on `0x4654` at the other.
- **The game's own junctions of a straight road with a diagonal** (`0x2BCB` to `0x2BCE`, `0x36CE`, `0x36CF`; 1,370
  pieces in the saved cities) are not laid by build mode.

## Wide curves

- Where a straight road turns into a diagonal the game does not leave the staircase's corner: it writes a **2 x 2
  block of four pieces with the same turn**, a smooth wide curve. Two sets, mirror images: `0x36BA` to `0x36BD` and
  `0x36BE` to `0x36C1`. Three of the four tiles are the road's own (the last straight tile, the corner, the first
  diagonal tile); the fourth, **inside the bend (`0x36BC` or `0x36C0`), is a tile the game adds**, a sliver of kerb. A
  third set, `0x36B0` to `0x36B3`, turns one diagonal into the other, where all four tiles belong to the staircase.
  The bundled cities hold 584 such blocks (577 straight to diagonal, 7 diagonal to diagonal). Rail has none
  (`RAIL_GRND_COMPLEXRULES.txt` is empty).
- The painted line of a wide curve is an arc: after a straight road an eighth of a circle of radius 2.41 tiles, then
  0.41 of a tile straight along the diagonal; between two diagonals a quarter circle of radius 1.41. The one-tile
  corner `0x2BC3` is a quarter ring about the tile's corner inside the turn (`STREET-LIFE-NOTES.md` and
  `STREETSIM-NOTES.md` have the lanes the game drives on them).
- **`ROAD_GRND_ComplexRules.txt`** (195 rules): the simple-rule layout with mask 256 (any), and
  - `3,255,<code>` is a condition on the tile itself; directions 0 to 7 are the eight neighbours as in the simple
    rules; **8 to 23 are the ring two tiles out, clockwise from (x-2, y)**: 8 = (-2, 0), 9 = (-2, -1), 10 = (-2, -2),
    11 = (-1, -2), 12 = (0, -2), 13 = (1, -2), 14 = (2, -2), 15 = (2, -1), 16 = (2, 0), 17 = (2, 1), 18 = (2, 2),
    19 = (1, 2), 20 = (0, 2), 21 = (-1, 2), 22 = (-2, 2), 23 = (-2, 1);
  - stand-in codes: **0 = no road there, 1 = a road tile no simple rule fits** (in the game the complex rules run
    after the simple rules and before the final table, while such a tile is still empty; `AVENUE-NOTES.md`), **5 =
    bare ground** (only ever the tile inside a bend);
  - one `5,<dir>,<code>` line per tile written, so a rule writes up to four tiles.
- The file is sorted, not ordered by importance. Build mode uses the rules that write nothing but wide-curve pieces
  and the avenue rules (`AVENUE-NOTES.md`), over bare ground or plain and diagonal road pieces. The 8 rules that turn
  a corner beside a diagonal into a diagonal piece fire where the saves keep a corner, and are left out.

## In build mode

- **Drawing a line** (`lineTiles`): straight while the pointer is fewer than 2 tiles off the first tile's row or
  column, or within 22.5 degrees of it (the shorter side under 0.414 of the longer). Beyond that it is a staircase
  toward the pointer, first step along the longer side, ending on the pointer's tile when that lies on the staircase
  and on the nearest step otherwise. A diagonal of n steps covers 2n + 1 tiles and is priced by the tile. The power
  line turns one corner instead (`POWER-LINES-NOTES.md`). A diagonal needs level ground.
- **Which neighbours join**: plain pieces join on the sides the final table gives them; a crossing or slope piece
  joins only along its own line; an avenue half joins every way but across its median, side `(turn + 1) & 3`;
  diagonal and curve pieces by the lines their artwork shows; power pieces by membership (their artwork hangs in the
  air).
- **Laying**: the chooser (`pieceFor`) gives each tile of the new line its piece from the final, slope and crossing
  tables; then the simple rules and the complex rules work over the tiles round the change, a few rounds, until
  nothing changes. Only results that are plain, diagonal, avenue or wide-curve pieces are kept. A pole stays a pole.
- **A wide curve** is laid with a new straight-to-diagonal turn (the inside tile must be free). It is taken apart when
  a new road tile lands beside one of its tiles or the bulldozer takes one: its tiles become plain road, the inside
  tile is dropped unless the new road uses it or ends beside it, and the rules run again, so the curve comes back
  only if it still fits. A bulldozed inside tile is not put back. Bulldozing the middle of a diagonal leaves the
  game's ending pieces on both stubs.
- **Crossings**: two networks cross only on a straight stretch at right angles, on level ground; so a diagonal
  cannot cross another network, nor another network a diagonal. Three networks on one tile are refused.
- **Power poles**: a straight power line is bare wire (`0x5C`, wires only) with a pole piece on every fourth tile:
  `0xE` along x, `0xF` along y, both turn 0 (exactly 3 wires between poles in 577 of 607 gaps; the place follows the
  run, not the map). Build mode counts back along the line and stands a pole after 3 tiles of wire; a crossing
  starts the count again; a pole already there stays. On slopes see `POWER-LINES-NOTES.md`.

## Checked

- `checks/checkrules.mjs`: asking the chooser what belongs on each saved level tile gives the same piece, turn
  and height for 99.3% of roads, 99.2% of rail, 99.0% of power (a saved pole counts as a straight wire) and all 1,596
  crossings (road x rail 1,487, road x power 78, rail x power 31). With the simple rules, 13,966 of 14,126 diagonal
  road pieces (98.9%) and 2,712 of 2,715 diagonal rail pieces (99.9%); over all road 99.2%, rail 99.3%. What is left
  is mostly avenues meeting diagonals and tiles on the map's edge. Each of the 584 wide curves taken apart (three
  tiles back to plain road, the inside tile removed) and the rules run again: 583 come back as the same four pieces
  (99.8%), and for 572 no other tile changes either.
- `checks/checkwater.mjs`: 121,130 of the 121,414 pipes on level ground (99.77%) and 1,772 of 1,780 sloped ones
  are exactly the piece and turn the tables give.
- `checks/checkedit.mjs`: on every city with room it lays crossing roads, rail and power lines, a diagonal road
  off a straight one, diagonal rail, a road up an even slope; the pieces it inspects are the ones the game's tables
  give; it starts a diagonal road from every tile of every wide curve in every city in each direction the ground
  allows (397 roads) and fails if any road end is left meeting nothing; it makes a wide curve, joins it from eight
  places, bulldozes each of its tiles and undoes; it sees a diagonal across a diagonal refused.
- `tests/diagonal.mjs`, `place-mode.mjs`: straight near the line, staircase and price off it, the preview, the
  pieces laid, snapping, `Esc`, the refusal, a wide curve made and taken apart.

## Estimates

- Whether the game's tool snaps a diagonal the way this one does (the 2-tile and 22.5 degree thresholds): the pieces
  are the game's, the feel of the drag is not measured.
- What the game draws where a road joins a wide curve is not known. Here the curve becomes ordinary junction pieces,
  which always meet but look squarer than the curve did.
