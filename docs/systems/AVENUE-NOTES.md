# Avenues: two roads side by side

## What the game does

- The game has no avenue tool. Road piece `0x2BC4` (11204) is named "Avenue" in the game's tables: half of a divided
  road, with trees along a median on one edge. Its turn says where the median is: on side `(turn + 1) & 3` (0 = x-1,
  1 = y-1, 2 = x+1, 3 = y+1). A player gets one by laying **two ordinary roads side by side**. The price is two
  roads'.
- The bundled cities hold 28,151 avenue tiles in 1,895 runs: London 5,067, Berlin 3,904, Frankfurt 3,497, Liverpool
  3,285, Madrid 3,265, Seoul 2,722, Moscow 2,350, Sacramento 1,828 (the longest run, 146 tiles), Madison 517,
  Craterville 309, Mount Herrang 6, Farmsville 2. Europolis, Roadless Paradise and the tutorial have none.
- **The simple rules make it.** 16 rules in `Apps/Res/TilingRules/ROAD_GRND_SimpleRules.txt` hand out `0x2BC4`. The
  plainest four have no conditions: a tile with road on both sides along a line and all three tiles of the parallel
  row beside it (mask `0b11001101` and its turns) becomes the half whose median faces that row. The other twelve look
  at all eight neighbours and need one of them to be a straight road (`0x1D`).
- **The complex rules finish it.** `ROAD_GRND_ComplexRules.txt` has 40 rules about avenues; none starts one. They
  make a road tile against an avenue's median a T (rules 7, 14, 17, 18), carry an avenue round a corner (38 to 66,
  with the corner piece `0x2BC3`) and join diagonals to it (5, 6, 15, 16, 29 to 35).
- **Condition 1 in a complex rule is not "any road".** sc3kre's reading of the game's retile
  ([`re/analysis/TILER_SIM.md`](https://github.com/nanofives/sc3kre/blob/8004598/re/analysis/TILER_SIM.md), sections
  3, 6 and 7) is that the complex rules run after the simple rules and before the final table, while a road tile no
  simple rule fitted is still empty and only marked as waiting. Code 1 asks for such a tile. Read as "any road",
  rules 7, 14, 17 and 18 fit 6,500 to 6,800 times each in the saved cities and agree with the save 6 to 7 times in
  100. Read as "a road tile no simple rule fits", they fit 513 to 557 times and agree 80 to 87 times in 100.
- Two bridges cannot stand side by side: a bridge reshapes the bank under its ends, and the game refuses (string
  `0x285`) when a tile beside that bank holds a bridge or a ramp (`BRIDGE-QUESTION-NOTES.md`). None of the 1,163 road
  bridge tiles of the saved cities has another bridge beside it, and no avenue runs onto a bridge: an avenue narrows
  to one road to cross water.
- Rail and power lines cross avenues: about 320 crossing pieces (`0x45`, `0x43`) in the saved cities stand in an
  avenue's row, one for each half.

## What build mode does (`edit/editor.js`, `edit/networks.js`, `edit/curves.js`)

- `0x2BC4` is one of the road's `loose` pieces, so the simple rules may hand it out and take it back, and is in
  `simple`, so build mode may re-lay it.
- The simple rules count a neighbour that is there; the final table one that joins. On a tile that is (or is planned
  as) an avenue half, a side neighbour that is there but does not join (the back of a tunnel's mouth, a crossing's
  side) is left out of what the simple rules see, but for the other half across the median; on any other tile
  `ruleFor` falls back to the final table for such a neighbour. When no simple rule fits, the final table is asked
  with the sides that join.
- While a change is planned, an avenue half joins across its median as long as the tile across will hold road and
  nothing else (`planNetOn`'s `has`). So the half re-laid beside its partner is a T for a moment and the rules then
  make it an avenue again. A rail or power line laid across an avenue crosses each half on its own.
- Avenues come and go a tile away from the change, as diagonals do (`refine`), so a half that runs on past the end of
  the other one becomes an avenue when the other is made longer.
- The complex rules about avenues that write nothing but pieces build mode handles are used with the wide-curve rules
  (`curveRules`). For all of them condition 1 means a road tile no simple rule fits (`curve`'s `waiting`); the wide
  curves come back as the game saved them in 583 of 584.
- Two guards of build mode's own, not the game's: an avenue half is not put where one of the two tiles along its
  median is bare, and a complex rule may not write a piece with an arm toward bare ground. They keep a diagonal drawn
  from a wide curve (which build mode takes apart, `curves.js`) from leaving a stub of avenue or a T pointing at
  nothing beside it (Clocktower Center, `checkedit`).

## How close it is (`checks/checkavenues.mjs`)

- Round every saved avenue the check lays the road again (one drag over every road tile within three of the run) and
  compares: 27,955 of 28,151 avenue tiles (99.30 %) and 11,521 of 12,168 road tiles touching them (94.7 %) come back
  as the game saved them.
- The tiles that differ are junctions: where a side road meets an avenue the game saved either the avenue piece or a
  T (both join the side road), and where avenues meet each other the shapes depend on the order the city's maker laid
  them. An avenue turning a corner: the saved cities have 18 corners with an avenue piece on the outside of the bend
  and 16 with a T there; build mode makes the first (corner pieces `0x2BC3` on the two tiles across the bend).
- `checkrules`: road pieces 99.0 % of 209,837, the avenue pieces counted.
- The check also lays an avenue on bare land in Roadless Paradise and then a road from the side, a power line and a
  rail line across, makes it longer, bulldozes part of one half and undoes it all.

## Estimates

- Which junction piece stands where a side road meets an avenue is the rules' answer, not the order-dependent mix the
  saved cities show (above).
- A highway over an avenue: the game reads the avenue as a road and lays its highway-over-road pieces, and so does
  the port (`NETWORK-ENDS-NOTES.md`).
