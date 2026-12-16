# The Ordinances window on the game page

One of the money windows of [INTERFACE-NOTES.md](INTERFACE-NOTES.md). The toolbar's Ordinances button, Ctrl + O and the Budget's
Ordinances button open it (`openOrdinanceWindow()`).

Each fact below is marked by where it comes from: **the code** (SIMUI.DLL, SIMSPR.DLL, read with capstone),
**the film** (Longplay #1 at 1920 x 1080, nothing scaled), **the files** (MenuItem.INI, the text tables, the fonts),
or **estimate**.

## How it is put together

- `src/game/city-hall/ordinance-layout.js`: the measures, the order of the rows, the money's words and colours, the
  scroll bar's thumb, what a point of the list is, and where the window first opens. It is pure, so the Node check reads
  it.
- `src/game/city-hall/ordinance-window.js`: the window. It has the list control (the advisers' bars and the ordinances'
  rows, moved by the pixel), the total, the blue square under the tick, `openOrdinanceWindow()`, and
  `wireOrdinances()`.
- The toolbar's Ordinances button (Adjust & Review, `0x10008002`) and Ctrl + O both open the window.
- `gameui/pieces.js` has `bubble`, the adviser's round button. `app/settings.js` has `ordinanceAt`, the place the
  window was last left.
- The money, the effects and what is on offer are all the simulation's
  ([ORDINANCE-RULES-NOTES.md](../systems/ORDINANCE-RULES-NOTES.md), `sim/city-hall/ordinances.js`). The window only
  shows them and passes or repeals ordinances through `sim.setOrdinance`, as the viewer's plain list does.
- Check: `checks/checkordwindow.mjs`. Browser test: `tests/game-ordinances.mjs`, at device scale 2 with
  pointer positions between pixels. `game-frame` expects `8002` to be live.

## What the game does

**How it opens (the files, the code).**
- MenuItem.INI `0x10008002` posts message `0x724a82d7`. It is the only button of Adjust & Review that posts a message
  instead of sending a command.
- SIMSPR.DLL's key routine posts the same message for hotkey command 21 (`0x10049be7`).
  `Apps/Res/Hotkeys/ENGLISH.IXF` puts command 21 on Ctrl + O.
- SIMUI.DLL also posts it from `0x1000a2d5`, `0x10002edf` and `0x10003203`. The last two are probably the Budget
  window's button.

**The builder (the code, SIMUI.DLL 0x1000a5ec).**
- The texts come from `SC3StringsWindow`:
  - `0x76` is the title.
  - `0x1c2` and `0x1c3` are the two headings, controls `0x62be6001` and `0x62be6002`.
  - `0x1c4` is the total's label, `0x62be6003`, and `0x62be6004` is the total's figure.
- The list is `0x62be6005`, in the box `0x62be6006`.
- The tick is drawn on a 44 x 34 square, `0x62be6008`.
- The window is `0x180 x 0x162`, which is 384 x 354.
- It opens at the place kept in the game's preferences, or at (8, 8) when there is none (`0x1000ad7d`).
- The total is red `(255, 0, 0)` when it is below nought and black otherwise (`0x1000b4a4`).

**The layout (the code, 0x1000b185).** It works in a content rectangle (L, T, R, B):
- The first heading goes at (L, T). The second ends 28 short of R.
- The total's figure ends 28 short of R and sits 46 above B. Its label sits 4 to the left of it.
- The box runs from under the headings to the top of the total's line.
- The tick's square is at (R - 48, B - 40), and the tick is centred in a 42 x 32 room at (R - 47, B - 39).
- On film R = 380 and B = 350.

**A row (the code, 0x10001d6c and 0x10001f96).**
- A row is a tick box, the ordinance's name and its cost.
- The cost is grey `(128, 128, 128)` for an ordinance that is not in force.
- For one in force, it is red `(255, 0, 0)` when it costs and black when it costs nothing or brings money in.
- On film an income has no plus: Industrial Waste Disposal reads "§10" in grey when off, and Leaf Burning Ban reads
  "§0" in black when on.

**An adviser's bar (the code, 0x1000114e).**
- The bar holds the adviser's name and a round button with a question in a bubble. The button is SYS picture
  `0x82d6f678`, 144 x 24, four frames of 36 x 24.
- The button plays the button click and opens the adviser's Discuss window on their ordinance briefings (the handler
  0x10001761 posts `0x724a82d1` with the adviser and 3). That window and the pages it opens are in
  [ADVISER-DISCUSS-NOTES.md](ADVISER-DISCUSS-NOTES.md). The bubble buttons are live as the kit's other buttons: lit
  under the pointer, pressed while held.

**Sounds (the code, SIMUI 0x1000162d, 0x1000b3d2).** An ordinance's tick 146 (events 42 and 43, passed or repealed),
the question marks 12, the window's tick 56 (event 41) (`../sound/WINDOW-SOUNDS-NOTES.md`).

## Measured on film

The window stands at (368, 25) in all three visits: part 4 at 13:10, part 11 at 14:10 to 14:34 and part 21 at 2:18 to
2:32. Every place below is in the window's own pixels. Text was found by laying the game's fonts over the frames
(correlation 0.99 or better). Pictures were found with `tools/frame_find.mjs` and a picture matcher.

| What | Where |
|---|---|
| "Ordinance" heading, MAIN9 | (6, 41) |
| "Current Monthly Cost", MAIN9 | (223, 41), ending at 351 |
| the sunken box (dark line top left, light line bottom right) | x 4 to 379, y 58 to 285 |
| what the list shows | x 5 to 378, y 59 to 284 (226 tall) |
| an adviser's bar: title blue with its lighter line | x 8 to 356, 26 tall; the first at y 63 |
| an adviser's name, MAIN9 | 12 in, 6 down from the bar's top |
| the bubble button | (320, bar top + 1) |
| an ordinance's row | 18 tall |
| its tick box | (8, row top + 2) |
| its name, SYSTEM9 | (23, row top + 2) |
| its cost, MAIN9 | ends at 356, at row top + 2 |
| the scroll bar | x 360, from y 63 to 280 (4 inside what the list shows at top and bottom) |
| "Monthly Total" and the figure, MAIN9 | y 288; the figure ends at 351, the label 7 to its left |
| the tick | (333, 311) |
| its blue square | (332, 310), 44 x 34 |

**Money.** MAIN9 draws `$` (byte 0x24) as the simoleon sign. The sign of `§` (0xa7) is another shape, and does not
match the film. Thousands are set off with commas ("-§2,156", part 21).

**Order.** The advisers come in the order Utilities, HEA, Public Safety, Environment, City Planner, Transportation,
Financial. Under each adviser the ordinances go by their numbers, smallest first, unsigned. That is how the game keeps
them: every group on film is in this order, and it is neither Ordinances.ini's order nor the alphabet's.
`checkordwindow` compares all 42 with part 21, row for row.

**Scrolling.** The list moves by the pixel: on film it stands 182 and 280 pixels down.
- It has 4 pixels of margin above the first bar and below the last row. The 1988 list (7 bars, 38 rows) is 874 tall
  and scrolls 648.
- The thumb is 16 tall and runs from 79 to 249, at 79 + floor(170 × top / most). The film's thumb is at 126 and 152
  at those two places, and the formula gives the same.

**The clock.** It runs while the window is up. On film the date goes from April to September 1988 during part 11's
visit, and the costs move with the population as the window stays open. The page does not hold the clock, and the
window's figures are worked out again each day.

## Estimates (not the game's)

- **Where it first opens.** The game would use (8, 8), but there the page's own gear covers the title. It first opens
  at the film's share of the room instead, which is (368, 25) at 1920 x 1080, as the building windows do. After that
  it opens where it was last left (`ordinanceAt`), as the game does.
- **An adviser with nothing on offer** has no bar (on film every adviser had something).
- **Scrolling steps.** An arrow, or a step of the wheel, moves the list one row (18 pixels). A click on the track
  moves it a page (226).
- **What a click toggles.** A click on the tick box or on the name passes or repeals the ordinance, as the kit's tick
  box with words does. A click on the cost does nothing.
- **The scroll bar.** It is left out when every row shows, which happens only with very few ordinances on offer.
- **The window does not lock the city.** The city can still be clicked while it is up.
- **Esc puts it away.** The game's window has no X.
- **Ctrl + O brings an open window to the front.** It does not shut it.
