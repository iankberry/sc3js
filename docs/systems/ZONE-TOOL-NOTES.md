# The zone tool: which tiles a drag takes, and refusals for money

Which tiles a zone drag takes and what it costs, as the game's zone tool decides it, and how the zone is laid:
levelling, and no zone on a slope. A drag is refused whole, and in practice only for money: the game has no rule
about water for the seaport or about anything else for one zone over another.

## The game's rule (SIMRCI.DLL)

The zone tool (one class for all 13 zones, Apply `0x1000b7d0`, cost `0x1000b931` / `0x1000b973`) asks the zone
layer's `CanZone` (`0x1003559f`, `thiscall(zoneType, rect, &cost)`), puts the cost in the pointer's label, and on
release either calls `PlaceZone` (`0x1003591f`) or plays sound 30 (refused) or 32 (no money). Read from the
disassembly; it agrees with sc3kre's `ZONEDEMO.md` section 1.

`CanZone`, per tile of the rectangle:

- a tile already of this zone is skipped (not counted, not charged);
- an occupant refuses the tile, except trees (flag 0x400, free) and a power line (flags 0x400000 and 0x800), which
  is counted and adds the demolition price (`GetCost(7)`, `Demolish` = 5);
- water refuses the tile (`IsWater`, `SIMDIRT.DLL` 0x100065f0: the water at or above the land at **any** of the
  four corners, so a shore tile with one corner down at the water's level counts as water);
- a rectangle of **one** tile must also be flat (its four corner heights equal); a larger one is not tested for
  slope here (PlaceZone deals with it, below).

Then `cost = zone price x counted tiles + demolitions`. It returns false when no tile counts, or when the cost is
more than the funds: **the whole drag is refused, never a part of it.** There is no rule about water for the
seaport or about anything else for one zone over another: the 13 zone bytes take the same path (sc3kre
`LAUNCH_CONTROL.md` 31.9.5 and 31.9.6). `PlaceZone` removes the power lines it was charged for; for the de-zone tool
it removes nothing.

## What the port does

- `edit/land.js`: `canZone(x, y, code)` lets a zone (not the de-zone tool) go over a plain power line (`zoneLine`:
  a piece that is only power and not a pylon of a water crossing); `zoneTiles` is the game's count, with the flat
  test for a single tile; `zone` takes the lines away (`planNet` / `applyNet`, as the bulldozer does) before writing
  the zone. `edit/editor.js` `zoneCost` adds §5 a power-line tile.
- `app/tool-preview.js`: the zone preview uses `zoneTiles`; a single sloped tile says so.
- `game/frame/tools.js`: the price stays beside the pointer when the city cannot pay, for every tool, as the game's
  label does, and the "no money" sound plays on release.
- Checks: `checkedit` zones over a power line (6 tiles, 2 lines taken, §130), is refused over a rail line crossed by
  power, and refuses a click on one sloped tile that a two-tile drag takes; `tests/game-frame` drags a road the
  city cannot pay for and expects its price beside the pointer and nothing laid.

## Estimates and leads

- Which of the port's pieces the game flags 0x400000 + 0x800: taken to be every plain power-line piece (wire, pole, slope
  pylon), not road or rail crossings, not the pylons of a water crossing. Not tested in the game.
- Whether the label is drawn differently (in red, say) when the funds are short: not read; the port's is the usual box.

## Laying the zone: levelling, and no zone on a slope

Read from the disassembly:

- **PlaceZone** (`SIMRCI.DLL` 0x1003591f), for any zone but the de-zone tool: a first pass over the rectangle asks
  whether every tile holds nothing but trees or a plain power line on the ground, and nothing under it (the two
  underground occupant managers: pipes and subway). Then it calls the DirtBag's **SetupZone** once over the whole
  rectangle (0x10035b6b, with that answer as its last argument), then per tile: the four corner heights are read and
  **a tile whose corners differ is not zoned** (0x10035bab-0x10035c22); then the tile already of this zone, IsWater
  and the occupant tests as in CanZone. The price is the zone's for each tile **zoned** (0x10035f1a counts them) plus
  the demolitions; CanZone's figure (which counts sloped tiles too) is only the pointer's label and the funds test.
- **SetupZone** (`SIMDIRT.DLL` 0x1000d4f0), bounds in tiles:
  - At least 2 tiles each way: every corner inside the rectangle (not on its edge) that is above the water and has
    none of its four neighbours along the grid at its height is brought down to an even number of steps above the
    lowest inside corner (`lowest + ((h - lowest) & 0xfe)`).
  - At least 4 tiles each way, and only if the first pass found the rectangle open: each tile inside the outer ring
    of tiles, in turn (x, then y), that is **rough** (neither flat nor an even slope) is made flat at a height taken
    from its corners (a, b, c, d = (x,y), (x,y+1), (x+1,y), (x+1,y+1)): a if a equals c, b or d; else c if c equals b
    or d; else b if b equals d; else the mean rounded down. Only if that height is within 4 of each of the eight
    corners round the tile and at least one above the water at each of its own corners; otherwise the tile is left.
    Even slopes and the outer ring are never touched.
  - It prices the earth moved (price list entries 10 and 9, over 4) but PlaceZone passes 1 for "don't charge".
- **The saved cities:** of 237,098 zoned tiles in the bundled cities none is sloped and 90 touch the water.

So in the game a sloped tile never carries a zone: a shore slope at the edge of a zone stays bare.

**Here:** `edit/land.js` `zonePlan` (levelling, then the tiles that take the zone), `zoneGround` (SetupZone), `zone`
(charges only the tiles zoned and the lines taken); `canZone` asks `touchesWater` (the game's IsWater) where it asked
`wet`; the zone preview shows the tiles that will take the zone after levelling, and a drag where none would says
the slope is too steep to level. `checkedit` checks a drag over a sloped and a flat tile (only the flat one zoned and
paid for) and a 6 × 6 drag over open rough ground (levelled, every zoned tile flat and dry, price).

A city whose file has zones on sloped tiles keeps them; nothing takes them away. A tile that touches the water
cannot be de-zoned, as in the game.
