# Palettes and colour tables

The ground, the water, the map's cut edges, the underground view and the zones take their colours from tables in
`Apps/Res/Dirt/PALETTE`. They are uncompressed 24-bit BMPs (`parseBMP` in `src/formats/sprite.js`), and one IXF
of BMPs. `src/assets/assets.js` loads them into `assets.palettes` (by file name) and `assets.landPalettes` (by
group). How the city view uses them is in [`../systems/GROUND-NOTES.md`](../systems/GROUND-NOTES.md).

| File | Shape | What |
|---|---|---|
| `PALLAND.BMP` | 32 columns x 512 rows | the land. A row for each unit of height: row 255 at the level of the sea, 254 one unit above it, and so on up; rows 256 and on below the sea. A column for each step of light |
| `455A72B1_LandPalettes.IXF` | five tables like `PALLAND` | the land colours of the five landscapes; a city picks one by its add-on sets ([`SAVED-CITY-NOTES.md`](SAVED-CITY-NOTES.md)) |
| `PALWATER.BMP` | 1 column x 256 rows | the water, one colour a unit of depth: (45, 69, 122) at the top, (39, 62, 113) at row 24, (33, 54, 101) at row 64, down to near black |
| `PALEDGEL.BMP`, `PALEDGED.BMP` | like `PALLAND` | the cut faces at the map's edge, lit and shaded: water rows 0 to 255, earth rows 256 to 511 |
| `PALUNDER.BMP` | 32 x 512 | the soil of the underground view, by height and light as the land is, row 255 at the sea's level |
| `PALBASIC.BMP` | 1 column x 53 rows | assorted colours; rows 21 to 32 are the zones (below) |
| `DATA1PAL.BMP` to `DATA3PAL.BMP` | | the data maps' scales (`docs/ui/DATA-MAPS-NOTES.md`) |
| `ArcticLand.bmp`, `CaribbeanLand.bmp`, `DesertLand.bmp` | | land tables named for landscapes, as plain BMPs; not read by the port, which takes the landscapes from the IXF |

## Which land table a city uses

`SC3CityScheme.ini [LandScapes]` maps the landscape slot of a city's add-on sets to a table of
`455A72B1_LandPalettes.IXF`: none to 1 (`PALLAND`'s own colours), `C55A6D84` to 2, `C55A6D62` to 3 (snow),
`E55B8055` to 4, `655B8076` to 5 (`LANDSCAPE` in `src/render/look.js`).

## The land table near the sea

At the column level ground uses at zoom 4/5, the rows next to the sea are very different colours: row 255 is sand,
(121, 123, 111); row 254 olive, (88, 108, 75); row 253 (63, 95, 45); row 252 and above the dark green, (51, 88, 39).
That is where the city view's beach comes from.

## The zone colours (`PALBASIC.BMP` rows 21 to 32)

| Rows | Zone | Colours (dense, medium, light) |
|---|---|---|
| 21 to 23 | industrial | (216, 147, 0), (197, 156, 39), (187, 164, 74) |
| 24 to 26 | residential | (47, 111, 16), (76, 130, 54), (91, 150, 72) |
| 27 to 29 | commercial | (67, 70, 177), (86, 95, 166), (106, 114, 171) |
| 30, 31, 32 | airport, seaport, landfill | (113, 191, 202), (103, 184, 141), ... |

The zone colours measured on recordings of the game are 92% of these at zoom 3/5, to 7 units in 255
([`../systems/GROUND-NOTES.md`](../systems/GROUND-NOTES.md)).
