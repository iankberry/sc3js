# Road wear and the transport departments' upkeep

In the game a road department paid too little lets the roads fall apart into "Road Needing Repair", trips avoid the
worn stretches, and one paid more than it needs mends them (the manual, p. 96; `LONGPLAYS-NOTES.md` 1.4,
`MANUAL-NOTES.md`). This is the game's rule as `SimTransit.dll` and `SIMNTWRK.DLL` have it, what the saved cities and
the video show, what is built (`src/sim/transport/road-wear.js`) and which parts are estimates.

## The settings

All in `STTraffic.ini [TrafficLayer]`, read by `SimTransit.dll`:

| Key | File | As the code holds it | Read at |
|---|---|---|---|
| `DamageEfficiencyMultiplier` | 100 | 0.1 (x 0.001) | `0x100037bc` |
| `RepairEfficiencyMultiplier` | 50 | 0.05 | `0x10003831` |
| `DamagedCostAddToStep` | 32 | 32 | `0x100038a6` |
| `MaxEfficiencyRoads` | 120 | 1.2 | `0x1000314d` |
| `MysticalERoads` | 30 | 30 | `0x10003204` |
| `OptimalMonthlyFundingCostPerRoad` | 2 | 0.02 (x 0.01) | `0x100033f7` |
| `OptimalMonthlyFundingCostPerHighway` | 30 | 0.30 | `0x1000349b` |
| `OptimalMonthlyFundingCostPerRail` | 1 | 0.01 | `0x1000353f` |
| `OptimalMonthlyFundingCostPerSubway` | 20 | 0.20 | `0x100035dc` |

`Advisor-Transportation.ini` has `ROAD_DAMAGE=15`, the share at which the Transportation adviser complains; the
advisers' windows are not built.

## What the game does

1. **How well the road crews work.** Setting the road funding (`0x10008d4b`) gives an efficiency by the same curve
   as every other department's: the funding itself up to 100%, and above it `1.2 - 1 / (125 f - 120)` for a funding
   `f` (1.03 gives 1.086, 1.2 gives 1.167), with `MaxEfficiencyRoads` and `MysticalERoads` in the constants. The
   project's `efficiency()` (`sim/services/services.js`) is the same curve.
2. **The month.** The transit layer's monthly pass (`0x10009242`, after the month's traffic statistics) calls
   `0x10008fb9`. It reads the share of the road tiles that is worn from the network (`SIMNTWRK` slot `0xdc`,
   `0x1000ddae`: worn pieces / road tiles). Below 100% the share grows by `(1 - efficiency) x 0.1`, so a tenth of the
   roads a month with no money and a twentieth at 50%. Above 100% it falls by
   `(efficiency - 1) / (1.2 - 1) x 0.05`, so about 4 points a month at 120%. At exactly 100% nothing is sent.
   The share is kept within 0 and 1, turned into whole percent rounded down, and sent to the network as message
   `0x37c0dbd`.
3. **The network makes it so** (`SIMNTWRK` `0x10013b5a` to slot `0xe0`, `0x1000de17`). It counts the road tiles `R`
   and the worn ones `D`, and wants `T = R x share` worn, rounded down.
   - **Too few:** `n = T - D` more. It walks the road tiles in its own order. Between picks it skips a random
     number of them below `R / n - 1`, and it stops once it has picked more than `n`. A picked plain straight road
     (piece `0x1d`) becomes one of the three pothole pieces `0x3ac0`, `0x3ac1`, `0x3ac2` at random. A plain
     diagonal (`0x23`) becomes `0x235b`. Anything else that was picked, such as a crossing, a curve or a bridge,
     stays as it is.
   - **Too many:** it walks the worn tiles with skips below `D / (D - T) - 1`. It mends every one it picks back to
     the plain piece, with no limit on how many. Because the skips average half the gap, it mends about twice as
     many as asked.
4. **A trip on a worn tile.** The piece answers "damaged", so the tile carries flag `0x80`. A step on to it by car
   or bus, on a road or a highway, costs `DamagedCostAddToStep` more, 32 against a road step's 4, before the
   diagonal's 0.7 (`SimTransit.dll` `0x10008190` to `0x1000835d`). Trips go round worn stretches where they can,
   which is the manual's "Sims take other routes".
5. **What it looks like.** The pothole pieces have their own artwork, a patch of broken tarmac. They have their
   own traffic blocks, whose damaged lane runs at 0.33 to 0.35 of a tile a second against 0.56
   (`STREETSIM-NOTES.md`), and their own name, "Road Needing Repair", which the Query window shows.
6. **The money.** `0x10008e63` sets the road department's optimal monthly cost to
   `ceil(road tiles x 0.02) + ceil(highway tiles x 0.30)`. `0x10008ef5` sets mass transit's to the stations' own
   upkeep plus `ceil(rail tiles x 0.01) + ceil(subway tiles x 0.20)`. The budget pays these times the funding.

## What the saved cities and the video show

- **Saved cities.** Only Sacramento has worn road: 3 pieces (`0x3ac0`, `0x3ac2`, `0x235b`) among 7,844 road tiles.
  Each is written with `0x800` in the high word of its record, where every one of the 120,398 laid plain roads in
  the bundled cities has `0x3000`. The view draws them with the game's pothole art, and the Query window names them.
- **Longplay #1**, part 25: every department is dragged to zero in June 2091, and a street's Query window reads
  "Road Needing Repair" by about December. At 10 points a month a fair share of the roads is worn by then.
- **The Roads line.** Longplay #1's budgets show Roads at about $24 a month (1912), $97 (1990) and $128 (2002). The
  frames don't give the cities' road and highway counts, so these confirm only the size, not the rule. The
  budget's saved books (13 months in fixed point) are not decoded here.

## What is built

- `sim/transport/road-wear.js` (mixin `roadWearing`):
  - `roadsMonth()` runs on the first of each month, after the traffic's month.
  - `wearTo(share)` is the network's half.
  - `roadTiles()` counts what each department pays for.
  - `transportDue()` gives the two optimal costs.
  - The month's changes come back from `sim.step()` as `out.roads = { worn, mended }`, and the view is redrawn.
- `sim/transport/traffic.js`:
  - `WORN_TILE` (`0x80`) for the pothole pieces.
  - The step price adds `DamagedCostAddToStep` for car, bus, highway and highway bus steps.
  - `0x235b` counts as a diagonal.
- `edit/tables.js`: the plain and worn piece numbers.
  - A worn piece's record is written with the game's `0x800`.
  - A mended one gets `NET_HI`.
- `sim/sim.js`: the Roads and Mass Transit lines are `transportDue()` times the funding. Ordinances change the Roads
  line on top.
- Saving keeps the worn pieces, and a city opens with the ones the game saved.
- Drawing a road over a worn tile leaves it worn (it is a road already). Bulldozing it and laying it again gives a
  plain piece.
- `checks/checkroadwear.mjs` checks all of this.

## Estimates

- **The order the tiles are walked in.** The game walks its occupant list. Here the tiles are walked in the order
  the saved file keeps them, the same list, but the order of a city built here is the port's. With the skips
  averaging half the gap and the walk stopping at `n + 1` picks, wear gathers in the first part of that order.
- **Which pieces are counted.** The road count is the road family and the kinds under it in `CitySim.ini`
  (bridges, tunnels, rail over road, bus stops on a road, the pothole road, connections to a neighbour). The
  highway count is the highway family (on-ramps, roads and rails under it, its bridges). The rail and subway
  counts are their own families. The game's counters (`SIMNTWRK` `+0x10` to `+0x1c`) were not followed to where
  they are kept.
- **One question not read.** Before wearing a picked piece the game asks it one more thing (interface
  `0x10032460`). Here it is taken to be "not worn already".
- **The random draws** are the project's own stream, not the game's.

## Not built

- The Transportation adviser's complaint at `ROAD_DAMAGE` 15%, and the ticker's headlines about roads.
- Highway wear: the game's routine turns only plain road into potholes, and so does the port's, so highways never
  wear.
