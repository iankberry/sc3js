# The opening screens: title, main menu, Load, the tips window and Exit

The game page starts as the game does: the title picture, then the main menu with its animated buttons and its music
loop; Load City, Starter Town and Real City Terrain open the game's Load window with each file's small map and
figures; a city loads behind the "Loading..." box and the tips window follows; the Settings menu's Save City, Save
As, Load and Exit work, with the game's Exit and save questions. This note says where every number came from. The
main menu's other buttons open what is in their own notes: Start New City ([`NEW-CITY-NOTES.md`](NEW-CITY-NOTES.md)),
Play Scenario (`docs/systems/SCENARIO-NOTES.md`), Preferences ([`PREFERENCES-NOTES.md`](PREFERENCES-NOTES.md)), and
the maker's sign the credits ([`CREDITS-NOTES.md`](CREDITS-NOTES.md)).

**Sources.** "the film" is Longplay #1 (the game at 1920 x 1080, nothing stretched): part 7 from 0:25, part 12 from
5:30, part 18 from 11:05 and part 24 from 10:32, each about 35 seconds in which the player saves, leaves the game,
starts it again and loads a city; and part 1 from 0:00 for the tips window. Frames cut from the film were measured
by finding the game's own decoded pictures in them. A figure read from a line or from lettering is good to one pixel.
"the pictures" and "the files" are the game's own. Anything marked **an estimate** is the port's.

## The main menu

All pictures are in `MAIN.IXF` (`UI_FILE.main`). The menu was drawn for a screen of 800 x 600; on film it stands in
the middle of a black 1920 x 1080 screen, its corner at (560, 240).

| What | Picture | Size | Where (of 800 x 600) |
|---|---|---|---|
| Title picture | `22721000` | 640 x 480 | in the middle of a black screen, alone |
| Backdrop | `22729921` | 800 x 600 | the whole screen |
| Start New City | `22729936` | 281 x 203 | (111, 197), words at (170, 315) |
| Load City | `22729932` | 273 x 218 | (413, 216), words at (513, 348) |
| Starter Town | `22729937` | 134 x 99 | (274, 133), words at (269, 172) |
| Play Scenario | `22729938` | 135 x 138 | (433, 70), words at (425, 144) |
| Preferences | `22729934` | 157 x 135 | (260, 373), words at (272, 413) |
| Real City Terrain | `22729935` | 155 x 122 | (399, 391), words at (386, 443) |
| Exit | `22729930`, and `22729931` | 91 x 94 | (600, 427), words at (627, 496) |
| The maker's sign | `22729933` | 102 x 68 | (90, 462), at rest on its sixth picture |

- Each button's picture is a sheet of eight, four across and two down. At rest a button shows the first. The places
  are those where each sheet's first picture was found in the film's frames; rendered at 800 x 600 the page differs
  from the film's frame by 4.6 of 255 a channel on average (the video's own blur), and only the letters differ by
  more.
- The words are the game's texts (`SC3StringsMenu` 1, 2, 9, 4, 0x13, 6; Play Scenario is `SEStringsUI` 1) in
  SERIF17. The table gives the top left corner of the first letter's cell.
- A window over the menu takes the buttons, their words and the sign away, and leaves the backdrop: the film shows
  the Load window over a bare backdrop.
- The title picture stays about half a second on film (0.4 to 0.7) before the menu; the page holds it 0.6, and shows
  it while the game's data is read, with a line of the port's under it saying how far the reading is.
- The menu's music is the loop the page plays while reading (`music/3kloop.wav`); it plays for as long as the menu is
  up and again after Exit from a city.

**Estimates.** The pace of a button's pictures under the pointer (110 thousandths of a second each: one about every
6.6 frames of film), that they go round for as long as the pointer stays and that the button goes back to rest at
once. Which of the Exit door's two sheets is which: the page shows the first under the pointer and plays the second
once after the click, before the question. The words' colours (`#f2ce73` at rest, `#fff763` under the pointer) and
their black shadow one pixel right and down, read from blurred video. That the pointer is on a button where its
picture at rest is not see-through, or on its words. That a click on a button makes the kit's click sound.

## Fitting the window

`game/start/opening-layout.js` holds the rule; `checks/checkopening.mjs` tries it at ten sizes.

- **Whole scale, in the middle.** The opening screens are drawn at the largest whole number of screen cells a pixel
  that lets 800 x 600 fit: 1 on a 1920 x 1080 screen, 2 from 1600 x 1200 cells, 3 on a Retina screen of
  3024 x 1964. The rest is black, as in the game. This scale is the opening screens' own; it does not change the
  interface scale set for the city.
- The backdrop is never stretched to the window's edges: smoothed and spread, it looked poor, so there is no such
  setting. A setting for it kept by an older page is dropped as the page opens.
- The game's windows open over the menu at the menu's whole scale, in the middle (an estimate: the film has only
  scale 1). When a city opens, the desk goes back to the interface scale and a window still open is put in the
  middle again.
- In a window smaller than 800 x 600 cells the menu's middle is shown and its edges are cut off.

## The record a city file shows

Found in the files (`formats/city-preview.js`); every one of the 59 files under `game/Cities` reads.

- Entry `43598384`: four bytes saying what the file is: 3 a city or a scenario, 4 a terrain, 5 a starter town.
- Entry `62f42635`: 16 bytes of head (a version, 0, a build number, 0). In a city or a scenario there follow five
  numbers of 32 bits (the population, the funds, 0, the day of the year, the year) and the mayor's and the city's
  names, each a length of 32 bits and its letters. Then a picture laid out as the interface's pictures are.
- The day of the year counts from 1: Berlin's record says day 40 and year 2067, and the film's window says
  "2/9/2067". The year has leap years: Farmsville's day 137 of 1904 is 5/16.
- The picture is the coloured map, a pixel a tile (128, 192 or 256 square) in cities, scenarios and terrains, and in
  a starter town a view of the town, 162 x 152. It uses a format the interface's pictures do not: number 5, 15 bits a
  pixel (5-5-5) with nothing see-through, which `formats/ui-picture.js` reads.

The port writes this record anew when it saves a city ([`CITY-LIBRARY-NOTES.md`](CITY-LIBRARY-NOTES.md), "The Load
window's record").

## Load Saved City

One window (`game/files/load-window.js`, its rules in `game/files/load-layout.js`), 478 x 353, no strip down its left
side, in the middle of the screen: (721, 363) on film, and (161, 123) of the menu's 800 x 600. The same window is the
game's Save As and the cities kept in the browser are listed in it ([`CITY-LIBRARY-NOTES.md`](CITY-LIBRARY-NOTES.md)),
and it is Load Scenario (`SCENARIO_LOAD` in `load-layout.js`). Places in the window's own pixels:

| Part | Where | Notes |
|---|---|---|
| Small map | a box of 194 at (18, 43) | the city's map stood on its corner; the map's top left corner is the diamond's right corner (fitted to the film, which leaves one way of eight) |
| "Look In:" | (202, 42) | `SC3StringsWindow` 0x286 |
| The folders' drop-down | (252, 40), 215 wide, 19 tall | white, each row with the folder's small picture |
| The list | (252, 70), 215 x 175 | ten rows of 17; the small picture 3 in, the name 24 in; the scroll bar at x 450 |
| "File Name:" and its field | (190, 263) and (252, 260), 214 x 19 | 0x222 |
| The five lines of figures | from (22, 247), 14 apart | MAIN9 in the kit's faint colour: Population, Funds, Date, Mayor Name, City Name (0x223 to 0x225, 0x22a, 0x229) |
| "Show City Stats" | (22, 328) | 0x287 |
| The tick | (425, 310) | |

- The titles: "Load Saved City" (0x220), "Load Starter Town" (0x2cf), "Load Real City Terrain" (0x24c).
- The names and small pictures are drawn with the load and save windows' own font (`SYSTEMLOADSAVE.FBF`), which is in
  colour: on its sheet 16 is the paper and 17 the rules between cells, 1 is ink in the colour asked for and any other
  value a colour of the file's own table. Its characters 6, 12 and 18 are the pictures of a folder, the folder above
  and a city, as on film.
- The first file of the folder is chosen when the window opens, as on film.
- Where a file has no picture the box shows the game's "no map" picture (`dialogs` `22bf46cb`, 194 x 194).

**Estimates.** The small pictures for a scenario, a starter town and a terrain (characters 19, 17, 16, by what each
shows). A starter town's picture is shown as it is, in the middle of the box. "Show City Stats" unticked takes the
map and the figures away (kept as a setting of the page). A second click on a row within half a second opens it, as
the tick does. What the drop-down lists (the folders from Cities down to the open one). A light line down the right
edges of the diamond on film is not drawn. With changes not saved in an open city, the save question comes before
the Load window (not on film).

**Not as the game.** The film's list has a row for the folder above in Cities itself; the page reads nothing above
Cities and leaves that row out there. In Load the File Name field cannot be typed into (in Save As it can), and the
keyboard does not move through the list.

**Beyond the game: Open Other File.** The game's window lists only what is under its Cities folder. The port's has
one button more, "Open Other File...", a blue button with the port's words at (252, 309), left of the tick (in our
row under the window in Load Scenario). It opens the browser's own file window for city files (`.sc3`, `.st3`,
`.sct`, `.snr`) from anywhere on the computer, such as a city saved to the downloads, brings them into the cities kept
in the browser and opens one as a chosen file is opened, behind "Loading..." with the tips after
([`CITY-LIBRARY-NOTES.md`](CITY-LIBRARY-NOTES.md)). Closing the browser's window without a file leaves the Load
window up. Where the browser keeps no library, the file is opened alone: it is kept among `state.cities` marked
`picked`, which `cityFolders` and the New City templates leave out, and is not listed.

## The box that fills

"Loading..." and "Saving..." (`SC3StringsWindow` 0x2dc, 0x2dd; `game/files/progress-box.js`): 256 x 154 in the middle of
the whole screen, with its strip and no X; a plate 37 tall along its bottom; paper from (16, 38), 236 x 71; the
trough at (31, 68), 206 x 16, filling with red `#ef6346`. On film "Loading..." comes up over the menu once the Load
window has gone and stays as the city appears under it. The page's bar shows two steps, since the page cannot tell
how far a city's reading is.

## The tips window

"The Llama Suggests . . ." (`SC3StringsTOD`: the tips are its texts 1 to 0x3a, the title 0x3b, "Next Tip" 0x3c,
"Show tips at startup" 0x3d; `game/start/tips-window.js`). On film it follows every city loaded. 307 x 274 in the middle
of the screen, with its strip, no X, a plate 36 tall; paper at (20, 39), 281 x 171; the llama (`sys` `e2b99e03`, 128 x
143) in the middle of the paper at (96, 53) with the tip written over it in MAIN9 from x 37, lines 14 apart, in the
middle of the paper's height; the tick box at (24, 218); Next Tip at (16, 235), 82 wide; the tick at (257, 235).

**Estimates.** Next Tip is pieced from the two ends of the round arrow button (`sys` `ba096c28`) with a middle
between: no blank button of that shape was found among the pictures. The widest a line of a tip may be (246; the
film's tip has lines up to 222). Which tip comes first is the page's dice; Next Tip goes on in the table's order. The
window must be answered before anything else. "Show tips at startup" is kept as a setting of the page, and is also in
the game's Preferences.

## Messages, and Exit

The message box of the kit (`gameui/message.js`) is laid out as the film's Exit question: 288 x 139 with no strip;
paper from (4, 39) to (283, 91); a plate along the bottom; the sign 12 in; one line of words 58 down with its middle
at x 161; pill buttons 98 wide, 10 apart, 38 above the bottom, their words 6 down. In a city the box is in the middle
of the city's part of the screen (on film at (768, 438), the city's part being 1824 x 1016), not of the whole screen.

Exit, as on film in all four parts: "Now leaving Sim City 3000." with OK and Cancel (title "Exit", `SC3StringsGUI`
0xa3; the words are `SC3StringsMessage` 0x16), then "Do you want to save the game?" with Yes and No (0x1f), then the
game closes.

**Not as the game, because a page cannot do it.**

- A page cannot close itself. From a city, Exit leads back to the title picture and the menu. On the menu, Exit asks
  the first question and then shows the title picture with a line of the port's, "The game would close here"; a
  click brings the menu back.
- A page cannot write into the game folder. Save City and Save As keep the city in the browser
  ([`CITY-LIBRARY-NOTES.md`](CITY-LIBRARY-NOTES.md)); where the browser keeps no library they hand the browser a file
  named after the city, behind the "Saving..." box, and a line of the port's says where it went.

**Estimates.** The layout of a message with more lines or more buttons (the paper grows by 14 a line). The X of the
save question leaves the city open. The warning sign on both questions is as on film; the note sign on the port's own
messages is a choice.

## The Settings menu and the keys

`MenuItem.INI`'s commands under "Change Settings & Exit": Save City (`10009002`), Save As (`10009006`), Load with its
list (Saved City, Starter Town, Real City Terrain and Scenario) and Exit (`10009005`); Preferences, City Options and
New City are in [`PREFERENCES-NOTES.md`](PREFERENCES-NOTES.md) and [`NEW-CITY-NOTES.md`](NEW-CITY-NOTES.md). Two
commands send the same number and are told apart by the parameter the list gives them (`FILE_COMMANDS` in
`formats/menu-items.js`). A command of this kind is done at once: it puts no tick by its button and takes no tool
(`game/files/file-commands.js`).

Keys, from the game's list ([`FRAME-NOTES.md`](FRAME-NOTES.md), "The keys"): Ctrl + S saves, Ctrl + Alt + S is Save
As, Ctrl + L loads and Alt + F4 exits (commands 30, 31, 28 and 102), each with its other keys. A browser keeps some of
these for itself. No game key works while the menu is up.

## How it is put together

- With no city named in its address the page opens on the menu; `?city=Farmsville` goes straight into that city (the
  browser tests use it).
- The opening screens are a piece of the desk that covers all of it (`game/start/opening.js`), so the game's windows
  open over them through the same code as over a city. The shared drawing loop draws only a city, so the opening screens
  draw themselves.
- The tips are a text table of their own (`SC3StringsTOD`). Where the copy of the game kept in the browser lacks a
  table the page reads, the page says to choose the folder again
  ([`BUILDING-WINDOWS-NOTES.md`](BUILDING-WINDOWS-NOTES.md), "A copy of the game kept in the browser"); without the
  tips the tips window is left out.
- Our settings window's Information page says which opening screen is up. Its Saved cities page lists only the
  cities kept in the browser; the game's Load window opens the game folder's.
- The kit's pieces for these windows: paper, a white field, the bar that fills, wide pill buttons, the stretched
  round button, a list of files with small pictures and a second click, a drop-down of folders; a window may have no
  strip, a plate along its bottom, no X, its tick elsewhere, and may stay up at Esc.

## Not built

- The intro film: not shown ([`INTERFACE-NOTES.md`](INTERFACE-NOTES.md), "Open questions"). The picture of a farm
  seen while a city starts on film is not the game's own but a file the registry can name
  ([`CREDITS-NOTES.md`](CREDITS-NOTES.md), "The farm picture").
- Sounds of windows opening ([`FRAME-NOTES.md`](FRAME-NOTES.md), "Sound on the game page").

## How it is checked

- `checks/checkopening.mjs` (no browser): the pictures are the sizes the layout counts on and every button and its
  words lie on the 800 x 600 screen; the whole scale at ten sizes; every city file's record,
  Berlin's and Farmsville's figures, the day of the year; the folders and their rows; the small map's turn; the load
  font's small pictures; the windows' texts and the tips; the six commands in the game's list.
- `tests/game-opening.mjs`: the page opened with no city: the menu drawn pixel for pixel on black; the title
  picture first; a button's pictures under the pointer and where the pointer counts as on it; the Load window's
  list, figures, map, tick box, folders and Esc; the other buttons; the menu at 1600 x 1200 and 640 x 480; our
  settings window over the menu and its Preferences button; an older page's backdrop setting dropped; Exit on the menu; a city loaded behind the box, the tips window; the Settings menu's Save,
  Ctrl + S, the Load list and Exit with both questions, back to the menu; a starter town by a second click; the save
  question before loading; Save and Open Other File into the library. Its three checks of the sound need the game's
  Sound folder and say SKIP without it.
- `tests/game-folder.mjs` also opens the page from a chosen folder with no city named: the menu comes up,
  "Choose another folder" offers "Back to the game", and a reload opens the menu by itself.
