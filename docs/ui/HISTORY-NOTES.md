# The city's history, and the Graphs and Charts pages of View Data

The sixteen figures the game keeps of a city's past, the year's power and garbage books, and the Graphs and Charts
pages of View Data that draw them: what was read in the game's code and in the bundled cities, and which parts are
estimates.

Code: `src/city/history.js` (the sixteen figures in the file), `src/city/books.js` (the year's power and
garbage books), `src/sim/history.js` (the month's figures, the roll-up, the books' month),
`src/game/data/graphs-layout.js` and `graphs-page.js` (the Graphs page), `src/game/data/charts-layout.js` and
`charts-page.js` (the Charts page), `src/game/data/data-map-window.js` (the strip's two buttons turn the window to the
pages). Checks: `checks/checkhistory.mjs`, `tests/game-graphs.mjs`.

## The history (code, every bundled city)

Each figure is one object of the game's own series class (`SIMMISC` 0x10033556; a copy in every DLL): 12 months,
10 years and 10 decades of unsigned 32-bit numbers, newest first, then the scale the graph is drawn against. It is
saved inside the record of the part of the simulation that keeps it (0x10033e90 writes, 0x10033f5b reads): 33
numbers, 132 bytes. The vtable is 0x10041b78; +0x24, +0x30 and +0x3c give the newest month, year and decade.

| Figure | Record (group) | Where in the record | Scale | Its month's figure |
| --- | --- | --- | --- | --- |
| Approval Rating | 0xc259c02d | 132 before the end | 260 | the city's aura + 127 (`SIMMISC` 0x10002beb; `year-end.js` `approval()`) |
| Pollution | 0xc0a81498 | 3N² + 119 after the start | 100 | air and water made, a tile on average over the tiles that make or hold any (the layer's own averages, as the advisers read them), each a percent of `MaxAirPolluteForUI` / `MaxWaterPolluteForUI`, halved, held at 100 (`SIMECO` 0x10007a9e, 0x10007ddb) |
| Crime | 0x20a7ae7f | N²/4 + 17 | 260 | the average crime (`SIMSERV` 0x10007a59) |
| Residents | 0xc106c4f5 | 86 | own, least 10,000 | the R valve's supply (`SIMRCI` 0x10025199) |
| Education | 0xc106c4f5 | 218 | 150 | mean education of ages 0 to 89 with people (0x10025203) |
| Health | 0xc106c4f5 | 350 | 89 | their mean life expectancy (0x1002529f) |
| Land Value | 0xc0ab8a88 | 132 before the end | 260 | the average land value (`SIMRCI` 0x1001d69b) |
| Traffic | 0x029ca804 | 13N²/4 + 13 | 220 | the average traffic on roads and highways (`SimTransit` 0x100093e9) |
| Funds | 0xa11bcc54 | 556 before the end | own, least 200 | (funds + 100,000) / 1,000, from -100,000 (`SIMMISC` 0x100082f2) |
| City Size | 0xe11bddf6 | 664 before the end | own, least 100,000 | R + C + I supply (0x10028741) |
| Commerce | 0xe11bddf6 | 532 | own, least 10,000 | the C valve's supply |
| Industry | 0xe11bddf6 | 400 | own, least 10,000 | the I valve's supply |
| Unemployment | 0xe11bddf6 | 268 | 100 | workers (residents x working share) against jobs: 0, 100 with no jobs, else (workers - jobs) x 100 / (2 x workers) (0x100287a1) |
| National Pop | 0xe11bddf6 | 136 | own, least 10,000 | grows 67 a million a month; past a thousand million turned back with a draw; never under 1,500 x the city and its neighbours (0x100285bb, 0x10028eb2) |
| Power % | 0xe0afdf68 | 524 after the start | own, least 10 | the share of power made not used (`SIMUTIL` 0x100051b8) |
| Water % | 0x02bf0033 | 196 before the end | 100 | the share of water given not used (0x1000efa2) |

"After the start" counts from the record's body (after its 8-byte head and any "... Layer Start" label). All
sixteen are found in all 15 bundled cities (the check).

**The roll-up.** Each month every figure's value goes in front of its months (0x10033baa). In January the months'
mean, rounded down, goes in front of the years (0x10033c61); in a January of a year that ends in 0, the years' mean
goes in front of the decades (0x10033cf8). A fixed scale holds a value to it. A self-scaling figure works its
scale out again (0x10033885: the greatest of its 32 values x `fround(1.1)`, rounded half to even, not below its
least) before a month's or decade's value over scale / 1.1 goes in, and before every year's; reading a file does the
same at the end (0x10033e90).

**The labels.** Each month the game writes each figure's label again (`SIMMISC` 0x1002891b): its text with `%s`
replaced by the newest value. Six use their name alone (Approval, Land Value, Traffic, Funds, Power, Water).

## The year's books (code, every bundled city)

- **Power** (`SIMUTIL`, saved at 0x100045ec): at the body's start a slot (u32), a ring of 12 rows of 10 (u32), and the
  10 columns' sums; the Power % series follows at +524. Column 0 is what was sold to neighbours, then by plant kind:
  1 coal, 2 fusion, 3 gas, 4 microwave, 5 nuclear, 6 oil, 7 solar, 8 waste to energy, 9 wind. Each month the ring moves
  on a row, empties it and fills it with each plant's load (0x10004c60) and a power sale's amount (0x10003724). The sums
  agree with the rows in Berlin and Craterville (checked by hand) and in every bundled city (the check).
- **Garbage** (`SIMECO`, saved at 0x10006abb): at the body + 3N² + 37 seven u64 sums (made, imported, exported,
  recycled, burned, burned for power, buried); 270 bytes on, 12 months x 7 u64, January = 0, written for the month
  just ended (0x10007b5d). Valid in all bundled cities.

A city whose books are not found keeps fresh ones and writes nothing back.

## The Graphs page (code, the manual's picture p. 68)

- Title: `SC3StringsWindow` 0x184 (`SIMUI` 0x1002deb1). Tick boxes at page (20 + 120 x column, 210 + 24 x row),
  three a row; the sixteenth moves to the middle column (0x1002e380, 0x1002e0b8). First ticked: Funds, City Size, Power
  (0x1002e425). Spans: 0x170 to 0x172, the game's mode 3 (1 Year) when none is chosen (0x1002e6cb, 0x1002ed75).
- The page's places count from (38, 50) of the window: the graph control is (6, 10) of the page's (38, 40), 356 x 189
  (0x1002e544, 0x1002e630), its plot (1, 10) to (256, 167) of it (0x1002e60e), so x 45 to 300 and y 60 to 217 of the
  window. Points evenly spaced; a line ends at 10 + round((1 -
  value / scale) x 157) (the float at 0x100a4fb0). Labels (0x1002f7b4): row = floor((y - 10) / 10) of 16; if taken, the
  nearest free row up to 5 away, upward first; none free, or y outside the rows, stays at y. Connector strip from page x
  262 to 266; words at 266 (0x1002e19e, 0x1002f177).
- Years: 1 Year starts a year ago and shows the year under December; 10 Years shows Y + 1 under year Y where Y + 1
  ends in 0 or 5; 100 Years Y + 10 under the decade from Y where that is a multiple of 20.
- Each figure's colour and words come from its builder (`SIMMISC` 0x10002340, 0x10006c60, 0x10026795; `SIMRCI`
  0x1001cd3b, 0x100214e0; `SIMECO` 0x10005c82; `SIMSERV` 0x10006dbb; `SIMUTIL` 0x10003ef0, 0x1000d840; `SimTransit`
  0x10004750); table in `graphs-layout.js`.
- Font: SYSTEM9 (widths match the picture: "Approval Rating" 77, "Unemployment" 70); the kit's tick boxes and radio
  buttons take a font for it.
- A screenshot of the game: the lines are one pixel, stepped, not smoothed; there is no axis line, only light
  marks under the plot; a light blue line closes the plot's right end; the box and its bands are light blues, its
  edge etched. Tick boxes from (58, 252) of the window, radio buttons from (316, 381), 18 apart.

## The Charts page (code, the manual's picture p. 67)

- Title 0x183 (`SIMUI` 0x1001f19b). Five charts by the game's numbers: 6 Education (0x100212d4), 7 Electricity
  (0x10021e4e), 8 Garbage (0x1002248d), 9 Health (0x10022a13), 10 Population (0x1002358b); radio buttons in the
  picture's order.
- Bars: 20 of five ages, a bar only where the band has people (0x10021d68). Education is the band's mean education
  (y 0 to 150, step 20); Health its mean life (0 to 100, 10); Population its share x 100 (0 to 15, 5), a bar too small to
  see drawn 0.1948 (0x10024039). Ages 10 to 90 under bars 1, 3 ... 17. Bars #00d28f (0x10021d06); the axis's lines
  #adb1dc (0x100217ab); the axis's figures and words navy #353a80 (0x1002171a); the working ages 20 to 65 in #d28d5f
  (0x10021272): a band laid a quarter over the stripes, and "Workforce" (0x1e5) over it. "Resident Age" 0x1e6. Upright
  axis words: 0x1e4, 0x1e0, 0x1e1.
- Lines of words (0x1001f635): Education 0x1e2/0x1e3 (means of 0 to 89 and 20 to 65), Health 0x1f9/0x1fa, Population
  0x1fc/0x1fd (total; working share), Electricity 0x289 (the ring's whole sum), Garbage 0x1f8 (made x 0.125 tons,
  `SIMECO` 0x1000a870). Colours #353a80 and #d28d5f.
- Pies: heading 0x28a / 0x1f3, the control (19, 13) 180 x 18 (0x1001f73d): one line; the words that do not fit go to a
  second line it does not show ("Annually Averaged Electricity" shows "Annually Averaged" in the screenshot).
  Electricity slices in the game's order with its colours (0x1001f3df): coal, oil, gas, wind, solar, nuclear,
  microwave, fusion, waste to energy, neighbour deals. Garbage: Landfill (buried), Neighbor Deals (exported),
  Incinerators (burned + burned for power), Recycling, Collecting in Streets (the garbage lying now). A slice of nothing
  is left out (0x100240ea). The legend's controls from (20, 30), 167 wide, 14 tall for power's (0xe to 0x17) and 23 for
  garbage's (0x18 to 0x1c), each 2 below the last (0x100241bb); a box filled with the slice's colour and its words
  centred, black where red + green + blue > 384, else white (0x1002412f).
- Places, from the game's own rects counted from (38, 40) (they fit screenshots of the game within a pixel; the
  manual's grey picture is a little off): the box (14, 10), 356 x 189 (0x1002065f,
  0x100206c3); the bar chart's plot (93, 1) to (355, 155) of the box (0x1002161e), so x 145 to 407 and y 51 to 205 of
  the window, the bars spread across it; the lines of words (10, 200) and (10, 216), 356 x 20 (0x1001f64a,
  0x1001f66a). Font MAIN9.
- The pie, measured on the screenshots: tilted, 172 across, its top 80 tall and its side 26 deep, from (230, 91) of the
  window, inside the pie control (193, 50) 185 x 135 (0x100208c3); slices anticlockwise from twelve o'clock, lit from the
  left; each slice's percent written on it, about six tenths out from the middle.

## Estimates

- The light blues of the graph's and charts' boxes, bands, edges, marks and years: read on screenshots of the game,
  which are frames of a video in the display's colour profile, so within a few steps.
- The pie's shading (a gradient across, a little darker on the side) and where its percent words sit; the band's
  quarter strength over the stripes.
- The power row is filled from each plant's load at the month's turn; the game adds to the current row during the
  month. Column 0 is the sale's size when a grid sold that month.
- The radio buttons' and tick boxes' places on both pages (measured on the pictures and the screenshots).
- The figures are the port's own simulation's: where a figure rests on an estimate (water, land value, pollution's
  timing), its history differs from what the game would have kept. The cities' own saved history is kept as read.
