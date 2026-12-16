# The terrain tools: Raise, Lower and Level Terrain and Place Water

The Landscape menu's terrain tools on the game page. Everything below was read from the game's code (SIMDIRT.DLL
unless named) and data; what is not is marked **an estimate**. The code is
`src/edit/terrain.js` (the rules), `src/app/tool-preview.js` (`terrainPreview`) and
`src/game/frame/tools.js` (the toolbar and the mouse). Checked by `checks/checkterrain.mjs` and
`tests/game-terrain.mjs`.

## The tools and what they send

The tool factory (`0x10017245`) makes one class for each command the menu sends:

| Tool | Command sent | Constructor | Vtable | Pointer (Apps/Res/UI/Shared/Cursors) |
| --- | --- | --- | --- | --- |
| Raise Terrain | `0x825ad7f6` | `0x10002024` | `0x100200e4` | `raise terrain cursor` |
| Lower Terrain | `0xc25ad94f` | `0x1000283b` | `0x1002018c` | `lower terrain cursor` |
| Level Terrain | `0x825ad954` | `0x10002fa9` | `0x10020234` (a rectangle-drag base, `0x1001ca96`) | `level terrain cursor` |
| Place Water | `0x02e763c1` | `0x10003771` | `0x100202dc` | `paint water cursor` |

The pointer's files are named for each tool; the game picks its pointer by an id inside SIMSPR.DLL (`0x62e434e9`,
`0xc2e434c9`, `0x82e434c0`, `0xc2e434d0`), so which file goes with which id is **an estimate** by the names. The
ids `0x02e76439`, `0x22e7644e` and `0x42e76444` are the terrain editor's variants and are not on the game's menu.

The keyboard: the city view's key routine (SIMSPR.DLL `0x10049a80`) sends Place Water for command 71, which the
English hotkey list gives to Shift+U. No key sends the other three.

## The mouse

All four sit on one input base (`0x1001c66b`). The button going down does nothing for them (`0x44`). Each move of
the mouse with the button held works at the point under the pointer (`0x1001c514` calls `0x4c`; there is no test
that the tile changed), and the button coming up works once more (`0x48`). So a click raises a tile one step, and
a drag raises every tile it passes, more the longer the pointer moves over one. With no button held a move asks
the tool's price for the hover (`0x50`), which goes in the pointer's label.

Plant Trees (SIMGEOM.DLL) stands on SIMGEOM's copy of the same base and works the same way, a tile at each step
(`TREES-NOTES.md`, "The Plant Trees tool is a brush").

Level Terrain's base keeps the tile where the button went down (`+0x40`) and the tile under the pointer (`+0x4c`)
and levels the rectangle between them when the button comes up.

## The prices

`SC3BudgetLayer.ini` `[SpecialCosts]`: `LevelTerrain` 25, `RaiseTerrain` 25, `LowerTerrain` 25, `DecorativeWater`
150 and `Demolish` 5. SIMMISC.DLL reads the list in a fixed order (`0x10005a6c`, `0x10005b12`): 7 Demolish, 8
LevelTerrain, 9 RaiseTerrain, 10 LowerTerrain, 11 DecorativeWater, 12 DemolishRubbleTile.

## Raise and Lower Terrain

Apply (`0x10001a5d` raise, `0x10002200` lower), on the one tile under the pointer:

1. The DirtBag's `CanRaiseTerrain` / `CanLowerTerrain` (slots 61 and 62; `0x10009cd0` and `0x1000a210`) plans the
   change and its price: each of the tile's four corners one step up (as far as 255) or down (as far as 0); then
   the ground round is eased ring by ring outward to within 4 of what moved (`0x100076e0` with `0x10009920`, the
   same easing the road and highway planners use, `LINE-SHAPING-NOTES.md`). Each ring costs
   `floor((25 x units raised + 25 x units lowered) / 4)`, and the tile's own corners that moved cost
   `floor(25 x corners / 4)`. A click on a tile with nothing to ease is $25, as the longplay's "$25 a click" shows.
   Lower is the same with the roles of the counters swapped.
2. The rectangle the plan returns is the box round its last ring (`0x10007c90`), one tile wider on the low side:
   every tile that touches a corner that changed.
3. The demolition layer (the city's `+0x194`) is asked `CanDemolish` (`+0x4c`, SIMGEOM.DLL `0x100131d7`) over that
   rectangle in its surface mode (the tool's `+0x124` = 1): anything on a tile but removable trees refuses the
   whole stroke; a tile of trees costs Demolish ($5); zones are not occupants; pipes and the subway under the
   ground are not looked at.
4. The stroke costs the ground plus the trees; more than the funds is no money (`0x1001c1f6`).
5. Then the trees are cleared (`+0x5c`), the ground set (`RaiseTerrain` / `LowerTerrain`, slots 70 and 71), and
   the water of every corner in the box set to the sea's level (`SetVertexWaterRect`, slot 34, `0x100060d0`, with
   `GetGlobalSeaLevel`): ground lowered under the sea fills with it, and a pool above the sea in the box drains.

Sounds: a refusal 30, no money 32, raise 18 `UiTerrainRaise`, lower 19 `UiTerrainLower`. Both are lines of
AUDIO.INI's `[Fading]` section, an opening (`raizter.xa`, `lwrter.xa`) then a loop (`terloop.xa`), held at full while
the drag works and let die away after (events 1, 5 and 6; `docs/sound/SOUND-NOTES.md`, "The held tool sounds";
`sound/tool-sounds.js`). The refusal sounds come only where the button comes up, never during the drag.

### The whirlpool

While a whirlpool is out, SIMDSTR.DLL installs a DirtBag filter (`0x1001cec9`, called through slot 92,
`0x10009c40`) that refuses the change flags 1, 2, 4, 8 and 0x10 when the rectangle is within 5 tiles of the
whirlpool. Place Water asks with flag 0x20, so it is not refused.

The whirlpool's is the only such filter: `SIMDSTR.DLL` installs one (slot +0xf0 of the DirtBag)
in one place only, the whirlpool's start (0x1001cb20), and takes it off at its end (0x1001ce14). No other disaster
touches the DirtBag while it is out, the tornado (0x10012c47 to 0x100141b7) included, so the terrain tools are not
refused near a tornado.

## Level Terrain

Apply `0x10002a17`. The rectangle is the tiles from where the button went down to where it came up, sorted; its
corners run from the low corner to the high one plus one. The height is the altitude of the first tile's low
corner (`GetVertexAltitude(tx, tz)`), which on this page is corner `(x + 1, y)` of tile `(x, y)` (the game's tile
`(tx, tz)` is this page's `(N - 1 - x, y)`).

`CanLevelTerrain` (`0x1000a750`) walks the rectangle's edge setting each corner to the height (`0x100097a0`, which
keeps at most `0x400` corners: a longer edge refuses), eases outward as above, and charges
`floor(25 x the sum of how far each corner moved / 4)` at price 8 with the rings at 9 and 10. Filter flag 4. The
demolition check, the funds test and the water put back to the sea are Raise's. Sound 15 `UiLevelTerrain`.

## Place Water

Apply `0x10003220`, on the tile under the pointer, with the nine tiles round it:

- refused if all four corners of the tile are wet already (`CellWaterVertCount` is 4: water at or above the land);
- refused if any of the nine tiles holds anything but removable trees;
- `CanPlaceWater` (slot 68, `0x1000b0b0`) costs `floor(150 x dry corners / 4)` (filter flag 0x20); trees on the nine
  tiles add $5 a tile;
- then the trees on the nine tiles are cleared, every one of them is de-zoned (the zone layer's `+0x3c(x, z, 0)`),
  and `PlaceWater` (slot 76, `0x1000d040`) sets the water at each dry corner (land above water) to the land's
  height. The land does not move, so the pool lies on the tile whatever its slope.
- Whether the water is salt: `PlaceWater` (0x1000d040) sets the water heights, works out the
  light on the ground and asks for a redraw, and nothing else. Salt is bit 30 of the pollution layer's figure for
  each square of 2 x 2 tiles, which only the new map's generator sets (`docs/ui/NEW-CITY-NOTES.md`). So placed
  water is whatever its square already was: fresh on land, salt where the square holds some of the sea. The page's
  tool leaves the bit alone in the same way.

Sound 20 `UiLayWater` (also `[Fading]`: `laywter1.xa`, then `laywter2.xa`), at every step that works; its loop dies
away by itself between steps. A refusal makes no sound (`docs/sound/SOUND-NOTES.md`).

## Pipes and the subway under a stroke

A stroke can move the ground under pipes and the subway that were laid on it, for example a pipe laid down into a
dip by the shore and then the stretch levelled higher with Level Terrain.

- **What the game does.** Step 3 above asks the demolition layer about the surface only, so a stroke goes ahead over
  pipes and subway. Level's apply (`0x10002a17`) and the DirtBag's `LevelTerrain` (slot 72, `0x1000c5d0`) were read
  to the end: after the ground and the water are set they work out the light on the ground (`0x10007010`) and post
  a redraw for each tile (`0x10006370`, message `0xe2e6c48e`, handled in SIMSPR and SIMUI). Neither asks the
  networks to tile again (`0x637c0dab`, `TILER_SIM.md`). How the game then draws a pipe whose ground moved was not
  followed.
- **What the saved cities show.** Every pipe and piece of subway in the 14 cities read (69,121 and 17,536) is
  at the height of its tile's first corner, and a slope piece lies only on a slope. Two pipes in Madrid sit on
  ground that moved after them (one corner each), still at their first corner's height.
- **What the page does.** After a stroke the pipes and subway on every tile touching a corner that moved are fitted
  to the ground again (`settleUnder` in `edit/underground.js`): on level ground the piece the tables give, on an
  even slope of 1 or 2 the slope piece, at the first corner's height. The same is done when a road, rail, power line
  or a line under the ground reshapes ground under them. Where no piece fits (rough ground) the piece is kept at the
  height where it meets a piece beside it that has just been fitted, else where it was. A city opened with pieces
  left off their ground (not at their first corner, or a slope piece on level ground) has them fitted the same way;
  none of the game's own cities has any. **An estimate**: the game may leave the pipes as they were, or drop the ones
  on rough ground as its tiler does; nobody has tried it in the game.
- Checked by section 8 of `checks/checkterrain.mjs`.

## What is an estimate here

- **The easing** is `easeCorners` (`edit/grading.js`): each corner of the next ring held within 4 of its eight
  neighbours in the rings inside it. The game traces contours (`LINE-SHAPING-NOTES.md`); on a single tile the two
  agree, on long edges they can differ by a corner. The price follows the rings as `easeCorners` makes them, so it
  can differ from the game's by a ring's rounding.
- **The level edge's limit** is counted as `2 x (width + depth)` corners; how the game counts the four corners of
  the rectangle in its list was not followed. It only matters for a stretch about 256 tiles round.
- **The interior price of Level Terrain** counts every corner of the rectangle, the edge with the inside.
- **No marks on the ground** for Raise, Lower and Place Water: the game changes only the pointer. Level Terrain's
  stretch is tinted as the other tools' drags are (**an estimate** of how the game shows it).
- **The sea's level** is the height most corners of the map hold their water at (`City.seaLevel`), counted once
  before any tool moves water; the game keeps its own figure.
- The pointer's files, above.
