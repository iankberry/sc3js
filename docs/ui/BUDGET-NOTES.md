# The Budget window

The game's Budget window on the game page, and what the city file keeps of the year's books.

- The toolbar's Budget button (under the menu with Ordinances and Neighbors) opens the window, 500 x 480, with its two
  faces, Expenditures and Income. The pill of the face on show stays pressed. The clock waits while the window is up,
  as on film.
- **Expenditures:** Ordinances, Neighbor Deals and Loans, then the six departments, each with the game's slider
  (0 to 120 percent) and a question mark that opens the adviser's word on it. Dragging a knob sets the funding in
  the simulation, and the figures follow at once.
- **Income:** Ordinances, Neighbor Deals, Business Deals, Transit Fares and Disaster Relief, then the three tax rates
  with the game's arrows and rate fields. The arrows step the rate by one, from 0 to 20.
- **Both faces:** the year so far and the year end estimate of every row, and the foot (income, expense and cash
  flow for the year so far and the whole year, current funds and end of year funds). The financial adviser's
  question mark opens their Discuss window on the news topics, and the tick shuts the window.
- **The rows' buttons**: Ordinances opens the Ordinances window (`ORDINANCES-NOTES.md`) through 0x724a82d7, as the
  toolbar's button does; Neighbor Deals opens the Neighbors Map (`NEIGHBORS-NOTES.md`) through 0x630288e9, as the
  toolbar's button does; Loans opens the Loans window and Business Deals the Business Deals window
  (`LOANS-NOTES.md`); each reopens the Budget when shut. The Loans button is grey only for a file with no budget
  record. The three question marks of Neighbor Deals, Loans and Business Deals open the game's help pages in the
  adviser's window.
- The window also opens by itself as the year turns, unless Auto Budget is on and the funds are not below nothing
  (`docs/systems/YEAR-END-NOTES.md`).
- Ctrl + B opens the window: the game's key list gives Ctrl + B command 20, and SIMSPR 0x10049bd4 posts 0x025ddc4a
  for it, what the toolbar's button sends.

Code: `src/game/city-hall/budget-layout.js` (measures, texts, rows and the figures' sums; pure) and `budget-window.js`
(the window; `openBudget(face)`, `wireBudget()`). `adviser-window.js` has a page of plain words for the help.
`src/city/budget-sums.js` reads and writes the record's sums. Checks `checks/checkbudget.mjs` and
`checkbudgetsums.mjs`, browser test `tests/game-budget.mjs`.

## Where it comes from

### The code (SIMMISC.DLL, SIMUI.DLL)

| What | Where |
|---|---|
| The toolbar button | `MenuItem.INI` 0x10008001: a command sending 0x025ddc4a, parameter 0. Ordinances is a message sending 0x724a82d7; Neighbors a command sending 0x630288e9. |
| Frame, pills, date box, headings, foot | SIMMISC 0x1001be4c. Colours: (127,120,176) the headings' faint violet, (31,32,111) the rows' navy, black figures, (255,0,0) a sum paid out. |
| Expenditures face | 0x1001eb9d. Its buttons send 0x32 (ordinances), 0x33 (neighbours), 0x34 (loans), 0x35 and 0x36 (help 0xbbc and 0xbbe), and the departments' question marks. |
| Income face | 0x10021b3d. It sends 0x32, 0x33, 0x35 (help 0xbbc), 0x37 (the business deals' panel), 0x38 (help 0xbbd), and 0xaf to 0xb1 (the taxes' question marks, sending the valve ids). Its heading is text 0x99 "Year to Date Income" (pushed at 0x10021d77), the same words as the foot. The table's 0xa7 "Yr. To Date Income" is asked for by no code. |
| The tax spinners | 0x10023f42: the rate byte of the budget record (`City.taxRates`). |
| The window's own commands | 0x1001e836: 0x20 OK, 0x21 and 0x22 the faces, 0x23 the financial adviser. |
| Pills and buttons | 0x1001dfbc makes the face pills from Gonzo picture 1 (a text button in font slot 0xc, TITLE9). 0x1001dee0 makes the picture buttons. |
| The slider | Object 0x230391b9 (SIMUI factory 0x1001a942, layout 0x1001b184). The budget sets its range 0 to 0x78, its value to the funding and its marker (+0x18) to 100, and places it at the row's x + 6. The knob is laid 2 in, plus the value's share of the width less 4 and the knob, rounded down. The marker is laid the same way at its value and centred under the knob. |
| Help | SIMUI 0x724a82de opens the adviser window in mode 2 with a page of `SC3StringsAdvisorHelp` (title in `SC3StringsAdvisorHelpTitles`): 0xbbb the window, 0xbbc neighbour deals, 0xbbd business deals, 0xbbe loans. |
| Sounds | the tick (button 0x20) 56 (event 21), every other button 12 (SIMMISC 0x1001e836, 0x10020cc9, 0x10023d2a; `../sound/WINDOW-SOUNDS-NOTES.md`) |

Pictures: Gonzo (0x42dec7d2) 1 is the pill (54 x 31, four frames), 9 the ordinances' book, 8 the neighbours' diamonds,
0x13 the loans, 0x14 the business handshake (36 x 24), 0x1c the knob (18 x 15) and 0xb the tax arrows (12 x 18, an up
half and a down half). SYS 0x82d6f678 is the question mark and SYS 0xa2defd9a the tick.

The departments' question marks show the topic their adviser filed under the department's slot (education
0xa2a4947c, health 0xe2a49484, fire 0x22a498d1, roads 0xc2a499ba, police 0x42a498c9, transit 0xe2a499be). The taxes'
show the topic filed under the valve's id (r 0x82a493a5, c 0x42a493c2, i 0x2a493dd). With no topic the button is grey.

### The film

Longplay #1, part 13 at 5:10 to 5:16 (Dec 2002, both faces), and part 1 at 11:58 (Nov 1906). The window is at
(662, 268) on the 1920 x 1080 screen, with no X but with the strip. Every place in `BUDGET_AT` was laid over these
frames until the two agreed to the pixel. Remaining differences are a pixel at most, and the pill widths (below).

- **The money sign is the fonts' `$`.** The game's fonts draw byte 0x24 as the simoleon. Their glyph leaves the gap
  after it that the film shows ("-§ 17,129"). Byte 0xa7 (`§`) is another letter. So every money figure of the game
  page is written with `$`: the Budget, the price beside the pointer (`tools.js` `gameMoney`), the information bar's
  funds, the New City window and the Load window's funds.
- **Fonts:** headings, rows, figures and the foot are SYSTEM9 (its glyphs match the film's figures pixel for pixel).
  "Meet Financial Advisor:" is MAIN9: its width and height on film are MAIN9's, not MAIN10's. The pills are TITLE9.
- **The slider:** the knob at 120 percent is at 246 (film, 2002, the funding raised) and at 100 percent 80 in from the
  groove (film, 1906). The light marker at 100 percent (235..242) runs down every slider row, 24 tall from each
  row's top + 2.
- Year to date in December covers 11 of 12 months. The end of year funds are the funds and the year's estimated
  cash flow (492,255 + 44,453 = 536,708 on film), as `sim.budget()` gives.

## The financial adviser's question mark

The game's button 0x23 (`0x1001e836`) posts `0x724a82da` with the financial adviser. SIMUI's dispatcher
(`0x100032ea`, vtable `0x100a2674` slot `+0x28`) sends it to `0x10003c19`. That opens the adviser's Discuss window
(class `0x10005133`) on its first list, News Topics. The port does the same (`openDiscuss(desk, 'finance', 'news')`).

The departments' and taxes' question marks post `0x724a82dd` with the department's adviser and topic (`0x10020d55`).
That goes to `0x100039b2`: the adviser's window (class `0x10008b52`, mode 1) on that topic, as in the port. Whether the
game greys them with no topic was not read; the port does.

## The year so far after a city is opened

**What the record keeps.** The budget's record (SIMMISC saver `0x10007519`) keeps every Budget row's twelve months
of the last year and its year so far. Each figure is an 8-byte whole number, and the months are in calendar order
(January in the first slot). Each department also keeps this month's cost, which its estimate takes for each month
left (`0x10008f35`). The row behind each group of sums was read from the window's two year-so-far sums:

| Rows | Sums of the year so far |
| --- | --- |
| Income (`0x10008a3e`) | fares, ordinances, the deals' income, business deals, the three taxes, disaster relief |
| Expense (`0x10008ced`) | the departments, ordinances, the deals' cost, the loans |

Each estimate names the object it asks for the month's figure:

| Object | Rows |
| --- | --- |
| The ordinance layer (`+0x18`) | ordinances |
| `+0x1c` | the transit fares |
| The neighbour deals (`+0x24`) | the deals' cost and income |
| `+0x4e0` | business deals |

The order in the file, and each field's place in the budget object:

1. The funds, then the three taxes. Each tax has its valve and rate, its months (`+0x8c`) and its year (`+0xec`).
2. The six departments. Each has its number and funding, this month's cost (`+0x28`), its months, and its year
   (`+0x90`).
3. The ordinances: the cost and the income of the year (`+0x2c4`, `+0x32c`), then each month's pair.
4. The loans (`LOANS-NOTES.md`).
5. The relief: its year (`+0x394`), then its months.
6. An object of 132 bytes.
7. The fares: their year (`+0x3fc`), then their months.
8. The years of the deals' cost, the deals' income and the business deals (`+0x464`, `+0x4cc`, `+0x544`), then each
   month's three.
9. One more figure (`+0x4d4`). It is 0 in every city.

The head of the record, with the tax rates and the funding, is under "The record's head" below.

In all 15 of the game's saved cities, each row's year so far is the sum of the months ended this year. For example,
London on 20 May 1991 has January to April. Relief's year so far is 0 in every saved city.

**What the port does.**

- The record is read by `city/budget-sums.js`.
- When a simulation starts, its books are the file's year sums over the months ended this year (`sim.openBooks`).
  The estimate therefore takes the month under way and those after it, as the game's does (`0x10008c7a`: 12 less
  the month, plus one).
- At a month's turn, the month just ended goes into its slot and every row's year follows the books
  (`sim.keepSums`). At the year's end, the years go to nothing.
- The departments' cost this month is kept at each month's turn, so a city only looked at between turns (a Sim made,
  edits undone) writes the record as it was read.
- The port writes all of this back when the city is saved.
- The year's end pays the whole year's books into the funds, the months before the load included, as the game does.

## The record's head: tax rates and funding

The budget's record (class 0xa11bcc54, saved at SIMMISC `0x10007519`) starts with the funds, and goes on:

| bytes | what |
| --- | --- |
| 8 | the funds |
| 4 | 3 |
| 3 × 109 | for homes, shops and industry: the valve's number (3000, 5000, 8000), **the tax rate** in a byte, thirteen sums of money |
| 4 | 6 |
| 6 × 117 | for education, health, fire, roads, police and transit: the department's number, **its funding** in a byte, fourteen sums of money |

`City.taxRates` and `City.funding` read the record, and the save writes it (`Sim.saveTaxRates`, which keeps the
valves' figures in step with it). Worked back from the valves' figures, the tax rates come out the same as the record
in every one of the game's cities, and the funding the same but two figures off by one; roads and transit are only in
the record (Berlin funds its roads at 112% and its transit at 120%).

A file whose valves tell of other tax rates than its record opens at the valves' rates (`openingTaxRates` in
`sim/growth/demand.js`): such a file was written by a save that kept only the valves, or by the game between a change of
rate and the month's end, which then opens at the rate before the change. Funding has no such sign: a file opens with
the funding its record has.

## Estimates (not from the game)

- **The pills' widths.** On film they are 110 and 76 wide for words of 81 and 45 (so the pad is 29 or 31). The
  page's is 30, a pixel out each way. The words are centred and do not move when pressed. - **The month's name** is
  English ("December 2002"), as on film. Whether the game takes it from a table was not found. - The face and the
  place the window was left on are kept while the page is open. The game's rule for this is not known. Where the
  window first opens on other screen sizes: the film's share of the room. - **The help pages** go in the adviser's
  window with the plain face and no topic picture. No film shows one. - **Disaster Relief** shows the relief paid
  (`docs/systems/YEAR-END-NOTES.md`); its year-end figure is the current month's relief alone, as the game's own sum
  has it. - The marker's colour is `#a0b6ff`, read from the film (`#9db5ff` there, through the video).
