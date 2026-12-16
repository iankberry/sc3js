# Demand: the game's valves

The game's own demand valves, read in `SIMRCI.DLL` and `SIMMISC.DLL` with sc3kre's notes, and held against the valves
every saved city keeps.

Each section says where it comes from: **the game's code**, **the game's files**, **the game's saved cities**, or
**estimate**. The short version: the three demand bars are three of the game's "valves". A valve adds up what is
supplied and what is asked for over a month, and at the end of the month heads for the difference, plus what the tax
rate and the economy add, under a ceiling. It moves there by at most 7% of its range a month. Worked out from each
saved city's buildings, the supplies and demands are the game's to within 1% in the middle city, and every saved bar
stands on the target its own figures give or on its way there.

## What the port does

- **The bars are the valves.** Each runs from -2,000 to 2,000 and is shown as a share of that. It moves once a month,
  by at most 280 (7% of its range), and drops to nothing first when its target is on the other side of nothing and a
  step would not get it across.
- **Homes** (valve 3000) are supplied by residents and asked for by jobs: every job in a shop, a factory or a civic
  building asks for two residents (`JobToResFactor`).
- **Shops and industry** (5000 and 8000) are supplied by their jobs and asked for by residents of working age (20 to
  65). Each home's working residents are split between commerce and industry by the game's `EconomicPhases`, and the
  world outside adds 150 a month (`ExternalJobDemand`).
- **Tax** adds to or takes from each valve by the game's table (`TaxationDemandEffect`). In a new town 7% adds 133,
  no tax adds 600 and the top of the table (22%) takes 1,399 off. A tax change shows on the bar at the end of the
  month, as in the game.
- **The economy's cycle** (`ListOfWorldValveMapping`) adds to or takes from homes only: 150 months of steps such as
  -90% of the range for two months. It is counted from the date whenever a city is opened.
- **Ceilings**: each bar is held under `2,000 - 20 x cap`, the cap being the percent of fun (3001), trade (5001) or
  freight (8001) in use, or all of it once more is asked for than is offered.
- **Ordinances**: tourist promotion adds 15% of last month's demand for shops and takes 1.5% from industry; the
  industrial waste tax takes 2% and 8.5%; water and power conservation each take 3% of last month's demand for
  industry.
- **A saved city starts where the game left it**: its bars, and its tax rates. The rates are read from the budget's
  record (`docs/ui/ADVISER-TOPICS-NOTES.md`, "What a city file keeps of the budget"; `openingTaxRates`). Each valve
  also keeps what its rate added, and the rate that gives that figure in the game's table (`keptTaxRates`: Berlin 2%,
  3% and 3%, the transportation tutorial 1%, 0% and 4%) is used only for a file whose valves tell of other rates than
  its record: an older save of the port's, which wrote only the valves, or a city the game saved between a change of
  rate and the month's end (it opens at the rate before the change).
- **The valves are saved**: a month's figures, the cap, the tax, the economy and where each bar stands are written
  where the game keeps them; the tax rates go into the budget's record as well (`saveTaxRates`).
- **Growth**: the zone developers start lots by where the valve stands, less what the pass has supplied
  (`ZONE-DEVELOPER-NOTES.md`).

## Where each rule comes from

- **The game's code** (the valve object: `SIMRCI.DLL` vtable 0x1004cc14):
  - **The month's target** (0x10042e89): `clamp(demand - supply)`, plus `trunc((tax + economy) x 2000)`, clamped
    again, then under `2000 - trunc(cap x 2000 / 100)`.
  - **The step** (same routine, with the valve's smoothing on, as the saved bars show it is): at most `4000 x 7 /
    100`, 280; a valve on the wrong side of nothing that a step would not bring across goes to nothing.
  - **The caps** (0x1000ee50 for commerce, 0x10016061 for industry): 0 when nothing is asked, 100 when more is asked
    than supplied, otherwise `100 x asked / supplied`. 0x10016061 then takes `3 x last month's demand / 100` off
    industry for each of water and power conservation (`SC3IndLayer.ini`).
  - **What buildings add** (0x1002f5af): each occupied building's figures from `SC3ValveLayer.ini`
    `[AgentValveEffects]`, once for each tile it covers.
  - **Homes' workers** (0x10025e57): a home's residents times the share of working age (0x100251a8: ages 20 to 65),
    rounded, go to the world's valve 7000.
  - **The world's valve** (`SIMMISC.DLL`, class at 0x10028f01): what it is asked for asks valve 3000 for twice as
    much (0x100292ba). What it is given is split between 5000 and 8000 by the phases' weights in whole numbers, the
    remainder to whichever has had less than its share this month (0x100291ff). At the month's end it starts again
    with `ExternalJobDemand` (0x100291e1).
  - **The phases' weights** (0x10028dab): by residents, in a straight line between rows in whole numbers, but the
    game takes each weight's change without its sign. A weight that falls between two rows rises instead and drops at
    the next row: industry goes from 50 with nobody to 59 at 32,999 people, then 40 at 33,000.
  - **The tax table** (0x1000878d, 0x10008865, read by 0x1000892f): each row of `TaxationDemandEffect` is a figure at
    no tax and at 22%, in ten-thousandths of the range, with a straight line to nothing at its even rate. Between
    rows the game moves from the lower row by the difference times the *population* over the rows' distance, not the
    population past the lower row, so the table overshoots: at 79,999 people it is a whole row past the 80,000 row.
    Copied.
  - **The economy's cycle** (0x100278b0, the world layer's `SimulationBegin`): months since January 1900 (years
    before 1900 counted as 1900), around the cycle, give the step. Each month (0x100285bb) a step's count runs down
    to nothing before the next begins, so a step lasts a month longer than it says once begun.
  - **Ordinances** (0x1002efe8): for each ordinance in force, each valve it names gets `round(last month's demand x
    amount x 0.001)` added (0x1002e217 reads the amount as thousandths).
- **The game's saved cities**: the valves are kept near the start of three objects of their own, one for each kind,
  each holding the valve and the one that caps it, 41 bytes each: id, supply, demand (last month's), what has been
  added this month so far, the economy and the tax (floats), the cap (a byte), the value, and what each month starts
  from (`City.valveAt`).

## The fit

`checks/checkdemand.mjs`, over the 22 distinct saved cities whose valves have run:

- **Supply and demand** of homes, shops and industry, worked out from the city's buildings against last month's in
  the file: off by 0.5% in the middle, within 3% in 83% of the 132 figures. The worst are Madrid (8 to 13% low),
  Mount Herrang, the London Fires and Seoul scenarios, and the transportation tutorial's shops: cities changed after
  their last month, or scenarios set up by hand.
- **Water and power conservation** take from industry exactly what the game's file shows taken this month, to the
  unit, in all 8 cities that have one in force.
- **The saved bars**: 23 of 66 stand exactly on the target their own figures give; 36 more are on the way there (in
  steps of 280 from nothing, or within a cap point or three of it). The rest are cities whose rates changed after the
  month's end (Top of the World, the transportation tutorial).
- **Tax rates read back** from the valves give the game's tax figure in 63 of 66 valves, with the table read at the
  game's own population (`POPULATION-NOTES.md`).
- **The cap from fun** is the game's within 3 points in 17 of 22 cities.
- **Trade and freight** (`TRADE-FREIGHT-NOTES.md`): offered to the unit in 44 of 44 figures, asked for within 3 in
  100 in 37 of 44, the caps of shops and industry within 3 points in 42 of 44.

## Estimates

- **Trade and freight** are settled in `TRADE-FREIGHT-NOTES.md`: the game reads the last number of each building's
  line as hexadecimal when a remark follows it, so a light shop asks for 24 of trade where the file says 18 and a
  dense one for 304 where it says 130. With that, every tile of a port counted and the neighbours' own count of
  connections, what is offered is the game's to the unit in all 22 cities and the caps of shops and industry are the
  game's within 3 points in 42 of 44 (Liverpool's shops 39 against 39).
- **The economy at a city's opening.** The cycle starts from the date, so a city opened in a bad month starts in it
  (Separation Anxiety, opened in August 1953, takes -1,800 off homes for three months). The files keep only the
  figure it last gave, not where in the cycle it was; read in the code, not settled by the files.
- **Which population the tax table reads**: the residents valve's last month, the figure on the bar
  (`POPULATION-NOTES.md`). The tax figures read back match the game's to 0.001 in 63 of 66 valves.
- **The order within a month.** The game adds the ordinances' and conservation's shares at the start of a month and
  the buildings' at its end; the port counts all when the month ends. The totals are the same.
- **What is written back** to the file: the month's figures, cap, tax, economy and value. The figures "added this
  month so far" are left as they were.

## In play

- The bars move slowly and stand where the game's would: often far up for homes in a city with more jobs than people
  (Farmsville's residential bar at 0.55 is held there by the fun on offer).
- **Taxes matter only near balance.** A residential tax at 20% takes 1,100 to 1,400 off the bar, which a city with
  many more jobs than residents (2,000 at the clamp) still has room for. In Madison the bar goes from 0.80 to -0.31
  in four months and no new homes are started; in Farmsville the bar stays up.
- Leaving for tax is the zone developers' abandonment (`ZONE-DEVELOPER-NOTES.md`).
- A new town's bars stand at nothing until the clock has run a month (the game's do too), then step up.

## Not built

- The airport and seaport valves: the port reads an airport's traffic from the shops valve and a seaport's from
  industry's (`portTraffic` in `sim/city-hall/building-figures.js`).
- The demand graph.

## Where the code is

- `src/sim/growth/demand.js`: `phaseWeights`, `valveTarget`, `valveStep`, `valveCap`, and Sim's `readValves`,
  `showValves`, `startCycle`, `cycleMonth`, `economyOf`, `taxTable`, `taxOf`, `keptTaxRates`, `openingTaxRates`,
  `saveTaxRates`, `evenTax`, `valveFlows`, `wanted`, `valveMonth`.
- `src/city/city.js`: `valveRecords`, `valveAt`, `setValve`.
- `src/sim/tuning.js`: `tuning.world` (`perJob`, `outsideJobs`, `phases`, `cycle`), `tuning.taxEffect`.
- `src/sim/rules.js`: `VALVE_MOST`, `VALVE_STEP`, `TAX_TOP`, `SHOPS`, `INDUSTRY`.
- `src/sim/sim.js` runs `valveMonth()` on the first of each month.
- `checks/checkdemand.mjs`; `checkvalue`, `checksim` and `checkordinances` follow the valves' rules too.
