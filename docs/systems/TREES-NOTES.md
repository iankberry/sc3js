# Trees: cleaning the air and water, and which tree is planted

Every tile of trees is a small source of clean air and clean water in the game, and the saved cities give the rule
to the unit. Nobody chooses a kind of tree, in the game or in its terrain editor: there is one Place Trees tool, the
game picks palm, deciduous or pine by how high the ground stands above the sea, and how all trees look is a choice
for the whole city (the tree set). The port draws every entry of the game's table of trees: both pictures of the
biggest trees, burned trees, and wetlands.

Each section says where it comes from: **the game's code**, **the game's files**, **the game's saved cities**,
**the manual**, or **an estimate**.

## What the port does

- **Trees clean.** A tile of trees takes 4 off the air pollution and 5 off the water pollution where it stands,
  less with distance, nothing from 5 tiles away. A wood adds up: the middle of a thick forest takes about 100 off
  the air. Pollution never goes below nothing, so trees matter where there is something to clean: round homes
  near light industry, along a busy edge of town. Beside a coal plant (16,000 in the air) nine tiles of trees are
  lost in the smoke, as in the game.
- **A tile counts once**, however many trees stand on it. Clicking a tile again makes its trees bigger and does
  nothing more for the air.
- **Everything that reads pollution follows**: land value, the aura, health and life expectancy, the Query
  window's air and water rows, where farms will grow.
- **The Place Trees tool plants the game's kind of tree.** Palms by the shore, deciduous trees above them, pines
  mixed in higher up. On the game page it is a brush, as in the game (below); the viewer keeps a dragged
  rectangle.
- **The biggest trees come in two pictures**, as in the game: a tile grown to the top size shows either the
  thick clump or the giant trees (five huge palms, five huge pines, a second stand of deciduous trees), by a
  coin. In the Jungle set and the others the two pictures are that set's own.
- **A fire leaves burned trees.** A tile of trees that burns down becomes the game's Burned Tree: a bare trunk,
  named so in the Query window, which cannot burn again and cannot be planted over. Bulldozing clears it. A
  city saved with burned trees opens with them.
- **Wetlands are drawn** if a city has them. Nothing makes them, in the port or in the game (below).
- **Trees are named by the game's own text for their set**, in the language chosen (below).

## From the game's files

- **`SC3Pollution.ini`, `[AgentIDModifiers]`**: `300=-4:5,-5:5,0`, with the game's own note "Trees (aka pollution
  suckers)". Kind 300 is every tile of trees; the figures are air amount and reach, water amount and reach,
  garbage.
- **`MenuItem.ini`**: the Landscape menu has six entries (Place Trees, Place Water, Lower Terrain, Raise Terrain,
  Level Terrain, Demolish). Place Trees is one entry with no menu under it: nothing to choose.
- **`SC3CityScheme.ini`, `[FloraSets]`**: five tree sets, the standard one and four with pictures of their own in
  `Apps/Res/Sprites/FloraSets` (Desert, Black Forest, Jungle, North West). A set replaces the pictures of all
  three kinds; a city names the one it uses, and the page draws a saved city with its set.
- **What each set draws.** Each of the four sets carries its own records for all 27 trees, with pictures of its
  own:

  | set | deciduous slot draws | pine slot draws | palm slot draws |
  | --- | --- | --- | --- |
  | standard | leafy trees | pines | palms |
  | c55a6d62 Desert | saguaro cacti | yuccas and agaves | Joshua trees |
  | c55a6d84 Black Forest | round leafy trees | spruces | firs |
  | 79ef435a Jungle | palms | bamboo | banyans |
  | 39edf62b North West | leafy trees | tall pines | redwoods |

- **The names.** Every record keeps the standard set's own name (property 0x64: a North West redwood's record says
  "Five Palm Trees"), which the game does not show. A tree's record, like a building's, names a text by property
  0x6d (`docs/ui/LANGUAGES-NOTES.md`), and the texts of the four sets name what each draws: the North West's biggest
  are "Dense Redwoods", the Black Forest's "Five Black Pines", the Desert's "Four Saguaro Cacti" (texts of
  `SC3MBEStringsBuildings`). The port shows those. Some of the game's texts are odd ("Carribean" for the Jungle's
  smallest, "Mmmm, Mesquite" for a burned desert tree): they are the game's. The Jungle's records differ from the
  standard set's in a few names (its smallest sizes and second pictures reuse the next entry's name). No Query on a
  tree was filmed in either longplay.

## From the game's code

`Apps/SIMGEOM.DLL` keeps the trees. Addresses are as loaded at 0x10000000.

- **Which kind** (0x1000c4f5). The height of the tile less the height of the sea, in the steps the map is stored
  in, decides: 1 to 4 above the sea a palm can grow; from 3 up a deciduous tree; from 8 up a pine. Where two can
  grow (3 and 4, and from 8 up) the game tosses a coin. At the sea's height or below it, deciduous.
- **Planting** (0x1000c250). A tile that has trees keeps their kind; a bare tile gets the kind above. Nothing is
  planted on water.
- **Growing** (0x1000c181). Planting where trees stand makes them one size bigger, up to size 6.
- **The table** (0x100303c8, read at 0x1000c882): four kinds, ten sizes and two pictures for each, picked by a
  coin (0x100161a6) every time the tree is made, so again each time a city is opened. A tile's byte in the file
  is kind x 16 + size and does not keep the toss.

  | kind | sizes 0 to 5 | sizes 6 and 7, first | sizes 6 and 7, second | sizes 8 and 9 |
  | --- | --- | --- | --- | --- |
  | 1 wetlands | 1b8e at size 0, then 1b8e or 1b8f | 1b8e | 1b8f | 1b91 |
  | 2 palm | 1b80 + size | 1b86 | 1b8d | 23f0 |
  | 3 deciduous | 6 + size | c | 1b90 | 1b91 |
  | 4 pine | 1b58 + size | 1b5e | 1b8c | 23f1 |

  Sizes 0 to 5 have the same picture twice, wetlands apart. Sizes 8 and 9 are the burned forms. Every entry has
  a record of the trees' family (300) and a picture in all five sets.
- **Reading a tree back into a byte** (0x1000c93e) takes the first entry of the table that has its picture. So
  the second pictures are saved as size 6, and a Burned Tree (1b91) is saved as kind 1, size 8.
- **Burning** (0x10013c2f). Whatever kind of trees burns down, the game puts the Burned Tree (1b91) on the tile.
  Its record is still of the trees' family, so it counts as trees for pollution, the aura and land value, and it
  has no flammability figure, so it cannot catch fire. The burned palm and burned pine of the table (23f0, 23f1)
  are reached only through a tile byte that names them; nothing was found that writes one.
- **Pollution** is `Apps/SIMECO.DLL`'s: for every square of 2 x 2 tiles the layer keeps the sum of what its sources
  add, and each month moves the square's pollution toward a quarter of that sum, never below nothing
  (`WATER-POLLUTION-NOTES.md`, `AIR-POLLUTION-NOTES.md`). Where a tree is added to the sums was not traced: the
  saved sums below give it.

### Wetlands and trees getting smaller: in the game, never done

- **Nothing makes wetlands.** Kind 1 is meant for a tile under water, and planting refuses such a tile before the
  kind is chosen. Every way a tree comes onto a tile goes through the trees' planting (slot 0x6c, 0x1000c250), which
  takes the kind already on the tile, or else one of palm, deciduous or pine by the tile's height (0x1000c4f5):
  never kind 1. The Plant Trees tool, a new map's trees (`SIMDIRT.DLL`'s flora fill 0x100064a0, which passes only a
  size, the level over 32) and the city's own set-ups of the trees (0x10005437, 0x10005874) all plant that way. The
  only road to a wetland is a tile byte in a city file that names kind 1, and none of the 59 files has one. The page
  draws wetlands from such a file and makes none, as the game.
- **Nothing makes trees smaller.** The routine that takes a size off (slot 0x64, 0x1000c1c0, not below size 2) is
  in the trees' table of routines (0x10029abc, the trees' layer of `SIMGEOM.DLL`, interface 0x406b1196, which the
  city keeps at +0xb0 and hands out through its slot 0x148). No module calls it: not where the layer is fetched
  from the city in any of the game's modules, nor where `SIMGEOM.DLL` keeps it (+0xac, +0x54), nor inside the
  layer itself. So trees in the game only grow (planting over them) or burn.

### The Plant Trees tool is a brush

Read in `Apps/SIMGEOM.DLL`:

- The menu's command `0x4253ec3f` (Place Trees in `MenuItem.INI`) is answered by SIMGEOM's tool factory
  (`0x1000cc49`), which makes the tree tool (constructor `0x1000b2ce`, vtable `0x100298f4`, `0x108` bytes).
- Its base (`0x100218e2`) is SIMGEOM's copy of the input base SIMDIRT's Raise and Lower Terrain and Place Water
  stand on (`0x1001c66b`): the same six fields from `+0x40` set to `0x7fffffff`, and the routines for a move,
  a move with the button held and the button coming up the same instruction for instruction (SIMDIRT
  `0x1001c334`, `0x1001c40e`, `0x1001c514`, `0x1001c084` against SIMGEOM `0x100215a9`, `0x1002165e`,
  `0x10021764`, `0x1002189d`). Level Terrain's rectangle base (`0x1001ca96`, twelve fields) is not it.
- The tool's own steps for the button coming up (`+0x48`, `0x1000b47d`) and for a move with the button held
  (`+0x4c`, `0x1000b598`) each take one point, the one under the pointer, ask the flora helper at `+0x104`
  whether it can plant there and at what price (its `+0x54`), and plant (its `+0x58`). The button going down
  (`+0x44`) does nothing.
- So a click plants on one tile, or thickens what is there; a drag plants on every tile the pointer passes, the
  longer over one the thicker, and nothing between the drag's ends that the pointer did not cross. The manual
  says the same (pp. 32, 44 to 45: "click, or click and drag ... The more you click, or drag, the more trees
  you'll place"), and keeps "Click and drag to choose the area" for Level Terrain alone. The longplays show
  trees going in as strips along roads and shores and rings round parks.

The game page works so (`REPEATS` in `src/game/frame/tools.js`, with Raise, Lower and Place Water; step 6 of
`tests/game-terrain.mjs`). Each step costs the tree price as the game's does. The viewer page keeps a rectangle: it
is the workbench, not the game. The tool's held sound is in `sound/tool-sounds.js`.

## From the game's saved cities

- **The sums are in the file.** After the garbage planes of the pollution layer come 1,029 bytes, a 16-bit figure
  for every square, and then two planes of a 4-byte whole number for every square of four tiles: **the water's
  sums, then the air's**. (Round a coal plant the first fades out within 12 tiles and the second within 25, which
  is the table's water and air reach.) They go below nothing where trees stand.
- **The rule, to the unit.** Further than 26 tiles from every building (the longest reach in the table is 25)
  only trees are left. A free fit of those squares, one unknown for every offset between a tree and a tile, came
  out in whole numbers with no error at all, and they are these:
  - the game's distance between two tiles is the longer way plus half the shorter, in whole tiles (2 across and 2
    along is 3; 3 and 3 is 4);
  - a tile of trees adds `amount x (reach - distance) / reach`, rounded to a whole number, to every tile nearer
    than its reach: for the air -4 on its own tile, then -3, -2, -2, -1; for the water -5, -4, -3, -2, -1;
  - a square's sum is the sum over its four tiles;
  - the size of the trees does not come into it.
- **How well it holds**: 172,861 squares away from every building in 25 files, 83,812 of them with trees near,
  every one exact in 23 files. Seoul and the scenario made from it are exact in 464 of 568 such squares; in two
  spots the file's sums still hold the cleaning of a few trees that are no longer on its map.
- **The kind of tree.** With the sea taken as the height most of the map's water stands at, and a tile's height
  as its first corner's, the rule from the code agrees with 208,005 of the 208,730 trees in the 38 files, with
  every tree in 16 files, and with at least 98 in 100 everywhere. Where the coin decides, both kinds are found
  in about equal numbers. The trees that do not agree stand on ground that was reshaped after they grew.
- **The picture's coin is in the files after all.** A tile's byte does not keep it, but the saved flammability map
  holds the figure of the record that stood there, and the two pictures of the biggest trees have different
  figures. In the files whose maps are current, 20,684 biggest trees have the first picture's figure 10,249 times
  and the second's 10,435 times. This explains trees saved 10 higher than the fire's flammability rule gives
  (`docs/systems/FIRE-NOTES.md`); with it the fire check's fit for trees is 94 tiles in 100.
- **What the files do not have**: no burned tree, no wetlands, no size 7 in any of the 59 files. Size 0 (the
  smallest sapling) does occur.

## From the manual

- Trees and parks clean the air a little; so do the clean air ordinances (pp. 104 to 105).
- Clicking or dragging over the same tile again makes the trees there bigger: redwoods or giant palms, by the
  tree set chosen (pp. 32, 45).
- The look of the landscape, the trees and the buildings is chosen for a new city, can be changed during play
  and is saved with the city (pp. 28 to 29).
- The terrain editor has a slider for how many trees a new map gets and the same plant-trees tool; it offers no
  choice of kind either (pp. 30 to 32).

## Estimates and choices

- **The kind's coin.** Where the game tosses a coin for the kind, the page decides by the tile, so that planting,
  undoing and planting again gives the same tree. Over a hillside the mix is the game's.
- **The sea's height** is not stored in a city. The page takes the height most of the map's water stands at,
  which is what it draws the sea with.
- **No ordinance touches the trees' cleaning.** The laws that cut pollution scale what buildings make.
- **The picture's coin** is also decided by the tile here, so a wood looks the same each time the city is opened.
  In the game it is tossed again at each opening.
- **Burned trees stand until they are bulldozed.** Nothing was found in the game that clears them or grows them
  back (only the trees' own code was looked at). They keep cleaning the air like other trees, which is what the
  record's family says; whether the game means it cannot be told.
- **A burned tree is saved as the game would save it** (kind 1, size 8), though no file of the game's shows one.
- **A tie in the rounding** (a figure ending in a half) does not occur with the trees' amounts. Other amounts
  would need the game's way of rounding a half, which was not read.

## Not built

- **Choosing the tree set.** A saved city is drawn with the set it names. Nothing lets a mayor change it or pick
  one for a new city.
- **Tossing the picture's coin afresh at each opening**, and sizes 7 to 9 through the tool (planting stops at
  size 6, as in the game).

## Where the code is

- `src/sim/environment/trees.js`: the game's distance (`tilesApart`), used by every source of pollution; what one tile
  of trees adds round it (`spreadOf`) and the map of what a city's trees take off (`treeCleaning`), which
  `checks/checktrees.mjs` holds against the saved sums.
- `src/sim/environment/water-pollution.js` (`pollutionSums`) adds the trees with the buildings for the water and the
  air; `src/sim/environment/air-pollution.js` moves the air.
- `src/edit/land.js`: `treeKindAt` and the heights (`TREE_HEIGHTS`); `src/city/city.js`: `seaLevel()`.
- `src/city/city.js`: the table (`floraId`), the coin (`tileCoin`), the record a tile's trees are drawn
  with (`treeIdAt`), `BURNED_TREE` and `isBurnedTree`. `src/render/scene.js` and `src/query/query.js`
  use `treeIdAt`; `src/disasters/fire.js` leaves `BURNED_TREE` where trees burn down and will not light it.
- `checks/checktrees.mjs`: the settings, the saved sums, a wood in Farmsville, the kinds, every entry of the
  table with its record and pictures and the coin against the saved maps, a tree that burns, the names by set
  (part 7).
