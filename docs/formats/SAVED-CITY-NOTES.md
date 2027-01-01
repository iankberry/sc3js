# The saved city's layout

A city (`.sc3`), starter town (`.st3`), terrain (`.sct`) or scenario (`.snr`) is an IXF file
([`IXF-REFPACK-NOTES.md`](IXF-REFPACK-NOTES.md)). `src/city/city.js` reads it into the grids and lists the rest
of the port works on; [`CITY-WRITING-NOTES.md`](CITY-WRITING-NOTES.md) says how it is written back. Everything here
is read off the 59 bundled files and checked on all of them.

## The entries

| Entry type | What |
|---|---|
| `035F62A4`, group 1 | the big chunk: the simulation's data, RefPack-compressed (below) |
| `617E198D` | the simulator's own record: a version, a label, five numbers, who saved it, the map's three sizes, the city's and the mayor's names, the day of the year (1 on 1 January), the year, a number, the year the city began and three switches. The game sets its clock from the day and the year. In a scenario the first year is the deadline year (Separation Anxiety 1990, Frankfurtfest 2055). `city/city-records.js`; `docs/systems/INVENTION-NOTES.md` has the starter towns' year |
| `62F42635` | what the Load window shows: population, funds, day and year, names and a small map (`formats/city-preview.js`, `docs/ui/OPENING-SCREENS-NOTES.md`, "The record a city file shows"). Its funds match the funds in the big chunk in all 25 files that have both; its population is the residents valve's month (`docs/systems/POPULATION-NOTES.md`) |
| `43598384` | four bytes: 3 a city or scenario, 4 a terrain, 5 a starter town |
| `4525A6E2`, group 1 | the add-on sets: three u32 slots, building set, flora set, landscape (0 for the game's own) |

**The add-on sets.** The first two slots are folder names under `Sprites/BuildingSets` and `Sprites/FloraSets`,
whose records override the standard ones. The landscape slot picks one of five land colour tables
([`PALETTES-NOTES.md`](PALETTES-NOTES.md)). sc3kre's mods keep a record of their own of the same type, group
`5354594C`, for their building styles (its `re/analysis/STYLESETS_FORMAT.md`); the game never asks for it. The port
reads the sets from group 1 only and writes any other record of the type back as it came (`checkmodsaves`).

## The big chunk

The entry is `u32 0x67, u32 4, "0.90", u32 packed size, u32 unpacked size, u32 packed size`, then RefPack data that
unpacks to 0.9 to 2.2 MB. The unpacked data starts with two numbers (how many records, where their list starts) and
ends with a list of records, 16 bytes each (type, group, instance, where it starts), which says where each part of
the simulator keeps what it saves (`city/directory.js`; sc3kre's `CITY_SAVE.md` has the layout). Between them is a
run of objects, each beginning `u16 version, u16 2, EF BE AD DE`. In order:

1. **The terrain** (the game's "DirtBag"). A float (3.266 in every file), then (N+1) x (N+1) bytes of land height at
   each tile corner, then (N+1) x (N+1) bytes of water-surface height, then one byte, the sea's level, then a bit a
   tile, row by row: the water tiles the game keeps closed to ships (`docs/systems/PORTS-NOTES.md`). A file made by
   the terrain editor has a label ("DirtBag Start") in front. One height unit is 16 pixels at the largest zoom (read
   off the sloped road sprites).
2. **The buildings**: variable-length records (below), followed by an object holding the count.
3. **The networks**: up to three lists of 8-byte records `u32 pos, u32 hi << 16 | id`: the surface pieces (roads,
   rail, highways, power lines, bridges), the water pipes, the subway. A list is only written when it has records.
   The object after the lists (version 4) holds the three counts. Every pipe and every surface record in the bundled
   cities has the high word `0x3000`, but for Sacramento's three worn road pieces, which have `0x800`
   (`docs/systems/ROAD-WEAR-NOTES.md`). No tile holds more than one surface record, so a crossing is one piece.
4. **The zone layer's grid**: a version-3 object `N, N`, then a byte a tile of trees (kind x 16 + size,
   `docs/systems/TREES-NOTES.md`), then a byte a tile of zone codes, then what the zone developers count as demand
   met (`docs/systems/ZONE-DEVELOPER-NOTES.md`). N is 64, 128, 192 or 256 in the game's cities, and 512 to 1,024 in
   those made by a copy of the game changed to allow larger maps ([`BIG-MAPS-NOTES.md`](BIG-MAPS-NOTES.md)).
5. **The simulation's layers** after the grid: traffic, the funds, the dates, pollution, land value, crime, the
   neighbours, the residents and the rest. Terrain files label them in plain text ("Pollution Layer Start",
   "Residential / Commercial / Industrial Layer Start", each with an "... End"). The notes on each system say what
   their part holds.

### Position, and which way the grids lie

- **pos**: bits 0 to 10 x, bits 11 to 21 y (the game's maps use the low eight of each, a larger map more:
  [`BIG-MAPS-NOTES.md`](BIG-MAPS-NOTES.md)), bits 22 to 29 height, bits 30 and 31 the piece's quarter-turn.
- The terrain and the tile planes are stored a quarter-turn from x and y: tile (x, y) is `plane[(N-1-x)*N + y]`,
  corner (x, y) is `land[(N-x)*(N+1) + y]`. With this mapping 99.9% of pieces sit at a height inside their tile's
  corner range, and no tree shares a tile with a building or road.
- A corner is under water where its land is below the water's height; a tile is wet when any corner is, or when
  three or four corners are level with it (in the bundled cities trees, buildings and roads stand on about 30,000
  tiles with one or two corners level with the water, and on none with three or four).
- A piece on sloping ground is stored at the height of its tile's first corner, `(x, y)`, whichever way it faces
  ([`../systems/CITY-VIEW-NOTES.md`](../systems/CITY-VIEW-NOTES.md)). A pipe is stored at its tile's first corner
  too.

### The zone codes

From `SC3ZoneLayer.ini`: 1 to 3 residential, 5 to 7 commercial, 9 to 11 industrial (light, medium, dense), 14
airport, 15 seaport, 17 landfill, 22 a civic lot. The plane holds the zone under buildings too. Network tiles are
unzoned (all but 13 of 268,367). Homes, shops and factories stand on their own kind of zone; everything else on zone
22 or 0.

### A building record

`u32 pos, u32 flags, u32 family, u32 class, u32 type (0x57E), u32 id`, then optional parts chosen by flag bits:

- `0x00200000`: a name of its own (a length and its letters): the name typed over in the Query window;
- `0x00400000`: two u32, the year it was built and the day of that year;
- always: the **st word**. Its low byte is the state: 1 occupied, 2 abandoned, 4 under construction, 8 destroyed,
  16 fire damaged, the same numbers `SC3BuildingLayer.ini [DefaultBuildingData]` uses. Bit `0x100` is a filler's
  litter, bit `0x200` Make Historical;
- `0x00800000`: a count, then pairs (key, u32): the building's own figures (a power plant's lifespan, a pump's
  capacity ...);
- `0x01000000`: a count, then (key, string) pairs (a stadium's team);
- `0x02000000`: a count, then (key, float) pairs.

`flags & 0x3F` and `(flags >> 6) & 0x3F` are the footprint's width and depth. The family is the building's kind
(occupant property `0x65`, [`SPRITES-NOTES.md`](SPRITES-NOTES.md)). In the saved cities the flags are
`0x68100000 | width | depth << 6` on 96% of buildings, the class is `0x207EDC0E` on 98.7%, and 1.5% are turned.
While a lot is being built or after it is abandoned the record keeps the final building's id; the game draws a
stand-in ([`SPRITES-NOTES.md`](SPRITES-NOTES.md), "Stand-ins by state").

### The funds and the dates

- **The funds** are a signed 32-bit number in the version-9 object that follows the tile grid, at
  `object data start + 6.25 x N x N + 165` (the object begins with the traffic planes; its tail is 2,146 bytes, or
  2,396 in London and Moscow, so the place is counted from the front). The next two numbers are 0 and 3 in all 59
  files, which the reader checks before trusting the place. Values: the terrains and `TUTORIAL.SC3` 50,000, every
  starter town 20,000, Farmsville 45,724, Berlin 117,006, Moscow 884,263, Frankfurt 3,821,728. Just after the funds
  come `3, 3000`, then (one byte off the 4-byte grid) twelve monthly figures and their total, twice. The word after
  the funds is 0 in every file, so the funds may be the low half of a 64-bit number; the port never lets them go
  below zero and writes only the low word.
- **Dates** are Julian day numbers (2415021 = 1 January 1900). The three small objects after the funds object are
  lists (`u32 count`, then records that begin with a day; the first has 32-byte records, the next two 24-byte
  ones, a version-2 one with an extra number in front). In most cities their first record is today, but not in all
  (Berlin's lists say 3 January 2067, its simulator's record 9 February), so today's date is taken from the
  simulator's record (or from the lists where they hold a later day). The port writes the date to both
  (`City.day`). Starter towns do not have these lists.

## Open

- The 717-byte version-2 object opens with two totals that grow with the city (Berlin 514,166 and 425,561), perhaps
  residents and jobs; not read.
- No lot is stored as such: a lot is only a set of building records that started on one day.
