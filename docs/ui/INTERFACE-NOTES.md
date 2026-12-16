# The game's interface: where it is kept and how the game page is built from it

The game's interface is the title screen and menus, the frame round the city (the toolbar, the information bar, the
small map) and the windows that open during play (Query, Budget, Ordinances, Neighbors, the advisers and the rest).
This note says where the game keeps it, what is data and what is program, what the manual and the longplays give,
and how the port's game page is built from it. Each part of the page has a note of its own:

| Part | Note |
|---|---|
| The page, the decoders, the window kit, the screen, full screen, our settings window, Query's measurements | [`GAME-PAGE-NOTES.md`](GAME-PAGE-NOTES.md) |
| The toolbar, the information bar, the demand meter, the small map, pointers, tips, keys, sound on the page | [`FRAME-NOTES.md`](FRAME-NOTES.md) |
| The title, the main menu, Load, the box that fills, the tips window, Exit | [`OPENING-SCREENS-NOTES.md`](OPENING-SCREENS-NOTES.md) |
| The five building windows | [`BUILDING-WINDOWS-NOTES.md`](BUILDING-WINDOWS-NOTES.md) |
| Preferences and City Options; New City and Terrain Edit | [`PREFERENCES-NOTES.md`](PREFERENCES-NOTES.md), [`NEW-CITY-NOTES.md`](NEW-CITY-NOTES.md) |
| Cities kept in the browser; snapshots | [`CITY-LIBRARY-NOTES.md`](CITY-LIBRARY-NOTES.md), [`SNAPSHOTS-NOTES.md`](SNAPSHOTS-NOTES.md) |
| Meet; the Emergency menu | [`MEET-NOTES.md`](MEET-NOTES.md), [`EMERGENCY-NOTES.md`](EMERGENCY-NOTES.md) |
| Credits; languages; cheats | [`CREDITS-NOTES.md`](CREDITS-NOTES.md), [`LANGUAGES-NOTES.md`](LANGUAGES-NOTES.md), [`CHEATS-NOTES.md`](CHEATS-NOTES.md) |

The money windows, the data maps, the advisers, petitions, the ticker and the Query rows have notes of their own in
this folder.

Each part says where its facts come from: **the game's files** (read directly), **the game's code** (the
disassembly; most of it is sc3kre's reading ([nanofives/sc3kre](https://github.com/nanofives/sc3kre),
`re/analysis/`), which is the same build as ours so its addresses are ours; image base 0x10000000 for the DLLs,
0x00400000 for `SC3U.exe`), **the manual** (`docs/reviews/manual-index.md`), **the longplays** (`docs/video/`), or
**an estimate**.

## In short

- **The pictures are all there and all readable.** `game/Apps/Res/UI/Shared/` holds 14 files with 711 pictures:
  every toolbar button in its four states, the toolbar's and the information bar's frames, the main menu's
  background and its animated buttons, the window body, title plates, tick boxes, sliders and scroll bars, the
  advisers' faces in five moods, the petitioners, the pictures for news topics, the data maps' frames and colour
  keys. 710 of them are one 16-bit format and every one decodes.
- **The words are all there.** 68 string tables in `Apps/Res/Text/ENGLISH/` (8,083 strings): window titles and
  labels, tool names and tips, menu entries, messages, the news ticker, every adviser's and petitioner's text. The
  same tables exist in six more languages.
- **The fonts are there**: six bitmap fonts (`.FBF`) that between them draw every piece of text in the game.
- **The toolbar's whole tree is data.** `MenuItem.INI` in `SYS.PAK` lists the nine buttons, every submenu and
  sub-submenu, each button's picture, name and the command it sends. The keyboard shortcuts are a table too.
- **Where things sit inside a window is not data.** There is no layout file. Each window is built by its own
  routine in `SIMUI.DLL` with the positions written into the code. So a window's layout comes from the code, from
  frames of the real game (the longplays are the game at its own pixel size, so a window can be measured to the
  pixel), or both.
- **The game page is a second page, not a new skin on the viewer.** The viewer keeps its plain bar and panels and
  is where the simulation is tested. The game's interface is a page of its own on the same engine.
- **It is sharp on a Retina screen and fits any window.** Every game pixel is a whole block of screen pixels, never
  smoothed. The frame follows the game's own rule for a wide screen (the pieces keep their size and go to the
  edges), at any size and while the window is being resized; the opening screens, which the game leaves small in
  the middle of a black screen, are enlarged by a whole scale.
- **Full screen, and a settings window that is ours.** A key and a button put the page into full screen, which is
  how the game always ran. A plain window of the port's own, plainly not part of the game's look, holds the
  settings the game never had, a page of information about the running game, and a list of the cheats.

## Where the interface is (the game's files)

| Place | What |
|---|---|
| `Apps/Res/UI/Shared/*.IXF` | 14 files, 711 pictures (table below) |
| `Apps/Res/UI/Shared/Cursors/` | 96 pointers, each as a Windows `.cur` (32 x 32, with its hot spot) and a `.bmp` twin: one for every tool, the eight scroll arrows, wait, the dispatch markers |
| `Apps/Res/UI/Shared/MOVIES/INTRO.TGQ` | the intro film, 26 MB, 640 x 480, EA's TGQ format (not decoded; ffmpeg reads it) |
| `Apps/Res/Text/ENGLISH/*.IXF` | 68 string tables, 8,083 strings; the same files exist in six more languages ([`LANGUAGES-NOTES.md`](LANGUAGES-NOTES.md)) |
| `Apps/Res/Text/ENGLISH/*.FBF` | 8 bitmap font files (6 fonts and 2 for the load and save windows) |
| `Apps/Res/Hotkeys/ENGLISH.IXF` | the keyboard shortcuts: two text tables, 97 and 29 lines |
| `Apps/Sys/SYS.PAK` | `MenuItem.INI` (the toolbar), `SC3TickerData.ini` and two more ticker files, `Advisor-*.ini`, `AdvisorMoods.ini`, `Advisor-TopicGfxIDs.ini`, `PetitionerManager.ini`, `PetitionerExtraInfo.ini`, `SC3CityScheme.ini`, `SC3Newscast.INI` |
| `Apps/Res/Sound/Sfx/interface/`, `Shared/SYS/` | button clicks and window sounds (`docs/sound/WINDOW-SOUNDS-NOTES.md`) |
| `Apps/Res/Sprites/GAME_UI.DAT` | what the tools draw in the city view itself, read by both pages |
| `Apps/Res/BA/UI/`, `Apps/ScenarioCreator/` | the Building Architect's and the Scenario Creator's own interfaces: separate programs, not part of the port |

### The pictures

Every record is the picture format of `docs/formats/SPRITES-NOTES.md`: a 24-byte header (2, size, width, height, 7,
size) and RefPack'd 16-bit colour (`formats/ui-picture.js`; `tools/uiimage.py` in Python). One record of the 711 is
8-bit (format 3 in the header, in `DLG.IXF`) and is not decoded. Magenta is the see-through colour where a picture
is not a rectangle.

| File | Pictures | What they are |
|---|---|---|
| `MAIN.IXF` | 27 | The opening screens. The title picture for each edition (640 x 480; ours is "Unlimited"), the main menu's background (800 x 600), nine sheets of **eight frames** each (4 across, 2 down: eight menu buttons that animate under the pointer, and the Maxis logo), the SimCity logo. Two full sets: ids `0x2272...` and an older `0x0114...` |
| `02F78C6D_MainUI.ixf` | 112 | The frame round the city at 800 wide and up. 54 toolbar buttons (144 x 36: four states of 36 x 36), the toolbar's column and each open submenu as one picture (96 wide, 236 to 417 tall), the nine root buttons' small tabs (56 x 32), zoom, rotate and centre buttons for the small map, the small map's panel (160 x 94), the demand meter's frame (41 x 88), pause, play and the speed lights, the Query button |
| `00640480_MainUI.ixf` | 64 | The same for a 640 x 480 screen, with its own information bar (440 x 64) |
| `00800600_MainUI.ixf`, `01024768_MainUI.ixf` | 1, 4 | The information bar for 800 (600 x 56) and for 1024 and wider (824 x 64), and corner pieces |
| `SYS.IXF` | 84 | The window kit: the clouded body (one 256 x 256 tile), title plates, close box, OK and Cancel, arrows, tick box (8 frames), radio button (8 frames), slider track and knob, scroll bar (12 frames), drop-down arrow, the four message icons, two blueprint backgrounds (not used by the building windows: [`BUILDING-WINDOWS-NOTES.md`](BUILDING-WINDOWS-NOTES.md)), the llama of the tips window, play and stop |
| `22DEC92D_OtherCtrls.ixf`, `42DEC7D2_GonzoCtrls.ixf` | 7, 28 | More controls: pill buttons, round buttons, the volume steps, spinners |
| `000005E5_Maps.ixf` | 44 | View Data: a button for each data map, chart and graph page, the map panels' striped frames (356 x 189), colour keys, the compass |
| `52DB60A0_Advisors.ixf` | 201 | 18 advisers (7 in the first set, 4 and 7 in two more sets, probably for the other building styles: an estimate), each in **5 moods**, each mood a strip of 5 frames of 92 x 115 (the face blinks and shifts); a small 45 x 56 head for each; 21 petitioners (92 x 115) |
| `831D112B_AdvTopics.ixf` | 83 | The picture beside a news topic or briefing (118 x 110); `Advisor-TopicGfxIDs.ini` says which topic uses which |
| `22DEC90F_TerrEdit.ixf` | 32 | The terrain editor: its side panel (172 x 480), the four edge toggles, the centre choices, the bottom bar |
| `85535958_CitySchemeUI.ixf` | 13 | The choosers for the look of the land, the trees and the buildings in New City |
| `DLG.IXF` | 11 | Pictures for the New City and Load windows (two of 464 x 350), the SimCity logo button |

A button with four frames uses them in the order sc3kre saw in the running game (`UI_STYLE.md`, "Game bitmaps"):
**0 disabled, 1 normal, 2 pressed, 3 under the pointer**. A tick box or radio button has eight (on and off, each
normal, under the pointer, pressed, disabled); a scroll bar twelve ([`GAME-PAGE-NOTES.md`](GAME-PAGE-NOTES.md),
"The files, as read").

**A toolbar button's picture has the button's own number.** Picture `0x00002001` in `02F78C6D_MainUI.ixf` belongs
to button `0x00002001` in `MenuItem.INI` (Place Trees), and so on: all 54 buttons of the second level have a picture
of their number, and no 144 x 36 picture is left over (`checks/checkui.mjs`). The nine root buttons use the pictures
`0x100N0001` and `0x100N0005` (the tab) and `0x100N0003` (the column with that submenu open), N from 1 to 9. The 46
entries of the third level (the three densities, the parks, the nine disasters and so on) have no picture: those
menus are lists of words, measured from the film ([`FRAME-NOTES.md`](FRAME-NOTES.md), "The toolbar column").

### The toolbar (`MenuItem.INI`, the game's files)

Four sections:

- `[SC3MenuItemInfo]`, 90 lines: a command, the string that names it (table and number), whether it sends a
  command or a message, and the number it sends.
- `[SC3MenuBtnDefs]`, 109 lines: a button, its command, and the submenu it opens (if any).
- `[SC3MenuDescs]`, 21 lines: a menu and its buttons in order. The root has nine; Landscape 6, Zone 8,
  Transportation 7, Utilities 6, Civic 7, Adjust & Review 7, Settings 7, Emergency 6; then the third level: the
  three densities under each of residential, commercial and industrial, highway and on-ramp, rail and station,
  subway and station, police and jail, hospital to museum (5), the parks (8), the four kinds of Load, the nine
  disasters, the three sizes of snapshot.
- `[SC3MenuSets]`: one set, all of the above.

So the toolbar is built from the file alone (`formats/menu-items.js`): which buttons, in what order, what opens
under each, what each is called. What a command does on arrival is the port's wiring to its tools and windows
(`game/frame/tools.js`).

### The words

68 tables. Each string is a length and that many bytes of Windows-1252 (`formats/text-table.js`). The ones the
interface uses:

| Table | Strings | Used for |
|---|---|---|
| `SC3StringsWindow` | 462 | titles and labels of nearly every window (`SIMUI.DLL` uses it in 43 routines) |
| `SC3StringsGUI` | 135 | tool names and tips for the toolbar (`MenuItem.INI` points here) |
| `SC3StringsMenu` | 8 | the main menu |
| `SC3StringsMessage`, `SC3StringsApp` | 47, 91 | load and save windows, questions, file kinds, errors |
| `SC3StringsBldCatalog` (+ 2) | 122 | the building windows ("Select a Power Plant" and the rest) |
| `SC3StringsQuery`, `SC3StringsSim` | 428, 155 | Query; names for streets and mayors |
| `Sc3StringsBuildings` (+ 2) | 1,622 | every building's name |
| `SC3StringsNewstickerMessages`, `...Triggered` (+ 2) | 633 | the news ticker |
| `Sc3StringsAdvisor*` (+ MBE) | 667 | advisers: heading, message and ticker line for each of about 210 subjects |
| `SC3StringsAdvisorHelp*` | 321 | the advisers' briefings on ordinances |
| `Sc3StringsPetitioner*` (+ holidays) | 1,500 | petitioners: name, heading, message, the two buttons, the two reactions, advice, ticker lines |
| `SC3StringsTOD` | 62 | the tips at start-up |
| `SEStringsUI`, the 15 scenario tables | about 1,200 | scenarios |
| `SC3StringsCredits` | 378 | the credits |

Texts carry tokens such as the city's and the mayor's name, which the game fills in (`SC3U.exe` 0x004856b2).

Code names a string by table and number, so no game text is in the repository.

### The fonts (the game's files; the layout from sc3kre's `UI_STYLE.md`)

An `.FBF` file is: four numbers (1, sheet width 640, sheet height, 1), an 8-bit sheet (value 16 is empty, 1 to 15 is
how much ink), 256 colours, then for each of 256 characters five numbers: left, top, right, bottom, and how far to
move on (`formats/fbf.js`). All eight files are exactly the size this layout gives, and a line drawn from
`MAIN9.FBF` with it reads correctly.

| Font | Line | Used for (sc3kre matched each against the running game, pixel for pixel) |
|---|---|---|
| `MAIN9` | 14 px | labels, headings, tick-box and radio text, list rows, the information bar, the ticker, Query's labels |
| `MAIN10` | 16 px | a building's name in Query |
| `SYSTEM9` | 14 px | table rows (the Budget's figures), drop-down text, the toolbar's word lists |
| `TITLE9` | 18 px, smooth edges | the words on pill buttons |
| `TITLE12` | 23 px, smooth edges | window titles |
| `SERIF17` | 29 px, smooth edges | the main menu's labels (gold), the credits |
| `systemloadsave` | 17 px, in colour | the load and save windows |

The 1-bit fonts take the colour the window asks for; the smooth ones blend it by the ink value.

### The keyboard

`Hotkeys/ENGLISH.IXF` is text, a line a shortcut: three flags (Ctrl, Alt, Shift, in that order), a Windows key
number, then a command number from 1 to 115. The city view turns the command into a message (`SIMSPR.DLL`
0x10049a80). What each command does is in [`FRAME-NOTES.md`](FRAME-NOTES.md), "The keys". The manual has no list of
shortcuts (it was on a separate card).

## What is program, not data (the game's code)

`SC3U.exe` is the shell (title, intro film, main menu, credits, the screen-size menu, the cheat box); `SIMUI.DLL` is
every screen of the game itself (the largest DLL, 6,057 routines); `GZWIND.DLL` is the window kit under both:
windows, buttons, lists, sliders, text fields, message boxes. sc3kre's notes on them: `S15_UI.md`, `SIMUI.md`,
`SIMUI_PASS2.md`, `SIMUI_CLUSTER1.md`, `GZWIND_CLUSTER1.md`, `PREFS_UI.md`, `OPTIONS_DIALOG.md`, `HUD_SCALE.md`,
`QUERY_ID.md`, `DATAVIEW_PLAN.md`, `GRAPH_SERIES.md`, `UI_STYLE.md`, `SIMADV.md`, `formats/MENUITEM_INI.md`.

**There is no layout file.** sc3kre searched every record type in every archive: only strings and pictures. A
window's routine creates each control and places it with numbers in the code (Preferences: "480 x 472, a group at
6, 346, 468 x 76..."). So each window's layout comes from one or both of:

1. **The routine**, read for positions. sc3kre gives the address for most windows:

   | Window | Routine | What sc3kre has |
   |---|---|---|
   | Preferences | `SIMUI` 0x100564d9 | everything: size 480 x 472, every group, row pitch, colours; a replica that matches the game to the pixel |
   | Query | `SIMUI` 0x10061f53, content 0x100634a6 | three sizes (308 x 280, 308 x 395, 423 x 320), where the OK button goes |
   | New city | `SIMUI` 0x1005bbd5 | address |
   | Terrain editor | `SIMUI` 0x1005f621 | address, the strings it uses |
   | Building windows | `SIMUI` 0x10067620, 0x10068603 | the six kinds and their titles |
   | View Data (maps, charts, graphs) | `SIMUI` 0x10044257 and the panels after it | the ten map panels and which layer each shows; graphs: where the tick boxes sit, the 16 series and how each is scaled |
   | Petition | `SIMUI` 0x1000690a | address |
   | Adviser | `SIMUI` 0x10005602 | address |
   | Toolbar | `SIMUI` 0x1004faec, 0x1004cdcd | cells of 36 x 36 in a column 96 wide |
   | Information bar | `SIMUI` 0x100270e5 | three hard-coded sets of positions, by screen width |
   | Message box | `GZWIND` 0x10014572, 0x100150aa | the button sets and widths |
   | Main menu | `SC3U.exe` 0x0043a31e | address; labels are `SERIF17` in gold |
   | Budget, Ordinances, Neighbors, Loans, Meet, Load and Save, City Layers | not in sc3kre's list | found by the title string each asks for by number; each window's note gives what was read |

2. **Frames of the real game.** Both longplays are the game at 1920 x 1080 with nothing stretched, and a window is a
   fixed size wherever it sits. Since every control is a picture that decodes, a script finds each one in a frame
   and prints where it is (`tools/frame_find.mjs`), which gives a layout without reading code. sc3kre did the same
   from screen grabs.

The frames give places; the code gives the rules a frame cannot show (what a button does, when a row appears).

**How the frame fits the screen (the game's code, `HUD_SCALE.md`).** The game never scales its interface. It has
three sets of positions, for 640, 800, and anything wider, and on a wide screen it only spreads the pieces out: the
toolbar stays 96 wide down the right edge, the small map 160 x 164 in the bottom right corner with the demand meter
(41 x 88) beside it, the information bar along the bottom. In the longplays at 1920 x 1080 the city name is at x 5
to 365, population to 480, funds to 630, the date to 705 and the pause and speed buttons to 760
(`docs/video/index.md`).

**The colours and sizes of the kit** are measured in `UI_STYLE.md` from the running game: the window edge, the
31-pixel title plate, group boxes, an 18-pixel row, pill buttons 21 tall, the 17-pixel black ticker with yellow
text, and the palette (title blue `#7b92ff`, text navy `#31347b`, labels `#7b7db5`). The kit's own measures off the
film are in [`GAME-PAGE-NOTES.md`](GAME-PAGE-NOTES.md), "A window's frame".

## What the manual and the longplays add

**The manual** (`manual-index.md`, pp. 27 to 71) is the map of the whole interface: the seven entries of the
opening menu, the New City options, the terrain editor, what each part of the information bar means, the four
colours of ticker line (orange news, green a meeting to click, yellow the state of the game, red an emergency to
click), the nine toolbar buttons and everything under them, hold-to-open submenus, the tick on the active tool, the
price following the pointer, the layers, the ten data maps, five charts and sixteen graphs, Meet, the Budget's two
faces. Its printed pictures of the Budget, Query, Loans, Charts, Graphs and Neighbors windows have legible figures.

**The longplays** show the windows in use (`docs/video/index.md`):

| Window | Longplay #1 | Longplay #3 |
|---|---|---|
| New City options, terrain editor | part 1, 0:00 to 0:45 | part 1, 0:00 on |
| Main menu, Load City, the Exit question, the tip | part 7, 0:32; part 12, 5:37; part 18, 11:12; part 24, 10:40 | parts 11, 18, 24, 29 |
| Save, Save As | part 14, 13:12; part 25, 13:56 | part 1, 6:12; part 3, 1:38 |
| Budget (both faces) | part 1, 12:00; part 13, 5:14; part 24, 5:40 and 11:06 | part 1, 11:04; part 32, 13:56 |
| Ordinances | part 11, 14:10; part 21, 2:18 | part 1, 13:46; part 21, 1:32 |
| Query | about 160 windows, parts 5 to 25 | parts 6 to 34 |
| Building windows with prices | part 8, 0:02; part 9, 2:58 and many more | throughout |
| Meet, advisers, petitions | part 18, 10:08; part 20, 8:08; part 21, 1:36; petitions from part 1, 5:43 | part 1, 9:02; part 2, 3:00; many more |
| Rewards and landmarks windows | part 16, 3:46 on | part 18, 8:48; part 30, 3:12 |
| Data maps (crime with police cover, others) | part 6, 6:12 and 20 more | part 1, 12:28; part 6, 2:00 |
| View City Layers | part 25, 4:56 | part 21, 2:39 |
| Disasters menu | part 26, 0:21 on | throughout |

**Not in either longplay: the Charts and Graphs pages, Loans, Preferences, Neighbors in detail, scenarios.** For
those the sources are the manual's pictures, sc3kre and the game's code.

## How the game page is built

### The approach

**The interface is drawn from the game's own pictures and fonts, read from the player's folder at run time,** as the
city is. Nothing of the game's art or text is in the repository.

**One canvas layer over the city, drawn in game pixels**, not HTML styled to look alike. Reasons:

- The game's interface is fixed-size bitmaps and bitmap fonts placed at whole pixels. A canvas that draws them at a
  whole-number scale reproduces it exactly; HTML text and CSS boxes only approximate it (sc3kre needed web fonts
  built from the `.FBF` files and a long list of browser corrections to get a match).
- It is the same model as the game's (a tree of windows, each with a rectangle, each drawing itself and taking
  clicks). The tree and the layout tables would carry over to another front end; only the drawing calls change.
- It can be checked the way the city view is: draw a window, compare it with a frame of the game.

Text entry is the kit's own field (`EditField` in `gameui/controls.js`), which takes the page's keys
([`NEW-CITY-NOTES.md`](NEW-CITY-NOTES.md), "Modules").

**Layouts as data of the port's own.** Since the game keeps layouts in code, the port keeps them in small tables (a
window's size, each control's kind, rectangle, picture or string number), one module per window
(`game/*-layout.js`), with a comment saying where each came from (routine and address, or the frame it was measured
on). These tables hold numbers, not art or text, and Node checks read them without a browser.

### Two pages, one engine

The viewer, `dist/SC3JS-Viewer.html`, has its bar, its panels and its extras (undo and redo, free building,
searching the building list, opening any city file, the Movement switch), and the checks and browser tests drive
it. The game page, `dist/SC3JS.html`, is the game's interface on the same engine:

| Folder | What |
|---|---|
| `formats`, `city`, `assets`, `render`, `edit`, `sim`, `disasters`, `query`, `motion`, `sound` | the engine; never touches a page, and Node runs it as it is in the checks |
| `app/` | what both pages do and neither owns: the state, the clock, drawing a frame, the view, picking, loading, the folder's store, the tools' strokes and prices, sound, settings, figures about the running page |
| `ui/` | the viewer |
| `gameui/` | the window kit: windows, controls, fonts, pictures; it knows nothing of cities |
| `game/` | the game page: its start, each window and its layout table, the wiring to `app/` |

Shared code tells a page what happened through the hooks of `page` in `app/state.js` and never touches a page's
controls (`docs/dev/CODE-LAYOUT.md`, "Two pages and the hooks between them"). `build.py` builds each page from
its entry (`ui/main.js`, `game/main.js`); `serve.py` serves both; `npm test` builds both.

The game page has only what the game has: no undo, no free building, no search. What the port adds beyond the game
is off until it is turned on in "Beyond the game" of our settings window. It reads the same remembered game folder
as the viewer, so the folder is chosen once. It opens on the game's main menu; with `?city=Farmsville` in its
address it goes straight into that city.

**Two pages on one city.** A city saved from either opens in the other, and with the same file and the same clicks
both reach the same simulation: `tests/game-frame.mjs` makes the same edits on both and compares the funds and the
city file, byte for byte.

### Sharp screens and big windows

**What the game does at a large size:**

- **The program takes any size.** `SC3U.exe` reads `-r<W>x<H>` on its command line (the game's code,
  [`re/analysis/LAUNCH_CONTROL.md`](https://github.com/nanofives/sc3kre/blob/8004598/re/analysis/LAUNCH_CONTROL.md),
  `SC3U.exe` 0x004077b5; sc3kre tried it on the running game and it works), and Preferences has a screen
  resolution choice (the manual, p. 35).
- **It has three layouts and no more**: for 640, for 800, and one for everything wider (`HUD_SCALE.md`, `SIMUI`
  0x100270e5 and 0x1004cdcd). Nothing is made bigger on a bigger screen; the pieces keep their size and are placed
  from the edges.
- **The longplays are that widest layout.** At 1920 x 1080 the city name ends at x 365, the population at 480 and
  the funds at 630 (`docs/video/index.md`); the numbers the code's widest layout holds for those fields are 366,
  480 and 630. The toolbar is the same 96 wide column on the right edge (the city stops at x 1824), the small map is
  in the bottom right corner, and the city has the rest (1824 x 1016). Whether the recordings were made with the
  plain `-r` switch or with a patch cannot be told from the picture; what they show is the game's own arrangement.
- **The windows stay their own size** and so do the opening screens: the main menu in Longplay #1 (its background is
  an 800 x 600 picture) is small in the middle of a black screen (part 7, 0:44), and the loading picture is on
  black too (0:38).
- sc3kre's own patch for a resizable window met the same questions (`RESIZABLE_WINDOW.md`, `HUD_SCALE.md`). Its
  choices, for reference only: the bar the full width, the toolbar the full height, windows their own size, and a
  setting that enlarges the frame (off, fit, 125, 150, 200 per cent).

**What the game page does** (measures and checks in [`GAME-PAGE-NOTES.md`](GAME-PAGE-NOTES.md), "The screen", and
[`FRAME-NOTES.md`](FRAME-NOTES.md), "The smaller sets"):

1. **Any window size, and it follows the window.** The page fills the browser window and lays the frame out again
   whenever the size changes (the game cannot change size while it runs). The layout is the game's widest one
   written as a rule of edges: toolbar to the right edge, small map and demand meter to the bottom right corner,
   information bar along the bottom from the left, the city in what is left. A rule of edges has no upper limit.
   On a smaller screen the game's smaller sets of pictures are taken as the game takes them; under 640 x 480 nothing
   is promised.
2. **A game pixel is always a whole block of screen pixels.** A cell is `round(devicePixelRatio)` screen pixels, at
   least 1, and the canvas holds as many cells as fit the window. On a Retina screen (ratio 2) each game pixel is a
   2 x 2 block, with no smoothing anywhere; at an odd ratio (1.5, or the browser's own zoom) a cell is still whole,
   so the picture stays sharp and is a little larger or smaller instead of blurred.
3. **The size it comes with is the game's own**: one game pixel to one CSS pixel. A MacBook's window is then about
   1512 x 982 game pixels and a 27-inch screen 2560 x 1440: more city than the game ever showed, with the frame at
   its usual size, which is what the longplays look like.
4. **An interface scale of 1, 2 or 3** in our settings window enlarges the frame and the windows only, in whole
   steps; the city keeps its own five zooms and its own pixel size.
5. **Windows keep their size at any window size** and open where the game opens them; when the window shrinks they
   are moved to stay inside it.
6. **The opening screens are enlarged** to the largest whole scale that fits, centred on black; a setting has the
   menu's backdrop stretched to the window's edges instead ([`OPENING-SCREENS-NOTES.md`](OPENING-SCREENS-NOTES.md),
   "Fitting the window").
7. **Sharp means the game's pixels shown exactly, not redrawn.** The pictures and the six fonts are bitmaps from
   1999 and nothing in the game's files is finer; they are never passed through a smoothing or an enlarging
   filter. Letters at twice the detail on a Retina screen would need fonts the game does not have, and the port
   draws only the game's own lettering.
8. **The pointers** are the game's 32 x 32 pictures, given to the browser at the page's whole blocks
   ([`FRAME-NOTES.md`](FRAME-NOTES.md), "Pointers").

### Full screen, and a settings window of our own

**The game itself is always full screen.** It takes the whole display; its `-w` switch for a window is read and does
nothing (the game's code and a trial on the running game, `LAUNCH_CONTROL.md` section 9.2). There is no full screen
setting in the game's Preferences. On the page, full screen is the browser's own request (Alt + Enter, or a button
in our settings window); to the layout it is one more change of window size. A browser lets a page go full screen
only in answer to a key or a click, and Esc leaves it except where the page may keep Esc for the game
([`GAME-PAGE-NOTES.md`](GAME-PAGE-NOTES.md), "Full screen").

**The settings window is the port's, not the game's.** The game has a Preferences window of its own, rebuilt as the
game has it ([`PREFERENCES-NOTES.md`](PREFERENCES-NOTES.md)), without its Screen Resolution row, which means nothing
in a browser. Ours holds only what the game has no place for, and must never be taken for part of the game, so it
is not drawn with the kit: it is plain HTML over the canvas in a look of its own, with the browser's controls and
letters. That also makes it work before the kit has loaded and when the kit is what is broken. It does not stop
the clock. Its settings are kept in the browser, not in a saved city. What is in it:
[`GAME-PAGE-NOTES.md`](GAME-PAGE-NOTES.md), "Our own window".

## How it is checked

- **Decoders**: `checks/checkui.mjs` decodes every picture and font and compares a sum of the pixels (the pictures
  stay out of the repository), as `checksound.mjs` does for sound.
- **The kit and each window**: a Node check per window reads its layout table (every control inside its window, no
  two overlapping, every string found) and holds the measures taken off film; a browser test draws the window and
  drives it with the pointer.
- **Behaviour**: clicks through the window tree reach the same shared code the viewer's panels call, so the tests of
  budget, ordinances, neighbours and Query keep their meaning; the game page's tests stand beside the viewer's.
- **The viewer unchanged**: a move of code from `ui/` to `app/` is a step of its own that changes nothing the
  viewer does, with the viewer's checks and browser tests run before and after.
- **The two pages agree**: the same city and the same actions on each give the same funds and the same file.
- **Sharp at every ratio**: `tests/game-screen.mjs` runs at pixel ratios 1, 2, 1.5 and 1.25 and reads the canvas
  back: every game pixel is one whole block of one colour.
- **Every size**: `checks/checkframe.mjs` lays the frame out at 640 x 480, 800 x 600, 1024 x 768, 1512 x 982,
  1920 x 1080, 2560 x 1440 and 3840 x 2160 and thousands of sizes between (every piece inside the window, on its
  edge, none overlapping, the city filling the rest); `tests/game-frame.mjs` resizes the page through them.
- **Full screen and our settings**: `tests/game-screen.mjs` opens the settings window, changes settings, reloads and
  finds them kept, and checks that the clock runs on behind it. A headless browser has no real full screen, so the
  test checks that the key and the button make the request and that the layout follows the change of size.

## Left out on purpose

The Building Architect, the Scenario Creator and the multiplayer chat (the game speaks to servers that are gone).
The globe on the demand meter, the game's Visit SimCity Exchange, shows the game's message and opens the old address
([`MEET-NOTES.md`](MEET-NOTES.md)).

## Open questions

- **The one 8-bit picture** in `DLG.IXF` (format 3) is not decoded.
- **The intro film.** A browser cannot play TGQ; it would need a decoder of its own. Not shown.
- **The main menu's layout** can come from a registry value (`MAINMENUBMP`) that GOG's installer does not set, so the
  built-in layout applies; it is measured from the longplay ([`CREDITS-NOTES.md`](CREDITS-NOTES.md), "The farm
  picture").
- **Esc in full screen** in Firefox and Safari: as far as known they do not let a page keep it.

## Sources read

- Every record of the 14 picture files of `Apps/Res/UI/Shared` listed; all 710 16-bit pictures decoded with
  `tools/refpack.py` and looked at on contact sheets.
- The 68 string tables listed with their sizes and first strings; the Menu, GUI, Window, Message and App tables read
  in full to list the game's windows.
- The eight `.FBF` files parsed with the layout in sc3kre's `UI_STYLE.md`: every file is exactly the size it
  predicts, and a line drawn from `MAIN9.FBF` reads correctly.
- `SYS.PAK` unpacked (`tools/unpack_syspak.py`) and `MenuItem.INI` read in full; its 54 button numbers matched to the
  picture numbers in `02F78C6D_MainUI.ixf`.
- The shortcut tables, the adviser, ticker and petitioner settings, and the pointer files.
- sc3kre's notes on `SC3U.exe`, `SIMUI.DLL` and `GZWIND.DLL` (list above) for what is code, the routine for each
  window, the fonts each element uses and the measured colours. The addresses are theirs; the font layout and the
  picture format were checked against the files.
- The manual index for the interface chapters and the video index for where each window is on film.
