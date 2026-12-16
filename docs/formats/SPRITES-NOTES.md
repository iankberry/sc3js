# Sprites and the tables that pick them

How a piece on the map becomes a picture: the building table (`TKB1` records), the picture tables (`BIN` records)
and the sprites themselves. The readers are `src/formats/sprite.js` (sprites, BMP palettes) and
`src/formats/tables.js` (`parseTKB`, `parseBIN`); `src/assets/assets.js` loads and looks them up. The
Python readers in `tools/` (`sprite.py`, `tkb.py`, `sheet.py`) do the same outside the page.

## The sprite files

`Apps/Res/Sprites/*.DAT` (and the add-on sets under `BuildingSets/` and `FloraSets/`) are IXF files. Two entries
make one sprite and share a group id: the object id in the high 16 bits, the zoom and rotation variant in the low
16 bits. There are five zooms; a tile is 8 pixels wide at the smallest (1/5) and 128 at the largest (5/5). `.SII`
files beside some DATs are plain-text indexes of their sprites ("Blackout graphics" and the like).

- **Instance 0, the picture**: `u16 format, u16 0, u16 0, u16 bits, u32 width, u32 height, u32 packed size`, then
  RefPack data.
  - Format `0x107` or `0x105`: unpacks to `u32 size, u16 w, u16 h, u16 4, u16 7, u16 colour key (F81F), u16 0`,
    an 8-byte record per line (`u32 first pixel index, u16 left skip, u16 count | 0x8000`), then RGB565 pixels.
  - Format `0x003`: a plain width x height 8-bit mask (smoke, clouds, glows). **Its values run 0 to 31, not 0 to
    255.** `decodeSprite` returns them as they are; whatever draws from a mask scales it (`motion/pictures.js` for
    smoke, the UFO's beam and the like). Read as 0 to 255, smoke is all but invisible.
- **Instance 1, the anchor**: `u16 x origin, u16 y origin, u16 width, u16 base height`, read as signed. The x origin
  is where the footprint's left corner falls, counted from the sprite's left edge, so the sprite is drawn at
  `left corner - x origin`. It is zero for most buildings and negative for anything narrower than its footprint
  (single trees, the half-tile pieces of a diagonal road). The y origin row sits on the footprint's centre.

**Interface pictures** (`Apps/Res/UI/Shared/*.IXF`, entry type `82B9B75C` in the full-screen files): `u32 2,
u32 size, u32 width, u32 height, u32 7, u32 size`, then RefPack'd raw RGB565. `formats/ui-picture.js` reads them,
with pure magenta for see-through; `docs/ui/INTERFACE-NOTES.md` lists the files.

## From a placed piece to a picture

1. **The building table** (`Apps/Res/Occupant`, `TKB1` records keyed by type and id): a list of properties.
   Those the port reads most:

   | Property | What |
   |---|---|
   | `0x64` | name |
   | `0x65` | kind ("family") number: 16000 road, 17300 pipe, 3100 light home ...; below 1,000 a car, train, ship or person, which share the table (the building list leaves them out) |
   | `0x66` | size, `[tiles wide, storeys, tiles deep]`; all 284,319 saved buildings match it, and every one is square |
   | `0x67` | the key of its picture table |
   | `0x6b`, `0x6c` | the people and vehicle producers it sends out ([`../systems/MOVEMENT-NOTES.md`](../systems/MOVEMENT-NOTES.md)) |
   | `0x75` | its picture under the ground (only the two subway stations have one) |
   | `0xc9` | the power it uses: 1 for a small house, 16 for a 2 x 2 brownstone, 100 for a police station, 0 for plants and parks (`docs/systems/POWER-GRID-NOTES.md`) |
   | `0xca` | layout flags; bit 8 marks a filler ([`../systems/GROWTH-NOTES.md`](../systems/GROWTH-NOTES.md)) |

2. **The picture table** (`Sprites/CSATTRIB*.IXF`, a `BIN` record): a 24-byte header (byte 12 the number of zooms,
   13 the rotations, 15 the entries per state, 16 the states, u16 at 22 the total entries), then 15-byte entries
   `u16 n, u32 file type, u32 sprite number, u8 flag, u32 0`. The entry for a view is `zoom * 4 + rotation`; flag 2
   draws the sprite at double size. Roads, highways and bridges with two states use the first.
3. **The sprite** (instance 0) and its anchor (instance 1), as above.

The rotation used is the piece's rotation less the view's; screen x runs along `(y - x)`. 824,825 pieces are placed
across the 59 bundled files: 2 have no building record and none lacks a sprite (`checks/checkall.mjs`).

### What follows a picture table's entries

`BIN\r`, a count of script lists, each a name, a count and that many texts, then a count and that many `Sprite[...]`
texts; every text is a length and its bytes.

- `Sprite[zoom,turn,id,x,y,z]` puts effect `id` (smoke, steam) on the building for one zoom (0 to 4) and one of its
  four drawings; `x`, `y` in 1/256 of a tile, `z` in 1/256 of a height step. Twelve buildings carry them: the
  smoking stacks of [`../systems/MOVEMENT-NOTES.md`](../systems/MOVEMENT-NOTES.md). Armpit Central lists four stacks
  in three of its drawings and two in the fourth.
- `Script[zoom,turn,x,y]:...` runs a moving part of a building (sails, fountains, neon signs):
  `docs/systems/MOVING-PARTS-NOTES.md`.

## Stand-ins by state

A building record keeps its final building's id while it is being built or after it is abandoned; the game draws a
stand-in. `SC3BuildingLayer.ini [DefaultBuildingData]` lists them by state (the same numbers as the save's state
byte: 4 under construction, 2 abandoned; [`SAVED-CITY-NOTES.md`](SAVED-CITY-NOTES.md)), lot size and kind of zone.
Lines ending `:F` are the stand-ins for a filler, and lines ending `:G` for a filler with garbage lying on it
(`SIMGEOM.DLL` 0x1000463b reads the letter; `formats/settings.js`, `parseStates`). A home under construction is
occupant 136, the timber frame; a 1 x 1 filler under construction is 9026, bare earth, for all three kinds of zone;
bigger sites are 167 or 169 for 2 x 2 residential, 194 for 3 x 3, 9000 for 4 x 4, and their commercial and
industrial kin. Abandoned fillers have 9046, 9047 and 9048. `Assets.shownAs(building)` picks one: by state, lot side
and kind (a filler's own first), then one of the listed occupants by position. The bundled cities hold 12,527
construction lots, 8,022 of them fillers, and 10,788 abandoned buildings drawn this way.

## Effect, vehicle and people sprites

- `Sprites/EffectSprites.dat`: the no-power bolt `fffe1600` to `fffe1604`, one picture a zoom, three bolts side by
  side (yellow, tan, blue-grey), each 2 x 7, 4 x 15, 8 x 27, 16 x 54 and 32 x 107 pixels, reference point at the
  foot of the bolt, lower left. `fffd2430` to `fffd2434` and `fffd2530` to `fffd2534` are round glows, not bolts.
  The radiation sign is `fffd3000` to `fffd3013`.
- `Sprites/00000010_Smoke.DAT`: the ordinary smoke, effect `fc`, ids `dfdf0003` on: eight pictures as it starts,
  eight that repeat, seven as it stops, for each of five zooms. The sets for 5/5 start at `03`, `5d` and `b7`; each
  smaller zoom is `0x12` further on (`0x10` in the last set). The largest is 117 x 183 pixels.
- The plants' plumes: `1000484E_nu18510.DAT`, `1000484F_DS18511.DAT`, `10004850_DS18512.DAT`,
  `10004854_GY18516.DAT`, with 29, 27, 29 and 9 pictures that repeat. The id is the effect's number, the zoom (1 to
  5), then the picture: `4850` `5` `000`.
- Every smoke picture is a pair: the mask (0 to 31) at the even or first id and its colours at the next.
- `Sprites/00000006_Vehicles.DAT`: a vehicle's picture table has **144 drawings, three zooms (3/5, 4/5, 5/5,
  smallest first) of 48**. In each, 32 headings on the level in equal steps (0 points to the upper right of the
  screen, 8 upper left, 16 lower left, 24 lower right), then 16 on slopes: eight for two steps a tile and eight for
  one, each up to the upper right, upper left, lower left, lower right and then down the same four. The reference
  point is the vehicle's front, on the ground. Nothing is drawn further out than 3/5.
- `Sprites/00000007_People.DAT`: for each step of a walk, 16 drawings, eight headings at 4/5 and eight at 5/5
  (heading 1 seen from behind walking up the screen, 5 from the front).
- `Sprites/00000014_CityObjects.DAT` holds the pale blue boxes the game draws while the artwork of a new zoom loads
  (slabs for buildings, small boxes for trees) and the red-topped posts seen round a fire.

## Checked

- `checks/checkall.mjs`: every piece of every bundled city has its building record, its table and its artwork,
  the fillers' stand-ins included.
- `checks/checkmotion.mjs` part 1: all 144 drawings of every vehicle and every step of every person the
  producers can send out; the bolt in three colours at five zooms (16 x 54 at 4/5); 585 smoke pictures, mask and
  colours the same size; the twelve smoking buildings list stacks for all zooms and drawings.
