# Air pollution

Each section says where it comes from: **the game's code**, **the game's saved cities**, or **estimate**. The short
version: the game keeps the air's pollution beside the water's for every square of 2 x 2 tiles, and moves it once in
30 days toward what the square's sources and traffic make, a thirtieth of the squares each day. The port's air is
that figure, read from the file, moved by the game's rule on the game's days and written back. Worked out from each
saved city, the rule's target is within a month's step of the air the game saved in 99 squares of 100.

## What the port does

- **The air is the game's own figure.** A city read from a file starts with the air the game saved for each square.
  Each square has its turn once in 30 days, on a day of its own (the game's daily pass: `WATER-POLLUTION-NOTES.md`,
  "The pass's day"), and moves toward a quarter of what its sources make, by at most 1,375 either way (an eighth of
  `MaxAirPolluteForUI`, 11,000). A coal plant put down in Farmsville takes the air beside it from 0 to 4,994 in four
  months.
- **Traffic pollutes the air.** Each tile adds its traffic times `TrafficAirFactor` (8): the busier of its road and
  its highway, as the game shows them. Railways and the subway add nothing.
- **Five ordinances act on it**, as the game applies them: clean air and the polluters' fee take their percentage off
  the square's sum one after the other; the leaf burning ban takes its share for each tile of light or medium homes;
  landfill gas recovery its share for each tile of landfill; car smogging a quarter of its percentage off the
  traffic's part (the game divides by 400, not 100).
- **Trees and parks clean it** through the same sums as the water's (`WATER-POLLUTION-NOTES.md`).
- **Everything that reads the air follows**: land value (`LAND-VALUE-NOTES.md`), the aura, farms (none start where
  the air is at `MinAgAirPollution`, 450, or more), the residents' health, the Query window's air pollution row, the
  pollution graph (`sim/history.js` `historyFigures`, through `cityPollution` in `sim/advisers/advisers.js`) and the
  toxic cloud's score (`disasters/toxic.js`, `SIMDSTR.DLL` 0x10014c98).
- **It is saved.** The air of every square is written into the file where the game keeps it, so a city saved by the
  port and opened in the game has the same air.

## Where each rule comes from

- **The game's code**, `SIMECO.DLL` 0x10008249 (read with sc3kre's notes,
  [`re/analysis/SIMECO.md`](https://github.com/nanofives/sc3kre/blob/8004598/re/analysis/SIMECO.md)), the pass that
  also moves the water. For each square of 2 x 2 tiles:
  1. `sum`: what its sources add to its four tiles. The game keeps this in the file too, and the rule for it (every
     occupied building adds its amount to its own tiles and less with distance from its walls, trees and parks take
     off) gives every square to the unit in 35 of 38 files (`WATER-POLLUTION-NOTES.md`, check 2).
  2. Clean air (`CleanAirOrdEffect`, 10) and the polluters' fee (`IndPolluteFeeOrdEffect`, 10): `air += air x percent
     / -100`, cut toward nothing, one after the other. (`LeafBurningBanOrdEffect` is 2,
     `LandfillGasRecoveryOrdEffect` 3 and `CarSmoggingOrdEffect` 10, all in `SC3Pollution.ini`.)
  3. For each of the four tiles: on light or medium homes (zones 1 and 2, not dense; 0x10008695) the leaf burning ban
     adds `leaves x after / (counted x -100)`, `after` being the figure after step 2 and `counted` the square's tiles
     that are not landfill; on landfill, gas recovery adds `gas x air / ((counted - 4) x 100)`, a share of the
     running figure that is below nothing because `counted` is under 4 there.
  4. For each of the four tiles: `traffic x TrafficAirFactor`, less `floor(smog x traffic x factor / 400)` with car
     smogging in force (0x100087aa). The traffic is what `SimTransit.dll` answers for roads and highways
     (0x10006d17): the busier of the two.
  5. The target is a quarter of that, between 0 and 32,767; the square moves toward it by at most `MaxAirPolluteForUI
     >> 3` (0x1000827b). The pass returns the city's total of step 4, which the game adds to its history.
- **The saved cities** keep the air in bits 15 to 29 of each square's pollution word (`City.pollutionWord`; bits 0 to
  14 are the water, bit 30 salt water).

## The fit

Worked out from each city as it was saved (its buildings, trees, ordinances and the traffic it saved), the target of
every square against the air the game saved, over the 38 files that keep the layer (540,672 squares,
`checks/checkwaterpollution.mjs` check 7):

- **99.04%** of squares are within a month's step (1,375) of the target;
- **71.1%** are exactly on it.

The rest are squares whose sources or traffic changed after the month's pass: the air lags its sources by up to
several months, and a file saved mid-month has buildings the pass has not seen yet.

## Estimates

- **Which traffic.** The game keeps two planes of traffic for roads and highways, today's count and the one it shows.
  The port's air reads the one shown; it fits the files at least as well. The game's call was read as asking for
  roads and highways, not which plane.
- **The aura** has nothing in it that was fitted to the air: its rule is the game's code (`PARKS-NOTES.md`). On the
  file's air it fits 21 of 25 cities; A Better Betterfeld fits 86 squares in 100.
- **The sources' sums are counted every fifth day**, as the water's (`WATER-POLLUTION-NOTES.md`).
- **Health** counts air and water together against `FILTHY` (3,500, `sim/rules.js`), an estimate.

## Not built

- **The air's own total in the history.** The pass returns the total of step 4 (`airTotal`), which the game adds to
  its history; the port keeps it on the sim and stores it nowhere.
- **The airport's and seaport's pollution** as zones: their buildings add their own figures as every building does;
  whether the game adds more for a port was not looked at (`PORTS-NOTES.md`).
- **The Query window's words** for the air row by the game's own bounds: the steps (`STEPS.pollution` in
  `query/query.js`: 1, 1,000, 2,000, 2,500, 3,500) are the port's, set so an incinerator reads "Very High" and an oil
  or coal plant "Hazardous".

## Where the code is

- `src/sim/environment/air-pollution.js`: `airAt`, `airTraffic`, `squareAir` (steps 2 to 4), `airLaws`, `airMade` (every
  square), `airSquare` (a square's turn), `airMonth` (the whole map at once, for the checks), `airTarget`.
- `src/sim/environment/pollution-pass.js`: the pass's day (`pollutionDay`), which gives each square its turn.
- `src/sim/environment/water-pollution.js`: `pollutionSums`, shared with the water.
- `src/sim/sim.js` runs `pollutionDay()` each day.
- `src/sim/tuning.js`: `airMost` (`MaxAirPolluteForUI`) and `trafficAir` (`TrafficAirFactor`).
- `checks/checkwaterpollution.mjs`, checks 7 and 8: the fit above; a coal plant in Farmsville, no square moving
  more than a turn's step; car smogging's share; check 9 is the pass's day.
