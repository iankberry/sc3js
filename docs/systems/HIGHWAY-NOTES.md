# Highways

The port draws the highways of a saved city, drives cars on them and sends trips along them, and build mode has a
Highway tool with on-ramps, interchanges, bridges, tunnels and connections to the neighbours. This is what the game's
files and code say, what the saved cities show, what the tool does, and which parts are estimates.

## What the game has

**Two lanes of pieces.** A highway is two tiles wide and each tile holds one lane. The plain lane is piece `0x3acb`
along x and `0x49` along y, turned 2 for the lane on the side of lower y (or lower x) and 0 for the other. The lanes
are one-way: the game's traffic blocks give each a single way out, and traffic keeps to the right.

**The tiling tables** are in `Apps/Res/TilingRules/HWAY_GRND_*.txt`, in the format the road's and the railway's have.
`final` gives a first piece by which of a tile's four sides hold highway. `SIMPLERULES` choose by the eight
neighbours. `COMPLEXRULES` look two tiles out and may write several tiles at once, empty ground among them: they
build the ends, the curve between a straight and a diagonal stretch, the diagonal's outer pieces, the middle of a
crossing of two highways and the pieces beside an on-ramp. `Convert` and `Complex_Convert` say which plain piece a
special one stands for. `Set` lists every highway piece and `Protected` the ones a rule may not overwrite.

**What passes under.** A lane with a road under it is `0x2bfa` (lane along y) or `0x3afa` (along x); with a railway
`0x3e86` or `0x3e87`; with a power line `0x3abc` or `0x3abd`. The piece is turned as the lane is.

**Slopes.** A straight highway climbs an even slope of 1 or 2 a tile on pieces of its own (`0x3afe`, `0x3b00`,
`0x3b01`, `0x3aff` for 1; `0x370e`, `0x3afc`, `0x3afd`, `0x3afb` for 2).

**On-ramps.** The manual: an on-ramp "needs a road and highway crossing (or highway and highway) and is placed on the
tile at any corner of the crossing". A ramp is three pieces in a row beside a lane, starting at the road: one of
`0x3b22` to `0x3b25`, then the pieces 4 and 8 below it. There are eight, two for each corner's side of each axis.
Their traffic blocks run one way: `0x3b23` and `0x3b25` lead from the road up on to the lane, `0x3b22` and `0x3b24`
lead down from the lane to the road, so each corner has the one ramp that fits its lane's direction. The road's own
simple rules have a piece for a road with a ramp on one side (`0x3ac5`, `0x3ac6`) and on both (`0x3ac7`).

**Interchanges.** Where two highways cross, the rules build only the middle (four tiles by four). The corners come
from the on-ramp tool, as the manual says: one click in a corner between the two highways. The rules then put the
loop there (`0x3b17` or `0x3b18`) with its outer pieces and signs.

**Bridges** (`HWAY_GRND_Bridges.txt`). Each lane has a piece for the bank at either end, a deck piece and a deck
piece with a pier.

**Tunnels** (`SIMNTWRK.DLL` `0x1001ca1a`, tables at `0x10031ff8` to `0x10032028`). The routine is the road's
(`TUNNEL-NOTES.md`) made two lanes wide:

1. The line runs straight. Across its last tile, and again across the next, twice the rise at the outer corner of the
   lower lane plus the rise at the corner between the lanes must come to more than 6.
2. `lo` is the lowest corner behind the last tile. From five corner rows on, the first row with a corner less than
   `lo + 8` is where the tunnel comes out. `count` tiles lie hidden in each lane, at least 3.
3. The price is entry 16006 of the price list (1,000) for each hidden tile of each lane.
4. Each mouth is two tiles deep in each lane, an outer and an inner piece (`0x46a8` to `0x46ab` and `0x466b` to
   `0x466e`). The ground is set to `lo` behind the mouth, `lo + 4` between its two tiles and `lo + 8` at the hill,
   and the same the other way round at the far end. The inner piece's record holds the way into the hill and the
   distance to the far mouth, as a road mouth's does.
5. One tile of highway is laid beyond the far mouth.

**Prices** (the game's price list): a tile of highway 150 (entry 16001), a piece of on-ramp 75 (17202), a tile of
highway bridge 1,000 (16004; by the tile of the bridge's length, the two lanes together, see
`BRIDGE-QUESTION-NOTES.md`), a tile of tunnel 1,000 (16006), a connection to a neighbour 5,000 (17207).

## What the saved cities show

18 of the bundled cities and scenarios have highways: 27,740 tiles. `checks/checkhighways.mjs` counts all of
this.

- **The rules rebuild them.** With every piece taken back to bare highway and the rules run over the whole city,
  27,409 tiles come out as saved; 331 do not (1.2%).
- **Crossings.** 1,894 lanes have a road, a railway or a power line under them. All are turned as their lane is.
- **Slopes.** All 382 lanes on a slope are the piece the slope calls for, at the height of the tile's first corner.
- **On-ramps.** 1,158, all three pieces in a row beside a lane and joined to a road at the foot. There are between
  125 and 162 of each of the eight kinds. Of the 987 road tiles at their feet, 388 are the special pieces for a road
  beside a ramp and the rest are ordinary junction pieces (the game leaves either, by what was built last).
- **Interchanges.** 27 crossings of two highways. Where a corner is built it is always `0x3b17` or `0x3b18` (turned 2
  toward lower y, 0 toward higher), and a few crossings have corners left empty, which fits the manual: each corner
  is placed by hand.
- **Bridges.** 59, all two lanes wide, and every lane is the pieces of the table: a pier on every third tile, the
  tiles left over shared out before and after.
- **Tunnels.** None. So the highway tunnel rests on the code alone.
- **Connections.** 137 highway tiles are connections to a neighbour: pairs of lane tiles side by side on the edge,
  but for one in Madison that is three tiles wide.

## What the tool does

`src/edit/highway-tables.js` has the pieces and prices, `highway-rules.js` the rule engine, `highways.js` the
tool and the bulldozer, `highway-ramps.js`, `highway-bridges.js` and `highway-tunnels.js` the rest, and
`src/app/highway-tool.js` the page's side of it.

- **Drawing.** The Highway button (or H) is beside Rail. Click, move, click. The pointer carries a block of two tiles
  by two, so a straight drag lays both lanes; a drag nearer 45 degrees lays the diagonal band. $150 a tile. The
  game's own drag is straight only ("The drag and the ramps", below); the port's diagonal drag goes beyond the game.
- **The pieces.** After every change the rules are run again round it (six tiles out, looking twelve further), so
  ends, curves and crossings come out as the game's.
- **The ground.** A straight stretch may climb an even slope; the ground is reshaped for it as under a road
  (`LINE-SHAPING-NOTES.md`). Ends, curves, diagonals and crossings are levelled.
- **Over and under.** A highway drawn across a straight road, railway or power line passes over it, and one of those
  drawn across a highway passes under. Only at right angles; anything else is refused. Nothing joins there.
- **On-ramps.** Choose On-ramp in the list beside the tools and click the tile beside the lane next to the road. The
  tool picks the ramp for that corner, levels its three tiles and gives the road its ramp piece. $225 (three pieces).
  Where two highways cross, the same click in a corner builds a quarter of the interchange for $75.
- **Bridges.** A straight highway drawn across water becomes a bridge: both banks levelled two above the water, the
  decks at $1,000 a tile of length (both lanes together), the ground behind the banks shaped as the game does. The
  engineers ask first, as for a road bridge (`BRIDGE-QUESTION-NOTES.md`).
- **Tunnels.** A highway stopped on the foot of a steep hill gets the engineers' question, as a road does. "Build the
  tunnel" bores it for $1,000 a hidden tile in each lane.
- **Neighbours.** A highway that reaches the edge is offered a connection: one question and one price ($5,000) for
  its two lanes.
- **The bulldozer** takes an on-ramp, a bridge or a tunnel whole, and a tile of plain lane across the highway: both
  lanes at that place, as the game does (below, "The bulldozer on a lane"). At a crossing it takes what its stroke
  follows: the highway when it runs along the highway, what passes under when it runs along that, both when it
  covers both. An on-ramp that loses the lane beside it stays, as the game's does.
- **Trips and cars.** The pieces laid are the game's, so cars drive them and trips take them as in a saved city: on
  to the highway only by a ramp, one way in each lane. A trip passes through a highway tunnel too: its mouths count
  as highway.
- **The year.** The highway and its on-ramps wait for 1940 and the transportation adviser's draw
  (`INVENTION-NOTES.md`).

## In the picture

A highway's roadway is not on the ground. The lanes of every highway piece run 4 steps of land above its ground in
the game's traffic blocks (an on-ramp's three pieces climb 0 to 2, 2 to 4 and stay at 4; a bridge's deck is about 7
above the water), and the pictures are blocks with walls that high. At the game's proportions that is one tile's
diagonal up the screen, so the roadway of a tile is drawn where the ground of the tile behind it would be.

- **What a highway hides.** The lanes (plain, sloped, and over a road, a railway or a power line), the top piece of
  an on-ramp and the corners of an interchange stand up as buildings do: a car, a train or a person under the roadway
  or just behind the highway is out of sight, and comes out at the wall. Every other road, rail and highway piece is
  flat. What rides on a highway is hidden by no highway (`render/scene.js` `DECK_FAMILY`, `motion/paint.js`).
- **Pointing at a highway.** The ground under a roadway is the hidden tile behind, so the bulldozer, the Highway
  tool's line and the Query tool take the piece of highway whose picture is under the pointer (lanes, on-ramps,
  bridges, tunnel mouths), and mark the tile on its roadway (`ui/input.js` `toolTile`, `Scene.tileQuad` with `onDeck`
  in `render/scene-pick.js`). The On-ramp tool and the other tools point at the ground, since what they lay goes
  beside or under the highway.
- **The preview.** A highway piece is a block, so the end wall of a new stretch would show through the highway it
  joins. Every tool's preview is drawn in the scene's own order: whatever stands in front of a new piece (the highway
  it joins, a building, trees) is drawn again over it (`app/draw.js`).
- **A big building beside a highway.** Everything is drawn back to front by the diagonal row of its tile. A building
  of several tiles is drawn with the diagonal through its left and right corners; drawn with the row of its front
  corner, it would come after whatever stands in front of the far half of either front edge, and a 3 by 3 park behind
  a highway in Sacramento would hide two tiles of its roadway (trees and houses whose tops a neighbour's wall cuts
  off show it less plainly). For a square footprint, which every building in the 59 files has, the diagonal through
  the side corners is exact: whatever its picture can fall across is on an earlier diagonal if it stands behind and
  on a later one if in front. The ground under the front half of the building lies on later diagonals than that, so
  those tiles are drawn with the building and passed over in their own rows (`render/scene.js` `item` and `build`,
  `render/scene-draw.js`). Over the 59 files and four sides, 9,148,748 pairs of a big building and a thing in front
  of or behind it are all drawn in the right order (227,207 would not be by the front corner's row;
  `checks/checkall.mjs`).

## Checked

`node checks/checkhighways.mjs`:

- the saved cities' figures above;
- 249,900 lines drawn over the 59 city files, straight and diagonal: 121,565 can be laid (26,277 up a slope, 35,273
  diagonal, 1,502 over a road, a railway or a power line, 1,264 with a bridge). For each: every tile gets a highway
  piece, the price is the game's, and no ground moves under anything built. 914 are laid: the city pays, each piece
  stands on the ground it needs, the bulldozer clears the line and undo gives back the starting bytes;
- 3,368,880 short lines drawn up to tiles all over the maps: a tunnel offered for 11,875 and planned for 2,257 (the
  longest hides 28 tiles a lane). 77 are bored and looked at: the game's pieces two deep in both lanes on ground that
  rises by 4 a tile, nothing laid between, a trip can take each lane one way, the bulldozer takes all eight tiles;
- lines drawn in from the edges of every city with neighbours: one connection offered for the two lanes and made (430
  times);
- on a level stretch of Farmsville: the crossing pieces both ways round, all eight on-ramps, a trip by road, ramp,
  highway, ramp and road, the bulldozer's three cases, a tile of lane taken across both lanes, an on-ramp left
  standing when its lane goes, and the four corners of an interchange;
- the same crossing drawn from all four sides with a small square for a car: none of it shows under the roadway or a
  quarter of a tile behind the highway, all of it shows in front and on the roadway;
- a big park built on either side of a highway and drawn from all four sides: every tile of roadway beside the parks
  shows the highway, and no ground shows through a park.

`node tests/highway.mjs` does the same by hand in the page: the tooltip's price, the pieces previewed and laid, a
road under, an on-ramp, a corner of an interchange, the picture against a redraw in two rotations, the preview of
more highway behind the highway it joins, the bulldozer taking the piece whose roadway is under the pointer, undo,
and the engineers' question for a tunnel.

## Estimates and choices

- **Which tiles a drag covers** is the port's: the block of two by two under the pointer, and the angle at which a
  drag turns diagonal. The game's drag runs straight only (below); the port's diagonal drag goes beyond the game.
  Which corner of the block the pointer holds: the game puts the second lane on a side that turns with the view
  (0x10004b53), not matched to the port's pointer.
- **How far the rules are run again** round a change (six tiles, looking twelve further) is the port's. Drawing over
  a saved stretch of highway is free and usually changes nothing (283 of 329 tries); in the others it re-lays a few
  of the tiles the rules give differently from the save.
- **The price of an on-ramp** is taken as the price-list entry for each of its three pieces ($225), and of an
  interchange corner as one piece ($75).
- **The price of a connection** is charged once for the two lanes. The price list has one entry for it.
- **A bridge's banks**: two above the water, and four rows of corners behind them as the game's routine
  (`0x10002693`) shapes them, with the ground round them eased (`LINE-SHAPING-NOTES.md`, last section). The shortest
  bridge is two tiles of water.
- **What the bulldozer takes at a crossing.** The game's own choice is not known.
- **What shows under a highway.** A car counts as on the roadway from 2 steps up (half way), so on an on-ramp's first
  piece it can be hidden by the highway beside it and from the second piece on it cannot. Under the lane nearer the
  viewer a car is hidden whole, though the wall's picture has an opening there. How the game itself sorts cars and
  highways was not read.
- **A hill in front of a highway.** The pointer takes the highway's picture unless the ground under it is nearer the
  viewer than the piece. Buildings in front are told by their pictures.
- **The row a big building is drawn with** is worked out, not read from the game. It is exact while footprints are
  square and pictures stay over their own tiles. A footprint that is not square would go with the nearer of its two
  side corners (no file has one), and a picture that hangs over a neighbour's tile (a wide tree) can still be cut by
  it.
- **The highway tunnel** follows the code and could not be held against a saved one. The tile laid beyond the far
  mouth comes out as the rules' piece for a single row of highway (`0x3b2d`).

## The drag and the ramps

**The game draws no diagonal highway.** The Highway tool (`SIMNTWRK.DLL`, built for message 0x42b5de86 at 0x1001062e)
makes its selection (virtual table 0x1002c3e8) with the two-lane flag set (0x1000eb26 into 0x100106b8, which keeps it
at +0x38). The selection's drag (0x1000488d, slot 0xc) is the one roads and rail use, but with the flag it takes the
way of the longer side at the start (0x10004c35: along x when the drag goes further along x, otherwise along z) and
keeps it at every step (0x1000545b: the step across is never taken), laying the tile and the one beside it each time.
The road's rule that alternates the two ways on a 45 degree drag (0x1000549a) is skipped. So every highway the tool
lays is straight. The diagonal stretches, their curves and their outer pieces in the saved cities (in Berlin,
Frankfurt, Liverpool, London, Madison, Madrid, Moscow, Sacramento, Seoul and the scenarios and starter town built on
them) were laid by the cities' makers; the rules keep them and draw them, and the port does the same. So in the game
a diagonal highway never meets a bridge, a tunnel or an on-ramp. The port's diagonal drag goes beyond the game: it
takes no bridge, tunnel or on-ramp, since the game has no rule for one to follow.

**A road taken from under a highway leaves its on-ramps standing.** The ramp's pieces (15130 to 15141) are written by
the On-ramp tool alone (0x1000b5cd to 0x1000b6b0); no other code of the game names them. They are on
`HWAY_GRND_Protected.txt`, so the rules run after a change never take them away, and the four at the road (15138 to
15141) are on `ROAD_GRND_Protected.txt` too. The road's own pieces beside a ramp (15045 to 15047) are in no Collapse
group, so the bulldozer takes only that tile. The game leaves the ramp with nothing at its foot, and so does the
port.

**The bulldozer on a lane** (`SIMNTWRK.DLL` 0x1001da5f, read from the code). `Apps/Res/TilingRules/Collapse.txt` is
the count of the numbers that follow, then groups, each its size (itself counted) and its piece ids; there are 19.
The bulldozer looks for the first group that holds the piece on the tile it is given (pieces 0x2bd8 and 0x3b02 are
sent to group 18), then:
- group 3 (the highway bridge's pieces) has a walk of its own along the bridge;
- group 16 (the lanes along y, 73, their slope pieces and the lanes over a road, a railway or a power line) goes on
  from the tile along x, both ways, taking every tile that holds a piece of the group until one does not; group 17
  (the lanes along x, 15051, and theirs) does the same along y. So a tile of lane takes the highway across, both
  lanes, and nothing along it;
- every other group does both walks and then takes every tile of the group joined side by side to the tile within a
  window of 16 by 16 tiles round it (a flood, kept as one bit a tile; the window's first and last rows are not
  reached).

So an on-ramp (group 8) never goes with its lane: its pieces are in a group of their own and on the highway's
Protected list, so neither the bulldozer on the lane nor the rules run after it touch them. The port does the same
for the plain lanes and their slopes (`edit/highways.js` `wholeHighways`) and leaves an on-ramp whose lane went.

## Not built

- **The bulldozer on a crossing.** A lane over a road, a railway or a power line is in group 16 or 17 too, so the
  game's bulldozer takes it across; what its removal leaves of the line under it was not followed. The port takes
  what the stroke follows there (above).
- **The 331 tiles** the rules give differently from the saves were not gone into one by one. An on-ramp close to a
  highway's end also takes the end pieces' place, as the rules have it.

A highway's upkeep is counted with the roads' (`sim/transport/road-wear.js`, `ROAD-WEAR-NOTES.md`).
