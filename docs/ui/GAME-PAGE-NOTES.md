# The game page, its decoders and its window kit

The game page, `dist/SC3JS.html`, is the game's interface on the port's engine: the city edge to edge in whole
screen pixels, and the game's windows drawn from the game's own pictures and letters, laid out as the game lays
them out. The viewer, `SC3JS-Viewer.html`, is the test page with its bar of tools; both are built on one engine
([`INTERFACE-NOTES.md`](INTERFACE-NOTES.md), "Two pages, one engine"). This note covers the page's pieces, the
decoders for the interface's files, the window kit, the Query window's measurements, the screen, full screen and
the port's own settings window. The frame round the city is in [`FRAME-NOTES.md`](FRAME-NOTES.md), the opening
screens in [`OPENING-SCREENS-NOTES.md`](OPENING-SCREENS-NOTES.md).

Each part says where its facts come from: **the game's files**, **the game's code** (`SIMUI.DLL` and the others,
image base `0x10000000`), **the film** (frames of the two longplays), or **an estimate**.

The game's pictures, fonts and words stay in the `game` folder the page is given. Nothing of them is in this
repository: the code names a picture by its file and number and a text by its table and number, and the frames cut
from the longplays for the measuring are kept out of the repository.

## How it is put together

| Part | Where | What it does |
|---|---|---|
| Shared engine | `src/app/`     | What both pages need and neither owns: the state, the clock, the disasters' time, drawing a frame, the view, picking, loading, the folder's store, our settings, figures about the running page |
| Picture decoder | `formats/ui-picture.js` | A picture of the interface's 14 files: a small header and 16-bit pixels, magenta for see-through; also the 15-bit pictures of a city file's record |
| Fonts | `formats/fbf.js` | A `.FBF` font: its sheet of letters and where each letter is on it |
| Words | `formats/text-table.js` | A text table: every text by its number |
| Pointers | `formats/pointer.js` | A mouse pointer from its `.cur` and `.bmp`; shown by `game/pointers.js` |
| Art library | `gameui/art.js` | `UiArt`: handed the game's files one at a time, gives a picture by file and number, a font by name, a text by table and number, a pointer by name. Runs in Node |
| The kit's pieces | `gameui/pieces.js` | Which picture each piece of a window is cut from and what its frames are |
| Painting | `gameui/paint.js` | Draws pictures and letters at whole pixels, never smoothed; the colours measured off the film |
| Controls | `gameui/controls.js` | Label, plate, paper, white field, field typed into, picture in a sunken box, picture button, pill button, round button, tick box, radio, slider, list with scroll bar, list of files, drop-down, the bar that fills |
| Windows | `gameui/desk.js` | A window (clouds, title plate, close box, tick), the pile of open windows, the pointer's and the keys' way to a control, and a list of what is on screen for the tests |
| Message box | `gameui/message.js` | A sign, words and pill buttons, to be answered first |
| The sampler | `gameui/sampler.js` | One of everything, for its test and for a look from the console (`openSampler(sc3kui.desk)`). Not one of the game's windows, and no button opens it |
| The page | `game/main.js`, `game.html`, `game.css` | The entry point and the page |
| The screen | `game/screen.js` | The canvas in whole blocks of screen pixels, the windows' layer over it, the interface scale |
| Full screen | `game/fullscreen.js` | Alt + Enter, the button, "full screen when I start" |
| Our window | `game/settings/settings-window.js` | Settings, Information and Cheats, in plain HTML |
| Query | `game/frame/query-layout.js`, `game/frame/query-window.js` | The layout as numbers (Node can check it) and the window drawn with the kit |
| The folder | `game/files/folder.js` | The page's start and loading screens; the folder remembered by the viewer is the one opened |

`build.py` builds both pages (`python3 build.py` makes both; `build.py game` or `build.py viewer` one), and
writes the commit, its date and the time of building into the game page for the Information page. `serve.py`
serves both and lists the interface's files at `/ui-files.json`.

## The files, as read

**The game's files.** The 14 picture files of `Apps/Res/UI/Shared` hold 711 pictures. 710 are of one kind (type
`0x62b9da24`): 16-bit pixels, five bits of red, six of green, five of blue, with pure magenta for see-through. One,
in the dialogs' file, is 8-bit and is left alone. `checks/checkui.mjs` decodes all 710 and compares one sum over
every pixel with a sum held in the check, so a change to the decoder shows.

A picture with several states holds its frames side by side:

| Piece | Number in the kit's file | One frame | Frames, left to right |
|---|---|---|---|
| Clouds a window is filled with | `0xe2b14588` | 256 x 256 | 1 |
| Close box | `0x453ba1f4` | 23 x 23 | disabled, normal, pressed, under the pointer |
| Tick at the bottom right | `0xa2defd9a` | 42 x 32 | the same four |
| Pill button | `0xe2b66db8` | 54 x 33 | the same four |
| Tick box | `0xc2d6e93a` | 13 x 13 | on, off for each of: plain, under the pointer, pressed, disabled |
| Radio button | `0x0000000a` | 12 x 12 | as the tick box |
| Slider | `0xc2b99e09` | 80 x 20 | left end, 58 columns of track, right end, then the knob (20 wide) |
| Scroll bar | `0xe2b99e01` | 16 x 16 | left arrow and pressed, thumb and track lying down, right arrow and pressed, up and pressed, thumb, track, down and pressed |
| Drop-down's arrow | `0x62b99d31` | 16 x 16 | the button's four |
| Message signs | `0x42e55fd4` | 32 x 29 | error, warning, note, question |

The order of a button's four frames is the one the toolbar's pictures in `MenuItem.INI` show; the tick box's, the
radio's and the scroll bar's were read off the pictures themselves.

A pill button is the 54-wide picture cut in three: its left 26 columns, one column repeated, its right 27 columns.
On film a pill is as wide as its word in TITLE9 and 25 more, with the word 10 in and 5 down.

The eight fonts and the text tables the windows use are read whole. The check measures words in them against the
film: ten digits in MAIN9 are 68 pixels, the hospital's name in MAIN10 is 47, the Replace button's word in TITLE9 is
48. Each of those agrees to the pixel, which is what makes the layouts worth measuring.

All 96 pointers read. One file with the ending `.cur` is an icon by its own header (kind 1, no hot spot); its hot
spot is taken as its middle.

## A window's frame

**The film**, a pixel at a time on windows from both longplays.

- A white line along the top and the left edge, a black one along the bottom and the right.
- The clouds are laid from the window's own top left corner and repeat every 256.
- The title plate: an outline in `#adb6ff` from row 4 to row 34 and from column 4 to 4 short of the right edge,
  filled with `#7b92ff`. A strip of the same goes down the left side, columns 4 to 11, to 4 short of the bottom.
- The title in TITLE12, `#dedfff`, at (8, 8).
- The close box 31 in from the right edge and 7 down. The tick 50 in from the right and 37 up from the bottom.

Colours used by the kit: plate `#7b92ff`, its outline `#adb6ff`, text `#31347b`, faint text `#7b7db5`, a bad figure
`#d60000`, a sunken box's dark edge `#7b8aff`, its light edge `#fff3ff` and its face `#dedfff`, a chosen row of a
list `#0000ff` under white. The grey for the word on a switched-off pill (`#4a4a52`) is the port's: none is on film.

The message box is laid out as the film's Exit question ([`OPENING-SCREENS-NOTES.md`](OPENING-SCREENS-NOTES.md),
"Messages, and Exit").

## The Query window

What Query says, row by row, and its Replace and Make Historical buttons are in the `QUERY-*-NOTES.md` of this
folder. This part is the window's measures.

**The game's code** gives the three sizes (`SIMUI.DLL` `0x100621d8`); **the film** gives the rest.

| Shape | Size | Used for |
|---|---|---|
| plain | 308 x 280 | no picture: ground, water, roads |
| above | 308 x 395 | a picture over the words |
| beside | 423 x 320 | a tall picture to the left of the words |

- The name in MAIN10 at (22, 42) plain, (22, 160) above, (140, 42) beside. A line of status under it is 15 further
  in and 21 down.
- The rows in MAIN9: the first 29 under the name, or 49 where a line of status stands between; 14 from one to the
  next. A label starts 1 right of the name and its value 138 right of it (136 beside).
- The rows come in three groups with an empty line between: what every tile has, the figures of the thing itself,
  and its monthly cost. `query-layout.js` has the labels' numbers for the first group. A line is left empty only
  where the rows go on to a later group: the hospital's doctors follow its Funding Cost straight on.
- A label too long for its column runs on to a second line and the value stands beside the last.
- The picture is in a sunken box; "The picture" below says where and how large.
- The Replace button and the Make Historical tick box stand at the bottom left: with both, the button's plate is 20
  in and 58 up and the box 23 up (138 in where the picture is beside); a button alone is 16 in and 38 up.
- On a 1920 x 1080 screen the game opens the window at (830, 168) whatever its shape.

Laid over the film, the page's window for a pumping station and for a home has every letter on the film's pixels.

### The picture

**The film**, 18 windows of Longplay #1, measured a pixel at a time.

| Building (tiles) | Picture shown | Shape | Box in the window |
|---|---|---|---|
| jail (3 x 3) | 192 x 107 | above | 195 x 110 at (63, 43) |
| hospital (3 x 3), twice | 96 x 67 | above | 99 x 70 at (111, 63) |
| school (3 x 3) | 96 x 61 | above | 99 x 64 at (111, 66) |
| college (3 x 3) | 96 x 72 | above | 99 x 75 at (111, 60) |
| factory (3 x 3) | 96 x 82 | above | 99 x 85 at (111, 55) |
| warehouse (3 x 3) | 96 x 64 | above | 99 x 67 at (111, 64) |
| studio (3 x 3) | 96 x 60 | above | 99 x 63 at (111, 66) |
| building site (2 x 2) | 64 x 71 | above | 67 x 74 at (127, 61) |
| pumping station (1 x 1) | 128 x 98, doubled | above | 131 x 101 at (95, 47) |
| oil power plant (4 x 4) | 64 x 84 | beside | 67 x 87 at (44, 117) |
| tower (3 x 3) | 48 x 156 | beside | 51 x 159 at (52, 81) |
| tower (4 x 4) | 64 x 167 | beside | 67 x 170 at (44, 75) |

Also seen: an incinerator (3 x 3) at 96 x 67, a subway station (1 x 1) at 128 x 70 doubled, a library (2 x 2) at 64
wide, a hospital's rubble (3 x 3) at 192 x 101, and in Longplay #3 a home (1 x 1) at 128 wide, doubled.

What follows from them:

- **The box** is three larger than the picture each way: its dark line at the top and the left, the picture, then a
  pixel of the box's face and its light line at the bottom and the right. Above the words the picture's middle
  column is the window's 160th and its top row is (195 - its height) halved and rounded down; beside them the
  middle column is the 77th and the top row (320 - its height) halved. All twelve boxes of the table come out to the
  pixel (`checkgamequery.mjs` holds the table).
- **Which zoom.** The window does not follow the city's zoom. It shows the largest of the five zooms' pictures that
  fits a room. Above the words a picture 107 high is shown and one 120 high is not (the studio and the school are
  shown at 96 wide and not at 192), so the room's height is between 107 and 119: the port's is 112, **an estimate**
  within that. So a hospital, which is 192 x 134 at the zoom where a tile is 64 wide, is shown at 96 x 67: small
  beside the hospital on the map at the same moment, in the game as in the port. The room's width has not been met
  (192 is shown; the port allows 270). Beside the words 64 x 167 is shown and 128 x 168 is not, taken as a limit on
  the width (the port's: 112 x 232, **an estimate**).
- **Doubled pictures.** Most buildings have no picture of their own for the closest zoom: their table gives the one
  before it with the flag 2, and the city draws that at twice its size. The window does the same, which is why a
  building of one tile (a pumping station, a subway station, a small home) is 128 wide in coarse double pixels, on
  film as in the port. It is the game's own picture; there is no finer one in its files.
- **Which shape.** The picture's own shape decides, not which shape would let the larger picture in: the oil power
  plant is shown beside the words at a size that would have fitted above them. On film the tallest picture above
  the words is 1.11 times as tall as wide and the squattest beside them 1.31 times. The port puts a picture beside
  the words from 1.2 times, **an estimate** within that.

### What is the port's and not the game's

- A name too long for the window runs on to a second line. The film shows none that long.
- The window keeps the game's size, and more rows than it holds scroll beside the game's scroll bar, as the game's
  do (`QUERY-ROWS-NOTES.md`).
- Replace opens the Building Replacement window (`systems/CUSTOMIZE-NOTES.md`); Make Historical works, and an
  abandoned building has it too, as the game's code gives it (`QUERY-ROWS-NOTES.md`).
- **An estimate:** which buildings have them. From the film, a home, shop or factory has both, one still being
  built has only the tick box, rubble has neither. Of the buildings a player places, an incinerator and a library
  have Replace and a pumping station and a subway station do not. Replace is the game's list of replaceable
  buildings (`systems/CUSTOMIZE-NOTES.md`); whether a placed building has the tick box is not read, so it has none.
- **An estimate:** where the window opens on other screen sizes. The rule in `query-window.js` (130 left of the
  middle, a sixth of the way down what is left over 72) gives the film's place at 1920 x 1080 and is a guess
  elsewhere.
- The window stays open and follows the clock, and the clock runs behind it. Whether the game's does has not been
  looked at.

## The screen

The city is drawn in cells. A cell is one pixel of the city's picture and is `round(devicePixelRatio)` screen pixels
wide, at least 1: one on an ordinary screen, two on a Retina screen. The canvas has as many cells as fit the window,
its size on the page is cells times cell over the ratio, and the browser is told not to smooth it. So every pixel of
the game's art is a whole block of the screen's.

The interface is drawn in the game's own pixels on a layer of its own, and the layer is copied over the city with
smoothing off. One of its pixels is the interface scale (1, 2 or 3, in our settings) cells. At scale 1 the windows
are the size the game's are against the city.

The size comes from the browser's own count of the canvas's screen pixels where it gives one
(`devicePixelContentBoxSize`), else from the size on the page times the ratio. Under a test's pretended ratio
Chromium gives the first figure unscaled, so it is used only when it agrees with the second to within a pixel and a
half.

At a ratio that is not a whole number (1.5, 1.25) a cell is still a whole number of screen pixels; the canvas then
may stop a pixel or two short of the window's right and bottom edges, and what is left is black.
`tests/game-screen.mjs` reads the screen back at ratios 1, 2, 1.5 and 1.25 and scales 1 to 3, and at window sizes
from 640 x 480 to 2560 x 1440.

## Full screen

Alt + Enter (Option + Return on a Mac), or the button in our window. Where the browser has it, Esc is kept for the
game while the page is full screen (`navigator.keyboard.lock`), so Esc closes a window and does not leave full
screen; elsewhere the browser's own Esc leaves it and the page follows. A browser lets a page go full screen only
from a click or a key, so "full screen when I start" acts on the first of either. A refusal is said in a line at the
top and nothing else changes. Not tried: what Firefox and Safari do with Esc in full screen.

In full screen the pointer at an edge of the screen moves the view that way, and at a corner both ways, for as long
as it stays there, as the game does. **An estimate:** how near the edge counts (3 CSS pixels, `EDGE_NEAR` in
`game/input.js`) and the pace (480 of the canvas's pixels a second, `EDGE_SPEED`); the game's pace has not been
timed. It does nothing in a window, where the pointer at an edge is on its way out, nothing while our settings
window is open, and nothing where it is turned off on our window's General page (ours: the game has no such switch;
on as it comes, setting `edgeScroll`).

**The pointer gone from the page.** In Firefox on a Mac, pressed against the right or the bottom edge, the pointer is
taken to be one pixel past the page and to have left it, where Chrome keeps it on the last pixel (a reading of what
the browser does, not checked in Firefox's code). In full screen the pointer leaves the page only at an edge of the
screen (past the last pixel, onto another screen, or onto what the system slides in over the page: the menu bar at
the top, the Dock), so the view keeps going towards the edge it left by, the nearest one within 48 CSS pixels
(`EDGE_LEFT`, **an estimate**), until the pointer is back on the page, the window loses the keyboard or full screen
is left. A finger lifted does not count. That is also the most that can be done for the top edge with the system's
pointer: the Mac slides its menu bar in there whatever the page does, and the view goes on moving under it. Keeping
the pointer off the top of the screen altogether needs the page to hold the pointer (the browser's pointer lock) and
draw the game's itself: **not built**. The Information page says, under Performance, where the pointer was last seen
on the page and where it last left it, to tell what a browser does at an edge.

## Our own window

Plain HTML over the canvas, in a look that is not the game's ([`INTERFACE-NOTES.md`](INTERFACE-NOTES.md), "Full
screen, and a settings window of our own"). The key under Esc (`` ` ``) opens and closes it, and so does a gear that
stays in the top left corner of the screen (drawn in the page, not a letter of the computer's fonts). Esc or a click
outside closes it. It opens over anything: the main menu, the city, one of the game's windows. It does not stop the
clock. While it is open the pointer and the keys are its own. Its title, "SC3JS settings", and its look say it
is the page's and not the game's. Its pages are tabs down its left side (the arrow keys go between them), and the
build stands under them:

- **General:** a button that opens the game's own Preferences (sound, music, traffic, tips, autosaves:
  [`PREFERENCES-NOTES.md`](PREFERENCES-NOTES.md)); the interface scale (1, 2, 3); full screen now and at the start;
  moving the view at the screen's edges in full screen (on as it comes); pausing the city while another window is in
  front (off as it comes: the clock stops on the window's blur and goes on at its speed on focus, unless a speed was
  chosen meanwhile or a scenario holds the clock; a hidden tab stops the city anyway, as the browser stops its
  frames); a counter of frames a second, a frame's drawing time and a day's in the top right corner (off as it
  comes, `game/settings/page-extras.js`); the game's language ([`LANGUAGES-NOTES.md`](LANGUAGES-NOTES.md)); Reset (every setting back to how it came, the
  game's Preferences and the volumes too; the saved cities stay).
- **Saved cities:** the cities kept in the browser ([`CITY-LIBRARY-NOTES.md`](CITY-LIBRARY-NOTES.md)), the saved
  ones then the autosaves, newest first, each with when it was saved, its record's year, population and funds, and
  its size, and "open now" on the open city's. Each can be opened (the save question first, as the Load window's
  tick does), exported as a file, or deleted (a second click within a few seconds confirms). City files from
  elsewhere can be brought in, and every saved city (not the autosaves) exported in one zip
  (`formats/zip.js`, files stored as they are). A line says how much the cities take, how much the page keeps in the browser in all
  (a kept copy of the game among it), and whether the browser has said it will keep it when short of room.
- **Game files:** which folder or installer the game is read from, with buttons to choose another or forget it. Where
  the page reads a copy kept in the browser, the page says how much it takes and the button deletes the copy.
- **Beyond the game:** the port's additions, each off until turned on here.
- **Cheats:** every cheat of the game's cheat box, to pick from ([`CHEATS-NOTES.md`](CHEATS-NOTES.md)).
- **Keys:** ours, then the game's.
- **Information:** the game (city, file, map, date, clock, buildings, zoom, tool in hand, which windows are open, or
  which opening screen is up), the game's files (where from, how many, what is missing; whether the building
  windows' texts were read), performance (frames a second, how long a frame's drawing and a day take, and the
  screen: ratio, cell, interface scale, the canvas in cells and in screen pixels, full screen), sound (on, off and
  why, or waiting; the files found; the song; the volumes; the background loops held; the voices of the ambience),
  and which build this is. One button copies all of it as text for a report. A link opens the viewer on the same
  folder, since the viewer is where a fault is looked into. The figures are gathered in `app/figures.js`, not in the
  window, so a browser test can read them.
- **Cheats:** every cheat of the game's cheat box, to pick from ([`CHEATS-NOTES.md`](CHEATS-NOTES.md)).

The settings are in the browser's local storage under `sc3k-settings` (`app/settings.js`); the volumes and mute are
the viewer's own `sc3k-sound-settings`, so a volume set on one page is the other's too, and the remembered folder is
in a small database both pages read. Nothing of them goes into a saved city.

## The port's own controls on the page

Beside the game's keys and pointer (`game/input.js`, [`FRAME-NOTES.md`](FRAME-NOTES.md), "The keys"):

- A drag with the left button, with nothing in hand or with Query, moves the view, for a trackpad.
- The wheel zooms, a step for a turn of the wheel.
- The arrow keys move the view, and + and - beside the digits zoom, for a keyboard with no number pad.
- Ctrl + V or Cmd + V pastes into the field of the game's windows that has the keys
  ([`CHEATS-NOTES.md`](CHEATS-NOTES.md)).

## How it is checked

- `checks/checkui.mjs`: the 14 files, all 710 pictures and their pixel sum, the toolbar's 54 buttons, the kit's
  10 pieces, the eight fonts and measured widths, the text tables, the 96 pointers, and how many files a copy kept in
  the browser must hold.
- `checks/checkgamequery.mjs`: the Query window laid out for every tile of three cities; nothing overlaps or
  leaves the window, all three shapes come up, each keeps the game's size with the scroll bar only where the rows
  outnumber the room, some pictures are doubled; the film's hospital and college to the pixel.
- `tests/game-kit.mjs`: every control of the sampler by the pointer: the four states of a button, tick box and
  radio, the slider, the list and its scroll bar, the drop-down, dragging and closing a window, the message box.
- `tests/game-query.mjs`: at a Retina ratio, the window for a wide building, the tallest, a road and others; its
  places against the figures above; that it follows the clock and that Esc closes it.
- `tests/game-screen.mjs`: whole blocks at every ratio and scale; settings kept after a reload; the clock runs
  behind our window; the full-screen request is made.
- `tests/game-library.mjs`, section 6b: our window's Saved cities page lists, exports, brings in, deletes and
  opens.
- `tests/game-folder.mjs`: the page given its folder in both the ways browsers allow, as it is when opened from
  a file: a folder without the interface's files is refused with the reason, a reload opens the folder by itself,
  the copy kept in the browser holds the interface's files, and the viewer opens from the same copy without asking.
- The viewer's checks and browser tests give the same result with the shared code in `app/`.
