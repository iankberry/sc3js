# Networks' loose ends and the bridge question's four rules

Item 10 of `docs/reviews/COMPLETION-INVENTORY.md`. The game's code was read in `SIMNTWRK.DLL` (the network manager,
vtable 0x1002c7bc) and `SIMMISC.DLL` (the price lookup), the same build the rest of these notes use. Where the port
follows something it could not read, the line says **estimate**.

`checks/checknetends.mjs` checks each rule below (section numbers below match the check's).

## The drag, in the game's order (0x10014a23)

When a road, rail or power line drag is let go, the game:

1. marks the points of the path;
2. **asks the bridge question only if more than 3 points are marked** (`cmp`, 3 at 0x10014d68). A line of 3 points or
   fewer never gets a bridge; its water tiles are left out, because the commit (0x100165d8, through the crossing
   routine 0x100167d4) lays nothing on water;
3. if the bridge routine answers 1 (the player said no, or the bridge cannot be built) the **whole drag** is dropped;
   otherwise the bridge's own points are taken off the path;
4. then calls the **tunnel** routine with the path's first, last and second-last points (0x10014fa3), so a line can
   have a bridge **and** a tunnel: two questions, the bridge's first;
5. lays what is left.

The tunnel routine looks at the last step only (second-last to last point), so a **diagonal** drag can end in a
tunnel as long as that step runs into the hill.

### In the port

- `BRIDGE_LEAST_LINE = 3` (`edit/tables.js`). `planNetOn` lays a short line with water on it without the wet tiles,
  at the dry tiles' price; the preview says "none over the water (a line of 3 tiles or fewer gets no bridge)".
- `planTunnel` plans a bridge on the rest of the line when it crosses water (and is longer than 3), and returns the
  bridge's pieces and price beside the tunnel's. The two pages ask the bridge question, then the tunnel question
  (`app/tool-preview.js` chains them; `ui/input.js` `askEngineers`, `game/frame/tools.js` `ask`). "No" to the bridge
  drops the whole drag, as the game does. `tests/tunnel.mjs` clicks through both.
- `tunnelOffer` does not need a straight drag.

## The two tiles behind each ramp (0x10002172 to 0x10002289)

The bridge routine lays a plain piece of the line on each of the two tiles beyond each ramp, on the bank it has
shaped, before the drag goes on. They cost nothing extra (they are part of the bridge).

**In the port**: `planBridge` adds them to the plan. **Estimates**: the port stops at the first of those tiles that
is off the map, holds a building, is wet, holds another network's piece, or was fixed by an earlier plan (a tunnel's
mouth); the game's routine was not followed for what it does on such a tile. A tile already on the drag is left to
the drag.

## The tire-recycling ordinance's prices (SIMMISC.DLL 0x10008fbe)

With the ordinance in force the game's price lookup gives `price - floor(price * percent / 100)` for the families
listed after the colon in `SC3BudgetLayer.ini` `TireRecyclingOrdEffect` (10 : 16000, 16001, 17202, 16002, 16003,
16004, 17203 to 17206: roads, highways, ramps and the bridges). **In the port**: `Editor.placing` asks the
simulation's `discount` (set in `sim/sim.js`); `settings.tireFams` is read from the file
(`sim/city-hall/ordinances.js`).

## A highway over an avenue (0x100167d4, table 0x100318ac)

The crossing routine reads an avenue piece (0x2bc4) as a road, so a highway over an avenue gets the game's
highway-over-road pieces (0x2bfa, 0x3afa). **In the port**: `highways.js` `passesUnder`. **Estimate**: which way the
avenue runs is taken from its turn; the avenue's two halves are not checked to be both under the highway.

## A connected line at the map's edge

In the bundled cities every edge tile that is a connection to a neighbour has its piece joined toward the neighbour,
off the map: 221 straight roads and 194 others, 107 rails, 22 subway tubes and 4 tees, 81 pipes and 37 others; none
ends at the edge. **In the port**: `linkedOut` (`edit/links.js`) counts the off-map side as joined in every network's
tables (`pieceFor`, `ruleFor`, the subway's and pipes' `lineRule` and `linePiece`) when the tile is a connection of
that network; connecting a tile with the Connect question lays its piece again (`rejoinEdge`). The check takes a
connected road, rail, pipe and tube off in Berlin, Madison and London and lays it again from inside: 28 come back as
saved (without the rule the first of them, a Berlin road, comes back as an end piece).

## The Engineer's Report's messages with one button

`SIMNTWRK.DLL` puts up the Engineer's Report (title 0x252) through its virtual slot 0x140 with a window text and a
figure. The builder (0x10006018) picks the style by the figure: above nothing, style 1, the question, with "Yes"
(0x24e) at two thirds of the width and "No" (0x24f) at a third; nothing, style 2, a message with only the tick
(picture 0xa2defd9a) at `0xfa` less its width and `0x77` down a box `0x100` by `0x9d` (0x10006727, 0x10006508). Style
2 is used four ways:

- **0x2e0, "The city's current funds are insufficient …"** In place of the bridge question when the funds are below
  the bridge's own price: road, rail and a power line's platforms at 0x1000150f (tiles x price 16002), the highway at
  0x10002ada (price 16004); and in place of the connection question when the funds are below the line's price plus
  the connection's (0x10008d04, 0x10008fd1).
- **0x285, the bridge given up** for what stands round its banks (0x1000264a, 0x100040fe).
- **0x284, the tunnel given up** as its mouths are shaped (0x1001c9f9; the highway's 0x1001d6d5). The question comes
  first (`TUNNEL-NOTES.md`, steps 4 and 5); the routine then gives nothing back and the drag lays the line over the
  hill (0x10014fa3), as after "No".

**In the port** (`app/tool-marks.js` `engineerReport`, `refusalReport`, `tunnelGivenUp`; `gameui/message.js` takes
`tick`): on the game page each is the Engineer's Report with a warning sign and the tick alone, 6 in from the right
and 38 above the bottom; the viewer says the words under the bar. A bridge the city can pay the bridge's price for
but not the rest of its line is still refused with the sound for no money (the game asks and then cannot pay; what it
does then was not followed). A connection that cannot be paid for is not asked about.

**Estimates:** the box keeps the port's message box's width (288, as for the question) rather than the game's 256;
the report for a tunnel comes for the port's one shaping refusal (`TUNNEL_DAMAGE`), not for a mouth under water (the
port's own refusal); a line that crosses water before the hill is asked about its tunnel before its bridge. **The
highway's tunnel given up**: SIMNTWRK 0x1001ca1a shapes the mouths with the same corner setter (0x10009613); where it
refuses, 0x1001d6d5 puts up 0x284 and gives nothing back, and the drag lays the highway over the hill. The port asks
the highway's tunnel question for a tunnel refused for its mouths' shaping (`HIGHWAY_DAMAGE`) that the city can pay
for, then on "yes" the report, and either way lays the highway as a click with no tunnel does (its bridge question or
report included). `checknetends` section 8 (76 such drags in Berlin, Mount Herrang and Seoul).

**The other window texts with no user** (0x17e "Unstable terrain at exit point", 0x1b0 to 0x1b2, 0x1cd, 0x186, 0x1bc,
0x1bd, 0x125, 0x126): no module of the game loads them. Every load of a window text passes the table's group
0x029541f4 beside the number; none of the 300 or so loads in the eleven modules that load window texts names these,
nor do the strings passed to slot 0x140. The same numbers do appear in the code as Query texts (group 0x82e0074c: the
courthouse's, the castle's and the milk plant's rows, in the port's Query window) and as positions. `SIMBABLD.DLL`
(the building tool, Customize Your City) pushes 0x17e, 0x186 and 0x1cd as plain numbers. So they are the makers'
leftovers, as most of the triggered headlines were.

## Settled by reading, nothing to build

- **Highway bridges only over water.** The highway bridge routine tests the tiles for water only; the port too
  refuses a bridge over anything else.
- **Diagonal highways cannot cross water, a road, rail or a power line.** The crossing table (0x100318ac) has only
  pieces for a straight lane over a straight line; nothing in it fits a diagonal lane. The port refuses the same.
- **No on-ramp on a slope.** A ramp needs the plain highway lanes beside it (`NET_RAMPS.md`), and none of the 1,797
  ramp tiles in the saved cities stands on uneven ground. The port refuses the same.
- **A power line crossing a road on a slope.** None of the 904 crossings in the saved cities is on a slope; the
  crossing pieces have no slope forms. The port refuses the same.

- **The game's Highway tool lays straight lines only**, so a diagonal highway never meets a bridge, a tunnel or an
  on-ramp; and a road taken from under a highway leaves its on-ramps standing (`HIGHWAY-NOTES.md`, "The drag and the
  ramps"). The port's diagonal highway drag goes beyond the game; it takes no bridge, tunnel or on-ramp.

## Left open

- **The odd tees** of the saved cities (diagonal pieces at a plain tee) are kept as read, not laid. They are 12 tiles
  of subway, in London (10) and Europolis (2), each where a diagonal tube meets a tee. A from-scratch retile of the
  saved cities by the game's own rules leaves the same kind of tile apart (the "diag" class of
  [`re/analysis/TILER_SIM.md`](https://github.com/nanofives/sc3kre/blob/8004598/re/analysis/TILER_SIM.md) 9): the
  game's diagonal drag writes them by a path of its own (`SIMNTWRK.DLL` 0x1000abde, about 1,300 instructions), not
  read.
