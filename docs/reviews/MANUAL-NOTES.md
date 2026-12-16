# The manual against the game

The game's printed manual set against the game's rules as the port has them: where the manual states the rule
outright, where it is loose or wrong against the game's code and files, what it adds that the files alone do not say,
and what it leaves open. The manual itself is indexed in [`manual-index.md`](manual-index.md); page numbers are the
manual's printed ones.

The manual states rules and very few numbers. For each rule that matters the game's settings (`Apps/Sys/SYS.PAK`,
unpacked with `tools/unpack_syspak.py`) have the number behind it, named here where there is one. The manual is best
used that way round: it says which rule a setting belongs to.

## Where the manual states the port's rule

| The rule | The port | The manual |
|---|---|---|
| Power passes 5 tiles from a powered building, line or zoned tile and is passed on (`POWER_REACH`, measured on the saved cities) | `GROWTH-NOTES.md` | The same, in words: anything within five tiles of a powered building or zone; lines power five tiles to each side (p. 115). Unzoned land carries nothing (p. 124). |
| A pipe waters 7 tiles to each side; watered land passes nothing on | `WATER-NOTES.md`, `WATER-SHARING-NOTES.md` | Stated four times (pp. 17, 52, 110, 118). |
| Light zones grow without water; denser buildings need it and are abandoned without it | `ZONE-DEVELOPER-NOTES.md` | "Light density zones can develop without …" (p. 98). |
| Water runs from each source along its own pipes until it is used up | `WATER-SHARING-NOTES.md` | Water runs along the pipes from the pump until it is used up (p. 118). |
| Water and power are worked out monthly | `WATER-SHARING-NOTES.md`, `POWER-GRID-NOTES.md` | Tiles turn blue "within a few weeks"; let "up to a month" pass before checking power or water (pp. 17, 20). |
| Plants, pumps, towers, desalinization and treatment plants and incinerators lose output with age | `AGEING-NOTES.md` | pp. 103, 116, 117, 118. The printed Query window of a fusion plant reads 50,000 MW-h/Month and "(60 yrs.)", the settings' own figures (p. 39). |
| 13 metres to a step of height | `QUERY-WINDOW-NOTES.md` | The printed Query windows read 52 and 78 Meters (pp. 39, 107, 109). |
| What a zone builds follows its type, its density and its land value | `ZONE-DEVELOPER-NOTES.md` | p. 98. |
| Clean industry comes with education (of the people who work) and with later years | `RESIDENT-NOTES.md`, `ZONE-DEVELOPER-NOTES.md` | p. 99; a city started in 2000 gets it from the start. |
| Farms: light industrial land with clean air | `ZONE-DEVELOPER-NOTES.md` | p. 124, which adds two conditions (below). |
| Tax = people or jobs x land value x a constant x the rate | `LAND-VALUE-NOTES.md`, "The tax puzzle" | The one formula in the manual: rate x population of the sector x average land value x a constant (p. 88). |
| Six departments in the order Education, Public Health, Fire, Roads, Police, Mass Transit; a month booked as it ends; the year settled on 1 January | `BUDGET-DEPARTMENTS-NOTES.md`, `YEAR-END-NOTES.md` | The printed Budget window (pp. 20, 89): every year-to-date figure is half its estimate in July, and end of year funds are current funds plus the whole year's cash flow. |
| A slider runs to 120% | `BUDGET-DEPARTMENTS-NOTES.md` | The same window: Fire at the top of its slider is 14 stations x $30 x 12 x 1.2 to the dollar. |
| Station $30 a month, hospital $50, jail $75, and the jail paid from the police budget | `BUDGET-DEPARTMENTS-NOTES.md` | The same window: Police is (18 x 30 + 1 x 75) x 12 x 1.2; Public Health 11 x 50 x 12. "Funding Cost $30/Month" in both printed Query windows. |
| A station covers a circle that grows with funding, strongest at the station, fading with distance, adding up where circles overlap | `SERVICES-NOTES.md` | pp. 107, 109, in those words. |
| Crime lowers land value | `LAND-VALUE-NOTES.md` | p. 106. |
| Crime and land value run 0 to 255; the aura is a map of signed bytes, -127 to 127 | `SERVICES-NOTES.md`, `PARKS-NOTES.md` | The Scenario Creator's ranges: aura -127 to 127, crime 0 to 255, land value 0 to 255 (p. 196). |
| A city opens paused; four speeds with the game's names | `CLOCK-NOTES.md` | pp. 10, 38. |
| The underground view: brown ground, grey roads, dull orange zoned and empty, bright orange built, blue watered | `GROUND-NOTES.md`, `render/look.js` | pp. 41 to 42, 118. |
| Abandoned buildings fill again once the cause is fixed | `ZONE-DEVELOPER-NOTES.md` | p. 123. |
| Clicking trees onto a tile again thickens them | `TREES-NOTES.md` | pp. 32, 45. |
| Roads with too little budget fall apart, and Sims take other routes | `ROAD-WEAR-NOTES.md` | p. 96. |
| The mayor's approval rating is the city's average aura | `YEAR-END-NOTES.md` (the aura + 127) | p. 187. |

## Where the manual is loose or wrong

Each of these is settled by the game's code or files; the port follows the game.

1. **Strikes.** The manual: under-funding first makes a department work worse; a strike is a risk after funding has
   been very low "for an extended period" (pp. 88, 107, 112, 113). The game: no strike at 70% or more; below it a
   chance that grows to 35 in 100 at no funding, and a strike ends by itself (`STTraffic.ini`
   `MinFundingForNoStrike=70`, `StrikeChanceAtZeroFunding=35`, `MaxLengthofStrikeInMonths=24`; police and fire
   `MaxStrikeDuration` 800 and 700 days). Teachers and doctors walk out only while their grade is a D or an F and
   the funding is under 70%, and come back when paid in full or after 26 or 20 months (`RESIDENT-NOTES.md`,
   `SERVICES-NOTES.md`).
2. **Libraries and museums.** The manual: they "can't raise the education levels …"; they stop adults losing what
   they learned at school (pp. 112 to 113). The game's code has them teach everyone from 25, which offsets what is
   forgotten each year after 26 (`RESIDENT-NOTES.md`).
3. **Education and health by age.** The manual's Education chart is EQ by age in five-year steps, with a workforce
   band from about 20 to 65 (p. 67); a strike's cost to students "holds them back for life" (p. 113); the workforce's
   EQ brings high-tech industry (p. 68). The game keeps four tables by age from 0 to 89 (share, EQ, HQ, life
   expectancy) and the port reads and runs them (`RESIDENT-NOTES.md`; `SC3ResLayer.ini` `AgeCohortDecay`,
   `NewbornPopPct`, `OptimalYearlySchoolEQ=126`, `OptimalYearlyCollegeEQ=300`, `OptimalYearlyHQ=144`,
   `AgeOfRebellion=15`).
4. **Life expectancy.** The manual: 59 in an average city, up to 90, held down by air pollution, water pollution,
   traffic and garbage whatever the hospitals do (pp. 103, 112). In the game it follows each age's health, which
   hospitals raise and pollution lowers; a new city starts at 59 (`RESIDENT-NOTES.md`).
5. **The workforce** is the people of working age, shown as a share on the Population chart, and it grows as life
   expectancy does (p. 68): in the game, the ages 20 to 65 (`RESIDENT-NOTES.md`, `DEMAND-VALVES-NOTES.md`).
6. **Density.** The manual: a new city builds only low-density buildings even on dense zones with everything
   supplied; some buildings need "a certain population" and "a certain value" of land; dense industry comes earlier
   than dense homes and shops; skyscrapers in dense commercial zones come after the city has a working airport
   (pp. 99, 123). The game's developer picks the class built for the highest land value the tile has, and only the
   least dense where water does not reach (`ZONE-DEVELOPER-NOTES.md`). No separate test of population or of an
   airport is known in it; how the manual's conditions arise through land value and the demand ceilings
   (`DEMAND-VALVES-NOTES.md`) is not traced.
7. **A pump's distance from the water.** The manual: full capacity only directly beside the water (p. 52), nothing
   beyond two tiles (p. 16). The game: all of it with water in the ring one tile out, `WaterPumpDistanceFactor` (20)
   percent with water only in the ring two tiles out, else nothing (`WATER-POLLUTION-NOTES.md`). Water pollution
   lowers a pump's output too (p. 117).
8. **Power when short.** The manual: power reaches as far as it can from the plant and the buildings furthest away
   go dark (p. 116). The game lights a short grid row by row until a building asks for more than is left, and the
   rest of it is dark (`POWER-GRID-NOTES.md`). A plant run over its capacity for months explodes
   (`SC3PowerLayer.ini` `MinOverworkMonths=18`, `MaxOverworkMonths=30`; `RADIATION-NOTES.md`).
9. **The years things come.** The manual gives the year for sixteen buildings (the table in the index);
   `Advisor-Utilities.ini` and `Advisor-Transportation.ini` carry the same years, but say subway 1910 where the manual
   says 1912, and airport 1930, which settles the manual's own 1930 against 1915. Each waits for its year and then
   an adviser's draw (`INVENTION-NOTES.md`).
10. **Loans.** The manual's text has a loan cost 150%; its printed Loans window shows $30,000 owed on $25,000, and
    `[Bonds] MonthlyPaymentPer1K=10` over ten years is 120%. The game's is 120% (`docs/ui/LOANS-NOTES.md`).

## What the manual adds

- **Flammability and water.** A building on a watered tile burns far less readily (p. 110); `NoWaterEffect=25`
  under flammability puts a dry 90 at 115, inside the Medium band (`FIRE-NOTES.md`: a quarter more without
  water).
- **Salt and fresh water.** Pumping stations need fresh lakes and rivers, desalinization plants the sea coast (pp.
  52, 117). The terrain editor makes each map edge either a land border or a coast (p. 30). The game marks salt by a
  bit of the tile (`docs/ui/QUERY-ROWS-NOTES.md`, `TERRAIN-TOOLS-NOTES.md`, `docs/ui/NEW-CITY-NOTES.md`).
- **`NoJailPenalty`** is about arrests, not cover: with no room in a jail the police must let new prisoners go (pp.
  54, 107). It belongs with the "Number of Arrests" row (`SERVICES-NOTES.md`).
- **Crime** is moved city-wide by ordinances (p. 108), and education lowers it (p. 113).
- **The aura.** High aura brings reward buildings (p. 113). What feeds it: education, life expectancy, a growing
  economy, parks and zoos; against it pollution, crime, traffic, the number of ordinances, high taxes, landfills and
  jails (p. 113). `SC3Aura.ini` has a factor for each, with thresholds (EQ 70 and 120, life expectancy 60 and 75)
  (`PARKS-NOTES.md`).
- **The growth ceilings.** When all three demand bars are flat, the city has run out of buyers for its goods or of
  things for its Sims to do; connections to neighbours lift the first and entertainment the second (p. 124). Road,
  highway and rail connections, seaports (with a way to the map's edge) and airports all count (p. 97); a zoo is named
  as the cure for flat residential demand (p. 55). The game's valves: trade 25,000 and freight 70,000 to start, fun
  (valve 3001) from parks and the like; the ports add their own capacity rather than counting as connections
  (`DEMAND-VALVES-NOTES.md`, `NEIGHBOR-NOTES.md`, `PORTS-NOTES.md`).
- **Tax and demand.** A lower rate raises that zone's demand and a higher one lowers it (p. 88): `TaxationDemandEffect`
  in `SC3BudgetLayer.ini` (`DEMAND-VALVES-NOTES.md`).
- **Rebuilding as land value moves.** "As land values change, the buildings …" (p. 101): the game rebuilds to a
  richer or denser class by `HigherLandValueRedevelopmentPct`; its picker of a cheaper class always gives nothing, so
  `LowerLandValueRedevelopmentPct` never acts and a building on land worth less than half its class's is abandoned
  (`ZONE-DEVELOPER-NOTES.md`).
- **What moves land value besides buildings and crime.** Pollution, how easy the place is to reach, landfills, power
  lines (pp. 101, 104, 126); police and fire cover raise it (pp. 54, 106). The game's formula: `LAND-VALUE-NOTES.md`.
- **Farms.** Besides clean air: low land value, and a large light industrial zone with roads on fewer than three of
  its edges. The barns must be near a road and the fields need not be. Farms turn into other light industry as land
  value or pollution rises (p. 124). The game's farm rule: `ZONE-DEVELOPER-NOTES.md`.
- **Abandonment.** Sims leave for want of power, water **or transport** (p. 123): in the game a failed trip is a
  cause (`ZONE-DEVELOPER-NOTES.md`). The Query window's "Reason for Abandonment" row is real (p. 39;
  `docs/ui/QUERY-ROWS-NOTES.md`).
- **Garbage.** A landfill is a zone, holds an amount for each tile, decomposes slowly (`LandfillDecayRate=490`),
  needs a road, cannot be bulldozed while it holds garbage. With nowhere to go garbage piles up visibly around the
  city (pp. 47, 103); `SC3BuildingLayer.ini` has stand-ins "with accumulating garbage" (lines ending `:G`) for lots
  with garbage lying on them (`GARBAGE-NOTES.md`, `LITTER-TRUCKS-NOTES.md`).
- **Neighbour deals.** Monthly, by the amount, with a minimum fee and a penalty to cancel (pp. 104, 119);
  `NeighborDeals.ini` has the rates, base quantities, minimums and penalties (`NEIGHBOR-NOTES.md`).
- **The clock has hours and minutes**: the Scenario Creator times commands to the minute (p. 176;
  [`SCENARIO-FILES-NOTES.md`](../formats/SCENARIO-FILES-NOTES.md)).
- **The city view.** The underground view is "bluish brown" where natural water lies above (p. 41): the rows of
  `PALUNDER.BMP` under the water's level are its bluish half, and the view counts the rows from the water's level as
  the game does (`GROUND-NOTES.md`). Polluted water is drawn brown or black (pp. 105, 125): the game's code makes
  it half-way to a muddy brown at a water pollution of 2,000 or more (`WATER-POLLUTION-NOTES.md`).

## What the manual does not settle

No prices, no capacities, no radius for any station, no demand formula, no growth pace, nothing on how lots are sized
or packed, nothing on how cars choose routes. For all of these the game's files, its code, the saved cities and the
longplays are the sources.

## Settings behind the manual's rules

| File | Settings | For |
|---|---|---|
| `STTraffic.ini` | `MinFundingForNoStrike`, `StrikeChanceAtZeroFunding`, `MaxLengthofStrikeInMonths`, `OptimalMonthlyFundingCostPerRoad` / `Highway` / `Rail` / `Subway`, `DamageEfficiencyMultiplier`, `RepairEfficiencyMultiplier`, `DamagedCostAddToStep` | strikes, the roads and mass transit budgets, road wear |
| `SC3Police.ini`, `SC3FireLayer.ini`, `SC3ResLayer.ini` | `MaxStrikeDuration`, `MaxEducationStrikeDuration`, `MaxHealthStrikeDuration`, `MinAcceptableEducationRating` | strikes |
| `SC3ResLayer.ini` | `NewbornPopPct` (and its least and most), `AgeCohortDecay`, `BabyTrendChangeProb`, `AgeOfRebellion`, `OptimalYearlyHQ`, `OptimalYearlySchoolEQ`, `OptimalYearlyCollegeEQ`, `PollutionFactor`, the monthly effects of eight ordinances | people by age, education, health |
| `SC3BudgetLayer.ini` | `TaxationDemandEffect` (two tables of five rows); `[Bonds]` | tax and demand; loans |
| `SC3PowerLayer.ini` | `MinOverworkMonths`, `MaxOverworkMonths` | overloaded plants |
| `SC3WaterLayer.ini` | `WaterPumpDistanceFactor` | a pump two tiles from its water |
| `SC3Aura.ini` | a factor for police cover, crime, fire cover, air and water pollution, garbage, radiation, EQ and life expectancy with thresholds; `UpdatePeriod=50` | aura |
| every layer's ini | `UpdatePeriod`: aura 50, crime 40, land value 60, fire, police and pollution 30 | how often each map is worked through |
| `Advisor-Utilities.ini`, `Advisor-Transportation.ini`, `Advisor-CityPlanner.ini` | a year for each plant, the treatment plant, the subway, bus station, airport, highway and spaceport | the years things come |
| `SC3Tune.ini` | `LandfillDecayRate`, `HigherLandValueRedevelopmentPct`, `LowerLandValueRedevelopmentPct` (10 for one kind of zone, 30 for the others) | garbage, rebuilding |
| `SC3BuildingLayer.ini` | `[DefaultBuildingData]` lines ending `:G` | lots with garbage |
| `NeighborDeals.ini`, `Ordinances.ini` | rates, quantities, minimums, penalties; each ordinance's year and cost | deals, ordinances |
| `SC3DisasterLayer.ini` | chances and first years for each disaster | disasters |
