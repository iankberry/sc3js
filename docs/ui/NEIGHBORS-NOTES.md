# The Neighbors Map window

The toolbar's Neighbors button (Adjust & Review, `MenuItem.INI` 0x10008005, a command sending 0x630288e9) and the
Budget's Neighbor Deals button open it; its X shuts it.

`src/game/city-hall/region-map.js` and `neighbor-layout.js` (pure), and `neighbor-window.js`: a window 372 x 445 with an
X, first at 50,50, titled "Neighbors Map" (SC3StringsWindow 0x117). It shows:

- the compass, with N W S E turning with the view;
- "Nat'l Pop" and the nation's people from the city's file;
- the map: the land round the city as the game makes it, the four neighbours' names and people where they lie,
  the city's name and people in the middle, a small picture under each neighbour for each kind of deal in force
  (power, water, garbage), an arrow by each neighbour that lies over land, and the chosen neighbour's outline in
  blue;
- "City:" and a field with the chosen neighbour's name. Typing over it renames the neighbour in the city, in each
  of its deals and offers, and on the map, and the city is then unsaved;
- "Current Deals:", "Rate:" and "Monthly Contribution:" over a list of the chosen neighbour's deals in force, each
  in the game's words: what it does ("Gives you garbage"), its rate with the unit ("$9/100 Tons") and the month's
  money (less than nothing where the city pays);
- "Discuss Deal:" and its button (below).

A click on a neighbour's land chooses it. The window first chooses the second of the four, as on the manual's page.
The clock runs while it is up, and its figures are laid out again each day.

Check `checks/checkneighborwindow.mjs`, browser test `tests/game-neighbors.mjs`.

## Where it comes from

- **The window**, SIMUI 0x100518dc (the Budget's 0x33 makes it, SIMUI 0x1001210c). Every place is a rectangle in
  the code; labels are the game's text controls, MAIN9, place code = column x 3 + row, 2 px in:
  - the plate round the field and the button, a polygon of 12 points (0x10051c53), plate blues 7c90ff / a8b4ff;
  - the compass, Maps picture 0xd at 20,50, letters 0x11d-0x120 (0x10051df5);
  - "Nat'l Pop" 0x165 and the figure, box (240,50,120,60) (0x1005278e);
  - the map's two rings from 30,39, 306 square, and the land picture at 31,40, 302 square (0x10052ed2);
  - names and people white, box 100 wide, the name two lines tall, at UL 82/113, UR 182/113, LL 82/213,
    LR 182/213, the city 132/173; names cut at 30 characters with "..." (0x100532c3);
  - the deals' pictures (Maps 0x27 power, 0x22 water, 0x24 garbage, 12 wide) centred at UL 130/153, UR 230/153,
    LL 130/253, LR 230/253 (0x10053b30);
  - outlines 94 square at UL 86/96, UR 184/96, LL 86/194, LR 184/194, the chosen one blue 6892f7 (0x1005487b);
  - "City:" 0x29a and the field at (18,329) 98 x 17, at most 25 characters (0x100524ce);
  - headings 0x13d, 0x29b, 0x13e (0x100529ce), and the list (30,380,311,60), rows of 14, lavender dadeff, the
    deal's words cut at 145 px (0x10054e20); the cells at x 33, 180 and 267 as on the manual's page;
  - "Discuss Deal:" 0x29c and the button, Maps picture 0x26 (4 states, 38 x 33) at 322,310 (0x10053519).
- **Clicks** (0x100546bd): the land is a 3 x 3 grid turned on its point. The four edge cells are the neighbours,
  the middle the city, the corners nothing.
- **Where each neighbour lies**: the neighbour on each edge of the city, turned with the view. The game counts the
  view's turns the other way round from the port (game turn = (4 - port turn) & 3); the compass's N is at place
  g, W at g + 1, S at g + 2, E at g + 3 (top, left, bottom, right).
- **The land round the city**, SIMDIRT class 0x43010716 (0x10018e24 reads the city, 0x10018f79 makes the
  picture): a 256 x 256 grid of signed bytes. The city's height over its water fills the middle 86 x 86 from 85.
  Beyond each edge of the city whose middle is under water lies sea (-20), a triangle out to the picture's corners;
  beyond the others the city's edge row is copied to the border. The corners are drawn between -2 and 10, then
  squares are split again and again, each new point between two others moved by a random amount (below the mean
  two thirds as deep). The random numbers are the game's linear congruence (`s * 0x41c64e6d + 0x3039`, bits 16 to
  47), always from the seed 0x83010c56, so a city always has the same land round it. Colours by height from Maps
  picture 0x21, row 3. The turn of the land was settled against the river on the manual's page.
- **The arrows**: SIMUI 0x10055267 goes through the window's neighbours and places a small Maps picture for each one
  whose record byte +0x30 is 0, the byte SIMMISC hands it through slot 0xa4 (0x1001698a; the port's `land`, false for
  a neighbour across the water). Its place is fixed by its side of the map (table 0x100befe8 by the view's turn, the
  port's `neighborSpot`): top left 0x28 at (110, 125), top right 0x2b at (238, 125), bottom left 0x29 at (110, 245),
  bottom right 0x23 at (238, 245). The manual's picture shows none (where its city's neighbours lie is not known).
  Berlin has one across the water (Hawkin's Creek), `game-neighbors` section 2.
- **Discuss Deal**: as in the game it opens the talk with the neighbour (a posted 0x724a82e0 with the deal's kind,
  SIMUI 0x10003e62: the 384 x 354 window of the petitioners' family) and shuts the Neighbors window. The petitioner is
  the deal's terms (0xe9 to 0xee), filed fresh each time; its yes (Cancel Deal) ends the deal, its no keeps it
  (`PETITIONS-NOTES.md`).
- **The national population** is the last 4 bytes of the record with group 0xe11bddf6 (`City.nationalPop`).
  Frankfurt's file has 70,841,792. The manual's picture of the window, taken later in the same city, shows
  70,463,149. It grows each month by the game's rule (`HISTORY-NOTES.md`).
- **The words**: deal kinds 0x140-0x145, units 0x296-0x298. The deals are the city's own (`city/neighbors.js`).
- **Sounds**: a button 12, the X 56 (event 31), a tick 13 (SIMUI 0x10054274; `../sound/WINDOW-SOUNDS-NOTES.md`).

## Estimates

- **The colours** of the labels (797db5), the plate's edge, the compass letters and their shadow, the rings and the
  faint outlines are read from the code's colour ids and the manual's greyscale picture. No film shows the window.
- **The list's chosen row** is the kit's blue with white words. The manual's grey picture has it at grey 0x6f.
- **The arrows** are drawn at the place the code gives as the picture's top left, as the deals' pictures are.
- **Turning the view** while the window is up shows on its next day (or when it is opened again).
- **The sign of the month's money**: a deal the city pays for shows less than nothing ("-$504"), one it is paid for
  more. The manual's page only shows a deal the city is paid for.
- **Frankfurt's garbage deal**, on the manual's page as a deal in force, is still an offer in the game's file, so
  the window shows no deal for it.
