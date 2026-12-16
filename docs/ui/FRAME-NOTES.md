# The frame round the city: toolbar, information bar, demand meter, small map, pointers, tips and keys

The frame the game draws round the city, as the game page draws it: the toolbar down the right edge, the information
bar along the bottom, the small map and the demand meter in the bottom right corner, the game's pointers, tips and
the price under the pointer, and the game's keys; and the sound of the game page. This note says where every number
came from. The page itself and the window kit are in [`GAME-PAGE-NOTES.md`](GAME-PAGE-NOTES.md).

**Sources.** "the film" is Longplay #1, part 1, 1:00 to 3:00 and a few later frames (the game at 1920 x 1080,
nothing stretched), measured with `tools/frame_find.mjs`, which finds the game's own decoded pictures in a frame and
prints runs of colour; a video blurs a line by a pixel, so a figure read from lettering or a line is good to one
pixel, and a picture found is exact where it was found in most frames. "the pictures" are the game's files
themselves, compared with each other. "the code" is sc3kre's reading
([`re/analysis/`](https://github.com/nanofives/sc3kre/tree/8004598/re/analysis)) or the game's DLLs read directly.
Anything marked **an estimate** is the port's.

## The layout, from the edges

W and H are the screen's size in the game's pixels. On film W = 1920, H = 1080.

| Piece | Where | Source |
|---|---|---|
| Toolbar column | x from W - 96, y from 0 down to the small map; not see-through; the city stops at its left edge | the film; the code has the same 96 at 1024 x 768 (`HUD_SCALE.md`: side panel `[928 0 1024 610]`) |
| Small map's panel | 160 x 164 at (W - 160, H - 164) | the film (1760, 916); the code (`[864 604 1024 768]`) |
| Demand meter's panel | 41 x 88 at (W - 201, H - 88) | the film (1719, 992); the code (`[823 680 864 768]`) |
| Information bar | 64 tall at y = H - 64, from x = 0 to the meter's panel; the city stops at its top edge | the film |

The city has what is left: on film x 0 to 1823, y 0 to 1015. Under the cut corner of the small map's panel (below)
the city shows through.

`game/frame/frame-layout.js` is the rule as numbers, with nothing of the browser in it; `game/frame/frame.js` lays the
pieces out again on every change of the window's size.

### The toolbar column (pictures of `02F78C6D_MainUI.ixf` and `01024768_MainUI.ixf`)

Top to bottom, all at the column's left edge:

1. `01024768:0000fffd` (96 x 97) at y 0. The film has it there in all 121 frames.
2. `02F78C6D:0000ffff` (96 x 417), the column with the nine root buttons drawn in, at y 97. Found by its buttons: on
   film the root buttons' tops are 100, 136, 172, 208, 244 (Landscape, Zone, Transportation, Utilities, Civic), 316
   (Emergency), 388 (Meet), 424 (Adjust & Review), 460 (Settings), and in the picture the root buttons' own
   pictures (`0x100N0001`, 56 x 32) lie at x 33 and y 3, 39, 75, 111, 147, 219, 291, 327, 363.
3. Filler down to the last piece: `01024768:0000fffc` (96 x 32) repeated from y 514. **An estimate**: the film shows
   the clouds there but they repeat every few pixels, so the finder cannot say which piece or where its seams are.
   At 1024 x 768 nothing is needed: 97 + 417 + 96 is the 610 the code gives the panel.
4. `01024768:0000fffe` (96 x 96, its last 6 rows see-through) at y = H - 254, so that its solid part ends where the
   small map's panel begins. On film at 826 in all frames.

A white line runs down the column's left edge (x = W - 96) from the top to the small map; it is in the pictures.

**An open menu** is one picture, `0x100N0003`, drawn over the column. Comparing each with the closed column picture
pixel for pixel gives where it goes (the offset at which most pixels are the same), and the buttons' own pictures
found in it give where its buttons are:

| Root | Picture | Its top, from the column picture's top | Its buttons' tops in it (36 x 36 at x 0) |
|---|---|---|---|
| 1 Landscape | 96 x 247 | 0 | 21, 57, 93, 129, 165, 201 |
| 2 Zone | 96 x 308 | 11 | 10, 46, 82, 118, 154, 190, 226, 262 |
| 3 Transportation | 96 x 272 | 11 | 10, 46, 82, 118, 154, 190, 226 |
| 4 Utilities | 96 x 236 | 11 | 10, 46, 82, 118, 154, 190 |
| 5 Civic | 96 x 272 | 11 | 10, 46, 82, 118, 154, 190, 226 |
| 7 Adjust & Review | 96 x 273 | 118 | 11, 47, 83, 119, 155, 191, 227 |
| 8 Settings | 96 x 287 | 118 | 10, 46, 83, 119, 155, 191, 227 |
| 9 Emergency | 96 x 236 | 119 | 10, 46, 82, 118, 154, 190 |

The film agrees for the three menus it shows open: the first button of Landscape, Zone and Utilities is at y 118
(97 + 0 + 21 and 97 + 11 + 10), and the rest follow 36 apart. Root 6, Meet, opens nothing.

A button's picture (`0x0000NNNN`, 144 x 36) holds its four states side by side: 0 disabled, 1 normal, 2 pressed, 3
under the pointer (the film shows 1 at rest and 3 under the pointer).

**A menu of the third level** (the three densities, the two police buildings, the parks) is a list of words. The
film has the Parks list open five times (Longplay #1 part 1 at 4:06, 10:01, 11:09, 11:50 and 12:11; found by looking
for a dark line on the column's first pixel, which is otherwise white). With the Parks button at y 226:

| What | Where, on film | Source |
|---|---|---|
| The box | x 1747 to 1824, y 225 to 356: 78 x 132. Its right edge is on the column's first pixel and its second row is level with the button's top | the film, the same in all five |
| Its colour | (73, 103, 149) inside, which is the colour the list's record in `MenuItem.INI` carries (the film reads (74, 100, 145)) | the file and the film |
| Its edges | one pixel: lighter along the top and the left (the film reads (130, 156, 204) over water, about 56 more in each part), darker along the bottom and the right ((20, 41, 87), about 56 less) | the film; the 56 is **an estimate** to the nearest few |
| Rows | 16 tall, the first beginning one pixel below the box's inside top: 8 rows and a pixel above and below make the 130 inside | the film |
| Words | the game's `system9` font in black, 17 from the inside left edge, the tops of capitals 3 below the row's top. Drawn so, every one of the 870 letter and tick pixels of the port's is dark on the film's frame | the film |
| Width | inside, 17 + the widest name as the font measures it + 4 (76 for "Sports Park") | the film, one list: the 4 is **an estimate** for other lists |
| The tick | 7 x 7 in black, 5 from the inside left edge, from one row below the tops of the capitals, by the park last taken (Small Park at first, then Fountain, Sports Park, Playground) | the film |
| The row under the pointer | bright blue (the film reads (0, 23, 253); pure blue is taken) from 2 inside each side edge and 1 inside the row's top and bottom, its words white | the film |

The zone lists were looked for on film and not found (Longplay #1 parts 1 and 2, Longplay #3 part 1: the players take
densities by key). By the same rule they are the olive their record carries, (151, 175, 95). **An estimate**: the
words of an item that cannot be used (the darker edge's colour), and that the blue of the row under the pointer is
the same in every list.

### The small map's panel (160 x 164)

| What | In the panel | Source |
|---|---|---|
| `22f96e32` (72 x 70), the top left piece with the corner cut on a slant | (0, 0) | the film, 111 frames |
| `22f96e33` (88 x 70), the top right piece | (72, 0) | the pictures: it completes the 160 |
| `22f96e34` (160 x 94), the lower piece | (0, 70) | the pictures |
| The map: a square stood on its corner, 129 x 129 | (14, 15) | the code (`HUD_SCALE.md`, "Minimap"); the film has its points at about (79, 17), (15, 80), (143, 80), (79, 144), a pixel right and down of that, within the blur |
| Layers button `22f96e35` (four states of 36 x 35) | (114, 6) | the film; it opens View City Layers (`DATA-MAPS-NOTES.md`) |
| Zoom in `22f96e2d`, zoom out `22f96e2e` (four states of 26 x 29) | (14, 100), (120, 100) | the film |
| Turn left `22f96e2f`, turn right `22f96e30` | (34, 120), (100, 120) | the film |
| The view's outline on the map | a dark red line (about `#991e0c`), 31 x 30 on film at zoom 4 of 5 | the film |
| A small box with a minus at about (137, 141), 16 x 16 | **not built**: what it does was not seen | the film |

The map is the main view made smaller and the same way round: the corner of the city at the left of the screen is
at the left of the map, from each of the four sides, so a click or a drag on it goes the same way across the city.
`tests/game-frame.mjs` compares the two at every side. A click on the map goes there (`game/frame/small-map.js`).

### The demand meter's panel (`42fb77f6`, 41 x 88)

Three tracks 5 wide at x 5, 14 and 23 of the panel (R, C, I). Above the letters a track runs from y 35 to 50 and
below them from y 62 to 77: 16 rows each. A bar above zero grows up from row 50, one below zero down from row 62; at
zero one row shows at 50 (seen for C on film) or at 62 (seen for I). Colours on film: R `#14ba24`, C `#0000c7`, I
`#c0c41d`. How demand maps to rows is **an estimate**: the simulation's demand (the game's valves, -1 to 1) times 16.

The letters R, C and I between the two sets of tracks are not in the picture: the game writes them, as text
`SC3StringsGUI` 0x41, 0x42 and 0x43 (next to "Pop:" at 0x40). On film (Longplay #1 parts 3, 10 and 20, the panel at
(1719, 992)) their ink is MAIN9's R, C and I to the pixel, in the bar's navy, the tops of the capitals at row 52 and
the letters' cells at x 3, 13 and 25. Only R and C sit centred on their tracks by one rule; I is a pixel to the right
of it, so the page draws each at its place on film; where the game's rule for them is was not read.
`tests/game-frame.mjs` compares the panel's rows 52 to 60 with the film.

The globe at the panel's top (`52fb06f0`, 33 x 30 at (7, 0)) is the game's Visit SimCity Exchange
([`MEET-NOTES.md`](MEET-NOTES.md), "The globe button").

### The information bar (64 tall)

| What | In the bar | Source |
|---|---|---|
| `01024768:82790741` (824 x 64), the bar's left piece with its fields, pause, play, lights and the Query button drawn in | (0, 0) | the film (found at 0 and at 1) |
| `02F78C6D:82790742` (16 x 64) repeated to the right | at x = meter's left edge - 16k, back to the left piece | the film: 1703, 1687, ... all 16 apart, ending at the meter |
| The ticker: black | x 7 to 705, y 5 to 21 | the picture and the film |
| Ticker lettering | yellow about `#e8c850`, tops of capitals at y 10; a headline in red, underlined | the film |
| Four fields under it, y 23 to 45; their dividing lines at about x 5, 368, 482, 635, 706 | | the film; the code has 366, 480, 630 |
| City name, "Pop: n", funds, date: each centred in its field, navy, tops of capitals at y 31 | | the film: "JoJo City" 159 to 214, "Pop: 0" 408 to 443, the funds 535 to 580, "1/1/1900" 649 to 691 |
| Pause, lit: `52fb06e0` (22 x 22) | (712, 9) | the pictures: where it fits the bar's own drawing |
| Play, lit: `52fb06e2` (26 x 22) | (735, 9) | the pictures |
| The four lights for speeds 1 to 4: `52fb06e4` to `e7` (48 x 23), one picture a speed | (713, 29) | the pictures and the film |
| A small dark green light `52fb06e9` (10 x 11) while paused | (717, 34) | the film, 83 frames, all paused |
| The Query button `52fb06ea` (the round question mark; four states of 40 x 39) | (773, 9) | the film |

Paused on film: pause bright red, play dark, the first light dim green, the others grey. Running at the third speed:
pause dark, play bright green, three lights green, the fourth grey.

What runs on the ticker is in `ADVISER-TICKER-NOTES.md` and `HEADLINES-NOTES.md`.

## The smaller sets (the pictures)

The game has three sets of the frame's pictures and takes the one that fits. `checks/checkframe.mjs` tries the rule
at every size.

**The column, by the screen's height H.** The column ends where the small map's panel begins (H - 164, and the
foot's last 6 rows are see-through over it).

| H | Pieces from the top |
|---|---|
| 768 and more | the top piece (97), the column (417), fillers, the foot `01024768:fffe` at H - 254: the layout above |
| 600 to 767 | the column (417) from y 0, fillers, the small foot `02F78C6D:fffe` (25 tall, 19 of them solid) ending at the small map |
| under 600 | the short column `00640480:ffff` (334 tall, 328 solid) from y 0, and nothing else |

The short column's root buttons are closer together: tops 3, 39, 75, 111, 147 (roots 1 to 5), then 183 Emergency,
219 Meet, 255 Adjust & Review, 291 Settings. Its menus (`00640480:0x100N0003`) lie at 0 (Landscape), 11 (roots 2 to
5), 45 (Adjust & Review), 0 (Settings, the whole 334) and 83 (Emergency), found as for the tall set; their buttons'
tops are the tall set's but for Adjust & Review (from 12) and Settings (from 57). The check draws each of the 54
buttons where these numbers put it and compares with the menu's own picture: the worst is 11.9 of 255 apart in the
tall set and 5.3 in the short one (the menu pictures hold the buttons a shade darker).

**The bar, by the screen's width W.** The bar's own picture is `82790741` of each set, laid from x 0; between its
right end and the meter the filler `02F78C6D:82790742` (16 x 64) is repeated back from the meter.

| W | Picture | Ticker | Name | Pop | Funds | Date | Tops of capitals | Pause, play | Lights | Query |
|---|---|---|---|---|---|---|---|---|---|---|
| 1024 and more | 824 x 64 `01024768` | 8, 5, 697 x 17 | 6 to 369 | 370 to 482 | 483 to 635 | 636 to 707 | 31 | (712, 9), (735, 9) | (713, 29) | (773, 9) |
| 800 to 1023 | 600 x 56 `00800600` | 8, 6, 473 x 17 | 6 to 145 | 146 to 258 | 259 to 411 | 412 to 483 | 32 | (488, 9), (511, 9) | (489, 29) | (549, 9) |
| under 800 | 440 x 64 `00640480` | 8, 6, 332 x 17 | 6 to 343, a row lower (top 52) | 6 to 118 | 119 to 271 | 272 to 343 | 31 | (348, 14), (371, 14) | (349, 34) | (399, 14) |

The fields were found in the pictures as the lighter boxes; the buttons by laying the lit pictures over each bar.
The bar is 64 tall in all three (the 56-tall picture leaves the top 8 rows to the city). **An estimate**: the filler
under the 56-tall bar, and the fillers of the column at heights between the three the game was made for.

The words are `main9` in the game's navy (`#31347b` on film), centred in their fields. "Pop:" is `SC3StringsGUI`
0x40. The lit pictures of `02F78C6D`: `52fb06e0` pause, `e1` pause in yellow, `e2` play, `e3` play in yellow, `e4` to
`e7` the lights at speeds 1 to 4, `e9` the small light while paused, `ea` the Query button, `f0` the globe (33 x 30,
at (7, 0) of the meter's panel).

## Tips and the price

**A tip** (the film, over a root button and over three second-level buttons): a box with a black line round it, the
fill a pale cream (`#ffffe1` is the nearest plain value; the film reads `#fcffe6` to `#fffff0`), black letters. 16
tall; as wide as its words plus 3 either side of them; the words start 3 in and the tops of capitals are 3 down. Its
right edge is 3 left of the button's left edge and it is centred on the button's height. For a root button the
button's left edge is where its picture begins (x 33 of the column).

**The price that follows the pointer** while a tool is in hand: the same kind of box, 16 tall, with the price in the
game's currency sign. Its top left corner is about 10 right of and 45 below the pointer's hot spot (three frames:
+9/+45, +10/+46, and one in motion). Near the toolbar one frame had it to the left of and nearer the pointer: the
rule for keeping it on the screen was not worked out (**an estimate**: it goes to the pointer's other side where it
would leave the city's part of the screen).

## The bulldozer's mark (the film)

Longplay #1 part 6 at 11:12 and part 5 at 1:37. With the bulldozer over a building, the whole building is washed
teal, picture and lot, as Query washes it, and the tag reads the price of all its tiles ("§20" over a 2 x 2 block of
flats). A drag marks a rectangle: every tile in it teal, with no lines between the tiles, and every building it
touches washed whole ("§40" with a second block of flats, "§75" over a row of shops and their road). Over bare ground
one teal tile and no tag. This is the shared tool code (`app/tool-preview.js`, `app/draw.js`), so the viewer shows
the same. **An estimate**: that trees in the stretch are washed too (the film shows it for a zone's drag), and the
teal's strength, which is the one the other tools' marks have.

## Pointers (the film)

Over the frame and over windows: the plain arrow. With a tool in hand over the city: a small white triangle with a
black edge, 10 x 10, its top left corner the hot spot, and the tool's picture below and right of it. These are the
game's own pointer files (`Apps/Res/UI/Shared/Cursors`, 96 of them), given to the browser as the canvas's pointer
(`game/pointers.js`), so it never lags behind the mouse: a picture made at the page's whole blocks of screen pixels
(`image-set`, or a plain picture where the browser has no `image-set`). Tried in Chrome at ratios 1 and 2; not in
Firefox. While the view moves at an edge of the screen the pointer is the pan arrow for that way.

## The toolbar's data (`MenuItem.INI`)

`formats/menu-items.js` reads it. Text table `0x225872FE` is `SC3StringsGUI`, `0x041F2625` is `SEStringsUI`. The root
menu has nine buttons in the file's order Landscape, Zone, Transportation, Utilities, Civic, Meet, Adjust & Review,
Settings, Emergency; where each sits on the screen is in the code, and is the column picture's. A menu of the third
level carries a colour: the zone lists (151, 175, 95), transport (178, 122, 164), civic (73, 103, 149), Load (175,
185, 107), Start Disaster (218, 81, 133), snapshots (102, 163, 120): each the colour of its column. Two commands that
send the same number are told apart by the parameter the list gives them (`FILE_COMMANDS`).

## What the toolbar does

`game/frame/tools.js` has the table from the number a button's command sends to the port's tool, so both pages lay,
price and refuse through the same code (`app/tool-preview.js`, `app/highway-tool.js`, `app/tool-marks.js`). A command
that opens a window or is done at once (Save, Load, Exit) is found by `actFor`; one the page has no work for leaves its
button grey, as the game greys a button it cannot use (`canDo`).

- **Tools**: trees, demolish (in every menu), the nine zones, landfill, seaport, airport, de-zone, road, highway,
  on-ramp, bus stop, rail, train station, subway, subway station, rail to subway, power lines, pipes, police, jail,
  fire station, hospital, school, college, library, museum, and the eight parks of the Parks list; Raise, Lower and
  Level Terrain and Place Water (`systems/TERRAIN-TOOLS-NOTES.md`).
- **Windows and commands**, each in its note: the power, water and garbage building windows, Landmarks and Rewards
  ([`BUILDING-WINDOWS-NOTES.md`](BUILDING-WINDOWS-NOTES.md)); Meet ([`MEET-NOTES.md`](MEET-NOTES.md)); Adjust &
  Review (`BUDGET-NOTES.md`, `ORDINANCES-NOTES.md`, `NEIGHBORS-NOTES.md`, `DATA-MAPS-NOTES.md`);
  Settings ([`OPENING-SCREENS-NOTES.md`](OPENING-SCREENS-NOTES.md), "The Settings menu and the keys"); Emergency
  ([`EMERGENCY-NOTES.md`](EMERGENCY-NOTES.md)); Take and View Snapshots ([`SNAPSHOTS-NOTES.md`](SNAPSHOTS-NOTES.md)).
- **A button with a list** (a click picks up the item its tick is by and opens the list) and **the button of the tool
  in hand** (a click puts the tool away): **estimates**; whether the game opens a list at a click or only while the
  button is held is not known.
- **A line tool** takes two clicks or a drag, as in the viewer.
- Tips come up at once; the bar's are above their buttons. Pause and play turn yellow under the pointer. Each of the
  four lights sets its speed.

### Query, and the pointer with nothing in hand

**The round question mark on the bar is the Query tool.** The manual has it as "Query Tool" under the same picture
(p. 39), its tip on film is the game's word for Query (`SC3StringsGUI` 0x3c), and the bar's click handler (SIMUI
`0x10026973`, button `0x52fb5feb`) makes the Query tool and takes it up, with the button's click sound. On film (the
first play-through, part 1, 2:19) the road in hand is put away, the pointer becomes the arrow with the question mark,
and the button goes back to its plain state at once: it is a push button and is never shown down. The page's button
does that. Query is in no menu of the file.

- **With nothing in hand** the pointer is `center cursor`, a small cross in corner brackets (the view's own pointer;
  on film in the first play-through, part 1, 0:48 to 1:06, before any tool is picked). No tile is marked under it. A
  left click, as the button is let go, brings the place clicked to the middle (SIMSPR `0x10043540`; **from the code
  alone**, no such click is on film). Esc from any tool leads here.
- **Query** is a tool of its own: taken up by the bar's button, it shows the arrow with the question mark, marks what
  it is over in teal and a click asks. Esc puts it away; so does picking another tool. It has no key of its own.
- **Ctrl lends Query and Alt the bulldozer** for as long as the key is held (key down at SIMSPR `0x10049265`, key up
  at `0x100492e2`): what was in hand comes back when the key is let go, a stretch begun with the lent tool is given
  up with it, and neither key does anything while a button is held on the city. From the code; neither is used on
  film. On a Mac a click with Ctrl held is the system's second button, so while Ctrl lends Query the page takes that
  click as the first.

`game/frame/tools.js` has `takeQuery`, `asking`, `lend` and `giveBack`; `game/input.js` the pointer, the clicks and the
two keys. The port's own drag with the left button and the wheel are in [`GAME-PAGE-NOTES.md`](GAME-PAGE-NOTES.md), "The
port's own controls on the page".

### The right button

`game/input.js`: held on the city it scrolls from the anchor where it was pressed, drawn with the game's `anchor point
cursor` picture. Within 24 game pixels each way nothing moves and the pointer is the `early mover cursor`; beyond,
the view steps (pointer - anchor) / 2, at most 80, under the `pan ... arrow` for the way. Let go without leaving that
square, it was a click: the place comes to the middle. A right press while a stretch is being laid gives the stretch
up instead. The time between steps (50 ms) is **an estimate**: how often the game takes a step was not read.

## The keys

`Apps/Res/Hotkeys/ENGLISH.IXF` (entry kind `0xa2e3d56d`) holds the lists; group 1 is the city view's, 97 lines of
`ctrl alt shift key = 583838163 command 0 0`. Which flag is which: `1 0 0 S` is Save, `0 1 0 F4` is Quit, so the
first is Ctrl and the second Alt, and the third Shift. `formats/hotkeys.js` reads it, `game/keys.js` carries the
commands out, and `serve.py` and the folder's copy carry the file. What each command number does was read from
the game's own table (`SIMSPR.DLL` 0x10049a80), each entry a message sent to the toolbar's command or a call on the
view.

**Tools and the view:**

| Keys | Command | What |
|---|---|---|
| Q W E, A S D, Z X C | 1 4 5, 6 7 8, 9 10 11 | residential, commercial, industrial: light, medium, dense |
| V, Y | 12, 93 | de-zone, landfill |
| R, Shift R, Alt R | 15, 52, 14 | road, highway, bus stop |
| T, Alt T, Shift T, Alt Shift T | 16, 17, 53, 54 | rail, train station, subway, subway station |
| L, I, U, B | 13, 69, 70, 18 | power lines, pipes, trees, demolish |
| Shift U | 71 | Place Water |
| P, Shift P, F, H, K, Shift K | 24, 55, 25, 26, 27, 56 | police, jail, fire, hospital, school, college |
| J, Shift J | 57, 58 | small park, big park |
| / | 35 | pause, and go on at the speed it had |
| , and . | 36, 37 | a speed slower, a speed faster (only while it runs) |
| number pad + and - | 41, 42 | zoom in, zoom out |
| Page Down, Page Up | 43, 44 | turn the view (**an estimate** which way each turns) |
| Space | 50 | the place under the pointer to the middle |
| 1 to 5 (and the number pad's) | 75 to 84 | the five zooms, farthest to nearest |
| G | 63 | flips bit 0 of a flag of the view: taken as the grid (**an estimate**) |
| Esc | 85 | puts the tool away |

**Windows and files:**

| Keys | Command | What |
|---|---|---|
| Ctrl A | 19 | Meet (`0x724a82d0`) |
| Ctrl B, Ctrl O | 20, 21 | Budget, Ordinances |
| | 22 | View Data |
| Ctrl E, Ctrl R, Ctrl I, Ctrl D, Ctrl Y | 51, 59, 68, 72, 95 | the building windows: power plants, rewards, water, landmarks, garbage (`0xe2ed3560` with the window's own number) |
| Ctrl W | 73 | Neighbors (`0x630288e9`) |
| Ctrl P, F4 | 60, 61 | Preferences (`0xc3001401`) |
| Ctrl G | 94 | View City Layers (`0x82f3e33f`, the small map's Layers button) |
| F12 | 49 | Hide Toolbars or Show Toolbars by the state it asks (`0x624a8230`; posts `0x624a8201` or `0x624a8200`) |
| Ctrl N, F5 | 29, 86 | New City (`0xe3270fe9`) |
| Ctrl L, F3 | 28, 62 | Load Saved City |
| Ctrl F, F6 | 87, 88 | Load Starter Town |
| Ctrl T, F7 | 64, 89 | Load Terrain |
| Ctrl S, F2 | 30, 65 | Save City |
| Ctrl Alt S, F1 | 31, 90 | Save As |
| F10, Ctrl Q, Alt F4 | 33, 91, 102 | Exit (the frame's own shut) |
| Ctrl Alt Shift C | 40 | the cheat box ([`CHEATS-NOTES.md`](CHEATS-NOTES.md)) |
| Ctrl Shift A, Ctrl Shift S | 113, 114 | ask the frame for an object and call it; the makers' own, **not followed** |
| | 115 | flips a flag of the view no drawing was found to read: **not wired** |

32 has no work in the table. A browser keeps some keys for itself (Ctrl N, T, W and Q in Chrome); those commands have
other keys. The port's own keys stay beside the game's where the game has none: the arrows, + and - of the main
keyboard, Alt + Enter, and the key under Esc. No game key works while the opening screens are up or Terrain Edit is.

**Hide Toolbars** puts the frame's four pieces (toolbar, bar, meter, small map) out of sight and out of reach; the
city's part is then the whole screen (`game/frame/frame.js`). Four of SIMUI's parts take the message:

- **The frame's manager** (Init 0x10013ef3, handler 0x100144f2, registered at 0x10014280) makes four windows and
  keeps them in its list at +0x20: `0x42fb7deb` (class `0x2f95d57`), `0x42fb7dea` (class `0x12faf305`, the bar's
  part), `0x42fb7dec` (class `0x2f61b00`) and `0x42fb7ded` (class `0xe2f95af5`). On `0x624a8201` or `0x624a8200` its
  routine 0x10014842 calls each one's show (vt+0xf4 with the flag), keeps the flag at +0x24 (`0x624a8210`/`11` keep
  another at +0x25), lays the screen out again (0x10014a5d) and posts `0x624a8241` with the city's rectangle. Its
  maker (0x10013e4e) clears both flags, so a frame starts in sight: a city opens with it showing.
- **A small part the manager also makes** (vtable `0x100a2fb4`, maker 0x1001395f, handler 0x10013c12): a 16 x 16
  window `0x42ebdafa` (class `0x4324cc9b`) on the main window with two texts and tip messages (`0x22c010d0`,
  `0x22c010d2`), hidden and shown with the rest (0x10013b61). What it is was not found; the page has nothing for it.
- **The Internet chat's two screens** (0x10035bd4 and 0x10036914, sc3kre `SIMUI_CLUSTER1.md`) move themselves to
  (10000, 10000) to hide. The page has no chat.

So Hide Toolbars hides the manager's four windows and nothing else the page has; the page's four pieces stand for
them. Which of the four classes is which piece was not followed past the bar's, which matters to nothing here.

## Sound on the game page

The game page plays the same sound as the viewer, through the same engine. `app/audio.js` is the Web Audio side:
finding the sound files, the three volumes and the mute, songs in pieces, the engine's clock, the one door
`soundEvent`. It touches no element of either page: it calls `page.soundShown()` at each tick and
`page.soundShown(true)` when anything else a sound window shows may have changed, and gives a page `soundSettings`,
`setSound`, `nextSong`, `resetSound`, `soundNow` and `startSound`. `ui/audio.js` is the viewer's Sound panel alone.

**What the game page plays**, each from the same call the viewer makes:

| When | What | Where |
|---|---|---|
| the folder is opened | the loading loop, until the city is on the screen; then a song, the ambience and the vehicles | `game/files/folder.js` (`soundFolder`, `soundCity`) |
| a tool has done its work | the tool's own sound, or for a building the tile is told to the engine, which finds its sound and the thud of placing | `game/frame/tools.js` (`settle`) |
| a click where the tool cannot work | the error sound (30), or the one for no money (32) | `game/frame/tools.js` (`toolUp`) |
| Query | what the tile answers with | `game/input.js` |
| a zoom, a turn of the map | 1 nearer, 2 further, 4 a turn | `app/view.js` |
| the clock | pause 24, a light its speed's own (25 to 28), and the play sound (23) where the play button or `/` starts it again | `game/frame/info-bar.js` (`chooseSpeed`) |
| a button of the game's windows | the button click (12); a tick box or radio button 13; a window's X the close sound (56) | `gameui/desk.js` (`heard`), `game/files/folder.js` |

The kit makes no sound itself: the desk tells whoever put a function in `desk.heard` what was clicked (`'click'`,
`'tick'`, `'close'`) and the page plays the number, so the kit stays free of the browser's audio. A control marked
`quiet` is not reported: pause, play and the four lights, and the small map's zoom and turn buttons, make the clock's
and the view's own sounds and no click with them.

The volumes are set in the game's Preferences window ([`PREFERENCES-NOTES.md`](PREFERENCES-NOTES.md)) and kept with
the viewer's Sound panel's (`sc3k-sound-settings`). The viewer's Sound panel has a mute and Next song; on the game
page the sound is set in the game's Preferences alone, which our settings window opens
([`GAME-PAGE-NOTES.md`](GAME-PAGE-NOTES.md), "Our own window").

**Estimates.**

- Which control makes which of the interface's sounds. The sound plan found button click 12, checkbox 13, small click
  146 and close window 56 played from about a hundred places in `SIMUI.DLL`; which of the toolbar's buttons, the
  bar's lights and the list's rows play 12 was not read from the code.
- The fourth speed's sound is 28, the last of "run, pause, the four speeds, 23 to 28" in the table; the calls that
  play them were not found (sound plan), so the order is the table's.
- That pause, play, the lights and the small map's buttons make their own sound alone, with no button click as
  well.
- The play sound on the play button: the viewer plays it for its P key; the game page takes the bar's play button to
  be the same thing.

**Not built.** The sounds the engine itself plays when a window opens or closes (its events 11 to 50).

## Estimates

Gathered from above: the column's fillers; the list's edges, its width and its unusable items; the demand meter's
scale; the price's box at the screen's edge; that trees are washed by the bulldozer; the list buttons and the tool
in hand's button; which way Page Up and Page Down turn; G as the grid; the right button's pace. Also the small map's
colours, and the outline as the screen's part made smaller.

## Not built

- The small map's box with a minus.
- The pointer held by the page so that the top edge scrolls in full screen (the system's menu bar comes down there):
  it needs the page to lock the pointer and draw the game's itself.
- The sounds of windows opening and closing.

## How it is checked

- `checks/checkframe.mjs`: the layout at the seven sizes 640 x 480, 800 x 600, 1024 x 768, 1512 x 982,
  1920 x 1080, 2560 x 1440 and 3840 x 2160 and 5,046 between them (pieces meet, nothing overlaps, the city's part is
  what is left); the three sets' pictures are the sizes the rule counts on; the file's menus and buttons; each of the
  54 buttons drawn at its place against its menu's picture in both sets; the lit pictures inside each bar; the keys
  read (97) and four known ones.
- `tests/game-frame.mjs`: the page at sizes from 640 x 480 to 3840 x 2160 and back, each piece drawn where the
  rule has it; every root's menu, which buttons are live; a road, a police station from its list, dense residential,
  the bulldozer and pipes through the toolbar with the mouse, the tip's and the price's places; the pointers; the
  keys; the bar, the lights and the meter; the small map; and the same edits done in the viewer leave the same funds
  and the same city file, byte for byte.
- `tests/game-keys.mjs`: the game's keys for the windows and files.
- `tests/game-sound.mjs` (needs the game's Sound folder): the loading loop and the first song; the mute and the
  next song, what is kept, our settings window's reset and its Information page; the clicks of the toolbar's buttons and of a
  window's X; a road, the error sound, a police station, the bulldozer and Query; the zoom keys, turning, the speeds,
  pause and play; and the viewer opened beside it has the volume set here.
- `tests/game-screen.mjs` finds every pixel a whole block at ratios 1, 2, 1.5 and 1.25 with the frame up.
