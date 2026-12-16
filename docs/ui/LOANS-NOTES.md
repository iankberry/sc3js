# The Loans and Business Deals windows

Two of the windows the Budget opens (`BUDGET-NOTES.md`): the loans, by the game's rules, with their window, and the
Business Deals window. The Budget's third, Neighbor Deals, opens the Neighbors Map (`NEIGHBORS-NOTES.md`).

## The loans

- **The loans themselves**, by the game's rules (`src/sim/city-hall/loans.js`, mixin `borrowing` of Sim): taking one
  out, the monthly payments, retiring, the limits. They are read from and written to the city's budget record
  (`City.loans` in `src/city/city.js`), so a save keeps them and the game's own loans load.
- **The Budget's Loans row** shows the year's payments so far and the year end estimate.
- **The Loans window** (`src/game/city-hall/loan-layout.js`, pure, and `loan-window.js`): the Budget's Loans button
  opens it; it is modal, 360 x 400, no X, centred on the screen. A table of the loans (month and year it is paid off,
  total to pay, still owed, paid so far), the sum borrowed and the limit, the financial adviser's question mark, the New
  Loan field with its arrows ($5,000 steps, $5,000 to $25,000), Accept Loan, and the tick. At ten loans the field
  gives way to the game's words "10 Loan Limit" and Accept Loan greys. Shutting it reopens the Budget, with the new
  figures. The clock waits while it is up.

Check `checks/checkloans.mjs`, browser test `tests/game-loans.mjs` (Berlin, device scale 2).

### The rules (SIMMISC.DLL)

| What | Where and what it does |
| --- | --- |
| Taking one out | IssueBond 0x10009150. Refused with 10 loans out (MaxBonds), when amt = floor(amount / 5000) * 5000 is 0 or over MaxBondAmt * 1000 (25,000), or when borrowed + amt is over 250,000 (MaxBondAmt * MaxBonds, 0x100092aa). The record: the month (1 to 12), the year it ends = year + BondLifespan (10), the amount, monthly = MonthlyPaymentPer1K (10) * amt / 1000, total = monthly * 120, owed = total, paid 0. Then borrowed += amt and the funds rise by amt. |
| The month | 0x10008080, the budget's monthly turn, with the month just ended (0-based index, year rolled back in January). Each loan pays its monthly sum into the year's bucket (+0x588) and that month's (+0x558 + 4 * index); owed -= monthly, paid += monthly. |
| Retiring | In the same loop: when owed is 0, or when the loan's month (1 to 12) equals the ended month's index (0 to 11) in the year it ends. borrowed -= amount and the record goes. **The loop then passes over the next loan that month** (the index moves on after the removal): kept as the game does it. |
| Numbers | `SC3BudgetLayer.ini` [Bonds]: MaxBonds 10, MonthlyPaymentPer1K 10, MaxBondAmt 25, BondLifespan 10 (`tuning.loans`). |

### The saved record

In the budget record (class 0xa11bcc54, at `City.fundsAt`), after the funding bytes: the loan count, an i32 at
fundsAt + 1253, then 25 bytes a loan (byte month, i32 year, amount, total, owed, paid, monthly), then an i64 of the
year's payments, 12 i32 month payments (January first) and an i64 borrowed. A new loan makes the record 25 bytes
longer; the save rewrites the archive's list of records. The rest of the record is in `BUDGET-NOTES.md`, "The year so
far after a city is opened".

London has 10 loans of 11/2000, 25,000, total 30,000, owed 28,500, paid 1,500, monthly 250; year 10,000; months
2,500 x 4, 0 x 6, 2,500 x 2; borrowed 250,000. Moscow, Criminalville and London Fires (scenarios) have 10 each; the
other files none. `checkloans` reads them all and writes them back byte for byte.

### The window (SIMMISC.DLL 0x10024367, layout 0x10024661, refresh 0x10025ed6)

Measured against the manual's picture (p. 91, 360 x 400), within a pixel:

- Inner box (4,35)-(356,396). Four columns of 88 from x 4. Headings (SC3StringsWindow 0x1b3-0x1b6) centred in their
  column, wrapped, from y 39. Rows 18 tall from 74, in a sunken table (6,73,348,181) with white bands of two rows
  at 74, 146 and 218. A column's figures start at its left + (88 - widest) / 2.
- Colours: month/year and total navy (#1f206f), owed red, paid black. "Total Borrowed" (0x1b7) and "Borrowing Limit"
  (0x1b8) end at x 180, their sums at 268, rows 257 and 275; borrowed red when above 0, the limit navy.
- Question mark (36 x 24) at (30,275) on a plate; "Consult Financial Advisor" (0x1b9) wrapped under it. It opens
  the adviser's help page 0xbbe.
- New Loan plate (92,312,176,82), "New Loan:" (0x23b) centred at 180. The field at (136,334), 88 x 24: the arrows
  (Gonzo 0xb, 12 x 9) at y + 1 and y + 13, a white box 72 wide from x + 16, the amount right-aligned. "10 Loan
  Limit" is 0x23d. Accept Loan (0x27f) a pill centred at 180, y 360. The tick (42 x 32) at (312,360) on a plate.
- The game's text controls pad 2 px on every side; a label's place code is column * 3 + row (0 left/top, 1 middle,
  2 right/bottom).
- Sounds: the tick 56, the rest 12 (SIMMISC 0x10025dee; `../sound/WINDOW-SOUNDS-NOTES.md`).

### Estimates

- Single-line headings' tops, and the spinner's font (MAIN9; the manual shows a regular weight).
- Where the window first opens: centred, as the game centres its modal dialogs.
- The amount goes back to $5,000 on each opening.
- **The year so far after loading** is the file's own loans' year (`sim.openBooks`, `BUDGET-NOTES.md`), as the
  Budget's other rows are.
- A file with no budget record (none of the game's) keeps no loans; the Loans button greys there.

## The Business Deals window

The Income face's Business Deals button opens it; the tick shuts it and the Budget comes back.

`src/game/city-hall/business-layout.js` (pure) and `business-window.js`: a modal window, 328 x 196, no X, centred,
titled "Business Deals" (SC3StringsWindow 0x1fe). "Current Business Deals:" (0x1d0) and "Monthly Contribution:" (0x13e)
over a sunken list with a row for each deal building that stands: its name, and what it pays a month at the right
("+$400"). Under it "Total Monthly Contribution:" (0x239) with the total, then "Finance Briefing:" (0x23a), the
question mark (the adviser's help page 0xbbd) and the tick.

Check `checks/checkloans.mjs` (section 5, the business section: rows, Moscow's total = `businessIncome()`),
browser test `tests/game-loans.mjs` section 7.

### Where it comes from

- SIMUI class 0x62fa5742, built at 0x1001e01f, its list 0x1001e569 (the Budget's Income button 0x37 makes it,
  SIMUI 0x100124fe). Every place is a plain rectangle in the code:
  - headings box (7,41,314,18): "Current Business Deals:" place 0 (left, top), "Monthly Contribution:" place 6
    (right, top);
  - list (7,59,314,68), its text 3 in;
  - total box (7,127,314,28), place 6;
  - "Finance Briefing:" (22,155,64,34), place 2 (left, bottom);
  - two plates 44 x 34 at (86,155) and (271,155), the question mark and tick centred inside them.
- The deal buildings and what they pay are the rewards' (`sim/city-hall/rewards.js`, `dealPays`): Advisor-CityPlanner's
  BUSINESS_DEAL_BUILDINGS, 19001 toxic waste plant, 19002 mega mall, 19003 casino, 19004 prison, 19999 castle.
- Names: the occupant's text 0x64.
- **Which rows**: the window asks the Budget adviser, which hands it a record (kind 0xe2fa5760) for each deal of its
  own list (SIMADV 0x10006383, the list at +0xa4 filled from `Advisor-Budget.ini`'s BUSINESS_DEALS2 by 0x10004ad4)
  that is built, with its sum (property 0x62fa576c): the deal's monthly sum while its building works (the Casino only
  while gambling is legal), else 0. So the rows come in that list's order (Casino, Prison, Toxic waste plant,
  MegaMall), and the castle, a deal building of the planner's list alone, is never a row.
- Sounds: the tick 0x62fa59f1 and the X 56 (event 35), the question mark 12 (SIMUI 0x1001df3a).

### Estimates

- No picture of this window was found (none in the manual, none on film). Rows 14 tall (MAIN9's line), black text.
- Centred on the screen.
