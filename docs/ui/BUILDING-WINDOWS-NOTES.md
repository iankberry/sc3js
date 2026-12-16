# The building windows

The game's five building windows on the game page: Select a Power Plant, Select A Water Building, Select a Waste
Management Building, Select a Landmark Building and Rewards & Opportunities. Each lists what may be built now, shows
the chosen building's picture, name, price and figure and what the game says of it, and its tick puts the building
in hand. The lists go by the years of invention of the simulation (`docs/systems/INVENTION-NOTES.md`). This note
says where every number came from. The window kit is in [`GAME-PAGE-NOTES.md`](GAME-PAGE-NOTES.md).

**Sources.** "the film" is Longplay #1 (the game at 1920 x 1080, one film pixel a game pixel) and Longplay #3 (the
same size, a little softer and a pixel off). About sixty frames with one of the windows up were measured by setting
the game's own letters and pictures against them; a place given below is good to the pixel on Longplay #1. "the
code" is the game's own program, read with objdump, and sc3kre's notes on the same build
([`re/analysis/CIVIC_REWARD.md`](https://github.com/nanofives/sc3kre/blob/8004598/re/analysis/CIVIC_REWARD.md),
`LANDMARK_LOCKS.md`, `LANDMARK_SELECTOR.md`). Anything marked **an estimate** is the port's.

## One window in five guises

In the game the five are one window (SIMUI.DLL `0x10067620`). The toolbar's five buttons all send the command
`0xe2ed3560` (`MenuItem.INI`), each with a parameter that says which list is wanted, and the advisers fill the
list.

| Window | Button | Parameter | Title | Line when empty |
|---|---|---|---|---|
| Select a Power Plant | Utilities, `5002` | `0x62e925a2` | 0x01 | 0x7a |
| Select A Water Building | Utilities, `5009` | `0xe2e92527` | 0x1d | 0x7b |
| Select a Waste Management Building | Utilities, `500a` | `0xc2f291a9` | 0x75 | 0x79 |
| Select a Landmark Building | the Civic menu, `6008` | `0x22e92581` | 0x44 | 0x77 |
| Rewards & Opportunities | the Civic menu, `6009` | `0x62e92553` | 0x2a | 0x6e |

The texts are in `SC3StringsBldCatalog.IXF` (105 texts), with fifteen more for the second edition's landmarks in
`SC3StringsBldCatalog_2.IXF` and the two holiday buildings' in `SC3StringsBldCatalog_Holidays.IXF`; the page
reads all three with the interface's other tables (`gameui/art.js`). A building's property `0x7c` names its text
as [type, group, number]: group `0x62e69238` is the first table (and the holiday file), `0x1a15d9ee` the second.

## What each window lists (`game/buildings/building-lists.js`)

- **Power, water, waste.** What the adviser's list has made available, in the order of the adviser's file
  (`Advisor-Utilities.ini` `[POWER_BUILDINGS]`, `[WATER_BUILDINGS]`; `Advisor-Environment.ini`
  `[GARBAGE_BUILDINGS]`), the nuclear plant left out while the Nuclear Free Zone is in force (SIMADV
  `0x1001c69c`, `0x10011590`). Every list on film has this order: Coal, Oil, Gas, Nuclear, Wind Mill, Solar,
  Microwave, Fusion (seven lists from 1960 to 2060, the nuclear plant missing from the later ones of a city that
  banned it); Pumping Station, Water Tower, Water Treatment Plant, Desalinization Plant; Recycling Center,
  Incinerator, Waste to Energy Incinerator. The building is the first of its kind in the catalogue.
- **Rewards.** Every reward and business deal that is unlocked and not standing (SIMADV `0x1000b1dd`), in the
  order of the kinds' numbers. The game keeps them in a map by kind; all thirteen bundled cities with a saved
  record have that order, and so do all nineteen lists read on film (Stock Exchange, Mayor's House, Defense
  Contractor, Medical Research Center, Science Center, Geyser Park, Performing Arts Center, Country Club,
  Stadium, Winter Wonderland Park; City Hall before County Courthouse before Lighthouse; Space Port before Theme
  Park).
- **Landmarks.** Every one, in the order of the buildings' own numbers: the film's lists (San Francisco City
  Hall, Alcatraz Complex East, Bank of America, Coit Tower, Lincoln Center, Palace of Fine Arts ... and forty
  more rows read in four other places) are this order row for row. One that stands in the city is listed faint
  and cannot be chosen (SIMADV `0x1000b0dd`, SIMUI `0x10068abd`). **There is no limit of ten landmarks**: the
  table has texts for one (0x6f, 0x7d), but no code of the game asks for them, the list has no counter, and
  nothing else refuses an eleventh. The rule is one of each, and one knocked down can be built again. (Seoul,
  Korea among the bundled cities has eleven.)

**What the film's game has more.** The player of Longplay #3 had about 156 landmarks (the copy read here has 103)
and a few names differ by a letter ("Fernsehturm 2" for the files' "Fernseeturm 2", "Winter Wonderland Park" for
"Winter Wonderland"): another edition's building files. The page shows what the folder it reads holds.

## The lines under the picture

| Line | What it says | From |
|---|---|---|
| Name | the building's name, never cut | the building's own (property 0x64) |
| Second line | the price, or for a landmark its city | `SC3StringsWindow` 0x60 and the price; the building's text (0x7c) |
| Figure | what a plant, pump or burner gives | texts 3, 4 and 0x71 of the first table |
| Words | the description; for a landmark that stands, text 0x70 | the building's text (0x7c) |

- **The price** is written with the dollar sign, which the game's font draws as its own sign for money, and
  commas: `$8,500`. It is what the tool then takes (`SC3BudgetLayer`'s price for the kind). **A building that is
  free has no price line**: on film eight rewards show none (University, Performing Arts Center, Stock Exchange,
  Mayor's House, County Courthouse, City Hall, Historic Statue, Maximum Security Prison) and ten show one; the
  check holds the page to both lists. The words start at the same place either way.
- **The figure** has no commas: `7000` for the oil plant, `14000` microwave, `50000` fusion
  (`SC3PowerLayer.ini`), `1500` for a pumping station (`SC3WaterLayer.ini`; the tower's 600 and the
  desalinization plant's 5000 are never chosen on film). The treatment plant and the recycling center have no
  figure. **An incinerator's figure is three times its setting**: 4500 for `OptimalGarbageCap` 1500 and 5250 for
  the Waste to Energy plant's 1750, both read on film; where the three comes from was not read (**an estimate**
  that it is a plain factor).
- **A business deal's income is not shown.** The table has a label for it (0x78) and four "per month" texts, and
  the window has a third line for it on the price's row, but no list ever fills it (the property it reads,
  `0x3091993`, occurs nowhere else in the game): the film's prison shows its name, an empty row and its words.
  The table's own "Cost: %s" (text 2) is unused too; the game builds the line from `SC3StringsWindow` 0x60.
- **A landmark** shows its city where a price would be and no words. One that stands says so (text 0x70) in the
  window's middle where the words would start, its three lines in the label's lighter colour, and the tick is
  grey.

## The layout (`game/buildings/building-layout.js`)

All five are the same: 370 x 412. Places are from the window's top left corner.

| What | Where | Notes |
|---|---|---|
| Title | (8, 8), TITLE12 | the kit's plate; the X at (339, 7) |
| Strip and band | strip columns 4 to 11 down to row 406; band rows 225 to 232 across | the plate's blue with its line, joined; the strip's blue ends on row 406 with its line on 407, as the kit's does |
| Picture's box | (26, 38), 138 x 183, sunk | face 136 x 181, flat: **no blueprint picture** (the two in `SYS.IXF` are not used here) |
| Label | (175, 40), MAIN9 | text 0x76, in a lighter colour than the rest |
| List | (173, 56), 166 x 164 | rows of 14 in MAIN9, the words 2 in; eleven show |
| Scroll bar | (346, 56), 16 wide, as tall as the list | only with more than eleven rows; the list is then 170 wide |
| Name | (28, 248) | MAIN9, as everything below |
| Second line | (28, 262) | |
| Figure | (180, 262) | starts there whatever its length |
| Words | (52, 290), lines 14 apart, at most 254 wide | "Already Placed" centred on the window at the same height |
| Tick | (318, 370) | 10 from the right and the bottom; no Cancel; the plate's lighter line runs round its blue square, a pixel out ((317, 369), 44 x 34) |

- **The picture** is the largest of the city's five zooms' that fits the face, as in Query, centred in
  the rectangle the code gives the picture ((26, 38), 136 x 182) with halves rounded down: the oil plant, 128 x
  167, stands at (30, 45) on film and on the page. Nineteen pictures were measured on film and all sit on that
  centre. A building of several pieces (the University) shows one piece.
- **The chosen row's bar** fills the row from edge to edge of the face and is `#5a59ff`, lighter than the blue
  of a file list (`#0000ff`); its words are white. A row that cannot be chosen is `#7d81b5` in the code
  (`#7b82b5` in the screen's colours), also when it is the chosen one.
- **A name too long for the list** is cut and ended with three full stops, so that those fit as well:
  "Waste to Energy Inciner..." in the plain list (162 of room) and "American Museum of Nat..." in the one with a
  scroll bar (166). The check finds both cuts from the font.
- **The scroll bar** stands 3 right of the list, with the kit's arrows and a thumb of 16 that runs between them
  (top at 72 with the list at its start, 188 at its end; the film's eight thumbs are on that line).
- **The description** wraps where a line would pass 254: the oil plant's words come out in the film's three
  lines of 250, 227 and 243 (checked). Two spaces after a full stop are kept.

**Laid over the film.** The page's window in the film's state (same rows, same choice) was set against six
frames pixel for pixel: power, water, waste and rewards from the first play-through, the landmarks and a placed
landmark from the third. In the first four nothing is displaced: every picture, every line's first and last
column, the cuts and the wraps are the film's, and the flat colours agree with the film's medians to within the
video's blur (plate, strip, band, the faces, the bar, the label), the strip's last row and the line round the
tick's square included. The third play-through's frames are softer and stand a pixel left; with that taken out they
agree too. With the list scrolled four rows its thumb stands 2 pixels higher than the page's, which would fit a
longer list on that film (about 156 landmarks against the 103 this copy of the game has; landmarks added to that
player's game, perhaps). That is not settled.

**Estimates.** The hue of a placed landmark's letters on the chosen bar (their brightness is the film's; the
video blurs the hue).
Where the window first opens: on film it stands at (641, 201) of 1920 x 1080 in every frame, but the game
keeps where the player left it, so that may not be where it first comes (the code that places it with nothing
kept, `0x10069636`, was not read); the page opens it at the same share of the room at every screen size. What
the window shows with nothing to list: the code loads
the empty-list line into the list, where the page shows it as a row that cannot be chosen, cut like any other;
the page also sets it out whole where a name goes, so that it can be read, and greys the tick. That a second
click within half a second stands for the tick (the code has a double click do so, except on a faint row). That
the toolbar's button shows as down while a building from its window is in hand.

## Behaviour

- **A row is always chosen** when a window opens, unless there is nothing to list. The filler of the list ends by
  choosing the first row (SIMUI `0x10068603`, the call at `0x10069015`); the window then looks up the row it was last
  left on, one for each of the five, and chooses that, or the last row where the list is shorter now (`0x100682ea` to
  `0x100683b3`). It is the row's number that is kept, not the building: on film Rewards & Opportunities, left on its
  second row, opens on whatever is second the next time. Put away by the tick, the X or Esc alike, the window writes
  down its row and its place (`0x100683ee`), in the game's preferences (a block of 0x20 bytes: a flag, x, y and the
  five rows, record `0x633350da` of `SC3.cfg`), so they outlast the city and the sitting. Both play-throughs open
  their first power window on the second row for that reason: the game had been played before. On film every first
  frame of a window has its bar, picture, name, price and words, with the pointer still on the toolbar. The page does
  the same (`rowOpenedOn` in `game/buildings/building-lists.js`) and keeps the rows and the place with its settings in
  the browser (`buildingRow`, `buildingAt` in `app/settings.js`).
- **The clock waits** while a window is up (the game pauses the city without showing it paused: the date stands
  still on film and the speed's lights do not change). `app/clock.js` has a `waits` the game page sets; no day
  passes and no fire spreads meanwhile. The city behind is not dimmed.
- **The tick** (or a second click on a row) puts the building in hand with the game's pointer for it (`power
  plant cursor`, `water pumping station cursor`, `water tower pump cursor`, `water treatment cursor`,
  `desalinization cursor`, `recycling center cursor`, `incinerator cursor`, `waste to energy cursor`, `landmarks
  cursor`, `rewards cursor`, `stadium cursor`; which pointer goes with which building is by the files' names, **an
  estimate**). A power plant, pump or burner stays in hand after it is built; **a landmark or a reward is put
  away once it stands** (the code builds those with a tool for one building). Esc or the X builds nothing.
- The tools' own rules are unchanged: the price, the ground, a reward not on offer and a landmark already placed
  are the editor's and the simulation's (`edit/land.js`, `sim/city-hall/rewards.js`).

## A copy of the game kept in the browser

Where a browser hands a page a folder's files but not the folder (Safari, Firefox), the pages keep a copy of the
files they read. A copy made before the pages came to read a file lacks it: a copy without the building windows'
three text tables, for one, brings the windows up with the port's own titles and without the game's label, price
line and descriptions. So the copy carries a number saying which set of files it holds (`COPY_HOLDS` in
`app/game-files.js`), and when the game page opens a copy with a lower number, or none, it still opens the game and
puts the start screen over it, which says to choose the game folder once more. `checks/checkui.mjs` counts the
interface's files, so that a change that reads a new one is told to raise the number.

## Modules

| File | What |
|---|---|
| `src/game/buildings/building-lists.js` | the five windows, their rows and what is said of a row (no page) |
| `src/game/buildings/building-layout.js` | the measures, the cut of a name, the picture's zoom and place (no page) |
| `src/game/buildings/building-window.js` | the window: its list with the scroll bar, the picture's box, the bands; `openBuildingWindow(kind)`, `wireBuildings()` |
| `src/game/frame/tools.js` | `takeBuilding` (a building from a window in hand, once or for good), `holding(command)` for the toolbar |
| `src/app/clock.js`     | `clock.waits` |
| `src/gameui/art.js`     | the three text tables |
| `checks/checkbuildings.mjs`     | lists, lines and measures against the film, every row of four cities (3 seconds) |
| `tests/game-buildings.mjs`     | the five windows in a browser, from the toolbar to the building standing |

Our settings window's Information page says whether the building windows' texts were read.

## Open and untried

- A reward or deal is on the list once the simulation has unlocked it: some the City Planner unlocks without asking,
  others a yes to a petitioner unlocks (`docs/systems/REWARDS-NOTES.md`, `PETITIONS-NOTES.md`).
- The game's keys for these five commands (Ctrl E, R, I, D, Y: [`FRAME-NOTES.md`](FRAME-NOTES.md), "The keys") go
  through the same commands and work; none was tried by hand against the game.
- The Water Tower's and the Desalinization Plant's figures, and the look of a window with nothing to list, are not
  on film.
