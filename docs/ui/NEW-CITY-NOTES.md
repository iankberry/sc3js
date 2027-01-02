# Start New City: the New City Options window and the Terrain Edit screen

The game page does what the game does to start a new city: the menu's Start New City opens **New City Options**; its
tick shows "Loading..." while a new city is made; the **Terrain Edit** screen shows the whole new map with its panel
at the right; **Accept this Terrain** puts the frame up as for a city loaded, with the game's tip. This note says
where each part comes from. Anything marked **an estimate** is the port's.

**Sources.** "the film" is Longplay #1: part 1 from 4:30 (the window) and from 12:00 (Terrain Edit), at 1920 x 1080,
nothing stretched. "SIMUI", "SIMDIRT", "SIMMISC" and "SIMCITY" are the game's DLLs. The words are SC3StringsWindow
(`NEW_TEXT`) and SEStringsUI (`SCHEME_TEXT`). The checks and tests name them by number and never quote them.

## Modules

| Module | What |
|---|---|
| `src/city/terrain-generator.js`     | The game's ground generator (SIMDIRT), ported step by step with its own random numbers |
| `src/city/new-city.js`     | A blank city file of any of the four sizes, made from a terrain of the player's folder |
| `src/game/start/new-city-layout.js` | Both screens as data: every measure, picture and word, and the rules for the features and sliders |
| `src/game/start/new-city-window.js` | The New City Options window |
| `src/game/start/terrain-edit.js` | "Loading...", the Terrain Edit panel, Re-Generate, Accept |
| `src/gameui/controls.js` `EditField`     | A field you type into: a caret, the words chosen on Tab, a limit on length |
| `src/gameui/desk.js` `focus`, `key()`     | The keys go to the field last clicked; Tab moves on, Enter does what the window's `enter` says |
| `checks/checknewcity.mjs`     | The generator, the patterns, cities of every size, the features (no browser) |
| `tests/game-newcity.mjs`     | The whole way through on the page |

## The generator (SIMDIRT)

`cISC3DirtGenerator`, vtable `0x10020be8`, Generate is slot 7 at `0x10017c2d`. Every step is ported from the code
and carries its address in `terrain-generator.js`:

- the random numbers `0x10025bc0` (`0x1001bb6b` next; `0x1001bba8`, `0x1001bc23`, `0x1001bc58`, `0x1001bca4`
  ranges; `0x1001bd1b` fractions from the second number, `0x1001bcd9`)
- the 5 x 5 control grid by feature (tables `0x10024858`, `0x10024878`, `0x10024898`), then heights by halving
  (`0x10017a09`, `0x10017a69`, `0x100177b7`)
- the land pressed by difficulty (`0x10017af6`; divisors at `0x10024828`: easy 12, 6, 3 in even steps; medium
  10, 5, 3; hard 6, 3, 2). Easy is flattest
- coast shelves `0x100185c8`; a river along a curve `0x100187da` (1,024 points, `0x10018c30`; the bed carved
  `0x10018b57`); salt water in from each coast `0x100181d6`; trees in round clumps `0x10018427`

What the window's tick asks for first (SIMUI `0x1005eb40`): hills, water and trees of 64 each, a lake and a
river (`FIRST_TERRAIN`). The same seed gives the same map as the game's generator would. A map's corners run in
rows `i` of `j`, as the file keeps them; corner (i, j) is the page's x = N - i, y = j.

## The city file

The game makes a new city in its own memory. A web page cannot do that, so a city file is laid out again from
one of the player's terrains (`Cities/Terrains/*.sct`, which the game's terrain editor saved). Each of the 39
objects is re-laid for the size asked for: planes of so many bytes a tile, the shuffled lists of tiles the
simulator walks, and the parts that do not grow with the map, which are carried over. These rules were read from
the files of 256 and 192 tiles and checked against one of 128. `checknewcity` checks every terrain laid out at
its own size, and 256 laid out at 192. Then come the record card (name, mayor, start year, the two switches;
read at SIMCITY `0x1000351e`, a new city's made at `0x10003b8b`), the kind entry (3, a city), the chosen sets,
the date, the funds and the neighbours.

- **The list of records**: the 8-byte head (how many records, where the list starts) and the list at the end, each
  record where it stands once the objects are laid out for the size; without them, with the terrain's old list
  copied, the game's loader very probably could not open such a city. The rules for records inside an object are in
  `INNER_RECORDS`; the reasons in `docs/reviews/ROUND-TRIP-NOTES.md`.
- **Sizes** 64, 128, 192, 256 (Miniature, Small, Medium, Large: SIMUI `0x1005eb40`). Beyond the game, with
  "Larger maps" switched on: a fifth, Huge, at `[108, 279]` under Large, and its slider beside the two tick boxes,
  for 512 to 1,024 tiles (`docs/formats/BIG-MAPS-NOTES.md`). The generator halves the ground once more past 512
  tiles and cuts a river along four times the points.
- **Funds** easy §50,000, medium §20,000, hard §10,000 as a loan. The game sets hard's funds to 0 and takes a
  §10,000 loan (SIMCITY `0x10003dfb` to `0x10003e2b`). The page does the same (`hardLoan` in
  `sim/city-hall/year-end.js`; see `docs/systems/YEAR-END-NOTES.md`).
- **Date** 1 January of the start year, in the card and in the clock's lists.
- **Neighbours** (SIMMISC `0x10016678`): four, names from SC3StringsSim 0x29 to 0x4c and mayors 2 to 0x25, all
  different; 2,000 + up to 12,999 people; on land unless the middle of that edge is water.
- **Salt water**: a square of 2 x 2 tiles is salt where the corner in its middle is (**an estimate** of how the
  game fills the pollution layer's salt bit).
- **Shuffled tile lists**: shuffled with the page's own random numbers, not the game's (**an estimate**: the
  game's exact shuffle was not traced).
- **Timers** (object 34): one field scaled by the map's area (**an estimate**).
- **The Load window's record**: the map's picture is drawn in our own colours (**an estimate**).

## New City Options

On film the window is 639 x 368, centred (corner (640, 356) of 1920 x 1080). It has the usual title plate and no
strip down the left. It has plates of its own instead: a strip (4, 39, 10 x 287), a divider (218, 39, 10 x 287)
and a plate along the bottom, 34 tall. Every label and control is in `NEW_AT`. Labels are main9 and were read
from the glyphs to a pixel.

- **Names**: "New City" (0x282) and "Defacto" (0x281). These are SIMUI `0x1005bcb8`'s defaults. As in a Windows
  field, the name is chosen when the window opens and the first key replaces it. A name is cut at 0x7f letters (the
  card's limit).
- **Difficulty** 0x22b with Easy 0x22c, Medium 0x22d, Hard 0x22e, each with its money in the game's §.
  **Start Date** 0x22f with 1900, 1950 and 2000. **City Size** 0x233 with 0x2ce, 0x234, 0x2d3, 0x235.
  **Disasters** 0x21d and **Auto Budget** 0x21e.
- What is chosen when it opens (easy, 1900, Large, both ticks on, the game's own sets) is **an estimate**. The
  film shows the player's own choices.
- **Choosers** (`CitySchemeUI`, file 85535958): five landscapes 0x1001-0x1005 (43 x 29), five tree sets
  0x2001-0x2005 (39 x 45) and three building sets 0x3001-0x3003 (47 x 44). Each strip holds four states:
  disabled, plain, chosen (the glow) and under the pointer. Their order and set ids are the game's list of
  schemes.
- **The picture of the city to be** uses GAME_UI.DAT groups. The ground is 3fc0-3fc4 (191 x 184, its own anchor (96,
  92) placed on (540, 184)). Trees are 3fbb, 3fbc, 3fbe, 3fc6 and 3fc7 (86 x 132) and buildings 3fba/3fbd/3fbf (130 x
  97), each with its shadow in the next group. Draw order: right tree, building, left tree. The tree sets keep
  different anchors (72 to 26) though their pictures stand on the same spot. Only the third set's (96, 96) fits the
  film, so it is used for all five (**an estimate**). The magenta round a building's edge is the see-through colour.
- **User-Made Buildings** (0x2b) with **Select** (0x2f) on its blue plate: Select (sound 146) opens the game's
  Building Replacement Manager (SIMUI 0x1005e3a1, its button 0x2552485a; `docs/systems/CUSTOMIZE-NOTES.md`):
  on the open city's set in City Options, on a set of the new city's own in New City Options.
- **The tick** is at (589, 331). Enter does the same from a field.

## Terrain Edit

The panel is TerrEdit #2 of file 22DEC90F (172 x 480): at the right edge of the screen, in the middle of its
height, with no frame. Its title is "Terrain Edit" (0x2ca) in title12. "Pick Features:" (0x2cb) and "Adjust
Parameters:" (0x2cc) are centred in main9. The whole map is shown at the smallest zoom on the slate the game
shows beyond a map's edge.

- **Pick Features** (124 x 62 at (29, 54)). The middle's pictures: 1 plain, 4 lake, 6 and 7 the two rivers,
  0x11 the mountain. The coasts: f top left, d top right, e bottom right, 0x10 bottom left. The outlines under
  the pointer: 8 for the middle, 9/a/b/c for the edges. Which part a point is on is read from picture 0x12, whose
  parts are red, yellow, green, cyan and blue. A coast edge toggles. A click on the middle goes plain, lake,
  river, river, mountain, in that order (**an estimate**). Until the middle is clicked, the first terrain's lake
  and river stand, and the picture shows the lake, as on film.
- **Edges and the turned view.** Each side of the picture names the map's edge that is on that side of the screen
  as the view is turned. A river across the screen keeps crossing the screen.
- **The sliders** use the kit's knob on the panel's own tracks (x 56, 89, 122; knob top 179 to 241). They set
  hills, water and trees from 0 to 255. Top is most (**an estimate**; the film shows the knobs moved, not their
  ends).
- **Re-Generate Terrain** (strip 3, 154 x 55, words 0x254) makes new ground with a new seed from the features and
  sliders. Picking a feature or moving a slider does nothing until then (**an estimate**).
- **Zoom** 0x13/0x14 and **turn** 0x15/0x16 (four states, 20 wide). The **compass** is 0x1d-0x20; which turn
  shows which picture is **an estimate**.
- **The six tools** (0x17-0x1c, 41 x 40) pick up the game's Lower, Raise and Level Terrain, Trees, Place Water
  and the bulldozer (the Landscape menu's tools, `edit/terrain.js`). While the panel is up, they cost nothing.
  The game has terrain-editor variants of these commands (SIMDIRT `0x10017245`: 0x02e76439, 0x22e7644e,
  0x42e76444). They are not mapped, and the ordinary tools stand in for them.
- **Tips.** The panel's builder (SIMUI `0x1005fd80`) gives its ten small buttons a tip each from SC3StringsGUI
  (`0x100604e6`, table `0x225872fe`): Zoom In 0xa, Zoom Out 0xb, Rotate Clockwise 0x92 (the left turn button, 0x15),
  Rotate Counter Clockwise 0x93 (the right one, 0x16), Lower Terrain 0x18, Raise Terrain 0x19, Level Terrain 0x1a,
  Plant Trees 0x16, Create Surface Water 0x17, Demolish 0x1b. The two long buttons and the sliders get none. The left
  turn button calls the view's `+0x2c`, the right one `+0x30`; the small map's left button's tip says
  counterclockwise, so the page turns the panel's left button the other way from the small map's (**an estimate**
  from the words; the view's two methods were not followed). Its click handler (`0x100607ab`) also shows the panel's
  Lower, Raise and Level buttons send the terrain editor's own commands (0x02e76439, 0x22e7644e, 0x42e76444), and
  Trees, Water and Demolish the ordinary ones.
- **Accept this Terrain** (strip 5, words 0x2cd): the panel goes, tools cost money again, and the city is shown
  as a loaded city is, with the frame and the tip.

## What the difficulty does

The difficulty does three things in the game, and the page does all three:

1. **The starting funds**: §50,000, §20,000 or §10,000 (SIMUI `0x1005bbd5`).
2. **Hard's loan**: on Hard the funds are lent. The New City window sets the city's "funds are debt" switch, and
   the city starts with nothing and borrows the money (SIMCITY `0x10003dfb`).
3. **How flat the land is**: the terrain generator is given the difficulty and presses the land (SIMDIRT
   `0x10017af6`, see "The generator" above).

Nothing else in the game reads it. The difficulty goes from the New City window's object (SIMINIT vtable
`0x1002f940`, field `0x54`, GetDifficulty at slot `0x64`) to the city: `cISC3City::SetDifficulty` (vtable
`0x10013260` slot `0xb4`, SIMCITY `0x100071c4`) keeps it at city `+0x30`. This is how that was checked:

- **The getter's callers.** `cISC3City::GetDifficulty` (slot `0xb0`, `0x100071c0`) takes no arguments. Every
  indirect call through slot `0xb0` in every module the game ships was found: the 30 DLLs and SC3U.exe, about 140
  sites, including calls through a register loaded from `+0xb0`. None of the calls with no arguments is made on
  the city. They are made on map objects (their size), on a date object, on sound objects and on the windows' own
  objects. The starter-town path (SIMINIT, about line 9003 of the decompile) only sets the difficulty, as a new
  city does.
- **The city itself.** In SIMCITY.DLL only three places touch `+0x30`: the constructor (zero), the getter and the
  setter.
- **Saving and loading.** The city's load (`0x1000351e`) never calls SetDifficulty. The simulator record's
  numbers go to the map's set-up (`0x10003ea6`) and to the date. The save writes nothing from `+0x30` either. So
  a city that is saved and opened again has difficulty 0, and the game plays on the same as before. That is
  more proof that nothing depends on it.

The port keeps `city.newCity.difficulty` only for Hard's loan, once, as the city starts. That matches the game:
the game's loan is keyed on the "funds are debt" switch, and its New City window turns that switch on for Hard
alone.

## From the Settings menu

The Settings menu's New City button (`MenuItem.INI` 0x10009004) sends 0xe3270fe9, with no list under it. The small
list mark on its picture is part of the art. The button opens the same New City Options window over the running
city.

- If the city has changes, the game's save question comes first, as it does before Load. This is an **estimate**:
  the question the game asks here was not read.
- While the window is up the city waits, as it does for the game's other windows. This is also an **estimate**.
- The window's X leaves the city open.
- The tick puts the city away and opens Terrain Edit on the new one.

## Starter Town Options and Real City Terrain Options

Picking a starter town or a terrain opens this window in its third or fourth mode before the file loads.

- **The load loop** (SIMINIT `0x10009a95`) goes by the command. Load Starter Town (`0x63172b74`) and Load Real City
  Terrain (`0x23172af2`) call `0x1000985b(file, 0 or 1)`. That sends City Options' command `0x855a2dc4` with mode 2
  (starter town) or 3 (terrain); the SIMUI handler is `0x10011bc5`, reached by the factory case at `0x10012192`.
  Load City (`0x83172ad7`) loads at once; Load Scenario is `0xa42c7725`. The port opens the window whichever folder
  the file was picked from, as the game goes by the command.
- **What the window shows.** The builder (`0x1005b6f4`, flags at `0x1005b842` to `0x1005b862`) shows the difficulty
  in modes 1 to 3, the start date in modes 1 and 3, the size in mode 1 only. In modes 1 to 3 the names start as New
  City's (texts 0x282 and 0x281), and the other choices start from the preferences.
- **The titles** are texts 0x2d9 "Starter Town Options" and 0x2da "Real City Terrain Options" of
  `sc3stringswindow`. This is an **estimate**: no code was seen naming them, but they say what the modes are.
- **The tick** copies the window's choices into a settings object (ctor `0x1000bdc3`) and loads the file with it
  (`0x10008bf8(file, settings)`). After the load the loader puts them on the city (`0x10009074` to `0x100091a4`):
  - the date, for a terrain only (city `+0x1f0`): the port starts it on 1 January of the year chosen, founded that
    year;
  - the city's name (`+0x7c`) and the mayor's (`+0x8c`);
  - the difficulty (`+0xb4`) and its start money through the funds object, with the loan path when the settings'
    `+0x50` is 1. The port gives the difficulty's money and, on Hard, borrows it as a new city does
    (`sim/city-hall/year-end.js` `hardLoan`). A starter town's own §20,000 gives way to the difficulty's.
  - the two switches (`+0x94`, `+0x9c`).
- **The sets chosen are lost.** The tick puts them on the game's scheme (SIMUI `0x10011d21`, `SetCityScheme`), but
  the load that follows starts again from the scheme's defaults and takes the file's record of sets where it has
  one (SIMINIT `0x10009e1f`). The defaults (`+0x1c`, `+0x30`, `+0x54`) are only ever 0. So a starter town (no record)
  opens with the game's own sets and a terrain with its own, whatever the choosers said. The port does the same:
  the choosers are shown and change nothing.
- **The X** brings the Load window back. This is an **estimate**: the loop was read only as far as that it asks
  again.
- The city opens under the name chosen, with changes the file has not (`state.unsaved`, ours).

Code: `city/new-city.js` `applyStartChoices`, `game/files/file-commands.js` `pickedFor`, `game/start/new-city-window.js`
modes `starter` and `terrain`. Checks: `checkstartoptions` (every starter town and terrain), `game-opening` section 9.

## Not built

- Auto Budget is kept in the city's card and does nothing: the page has no automatic budget. The Disasters switch
  decides whether disasters come by themselves ([`EMERGENCY-NOTES.md`](EMERGENCY-NOTES.md)).
