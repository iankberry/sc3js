# Tax

Each kind of zone has its own tax rate, 0 to 20%, and a month's tax is the game's own sum of the rate, the people
or jobs taxed, the city's average land value and a figure for the kind. A rate also moves that kind's demand, by
the game's table; that half is in [`DEMAND-VALVES-NOTES.md`](DEMAND-VALVES-NOTES.md). The average land value the sum
reads, and why the longplays' cities need a higher one than any saved city keeps, is in
[`LAND-VALUE-NOTES.md`](LAND-VALUE-NOTES.md) ("The tax puzzle"). The Budget window's tax rows on the game page are in
[`../ui/BUDGET-NOTES.md`](../ui/BUDGET-NOTES.md).

Each section says where it comes from: **the game's files**, **the game's code**, **the game's saved cities**,
**the video**, **the manual**, or **an estimate**.

## The rule

- **A month's tax** for each kind of zone (the game's code, `SIMMISC.DLL` 0x100090a7, read with sc3kre's notes and
  checked to the dollar by them in a running game):

      trunc( trunc(rate x residents or jobs / 100) x average land value x transmogrifier x 0.0001 )

  The rate is in percent, the average land value a whole number never taken under `MinAverageLV` (35), and the
  transmogrifier the kind's figure: 35 residential, 45 commercial, 50 industrial (`SC3BudgetLayer.ini`). The 0.0001
  is the double at 0x1003c644, set in 0x100053bb. A year is twelve months of it, so the yearly constant is
  1,000,000 / 12, about 83,333 ([`../reviews/SC3KRE-NOTES.md`](../reviews/SC3KRE-NOTES.md)).
- **The average land value** is the land value layer's byte from its last whole round, so the tax moves with it once
  in 60 days ([`LAND-VALUE-NOTES.md`](LAND-VALUE-NOTES.md)).
- **The rates** run from 0 to 20% in the port (`TAX_MOST`); the game's demand table runs to 22%. A new city opens
  at the game's 7% for each kind, or, where 7% would hold demand back at its size, at the highest rate that does not.
- **Where the rates are saved** (the game's code and saved cities). The budget's record (`SIMMISC.DLL` saves it at
  0x10007519) goes on after the funds with the number 3 and, for each kind of zone, 109 bytes: the number of its
  valve (3000 homes, 5000 shops, 8000 industry), its rate in a byte (the one the game's GetTaxRate answers,
  0x1000520b) and thirteen sums of money (what it brought in, month by month). The departments' funding follows
  ([`BUDGET-DEPARTMENTS-NOTES.md`](BUDGET-DEPARTMENTS-NOTES.md)). A city opens at the rates its record keeps and
  saves its rates back there, with what each adds to its valve. A file whose valves tell of other rates than its
  record (an earlier save of this page) opens at the rates its valves tell of.

## From the game's files

| Setting | What it says |
|---|---|
| `SC3BudgetLayer.ini` transmogrifiers 35, 45, 50 | the sum's figure for each kind |
| `SC3BudgetLayer.ini` `MinAverageLV=35` | the least average land value tax is worked out on |
| `SC3BudgetLayer.ini` `TaxationDemandEffect` | five rows by population (0, 40,000, 80,000, 160,000, 320,000), each with four numbers, the first row `3000,-7000,9,0`: what a rate adds to demand ([`DEMAND-VALVES-NOTES.md`](DEMAND-VALVES-NOTES.md)) |

## From the video

- **The constant.** Longplay #1's four Budget windows give tax by kind, the rates and the population. With the
  game's sum they give an average land value of 40 (April 1902, 2,100 people), 40 (November 1906, 12,467), 55
  (March 1920, 38,814) and 74 (March 1934, 68,292): steady in a young town, rising as the city builds parks and
  police.
- **Industry's share in 1920**, from the same window's residential, commercial and industrial tax: 81% of the jobs.
  `EconomicPhases` at 38,814 people says 80%.
- The March 1920 window's own figures are in [`BUDGET-DEPARTMENTS-NOTES.md`](BUDGET-DEPARTMENTS-NOTES.md), "From the
  video": $0.33 a person at 7%.

## From the manual

- Tax is rate x the sector's population x average land value x a constant (p. 88): the game's sum above.
- A lower rate raises that zone's demand and a higher one lowers it (p. 88).

## Industry's share of the jobs (`EconomicPhases`) against the saved cities

`SC3WorldLayer.ini` `EconomicPhases` has 16 steps of `people in thousands : commerce : industry`, from `0:10:50`
through `233:10:10` to `1569:40:10`; how the game splits demand by it is in
[`DEMAND-VALVES-NOTES.md`](DEMAND-VALVES-NOTES.md). The game's own cities follow it. Counted from the buildings in
every city with more than 5,000 people, industry's share of the jobs in shops and industry against the table at that
city's population: Farmsville 81% (the table says 80), Lord of the Locusts 83 (82), Madison 74 (73), Craterville 69
(64), London 48 (44), Liverpool 47 (42), Sacramento 45 (43), Frankfurt 35 (34), Seoul 30 (34), Berlin 26 (25),
Moscow 24 (23), Madrid 20 (22), Europolis 20 (20). Off by 2.5 points on average over 22 cities. Jobs in shops and
industry for each resident run from 0.51 to 0.70, 0.57 in the middle.

## Land value and the buildings on it (the game's saved cities)

- **The saved land value map** is one map, valued at each place for the kind of building that stands there, 0 on
  empty land. The plain average of the map over the occupied homes, shops and factories is the newest figure of the
  history after it in most cities (Farmsville 42 and 42, Moscow 63 and 63, Craterville 82 and 81, Europolis 136 and
  133); in a few the history is older than the map (Madrid 88 against 52). How the game keeps it is in
  [`LAND-VALUE-NOTES.md`](LAND-VALUE-NOTES.md).
- **Buildings stand on land of their range.** Of 41,456 middle-value homes in light zones, 95% stand on land the map
  values at 70 to 150, where the developers' list gives them 76 to 150. Buildings under construction keep to the
  range strictly; occupied ones trail it by about 10 points. How the developers rebuild as land value moves is in
  [`ZONE-DEVELOPER-NOTES.md`](ZONE-DEVELOPER-NOTES.md).
- **The manual**: as land values change, the buildings in a zone are replaced with others (p. 101);
  farms turn into other light industry as land value rises (p. 124), which the developers do because a farm's range
  in the game's list ends where other light industry's begins.

## How it is put together

- `src/sim/rules.js`: `monthTax`, `TAX_SCALE`, `TAX_RATE`, `TAX_MOST`.
- `src/sim/sim.js`: `taxRates`, `setTax()`, the tax lines of `month()`.
- `src/sim/growth/demand.js`: `taxOf`, `taxTable`, `evenTax`, `openingTaxRates`, `keptTaxRates`, `saveTaxRates`.
- `src/sim/tuning.js` reads the settings; `atPopulation()` reads a table between its steps.
- `src/city/city.js`: `taxRates`, read from and written to the budget's record.
- The viewer's three tax sliders are in `src/ui/budget.js`.

## Checked

`node checks/checkvalue.mjs`: the settings as read; the sum against the longplay's four Budget windows (each
must give an average land value a town can have); in every city the month's tax equal to the formula and every rate
between 0 and the most, industry's share of the jobs against the phases, and land value against the game's map;
Farmsville's bars with no tax and at the top rate. `tests/services.mjs` moves the residential tax slider to 20%
and back and watches the tax and the demand bar.
