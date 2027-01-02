# Maps larger than the game's

The game makes maps of 64, 128, 192 and 256 tiles a side. Players have gone past that by changing the game itself:
the sc3kre project's `sc3bigcity` and Te Tāone 3000's "Big Cities" both make square maps of **512, 640, 768, 896
and 1,024** tiles. Such a city is saved in the game's own layout with a larger size in it, and the original game
cannot open it. The port reads, draws, plays and writes these cities, and makes new ones. The sizes are in `src/city/map-sizes.js`
(`GAME_SIZES`, `BIG_SIZES`, `isMapSize`, `isBigMap`).

Both projects were read for what they say and do. No code of either is in the port.

## The file

Read from three cities saved by Te Tāone 3000, of 512, 640 and 768 tiles, each a new city with nothing built, and
held against a city of the same size made here from one of the game's terrains (`src/city/new-city.js`):

- **The container** is the game's: the same entries, the city's data in the big chunk
  ([`SAVED-CITY-NOTES.md`](SAVED-CITY-NOTES.md)).
- **The size** is in the tile grid's head (`N, N`) as always. The simulator's record (`617E198D`) has three sizes:
  `N, N, N` in every city of the game's, `N, 256, N` in these (the middle one is the range of heights, which
  `sc3bigcity` holds at 256).
- **Every object has the length the game's rules give for that N.** The rules the port lays a new city out by
  ([`../ui/NEW-CITY-NOTES.md`](../ui/NEW-CITY-NOTES.md)), read from the game's files of 256 and 192 tiles, give
  each of the 39 objects of these files its length, but for the plain-text labels a terrain file has and a city
  has not, and one object that holds a list of its own. The tile grid is `4 x N x N + 964` bytes.
- **The list of records** at the end has the pattern's 58 records, each in the same place of the same object as
  the port's rules put it (`INNER_RECORDS`).
- **Unpacked sizes**: about 6.0 MB at 512, 9.4 MB at 640, 13.6 MB at 768; made here, 18.5 MB at 896 and 24.1 MB at
  1,024. The files themselves are 1 to 3.5 MB.

### What does not fit

- **The shuffled lists.** The simulator keeps lists of tiles or squares to walk, each a 16-bit number: a byte of x
  and a byte of y. The lists of these files have the right count (N x N tiles in the tile grid's, N/2 x N/2 squares
  in the pollution layer's and the crime layer's) but each number is cut to its two bytes, so at most 65,536
  different ones: the tile grid's list names only the first 256 x 256 tiles, over and over; the crime list names
  every square at 512 (256 squares a side) and wraps past that.
- **The packed size.** RefPack gives the unpacked size in three bytes
  ([`IXF-REFPACK-NOTES.md`](IXF-REFPACK-NOTES.md)). From 896 tiles the data is over 16 MB, and the three bytes hold
  the low 24 bits of it. The whole size is in the big chunk's head, the fifth word
  ([`CITY-WRITING-NOTES.md`](CITY-WRITING-NOTES.md)).
- **Positions** are not a problem: a building's or a network piece's position word has x in bits 0 to 10 and y in
  bits 11 to 21, eleven bits each, which the game's own code takes whole (the sc3kre notes on SIMUTIL
  `0x100017da`). The game's maps use eight of each.

## What the changed game repairs

From `sc3bigcity`'s source, for comparison with the port: the zone developers' walk (the tile grid's list), the
pollution pass's place in its list, the packed size above, a bitmap of 65,536 bytes that the disasters scan, the
reach of power (600 rounds) and of water (500 rounds), which it multiplies by the map's side over 128, and the
terrain generator (a finer grid past 512 tiles and more samples along a river). It has nothing for the crime list.

## What the port does

| Where | What |
| --- | --- |
| Reading (`city/city.js`) | The tile grid is known by any of the nine sizes. x and y are read with eleven bits each. The big chunk is unpacked to the size its head gives where the packed data's three bytes are the low bits of it (`formats/refpack.js`). |
| Writing (`city/city-writing.js`) | Nothing of its own: the layout does not depend on the size. The packer writes the low 24 bits of the size, the chunk's head the whole. |
| Crime (`sim/services/crime-pass.js`) | Up to 512 tiles the pass walks the file's list as it does for the game's maps. Past that it walks a list of its own that names every square, and writes the city's list back cut to two bytes, as such a file has it. Without this no crime is ever counted past tile 512. |
| Zone developers, pollution | Nothing: both already walk an order of their own, not the file's lists. |
| Water (`sim/survey.js`) | A pipe network is grown for 500 rounds on the game's maps ([`../systems/WATER-SHARING-NOTES.md`](../systems/WATER-SHARING-NOTES.md)); on a larger map for 500 x N / 128, as `sc3bigcity` does, so that a long pipe carries water to its end. |
| Power | Nothing: the port's power spread has no limit of rounds. |
| Drawing | Nothing: the view draws only what is in the window, and the whole picture's size is the map's tiles at the zoom (8 pixels a tile across at the smallest zoom, 128 at the largest). |
| A new city (`city/new-city.js`) | `makeCity` lays a city out at any of the nine sizes: the lists cut to two bytes, the record's sizes `N, 256, N`. |
| The generator (`city/terrain-generator.js`) | Past 512 tiles the ground is halved nine times, not eight, and a river is cut along 4,096 points, not 1,024: the two changes `sc3bigcity` makes. Eight halvings reach every corner only up to 512 tiles; on a larger map three corners in four stayed at height 0. Up to 512 tiles the same seed gives the ground it always gave. |
| New City Options (`game/start/new-city-window.js`) | With "Larger maps" switched on in the settings window's "Beyond the game" page (`app/extensions.js`, `bigmaps`), a fifth size, Huge, under the game's four, and a slider that shows while it is chosen and picks 512, 640, 768, 896 or 1,024, as `sc3bigcity`'s window has them. The words are the port's own. With the switch off the window is the game's. |

A city of the game's own sizes is read, played and written as before: its record's sizes are written `N, N, N`
(a city made here from a pattern of another size used to keep the pattern's third).

## Measured

In Node on one core, a city with nothing but a small town: a day of the simulation is about 15 ms at 512 tiles,
22 ms at 640 and 33 ms at 768; writing the file takes 60 to 350 ms from 512 to 1,024. On the game page a city of
768 tiles opens in under a second, every zoom draws in the time it takes on the game's maps, and the clock's
fastest speed passes as many days a second as in one of the game's cities.

## Estimates and what is not known

- **Crime past 512 tiles** in the changed game is not known (`sc3bigcity` repairs nothing there, so it very
  probably counts none). The port counts crime on every square, in a shuffled order of its own.
- **Positions past tile 255** were not seen in a file the changed game saved: the three files have nothing built.
  They rest on the layout of the word and on the code named above.
- **No file written by the port has been opened in the changed game.**
- **896 and 1,024 tiles** were only made here; no file of those sizes saved by the changed game was read.
- **A full city** of such a size was not played: the figures above are for a nearly empty map.

## Not built

- A zoom that shows the whole of such a map: at the smallest the map is 8 pixels a tile across, 8,192 for 1,024
  tiles, so the Terrain Edit screen and the city view show a part of it.
- Opening such a city does not need the switch, and does not turn it on.

## Checked

- `checks/checkbigmaps.mjs`: the sizes; a city made at each of the five sizes (its size, the record's sizes, its
  lists, written and read back, the packed size past 16 MB); a town past tile 256 of a map of 512 and past tile
  512 of a map of 768 grows, has crime counted and is saved with every building and piece where it was; a pipe 620
  tiles long carries water to its end; the generator's ground at each size has a height at every corner and a
  river that crosses the map unbroken. It needs no file of a larger map. Where there are some (the folder named by
  `SC3K_BIG_CITIES`, or `local/big-maps/` at the top of the repository, which is never committed), each is read,
  held against a city made here and written back.
- `tests/game-bigmaps.mjs`: a city of 768 tiles made by the test opens on the game page through Open Other File,
  every zoom draws, a zone clicked past tile 700 lands on its tile, the clock runs and buildings go up, and it is
  kept in the browser and shown in the Load window. New City Options has four sizes with the switch off and Huge
  with its slider with it on; a city of 640 tiles goes through Terrain Edit and opens.
