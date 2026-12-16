# The sc3kre project

[nanofives/sc3kre](https://github.com/nanofives/sc3kre) is a reverse-engineering project for modding SimCity 3000
Unlimited. It reads the same build of the game's DLLs as this port, so its addresses open in our copies as they are.
This note says what it is, which of its findings agree with the port, which of its notes to read before guessing a
rule, and where it and the port differ.

Its analysis notes are read at commit `8004598`
([`re/analysis/`](https://github.com/nanofives/sc3kre/tree/8004598/re/analysis)). Note names below such as
`LAND_VALUE.md` are in that folder.

## What it is

- A static reverse-engineering of the Windows game (version 2.0.949, the GOG and Steam copies) aimed at mods for the
  retail game: bigger cities, a resizable window, new road junctions, imported buildings, graphs, data maps. A
  source port is not its goal.
- 154 analysis notes in `re/analysis/` (3.5 MB), a tracker of 51,010 functions across `SC3U.exe` and the 29 DLLs
  (`functions.csv`, about 4,400 of them named and described), Python tools for the save files, the tiling rules and
  the building formats, and the mods' own C code.
- Much of it is measured in the running game as well as read: they hook the live process (Frida) and log what a
  function was given and what it returned. The port cannot do that, so their live figures are the nearest thing to
  running the game's code.
- Beside the stripped Windows code they use three "oracles": the iOS SimCity Deluxe (2011, the same engine with its
  C++ names), the Loki Linux demo of SC3U (one library per game DLL, 47,156 function names) and the `sc3k-gzcom-dll`
  SDK headers (LGPL; interface signatures with method names by vtable slot, such as `ZoneLayer` slot 27
  `IsNearTransport`, slot 30 `GetFilledDemand`). Names from those are hints until the Windows code agrees.

**The same build.** The riot code at `SIMDSTR.DLL` 0x1000d246, 0x1000da7f and 0x1000dfc5 (`RIOT-NOTES.md`), land
value at `SIMRCI.DLL` 0x1001deca and the trip router at `SimTransit.dll` 0x100070d0 are rows of their tracker at the
same addresses.

**Licence.** MIT, covering their tools, notes and trackers; their licence says no game code, data or decompiled
output is in their repository. Their findings are used here as reference, with credit, as the manual and the
longplays are. None of their code is used: it is Python for Windows files and C patches for the Windows exe. Their
copies of the game's settings files (`re/data/syspak/`) are game data and stay out of this repository.

**Where it is thin.** Modding drove their work, so it is deep where players asked (roads, demand caps, abandonment,
ports, rewards, land value, landfill, traffic) and only a map elsewhere. The port is further along on the disasters
other than fire and riot, the residents, police and crime, water pollution, the subway and the street's people.

## What agrees with the port

- **Pollution spread.** A source adds its full amount on its own tiles and `amount x (radius - d + 1) / (radius + 1)`
  around them, `d` the longer distance plus half the shorter (`SIMECO.DLL` 0x100095e7, `PORTS_AIRPORTS.md` 3.1). The
  same routine stamps water and air (`WATER-POLLUTION-NOTES.md`, `AIR-POLLUTION-NOTES.md`).
- **Land value.** Building effects added per tile of the building into squares of 4 x 4 tiles, smoothed twice and
  read as a percentage of the tile's base value (`LAND_VALUE.md` 3 to 5); the tax's average never under
  `MinAverageLV` 35 (`LAND_VALUE.md` 9); aura and crime tables read radius first, then amount (`LAND_VALUE.md` 8).
  The port's whole formula: `LAND-VALUE-NOTES.md`.
- **Garbage**: the order recycling, burners, landfill, neighbour deal, then abduction; a landfill tile holds up to
  32,767 and rots by `LandfillDecayRate`; one pool of room for the whole city (`LANDFILL.md` 2; `GARBAGE-NOTES.md`).
- **Transit strikes** at under 70% funding, 35 in 100 at none (`PUBLIC_TRANSIT.md` 3).
- **Highways are entered only by ramps** and a trip cannot end on one (`HIGHWAY_TRIPS.md` 3 and 4).
- **A trip's walk** takes the busiest road beside it under the annoyance level, a station first, and backs up at a
  dead end (`CAR_TRIPS.md` 6.3, measured in 96% of steps; `HIGHWAY_TRIPS.md` 1), as `sim/transport/traffic.js` does.
- **The street's cars follow no trip** (`CAR_TRIPS.md` verdict 2, 1.1 and 1.2): `0.008 x` the summed traffic of the
  roads in view, at most 200, a fifth of that during an emergency, appearing on roads by their traffic and taken off
  on quiet streets (`STREET-CARS-NOTES.md`).

## What the port took from it

Each of these was read again in our copy of the DLLs before it was built; the subject note has the rule.

| Subject | sc3kre's notes | The port |
| --- | --- | --- |
| The demand valves, their graded ceilings and the bars' pace | `PORTS_AIRPORTS.md` 1.1, `GZCOM_INTERFACE_CATALOGUE.md` | `../systems/DEMAND-VALVES-NOTES.md` |
| The zone developer: the 30-day pass, the class and rule picks, building times, rebuilding, abandonment with failed trips | `ZONE_REDEVELOPMENT.md`, `BUILDING_PICK.md`, `LOT_SHAPES.md` 11 | `../systems/ZONE-DEVELOPER-NOTES.md` |
| Seaports and airports: capacity, growth, decline, side effects, Query rows, ships and planes | `PORTS_AIRPORTS.md`, `PLACEHINTS.md` A | `../systems/PORTS-NOTES.md` |
| Rewards and business deals: every unlock condition and petition, the deal offers | `CIVIC_REWARD.md` 2 and 10 | `../systems/REWARDS-NOTES.md`, `../ui/LOANS-NOTES.md` |
| Trips: one a building a month in four weekly groups, about half routed without congestion, the mass transit roll | `PERFORMANCE.md` Finding 18, `CAR_TRIPS.md` 6.3, `PUBLIC_TRANSIT.md` 2 and 3 | `../systems/TRIPS-NOTES.md` |
| Who goes dark when power is short | `POWER_GRID.md` | `../systems/POWER-GRID-NOTES.md` |
| The other disasters: tornado, toxic cloud, UFO, locusts, the parade, disaster relief | `SIMDSTR.md` | `../systems/TORNADO-WHIRLPOOL-NOTES.md`, `../systems/TOXIC-LOCUST-NOTES.md`, `../systems/UFO-SPACE-JUNK-NOTES.md`, `../systems/PARADE-NOTES.md`, `../systems/YEAR-END-NOTES.md` |
| The scenario engine | `SCENARIO.md`, `SCENARIO_PASS2.md`, `SIMINIT_CLUSTER1.md` | `../systems/SCENARIO-NOTES.md`, [`SCENARIO-FILES-NOTES.md`](../formats/SCENARIO-FILES-NOTES.md) |

Four smaller rules, read at these addresses:

- **The clock.** `SIMCITY.DLL` 0x10005b6b sets the clock's rate when the speed changes: 10,080, 43,200, 129,600 and
  525,600 game minutes a real day for the four speeds; 0x1000a066 makes a game day last 86,400,000 ms over that rate.
  So Turtle runs a week a minute, Llama a month a minute, Cheetah a quarter of a year a minute: 7/60 (0.117), 0.5
  and 1.5 days a second (`src/app/clock.js`, `SPEEDS`). The fastest speed's rate is 6.08 days a second, but the
  game runs it as fast as the computer lets it; the recordings and sc3kre measured 5.27 to 5.9 on the shipped game,
  and the port runs 5.5 (`LONGPLAYS-NOTES.md`). `tests/clock.mjs` watches the fastest speed's jumps of six days.
- **Tax.** `SIMMISC.DLL` 0x100090a7, checked live by sc3kre to within $1 in every month: a month's tax for a kind is
  `trunc(trunc(rate x n / 100) x average x transmogrifier x 0.0001)`, `n` being last month's sum of footprint x the
  building's residents or jobs from the valve table, `average` the city's average land value as a whole number and
  never under `MinAverageLV` (35), and the transmogrifier 35, 45 or 50 (the constant set in 0x100053bb, kept at
  0x1003c644). A year at a steady city is the yearly formula `rate x n x average x transmogrifier / 83,333`. Held
  against the longplay's four Budget windows, the town's average land value comes out at 40, 40, 55 and 74
  (`src/sim/rules.js`, `TAX_SCALE`, `monthTax`; `checks/checkvalue.mjs`; `LAND-VALUE-NOTES.md`, "The tax
  puzzle").
- **Air pollution.** The game moves the air of each square toward a quarter of what its sources and traffic make,
  as it does the water, with traffic times `TrafficAirFactor` less the smog ordinance's share (`SIMECO.DLL`
  0x10008249), and keeps it in the saved city (`../systems/AIR-POLLUTION-NOTES.md`).
- **The landfill's heaps.** A heap's picture comes from the landfill tiling rules (`LandfillRules0..5`, then
  `LandfillStartRule`) by the tiles around it, a new heap starting as piece 0x2716 (`LANDFILL.md` 2.4). The port does
  not follow them yet (`COMPLETION-INVENTORY.md`, 3.1).

## Read before guessing a rule

Where the port has no reading of its own, these notes are the place to start, at our addresses:

| Subject | sc3kre's note |
| --- | --- |
| Land value, aura and crime tables, the tax's average | `LAND_VALUE.md` |
| Zone growth, rebuilding, abandonment; the class picker; lot shapes and the developer's rules | `ZONE_REDEVELOPMENT.md`, `BUILDING_PICK.md`, `LOT_SHAPES.md` |
| Demand valves, ports and airports | `PORTS_AIRPORTS.md`, `PLACEHINTS.md`, `GZCOM_INTERFACE_CATALOGUE.md` |
| Rewards, petitions, business deals | `CIVIC_REWARD.md` |
| Garbage and the landfill | `LANDFILL.md` |
| Trips, highways, mass transit, the street's cars | `CAR_TRIPS.md`, `HIGHWAY_TRIPS.md`, `PUBLIC_TRANSIT.md`, `PERFORMANCE.md`, `STRTSIM.md` |
| Power and water grids | `POWER_GRID.md` (water's supply walk, `SIMUTIL.DLL` 0x1000f163 and 0x1000f345, is not described there; `../systems/WATER-SHARING-NOTES.md` has it) |
| Disasters: settings loaders, the toxic cloud's trigger (0x10014c98, 0x10014fc8), the parade's conditions, relief | `SIMDSTR.md` |
| Multi-tile pieces and the bulldozer's groups (`Collapse.txt`) | `MULTITILE.md` |
| Network tiling | `TILER_SIM.md` |
| The city file | `formats/CITY_SAVE.md` |
| The scenario engine and its windows | `SCENARIO.md`, `SCENARIO_PASS2.md`, `SIMINIT_CLUSTER1.md` |

Their tools are yardsticks if the port's writer or tiler is ever in doubt: their save tools write every one of the
game's 59 cities back byte for byte (`formats/CITY_SAVE.md`), and their network re-tiler reproduces the saved road,
rail, highway, pipe and subway pieces from scratch 99.7 to 99.9% of the time (`TILER_SIM.md` 9). Matched against our
DLLs, the Loki demo's names would name the functions this project reads by address (`cSC3AgDeveloperRule::Apply` and
so on), with the caution that a demo's module may be trimmed (`TOOLING_ADOPTION.md` 4).

## Where it differs from the port

- **The average land value in a byte.** The game keeps the city's average in a byte without a cap, so a true average
  of 259 is kept and taxed as 3 (taxed at the floor of 35), and the land value graph and the city's saved history
  show the wrapped figure; sc3kre fixed it in a mod. The port stops at 255, a choice of the port's that only matters
  to a city that rich.
- **The scenario commands' numbers.** sc3kre numbers the 75 commands 0x04 to 0x4b, the order of the handler table;
  the file's own numbers are those of `SC3ScenarioLayer.ini`, 0 to 74 (`SCENARIO-FILES-NOTES.md`).
- **The earthquake's strength in a scenario**, open in sc3kre's notes: the argument times 0.1, held between 0 and 1
  (`SCENARIO.DLL` `0x1001a6dc` = 0.1, `0x1001a6d8` = 0, `0x1001a6d4` = 1).
- **The rest of land value's formula** (centre, water, hills, pollution, garbage, crime) and the city's average were
  read here, beyond sc3kre's notes (`LAND-VALUE-NOTES.md`).
- **What a business deal pays each month** is not traced in sc3kre's notes; `NEIGHBOR-NOTES.md` and
  `../ui/LOANS-NOTES.md` have the figures.
- **Nothing on the earthquake or the whirlpool** in sc3kre's notes; the port's readings are `EARTHQUAKE-NOTES.md` and
  `TORNADO-WHIRLPOOL-NOTES.md`.
