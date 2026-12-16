# Ground, water and zone colours

How the city view colours the land, the water, the zones and the underground view. The tables are the game's own
([`../formats/PALETTES-NOTES.md`](../formats/PALETTES-NOTES.md)); which row and column a point takes is partly read
off the game's code and partly measured on recordings of the game, mostly part 5 of the first longplay
(`docs/video/longplay-01/part-05.md`) and the beginner's guide (`docs/video/VIDEO-NOTES.md`). The constants are in
`src/render/look.js`; the drawing is in `render/scene.js`, `render/scene-draw.js` and `render/surface.js`.

## The land

- **The row** is `255 - (height above the water)` as a fraction, and the colour is mixed from the two rows either
  side of it. Level ground at a whole height takes one row exactly; on a slope the colour passes evenly from one row
  to the next, which gives the soft edge between low and high ground.
- **The row counts from each corner's own water level**, not from the sea. The game's corner colour routine
  (`SIMDIRT.DLL` 0x1001309e) takes the row from the water layer less the altitude layer at that corner (DirtBag
  `+0x38` and `+0x30`, handed to the draw singleton at 0x100167cb; the column is the shade layer `+0x34` / 2). Dry
  corners carry the sea's level in the water map, so the two agree away from water; a river or lake above the sea
  (Sacramento's river one above it, Craterville's crater lake) gets its beach.
- **The column** is the light on each corner from the slope round it, lit from the left of the screen, with level
  ground at `FLAT_LIGHT` = 14, 11, 8, 4.5 and 3.5 for zooms 1/5 to 5/5 (the middle three measured, the ends continuing
  the trend). A little noise (about a third of a column) breaks up the bands.
- **The beach.** A dry triangle with corners at the water's level runs from the sand of row 255 to the olive of row
  254. The sand at the water's edge is brighter than the grass: it measures (131 to 139, 137 to 147, 122 to 134) on four
  shores facing different ways, at 4/5 and 3/5 alike. That is row 255 at about column 12 at both zooms, where level
  grass uses column 4.5 at 4/5 and 8 at 3/5. So `SAND_LIGHT = 12`: land at the water's level is drawn that many
  columns up from the zoom's level-ground column, and the extra falls away to nothing one unit higher.
- **Measured** (4/5): level ground one step above the sea (90, 113, 73), row 254 and nothing else; ground a few steps
  up (56, 92, 40); every shore has a pale fringe, (136, 146, 133) at the water and olive half a tile in; at 3/5 the
  olive is (97, 116, 81) (12:26). Madison's low ground is drawn (86, 105, 74).
- The pale patches in open country on the longplay are low ground, one step above the sea.

## The water

- **Where.** A triangle is water when one of its corners is under the water's level or all three are level with it
  (a corner within 0.02 of the water's level counts as level: the coast is a hard line, as in the game). That agrees
  with the build rule: a tile with one or two corners at the water's edge is dry
  (`../formats/SAVED-CITY-NOTES.md`). Where a wet triangle has a corner above the water, the surface is drawn up to
  the land's height at that corner, so it meets the dry triangle beside it along their shared edge.
- **The colour** is the row of `PALWATER.BMP` for the depth in height units (the water's level less the bed's,
  carried across the triangle), broken by short dashes, about half the base colour and a quarter each a little
  darker (-9, -11, -7) and lighter (+7, +9, +10); the dashes are 2, 4 or 8 pixels long by zoom. The water is lighter
  at 1/5 and 2/5 (`WATER_FAR`).
- **Measured**: open water (39, 62, 113) and the shallows by the shore (43, 68, 125); the wide view at 12:26 shows
  three bands of blue stepping down from the shore along tile edges. Depth 24 gives the open-water blue exactly,
  which is what suggests one row to one unit of depth.

## Grid, edges and backdrop

- **The grid**: each tile draws its two far edges, over land, zones and water, darkened to 212/256 (83%) at zooms
  3/5 to 5/5 and 238/256 (93%) at 2/5; none at 1/5, where tiles are 8 pixels. The Grid box or `G` turns it off.
- **The map's cut edges** use `PALEDGEL` and `PALEDGED`, go down to height 0 with the measured band spacing
  (`EDGE_ROWS`), lighter at the further zooms (`EDGE_LIFT`) and duller below `BEDROCK`; `docs/video/VIDEO-NOTES.md`,
  "Done in the viewer", has the measurements.
- **The backdrop** beyond the map's edge is the game's slate (82, 89, 107).

## The zones

Zones are solid colours (`ZONE_RGB`, at zoom 3/5, shifted by zoom with `ZONE_SHIFT`, everything on the ground a
little lighter at each step out and darker at each step in, clamped to 0..255):

| Zone | Drawn (3/5) | Where it comes from |
|---|---|---|
| Light residential, commercial, industrial; landfill | (82, 132, 73), (100, 104, 148), (164, 146, 74), (117, 91, 68) | measured (the beginner's guide and a screenshot agree to a unit) |
| Medium residential | (76, 120, 49) | measured, longplay part 5 at 1:47 and 2:55 ("$20" under the pointer) |
| Dense industrial | (220, 133, 8) | measured, part 5 at 3:51 and 11:45 ("$50") |
| Seaport | (90, 172, 136) | measured, part 5 at 11:13 |
| Dense residential; medium industrial; medium and dense commercial; airport | (43, 102, 15); (181, 143, 36); (79, 87, 153), (62, 64, 163); (104, 176, 186) | `PALBASIC.BMP`'s colours at 92%: never caught on a recording |

The zoning tool's price under the pointer names the density ($10, $20, $50 a tile), so each measured shade's
density is certain. A denser zone is not a darker one: it is a stronger colour, with the blue gone out of the greens
and yellows (dense industry is orange). The measured shades are 92% of `PALBASIC.BMP`'s, to 7 units in 255. The
port's clean industry and farm zones, which the game does not have, have colours of the port's own (`CLEAN_RGB`,
`FARM_RGB`).

## The underground view

The soil is `PALUNDER.BMP`, by height and light as the land is, under a wash that says what each tile is: **42% of
the table's colour and 58% of one of six washes** (`UNDER_WASH` = 148 of 256, `UNDER_RGB`):

| Wash | Colour | On |
|---|---|---|
| bare | (88, 56, 29) | bare ground no pipe's water reaches |
| grey | (87, 85, 83) | bare ground with water, and roads and rail, with or without water |
| zoned, dry | (129, 85, 51) | empty zoned land without water (pale orange) |
| built, dry | (157, 74, 18) | built land without water (darker orange) |
| zoned, wet | (41, 83, 118) | empty zoned land with water (teal), also a single empty tile inside a built block |
| built, wet | (15, 48, 161) | built land with water (blue): homes, a ballpark |

Measured at zoom 4/5 on the longplay, part 5 at 3:02 beside the same ground above it at 3:03, and at 6:28 and
13:42:

| What | Measured | Drawn |
|---|---|---|
| Bare ground, no water | (82, 58, 40); (107, 81, 58) on low ground | (86, 62, 42) |
| Bare ground with water, and roads | (82, 77, 73) | (86, 79, 73) |
| Zoned, empty, no water | (131, 97, 72), on low ground | (110, 79, 54) on higher ground |
| Built, no water | (122, 70, 32) | (125, 72, 35) |
| Zoned, empty, with water | (55, 75, 90) | (59, 78, 93) |
| Built, with water | (40, 55, 115); (64, 71, 129) on low ground | (44, 58, 118) |

Under natural water the soil's rows are those under the water's level, the bluish lower half of the table (rows 256
to 511, from (64, 64, 85) down to (18, 21, 39) in its darkest column), so the ground there is the manual's "bluish
brown" (p. 41) under the same washes. The blue is paler on low ground because the soil under it is. The underground view uses the same light as the
surface view. Pipes, pumps, towers, treatment and desalination plants and the subway are drawn in it, with the pipes
curling into the water buildings (6:28, 11:00); what the water does is in [`WATER-NOTES.md`](WATER-NOTES.md).

## Estimates

- That the game mixes two rows of the land table smoothly, where it might dither between them: the video is
  compressed and shows only that the change is gradual. The way the sand's extra brightness falls off with height is
  the simplest thing that fits the four shores.
- That one row of `PALWATER` is one unit of depth: nothing in the video gives a depth.
- The zone shades taken from `PALBASIC.BMP` (above).
- Underground: that every building counts as built, that rail is grey like a road and power lines are not. The six
  washes are measured at zoom 4/5 only; the other zooms use the same. Whether a dry building that is not a home, shop
  or factory is orange.
- Ground and water at 1/5 and 2/5 were not measured again after the land and water rules above.

## Not built

- **Steep shores.** Where the land drops several units into the water inside one tile the game still shows its
  beach; the port draws the whole of that triangle as water, so it shows none (Farmsville's lake). The longplay's
  city has gentle shores everywhere.
- Water waves, shore foam and the ground's textured detail.

## Checked

- `checks/checkshore.mjs`: open water in every city and terrain, in all four rotations at the two closest zooms,
  is nothing but water (337 windows); level ground one above the sea is drawn from row 254 of the land table only
  (66 tiles), and level water from the three shades of its own depth, deeper water darker (54 tiles at sixteen depths
  from 2 to 98).
- Held side by side with the video at zoom 4/5: Madison's shore and low ground, a block of each zone on the Bonn
  terrain, and the underground view of a test town against the six measured colours (`checks/checkwater.mjs`).
