# Buildings with moving parts

Any building with a sign that lights up, sails that turn, a fountain, a flag or a screen has a picture with a
rectangular hole on purpose: that is where the moving part goes, and the part is a separate set of pictures that the
game shows one after the other (the Corner Grocer's sign is nine). Drawn without its parts, such a building shows the
ground through the hole; in the game's own cities that is 6,068 buildings, most of all the Fountain of GenX (594 in
Seoul alone). The holes only exist at the three nearest zooms (3/5, 4/5 and 5/5). Further out the building's picture
is whole and nothing on it moves. Each part below says whether it comes from the game's files or is a reading of
them. Nothing here is from the video.

## Where the game keeps it (from the game's files)

A building's table of pictures (the `BIN` record its property `0x67` names, read by `parseBIN` in
`formats/tables.js`) has, after the 20 entries for the building itself (5 zooms x 4 drawings), a run of entries for
every moving part: for each of the 4 drawings and each of the 5 zooms, the part's pictures in the order they are
shown. Three header bytes say so on an ordinary building: byte 16 is how many pictures a part has, byte 17 how many
parts, and bytes 22-23 the number of entries in all (20 + parts x 20 x pictures).

After the entries comes a second `BIN\r` block (`parseTail`):

    "BIN\r"
    u32   how many script lists
    each list:  text name, u32 count, that many texts "Script[...]"
    u32   count, that many texts "Sprite[...]"        (smoke and steam: docs/systems/MOVEMENT-NOTES.md)

Every text is a u32 length and its bytes. The count of lists is not part of a fixed header: a building that has no
scripts has a count of 0 and then its `Sprite` texts.

A script reads `Script[zoom,turn,x,y]:step,step,...`, for example the Corner Grocer's at zoom 4/5 from its first
side:

    Script[3,0,52,-35]:WR 100 100,S 47 9 200,G 1,END

- `zoom` 2, 3 or 4 and `turn` 0 to 3 say which of the building's pictures the script belongs to. There is one script
  for each part in each of those twelve pictures, and none for the two furthest zooms.
- `x, y` is where the top left of the part's pictures goes, in screen pixels from the left edge of the building's
  picture and from its anchor row (the row that sits on the middle of the lot). At zoom 5/5, where the game doubles
  the 4/5 artwork, the numbers are doubled too.
- Checked on every script of the ordinary lists: set there, all 1.4 million pixels of the parts' first pictures fall
  inside a gap of the building's picture, none on the building and none outside it.

### The steps

| step | what it does |
|---|---|
| `S first count ms` | show `count` entries of the table from entry `first`, one after the other, `ms` thousandths of a second each |
| `P first count ms` | in seven scripts of one Military Base; the same part's other views use `S` |
| `W ms` | wait |
| `WR ms more` | wait `ms`, and up to `more` on top by chance |
| `G n` | go on from step `n` (the first step is 0) |
| `R n` | skip up to `n - 1` of the steps that follow, by chance; they are `G` steps, so it is a choice of where to go on |
| `L n`, `GL n` | a place to come back to, and "go on from `L n`" |
| `WL mmddmmdd n` | outside these dates (month and day, from and to) go on from `L n` |
| `DA entry x y`, `D n` | draw an entry at a place, and take it away: only in the smoke and steam tables |
| `END` | |

The numbers are the game's. **What each step does is a reading of how the scripts use them**, not something seen in
the game's code: `G 1` after `WR, S` plainly loops back to the `S`; `WR 10000 2000` before an `S` plainly means
"every ten seconds or so"; `R 4` is always followed by three or four `G` steps. Three guesses stand out:

- `WR a b` is taken as `a` plus a chance amount up to `b`. It could be `a` give or take `b`.
- `P` is run exactly like `S`. It may mean "there and back".
- Between two runs the part keeps its last picture up, and before the first run it shows the run's first picture.

### The lists

A list's name says when it applies. Almost every building has one list, `def`. Buildings that dress up for a season
have `def:holidays` and lists for single countries (`us:holidays`, `kr:holidays`, `jp:holidays` and nine more), whose
scripts choose their pictures by date with `WL`: the Haunted House moves in October, two house types of the Asian
building set (Meek Cr., Elm St.) change picture in December. The port takes the lists as the game does (`SIMSPR.DLL`
`0x10003c9e`; `scriptLists` in `render/moving-parts.js`): in the table's order, the list named for the game's
country, and `def` if no list before it was taken; a `:holidays` list only while the holiday switch is on, which it
always is (`HOLIDAY-NOTES.md`, "The country"). On these seasonal buildings the part is drawn over a whole building
rather than into a gap.

### Which buildings

From the game's tables: the picture counts and times are for zoom 4/5.

| building | parts | pictures x time each | wait before each round |
|---|---|---|---|
| Corner Grocer | 1 | 9 x 0.2 s | none |
| Corner Gas | 1 | 7 x 0.2 s | none |
| Pump and Scoot Gas Station | 2 | 4 x 0.2 s | none |
| Lick's Ice Cream | 1 | 8 x 0.2 s | none |
| The Relax Motel | 1 | 4 x 0.2 s | none |
| Fountain of GenX (three kinds) | 1 | 5 x 0.2 s | none |
| Crazy Larry's Family Flea Market | 2 | 8 x 0.2 s | none |
| Creamy Filling Consortium | 2 | 5 x 0.2 s | none |
| Cloth Dyeing Facility | 1 | 10 x 0.2 s | 10 to 12 s |
| Factory | 1 | 8 x 0.2 s | about 5 s |
| Sludge Field (two kinds) | 1 | 5 x 0.2 s | none |
| Salvage Yard | 1 | 25 x 0.2 s, twice | 10 s |
| Wind Mill (the power plant) | 1 | 6 x 0.1 s | none |
| Windmill (the farm's) | 1 | 3 x 0.2 s | none |
| Fusion Power Plant | 1 | 13 x 0.2 s | none |
| Desalinization Plant | 1 | 6 x 0.2 s | none |
| Toxic Waste Conversion Plant | 2 | 9 x 0.2 s | none |
| Space Port | 2 | 6 x 0.5 s; 20 x 0.2 s | none; 5 to 7 s |
| Stadium | 5 | 18 x 0.2 s | 10 to 12 s |
| Casino Row | 6 | 14 x 0.2 s | none |
| Theme Park (four pieces) | 1 or 2 | 6, 13 or 20 x 0.2 s | none or about 5 s |
| Science Center | 1 | 20 x 0.6 s, 18 x 0.4 s, 38 x 0.2 s | none |
| Military Base (four pieces) | 1 or 2 | 2 to 20 x 0.2 or 0.3 s | none to 15 s |
| University | 1 | 16 x 0.2 s | 15 s before, 30 s after |
| Winter Wonderland, Haunted House | 1 | by date | |
| Asian set: DePalma Savings Bank, Flea Market, Stadium, Windmill, Meek Cr., Elm St. | 1 | | |
| European set: Ike's House, Windmill, Barn | 1 | | |

Two slips in the game's own data, found by `checkparts`: one of the Science Center's runs goes two entries past the
end of its zoom's pictures, into the next zoom's, and one seasonal filler names an entry of another zoom. The port
passes over an entry drawn at another scale than its building and keeps the picture before it.

### A lead for smoke

The five tables that hold smoke and steam (`0xfc` and the four power-plant plumes `0x484e`, `0x484f`, `0x4850`,
`0x4854`) carry scripts as well, written with `DA` and `W`: the game's own order and timing for each puff, with `R`
choosing between several ways through. The ordinary smoke waits 200 between pictures, the plumes 100 after a wait of
one to two seconds, the last plume 300. The port times smoke from the longplay instead (a picture every 0.24 to 0.27
s, `SMOKE_STEP` in `motion/rules.js`); the scripts are parsed (the table's `scripts`) and not used for smoke.

## How the port draws them

- `formats/tables.js`: `parseTail` reads the whole second block (lists of scripts, then the `Sprite` texts);
  `parseScript` turns a script into steps. `Assets.whole()` (`assets/assets.js`) names "this picture with these parts
  set in" and `Assets.sprite()` builds it, so anything that asks for a building's picture gets a whole building. A
  part may reach outside its building's picture (the Wind Mill's sails, a few shop signs, the holiday fillers): the
  picture with its parts set in grows to hold them (`Assets.joined`).
- `render/`: a building with parts is given the whole picture (each part showing its first picture), which is what
  the still view, the Node renderer, the Query window's picture, the Query tint while nothing moves, the building
  list and hit-testing
  use. `runPart` (`render/moving-parts.js`) runs a script to a moment in time. For the page while things move, the
  renderer can leave the gaps open, `Scene.parts()` (`render/scene-draw.js`) says which picture every part in view
  shows now, and `paintParts()` paints them into the frame: hidden behind whatever stands in front, with the grid's
  lines and the soft edges of things in front drawn over them again, so that the frame is the picture the scene would
  have drawn with that part in place.
- `app/draw.js`: parts are painted thirty times a second before the cars and the smoke, in real time whatever the
  clock is doing, like everything else that moves. With Movement off every part shows its first picture.
- The holiday records that `Occupant/HOLIDAYF.IXF` gives three fillers (`HOLIDAY-NOTES.md`) have scripts too, with
  parts that reach outside the filler's picture; they are drawn, all year, as the game does.
- `app/draw.js`: while things move, the Query tool's tint on a building with parts is its picture with the gaps,
  tinted, and each part as it shows that moment, tinted too, so that the parts go on moving under the pointer.
- Checked by `checks/checkparts.mjs` and `tests/parts.mjs`.

## Left open

- A part starts again from its first step when the view is turned or zoomed (each of the twelve pictures has its own
  script, and they are not all alike). What the game does is not known: its scripts are read in `SIMSPR.DLL`, and
  the code that runs them as the view is drawn was not found (nor by
  [`re/analysis/SIMSPR.md`](https://github.com/nanofives/sc3kre/blob/8004598/re/analysis/SIMSPR.md), which names the
  `VIEW-Iso-Anim` label without a body), and no recording looked at turns the view with a moving part in sight.
- `P` is run as `S`; `WR` is a reading (above).
