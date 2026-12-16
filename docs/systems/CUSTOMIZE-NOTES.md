# Customize Your City

The game's Customize Your City has three parts, and the port has all three:

1. the user-made buildings the game ships drawn (`Apps/BARender/BAT.DAT`), the game's list of the buildings that may
   be replaced, a city's set of replacements kept in its file, the Query window's **Replace** and the **Building
   Replacement** window it opens, the Query window's **Architect** row;
2. the **Building Replacement Manager** that the **Select** button beside "User-Made Buildings:" opens in New City
   Options and City Options, with its filters, its strip of buildings, **Import Set** and **Clear Set**;
3. the **Building List Editor** that the **Edit List** buttons of both windows open: Add and Remove, the list kept in
   the browser, a building put on it from a `.bld` drawn from the file's own picture.

Code: `src/assets/user-buildings.js` (a mixin of `Assets`), `src/city/replacement-set.js` (the record),
`src/game/buildings/replacement-window.js` and `replacement-layout.js` (the window), `query/query.js` (`replaceable`,
the Architect row), `game/frame/query-layout.js` (Replace by the list), `game/buildings/manager-window.js` and
`manager-layout.js` (the Manager), `game/buildings/list-editor-window.js` and `list-editor-layout.js` (the List Editor),
`formats/bld.js` (the building file), `assets/made-buildings.js` (a building drawn from its file; a mixin of `Assets`),
`app/building-list.js` (the list kept), `app/building-store.js` (files from elsewhere kept in the browser),
`app/pick-files.js` (the browser's file window). Checks: `checkreplace`, `checkmanager`, `checklisteditor`; browser
tests `game-replace`, `game-manager`, `game-listeditor` (and `game-newcity`'s Select).

## What a replacement is

A replacement is made for a **kind** of building (an occupant record), never one building: every building of the kind
in the city is drawn as the user-made one and named as it. Nothing else changes: the building's figures, its zone,
its jobs and homes, its Query rows are its own (`SIMGEOM.DLL`'s occupant record keeps a pointer to an **override** at
+0x120, set by 0x10022ff1, and only three of its getters ask it first: the table of pictures 0x10022749, the name
0x10022813 and the architect 0x1002301d). The simulation never reads the override.

## The user-made buildings the game ships

The Building Architect (`Apps/Baapp.exe`, a program of its own) draws a `.bld` into the game's pictures once, when it
is added to the Building List; the game never draws one itself. The pictures are kept in `Apps/BARender/BAT.DAT`
(SIMINIT.DLL 0x10005ae2 registers it), an IXF file like the game's sprite files. The port reads it beside the sprites
(`Assets.wants`, `game-files.json`, `render-node.mjs`). For each building, all under the file's type 0xba1dbf1e and
the building's number as the group (the port's reader names them type, group, number = GZ group, instance, type):

| Record | What it is |
| --- | --- |
| 0x6300 | the table of pictures: 20 (5 zooms by 4 views), as every building's |
| 0, 1 | the pictures (RefPack sprites) and their anchors |
| 0x856cd19a | the override: a byte, the lot's width; the table's key (type, group, number); four texts, each a 32-bit length and its letters (name, architect, two more, empty but for a space in one); a 32-bit number, the building's own |

The game as shipped has 15 of the 17 buildings of its `Buildings` folder there (Tutorial House and Zweikky Unpainted
are not): by lot size 1 x 1 one, 2 x 2 six, 3 x 3 seven, 4 x 4 one. A copy of the game without the file has none to
offer (the page skips it).

## Which buildings may be replaced

`[ReplaceableBuildings]` of `SC3CityScheme.ini` (in `SYS.PAK`): 338 rows `type,1406,number=remark`, the type
0x207edc0e (`OccupantAttribs.IXF`) or 0x220055e1 (the add-on's), the group 0x57e. SIMINIT.DLL 0x10004e42 reads each
row's key; the text after `=` is a remark. Every one is an occupant of the game's files. Among them are fillers
(garages, gardens), every zone building, and of the placed buildings the library, the incinerator, the seven power
plants, the police and fire stations; not the pumping station or the subway station. That is what the film shows:
Longplay #1's hospital and oil power plant have Replace, the pumping station and the subway station do not.

The Query window shows Replace when the building's record is on the list (SIMUI.DLL 0x10062628 asks 0x10063fbc, which
asks SIMINIT.DLL's list with the occupant's own record). A building still going up is a construction record, not on
the list: no Replace (as on film).

A user-made building may stand in only for a building whose lot is as wide as its own (SIMINIT.DLL 0x100053be lists
the BAT buildings whose lot equals the size asked for).

## The record in a city's file

The IXF entry {0x79f4702d, 0, 0x99f47014} (the port's order), written by SIMINIT.DLL 0x10006328 and read by
0x100059d7: a key of three 32-bit numbers, all 0; a 32-bit count; then for each pair two keys of three numbers, the
occupant's ({type, 0x57e, number}) and the override's ({0x856cd19a, 0xba1dbf1e, number}). The game keeps the pairs in
a map by the occupant's key (`std::map` at scheme +0x8c), so they come out ordered by type, then group, then number
(estimate of the key's comparison; the shipped cities have no pairs to show it). Reading, the game asks BAT.DAT for
each override (0x10005b95, `GetResource` with 0x656cd1dd) and drops a pair whose building is not there; the port
keeps such a pair in the file and draws the building as its own.

Every city the game ships has the record, empty (16 bytes); the ten starter towns have none. The game's save writes
it whatever it holds, so the port's save gives a starter town the empty record after its other entries (`checksave`
counts them).

## The Building Replacement window

SIMUI.DLL: the builder 0x10066989 (size 0x242 x 0x19c, the plates), the texts 0x100661e0, the layout 0x10066ec7, the
handler 0x1006673b and 0x10066892, Replace 0x10066cae, Revert 0x1006714e, the upper box 0x10067261, the lower
0x100671d9, the list 0x10066d43; the picture control 0x1005a36d to 0x1005a806. A published screenshot of the window
(screenrant) agrees with every place.

- **Title:** SEStringsUI 0x12f with the size run on, no space: "Building Replacement2x2", as on the screenshot.
- **Plates:** the frame's title plate and strip; a plate along the bottom (4, 374) to (572, 408) that the tick stands
  on; two behind the pictures' words, (21, 237) to (572, 359) and (289, 44) to (572, 167).
- **The arrows' picture** (SYS.IXF 0x9a096d34, 128 x 328) at (238, 40): the two frames and the arrows between. Places
  are worked from its left (238) and from 0x16b, the code's figure for its right.
- **The list** of the user-made buildings of the lot's size, (21, 40) to (237, 167), in the order of their numbers
  (the screenshot: Dupont House, Garvey Plaza, Hotel Splash, North Shore Cannery, GuestHouse Building, Proton
  Building). The building's own replacement is chosen when it has one, else the first. Rows 16 apart in MAIN10: from
  the screenshot; the code gives the list a font of its own (0xe) not matched to the port's (estimate).
- **Edit List** (0x12e): in the middle of the room left of the arrows ((238 + 17 - its width) / 2), 4 under the list.
  It opens the Building List Editor (below); the window is out of sight until the editor goes (0x1006673b), and after
  the editor's tick its list is filled again and a building in the lower box taken off the list is reverted
  (0x1006600a).
- **The pictures**, 100 x 100 at (251, 52) and (251, 242), on cream (#ffffdb, from the screenshot): the largest of
  the five zooms that fits, unturned, in the middle. The lower one shows a building that is replaced with the dog-ear
  (SYS.IXF 0x5a096cfb, 23 x 27) at its top right. While the pointer holds it down it shows the building as it was,
  with its words; let go, the replacement again with the words of the list's choice (0x10066892 fills them from the
  list's choice, not from what was put below: kept).
- **The words** beside each picture, Name (0x139), Architect (0x132) and Size (0x133, "2x2"): boxes (367, 48) to
  (568, 121) and (371, 244) to (568, 312). The labels 7 in and 5 down, 14 apart, the values 78 right of them (the
  code sets a second column at 0x4c; where it falls is from the screenshot). Labels grey, values blue (the
  screenshot). The port's own: a value too long for the room left of the box's right edge (less 6) goes on in lines
  under it, broken between words, and the rows after move down; the game's text runs past the box (a long name, as
  Kankakee Jr. High School, ran off the window). The Manager's box does the same. The building as it was has no
  architect (0x1002301d answers nothing without an override).
- **Replace** (the green arrow down, 0x5a096d0d, four states of 36 x 21, at (254, 213); its word 0x130 ending at 265,
  194 down) puts the list's choice below; **Revert** (the arrow up, 0xba096d24, 38 x 23, at (309, 161); 0x131 at
  (342, 187)) takes it out. Each is live only when it can do something, and its word greys with it (the code colours
  the words by two figures, +0x20 and +0x24, not read: grey is an estimate). Both sound 146 (the small click).
  "Building Queried:" (0x12d) is in the code's font 0xd, in the port TITLE12 in the title's colour (estimate); the
  game sets it at the plate's corner (0x15, 0xed), the port 4 in and 3 down (a choice of the port's).
- **The tick** (0x23c - its width, (0x30e - its height) / 2) keeps what the lower box shows; the X keeps nothing.
  Both sound 13 (the tick box's click). The game then asks SIMINIT.DLL for the replacement (scheme slot 0xa4); in the
  port the city's set changes, the city is drawn again and counts as changed.

### What is the port's own

- The window opens in the middle of the screen (where the game opens it was not read).
- Where the game puts the window's list font and the information boxes' second column are matched to the screenshot
  rather than read; so are the cream and the greys.
- **Revert of a building already replaced:** the game's lower box and words ask the occupant record, which answers
  with the override until the tick, so in the game Revert may still show the user-made building until the window is
  closed. The port's Revert shows the building as the game's files have it.

## The Building Replacement Manager

SIMUI.DLL: the launcher 0x10012448 (the class 0x75942963 that New City Options' Select asks for, 0x1005e3a1 on its
button 0x2552485a) runs the window in 0x1001b3fa; the builder 0x1001c95c, the texts and the filters' pictures
0x1001bf97, the places 0x1001d283, the handler 0x1001c5ad and 0x1001c89a; the buildings 0x1001c3a8 and 0x1001bad8,
the filters 0x1001bd46, 0x1001d748 and 0x1001d84c, the list 0x1001d036, the strip's choice 0x1001d1b7 and 0x1001d7d6,
Replace and Revert live 0x1001bb56; Clear Set 0x1001b5e2, Import Set 0x1001bdc3, the tick's changes 0x1001b38d; the
strip's class 0x10018d4a (its panels 0x100191a5, its arrows 0x100192be and 0x10019451, its row 0x100186e5 to
0x10018b30). The manual's picture (p. 79: "Filters: 9 of 338 Buildings Selected") agrees with every place.

- **The window**, 0x27b x 0x1de (635 x 478), "Building Replacement Manager" (0x135); two plates of the frame, (0x10,
  0xe4) to (0x277, 0x1ab) behind the strip and the filters and (0x13d, 0x2c) to (0x277, 0xa6) behind the words; a
  plate along the bottom 0x23 high, 0x27 up, with the tick at (0x277 - its width, (0x391 - its height) / 2). It opens
  in the middle of the screen (the builder's end).
- **The buildings** (0x1001c3a8): every building of the game's files on the list ([ReplaceableBuildings]), 338. The
  game walks its store of buildings; in what order was not read, so the port keeps the list's order (an estimate).
  Each is sorted into one of five kinds (0x1001bad8): under Residential (3000), Commercial (5000) or Industrial
  (8000) of CitySim.ini's [AgentTypeHierarchy]; else under one of the 19 kinds of Advisor-CityPlanner.ini's
  [REWARD_BUILDINGS] (SIMINIT.DLL 0x10005995, read by 0x10005eed); else the rest.
- **The filters:** two rows of five buttons, each row one choice (a radio group, 0x100197ed, buttons packed side by
  side, 36 apart): the kinds (SYS.IXF 0xda096c77 a house, 0x5a096bba a shop, 0x9a096c11 a factory, 0x7a096c9f a
  present, 0x1a096c4f a hall) and the lot sizes 1 x 1 to 5 x 5 (0xfa096af4, 0x9a096b35, 0x7a096b55, 0xda096b70,
  0x7a096b86). The manual calls the kinds "Residential, Commercial, Industrial, Opportunity, and Reward"; the code
  puts the rewards fourth (the present) and every other building fifth. At first homes and 1 x 1. The kinds row
  stands at (0x14, under "Filters:"), the sizes 4 right of it. The size also chooses the list's buildings.
- **"Filters:"** (0x137) 0x14 in, 4 above the frame's bottom; right after it the count (0x138, "%x%  of %y% Buildings
  Selected", 0x1001cf45: the buildings shown and all of them). A gap of 4 between the two is the port's (the game
  puts the count at the label's right edge).
- **The list** of the user-made buildings of the lot size chosen, (0x10, 0x28) to (0x114, 0xab), the one chosen last
  time where it is there, else the first (0x1001d036); its building drawn in the upper box (0x130, 0x34), 100 x 100,
  and its Name, Architect and Size in a box from the frame's right + 1 to 0x273, 0x30 to 0x80. **Edit List** (0x12e)
  at ((0x124 - its width) / 2, 0xaf): it opens the List Editor (below), the Manager out of sight until it goes
  (0x1001c5ad); after the editor's tick the list is filled again and every building of the set and of the strip
  looked up again, those taken off the list gone (0x1001b513).
- **The frame** (SYS.IXF 0xda096ce5, 123 x 328) at (0x123, 0x28): the upper box, the two arrows, and below the frame
  round the strip's current building, see-through 100 x 100 at (12, 202) of it. **Replace** (0x9a096c66, four states
  of 36 x 21) at (0x133, 0xd5), its word ending at 0x13e, 0xc2 down; **Revert** (0xba096c8e, 38 x 23) at (0x16a,
  0xa1), its word at (0x18b, 0xbb). "Size:" (0x133) and the size run on ("Size:2x2") in the middle under the frame's
  lower box, 0x158 down.
- **The strip** (0x10018d4a), 0x267 wide at (0x10, 0xe4), as tall as its arrows (4 x 32 + 4 = 132): a dark raised
  panel (its five colours the class's own), a sunk line round the row 12 in and 11 down, and at its right a light
  panel for the arrows. The pictures are 100 x 100, 4 apart, the building's own or, replaced, its user-made
  building's with the dog-ear; the current one shows in the frame's lower box. By the class's figures it would stand
  one to the left of and two below the box (0x110 into a row 14 in, half the spare height down); the port draws it in
  the box. The row rolls half the way to its place at each drawing (0x10018b30).
- **The arrows** (0x590818e to 0x5908191: SYS.IXF 0xba096c28, 0xfa096c3d, 0xba096cd6, 0xba096cb6, four states of 42 x
  32) one above the other: one back, four back, four on, one on (the manual says three; the code steps 4), never past
  either end; held, again every 300 ms at the most (0x10019451). They make no sound.
- **Replace** is live when the list has a building and the strip a current one of its lot; it puts the list's
  building on the current one. **Revert** is live when the current one is replaced, and takes it off. Each greys its
  word with it (0x1001d6d2, 0x1001d70d).
- **The tick** keeps every change (0x1001b38d: each building whose user-made building differs from the city's is set
  through SIMINIT.DLL's slot 0xa4); **the X** and Esc keep none. Sounds: tick and X 13, the rest 146.
- **Clear Set** (0x136): the game's question, "Clear Building Set" (0x2bf) with 0x141, Yes and No; Yes empties the
  city's set **at once** (SIMINIT.DLL's slot 0xbc, 0x10004f9f), whatever the window's X does after.
- **Import Set** (0x134): the game's city file window under "Import Set from Selected City" (0x140); the set of the
  city chosen is added to the city's **at once** (SIMINIT.DLL 0x100057f9 reads with 0x100059d7 without emptying: the
  other city's pairs win, the rest stay; a pair whose user-made building is not in BAT.DAT is dropped). The port's
  window is its Load City window with that title (the manual's picture of the window is the same).
- **Kept from one opening to the next** (0x1001b9f3 writes them to a record of the interface, 0x1001b85e reads them):
  the two filters, the list's building and the strip's. The port keeps them while the page is open.
- **New City Options:** the game works on one set at a time (SIMINIT.DLL's scheme); what it holds when New City
  Options opens over a city or from the opening menu was not read. The port gives a new city a set of its own, empty,
  which goes on the city when Terrain Edit makes it.

## The Building List Editor

SIMUI.DLL 0x10027805 to 0x1002b32c: the launcher 0x1001241c (class 0x6594288b), the window's parts 0x1002ae96, the
places 0x10027b24, the handlers 0x1002ad33. A screenshot of the window matches the places.

- **The window:** "Building List Editor" (SEStringsUI 0x13b), in the middle of the screen. The code places every part
  but gives no size: the tick stands at (0x1d1, 0x134) on a plate along the bottom whose bottom is at 0x155; with the
  room the game's other windows leave (6 right of the tick, 4 under the plate) it is 513 x 345, an estimate that fits
  the screenshot.
- **Active List** (0x13c) at (0x14, 0x28); the list (0x14, 0x3c) to (200, 0xff): every user-made building on the
  game's list (SIMINIT.DLL's scheme, slot 0x9c), each put before the first whose name is greater, the names compared
  byte by byte (0x1002a5f9, 0x1000c92d). Its font is 0xe, as the Look in list's; the port draws it as the Building
  Replacement window's list (MAIN10, rows of 16), which is what the screenshot shows.
- **The picture**, 100 x 100 at (0xd2, 0x3d) in a sunk frame a pixel larger (0x4303e5b6, style 0x22), on cream
  (0x1002ab98: 0xff, 0xff, 0xd0 in the code; the port keeps the cream measured on the screenshots, as the Building
  Replacement window's). A building on the list: the largest of its pictures that fits, in the middle (0x1002ab12); a
  building file: its 200 x 200 picture made to fit the box less a pixel all round. **"Size: 3x3"** (0x133 and "
  %dx%d") in the middle of a line 100 wide at (0xd2, 0xa8).
- **Add** (0x13f): the arrow SYS.IXF 0xfa3a81ca (four states of 80 x 54) at (0xda, 0xc1), its word in the font 0xd in
  the middle (TITLE12, white, from the picture). **Remove** (0x13e): a pill 0x78 wide in the middle under the list
  ((0xb4 - 0x78) / 2 + 0x14), 0x108 down. Choosing a row of one list takes the other list's choice away; Remove is
  live with a building of the Active List chosen, Add once a file chosen is read (0x100281c2, 0x100284e2, 0x10028d64,
  0x10028d8f). When the window opens the Active List's first row is chosen, or the first file when the list is empty
  (0x10028c64, 0x10028d15).
- **Look in** (0x13d) at (0x140, 0x28); the folders (0x140, 0x3c) 0x1f4 - 0x140 wide; the files (0x140, 0x5a) to
  (500, 0x129): the subfolders and `*.BLD` files of the folder, each with a small picture of the list's font (6 a
  folder, 0xc the folder above, 0x12 a building file, 0x1002933f), a second click on a folder going into it
  (0x10027f4d). The game starts in the Buildings folder beside its program (0x10029cfb). **The port lists the game
  folder's Buildings folder alone** (the files a page reads; `serve.py` lists them as `building-files.json`, a
  folder picked or kept in the browser has them), and the port's own **Other Files** (below): its folder list has
  those two rows, and there are no subfolders. The files are by name with the case aside, as Windows gives them,
  without ".bld".
- **Open Other File...** (the port's own): the game's Look in list browses every folder of the computer (the drive
  and the folders down to the one shown, 0x10029001, 0x10027f4d); a page cannot, so a button of the port's under the
  Look in list and left of the tick, where the Load City window has its own, opens the browser's file window for
  `.bld` files. Each file picked that reads as a building file goes into Other Files, kept in the browser by its name
  (`app/building-store.js`, a database of its own; a file of the same name is written over), and the folder is shown
  with the first of them chosen; a file that is not one is named in a notice. A building put on from there is on the
  kept list as "Other Files/<name>" and read from the browser each time the game is read, on both pages. The tick
  forgets every file the list no longer has on it; files picked and not put on stay listed until the page is shut.
  Where the browser keeps no databases they last until then too.
- **Add** puts the file's building in its place by name, "+ " before its name until the tick (0x10028673, the text at
  0x100be4f4). A building of its name on the list (the names equal byte for byte) brings the Building Architect's
  question (BAMBEStringsMain 0xd "Duplicate Name Exists!", 0xe), Yes or No; Yes puts it in place of the other.
- **Remove** asks the Architect's question (0x22 "Remove Building!", 0x23), Yes or No (0x10028b15); Yes takes the
  building off.
- **The tick** (0x1002a7dc): with nothing changed the window goes; otherwise the Architect's question (0xf "Render
  New Buildings!", 0x25), OK or Cancel; Cancel leaves the window open, OK hands the files put on and the numbers
  taken off to SIMINIT.DLL's slot 0x90 (0x10006c35), which has SIMBABLD's renderer draw the files into BAT.DAT and
  write it again without those taken off, reads the list again and reverts every pair of the city whose building is
  gone (its slot 0xac). **The X** changes nothing. Sounds: Add, Remove and the tick 146.
- **What the port keeps instead of BAT.DAT:** a page may not write the game's files, so the list is kept in the
  browser (`app/building-list.js`, local storage): the numbers of BAT.DAT's buildings taken off and the paths of the
  files put on. Every city and both pages use it; each time the game is read the files put on are read again. A
  building's number is the one its file gives (the last of its words record), as the game's renderer files it: so a
  city saved with it names the same number the game would give it. The pairs of the open city (and of New City's
  waiting set) whose building is gone are taken out.
- **A building put on from a file** (`assets/made-buildings.js`; an estimate): the game draws it from its block
  model, which the port does not read. A `.bld` holds one picture of the building, as the Architect draws it in the
  game's first view
  ([`re/analysis/BLD_FORMAT.md`](https://github.com/nanofives/sc3kre/blob/8004598/re/analysis/BLD_FORMAT.md)). The
  port cuts the picture to its art and scales it so that it is as wide as the lot at each zoom (8, 16, 32 and 64
  pixels a tile), its anchor a quarter of its width above its bottom, as BAT.DAT's are; the nearest zoom is the
  third's drawn twice as large, as BAT.DAT's is. Against BAT.DAT's 13 buildings with the same number: in the first
  view every zoom as large (the height within 2 pixels or 2%) and covering 98% of what BAT.DAT's covers at the third
  zoom (`checklisteditor`). The other views have no picture in the file: the second and fourth are the picture turned
  over, the third the picture as it is (the light falls on the same side; they cover 80 to 85% of BAT.DAT's), so a
  building shows its first side from every view.
- **Not built:** the folders above and beside the Buildings folder as folders of the list (Open Other File takes
  their files instead).

## The Query window

- **Replace** as above; its click opens the window; what the tick keeps renames the building in the window.
- **Architect:** SIMGEOM.DLL 0x1001d943, the base of every building's rows, adds "Architect:" (SEStringsUI 0x132) and
  the override's architect when it has one, with the last of the sorting keys (0xffffffff): the last row. A gap
  before it, as a group of its own, is an estimate.
- **The pale yellow window** the manual describes (p. 73: "its background in the Query Window will be light yellow")
  is not in the game's code: the Query window's colour (SIMUI.DLL 0x1006255a: 0x5bee0, 0x5a020, 0x30020) is the
  colour of the tile's mark on the map (the object 0x584, `+0x44`), and no code reads the override for a colour. The
  manual may mean the cream the Building Replacement window draws the pictures on. Not built.
- **Many rows with Replace:** the game keeps its window's size and gives the rows a scroll bar (the hospital on film:
  Elevation to Number of Beds, the labels run on to second lines, a scroll bar down the right). The port does the
  same (`../ui/QUERY-ROWS-NOTES.md`).

## Longplay #1's "replaced" power plants

The index of Longplay #1 (part 14, 12:42; part 16, 9:30) has oil power plants "replaced" for $8,500. The film shows
the player placing new plants where old ones stood with the Power menu ("Select a Power Plant", "Oil Power Plant,
Cost: §8,500" at part 14, 13:02; a teal footprint over each plant, the funds falling by the plant's price): the
ordinary power plant tool, not Customize Your City, which costs nothing. It is not a separate feature; the index's
guess that the Query window's Replace did it is wrong.
