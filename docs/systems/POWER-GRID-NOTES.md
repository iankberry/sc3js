# Power grids

The game shares out its power grid by grid, not over the whole city. A grid is what one plant's power reaches. Each
grid has its own supply, its own shortage and its own overworked plants, so a small plant on its own line can be run
into the ground while the rest of the city has power to spare.

The code is `src/sim/utilities/grids.js`, with the grids found in `src/sim/survey.js`. What uses them: overwork in
`src/sim/utilities/radiation.js`, the developers' short-of-power gate in `src/sim/growth/developer.js`, the "City Needs
More Power" line in `src/sim/growth/demand.js`, and the plant's Usage row in `src/query/query.js`.
`checks/checkgrids.mjs` checks them.

Each section says where its facts come from: **the game's code** (`SIMUTIL.DLL`, image base 0x10000000), **the saved
cities**, or **an estimate**, which is the port's own. sc3kre's `analysis/POWER_GRID.md` has the layer's field map
and the flood fill, and was the starting point.

## How the game shares power (the game's code)

- **The monthly pass** (0x10004c1f). Each plant is ticked first (vt+0x48, see RADIATION-NOTES). Then each plant that
  is not yet in a grid starts one (0x10004d1e: node +8 still 0), in the order of the plant list. After that, each
  neighbour connection with a deal amount and not yet in a grid starts one (0x10004d95).
- **A grid** (0x10004e57). The plant's tile is set in a bit raster and grown by a four-way flood confined to the
  raster of tiles that carry power, 600 rounds at most (0x1000bbfc). Every plant whose tile is inside is part of the
  grid. Each one is marked as taken, and its output (vt+0x3c) is added to the grid's own, C.
- **Neighbours.** If any neighbour connection's tile is inside the grid, its side is marked (0x10004f51).
  - With none, the grid may give `trunc(C x 1.1)` (0x10004f9c, the single-precision 1.1 at 0x1002050c), which is a
    tenth more than its plants make.
  - With one, it may give only C, plus the deal amounts of the marked sides.
  - The power ordinances' savings divide that budget.
- **Draining.** The grid's tiles are taken row by row, 32 at a time. Each tile with a demand byte is served and its
  demand taken from the budget. When the budget runs out, the rest of the grid is cleared, without power
  (0x10004579), and the deals are spent.
  - What is left over goes to the sales of the marked sides (0x10005147), and then to what the deals bought.
- **Each plant's load** (0x10004132(a, C)). `a` is what the grid's own plants gave:
  - the whole budget when it ran out;
  - otherwise what was used and sold, less what was bought.
  - Each plant in the grid gets `trunc(output x float(a / C))`. The share is kept in single precision, and `_ftol`
    cuts it short.
  - `SetLoad` (0x100078c1) counts a month of overwork when the load is more than the output.
  - So a grid with a neighbour connected never overworks its plants. A grid without one overworks them only when it
    uses more than they make, and then by up to a tenth.
  - 201 used of 200 made does not count: 200 x float(1.005) is 200.99..., which is cut to 200.

## How the port does it

- **Grids** (`survey.js`). The power flood (a powered building, line or zoned tile powers everything within
  POWER_REACH, and what it reaches passes it on) runs from one seed at a time, in the game's order: each plant not
  yet reached, then each tile where bought power comes in. `gridAt` keeps the grid of every tile that passes power
  on.
- **Each grid's figures** (`grids.js`, `shareGrids`):
  - `own`: what its plants make.
  - `used`: what its buildings use, less the ordinances' savings.
  - `sold`: a sale's amount, when the sale goes out through it.
  - `bought`: what a purchase brings in.
  - `linked`: whether a neighbour's power line is connected inside it.
  - `room`: own, or trunc(own x 1.1) when not linked.
  - `drawn`: what its plants give, min(used + sold, room).
  - `short`: whether it uses more than room + bought.
- **Overwork** goes by the plant's load (`plantLoad`, `overworkedPlant`), as above.
- **Shortage** goes by the lot's own grid. The developers begin nothing on a lot whose grid is short, and "City Needs
  More Power" shows while any grid is short.
- **A short grid goes dark at the end** (`darkenShortGrids`). Each building's figure is kept on its own tile; the
  grid's tiles are taken row by row, and the first building that asks for more than is left is the last tile with
  power. Every tile of the grid after it in row order has none (its `cut` and `left` are kept on the grid). A grid is
  short when its buildings ask for more than its budget, `trunc((room + bought) / float(1 - savings))`, as the game's
  drain runs out (0x10005047); a sale does not make a grid short, since the game sells only what is left.
- **The Query window's Usage** for a plant is its load, shown up to its output.
- **The city's totals** (`stats.used`, `stats.capacity`, `stats.power`) are kept for the whole city. The budget, the
  deals and the neighbour window use them.

## What the saved cities say

- Of all the plants in the 38 saved cities, one has a count of overwork: Craterville's wind farm at 238, 64, for 3
  months. It is the one plant the port finds overworked.
  - It is alone in a grid of its own that uses 213 against its 200.
  - The city as a whole makes 77,200 and uses 49,451, so a rule over the whole city would find nothing.
- Craterville has 9 grids, Sacramento 4, Berlin and Madrid 3, and most others 1 or 2.
- Madrid's main grid is connected to a neighbour, buys nothing, and asks for 190,055 against a budget of 190,463,
  with the holiday records of three fillers that the game uses all year (`HOLIDAY-NOTES.md`).
  - Given the fillers' ordinary figures it asks for 191,169 and is short: the city needs more power, nothing new is
    begun in that grid, and its last 225 tiles, from (111, 254) on, the bottom rows of the map, are dark.
    `checkgrids` makes its short grid so.
  - It is never overworked, since it has a neighbour.
- **Which buildings ask for power.** Only those in use. The two saved cities that buy power keep what they bought
  last: Moscow 32,897, where the buildings in use's figures less the plants come to about 32,170 (all buildings, the
  half-built and abandoned too, far more: 41,942 by the fillers' ordinary figures); Criminalville 34,250 against
  33,894 (42,451). The two fillers' power byte is what moves these (`HOLIDAY-NOTES.md`). Water is asked for by every
  building whatever its state (`WATER-SHARING-NOTES.md`), so the two layers differ here.

## Estimates

- **What a building uses.** The game's demand byte is written when a building is placed (0x100041ce): the building's
  power interface (0xe0faadc7, slot 0x5c) gives its type's byte (`SIMGEOM` type object, interface 0x21183b00 at
  +0x13c, byte +8, read by slot 0xb4), kept on the building's own tile. The port's figure is the building's property
  0xc9 (`this.use`), at most 240 in the catalogue, so it fits the byte; that the type's byte is that property is a
  reading, not a check. Why the half-built and abandoned buildings do not count (their type's byte is likely 0) was
  not read: the saved purchases above say so.
- **Dark tiles.** The game clears the rest of the grid's bit map (0x10004579); the port takes the tiles after the cut
  out of what passes power on and out of the powered map, so the tiles within reach of the lit part next to the cut
  may stay lit where the game's would not.
- **A neighbour connection** is any tile in the city's list of power links (`neighbors.links.power`). That the game's
  list +0x88 holds the same tiles is a reading, not a check.
- **A sale** goes out through the first grid that holds a link to its neighbour. **A purchase** makes up what each
  grid linked to its neighbour is short of.
- **The 600-round cap** is left out: on a 256-tile map only a very winding line would reach it.
