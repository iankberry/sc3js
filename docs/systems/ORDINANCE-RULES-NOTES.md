# Ordinances: the list, the money and what each one changes

Ordinances are readable from end to end. The list, the years and the figure behind each one's cost are in
`Ordinances.ini`. The amount of every effect is a named setting in the file of the layer it acts on. How the money
is worked out, when an ordinance comes on offer and how each amount is applied were read from the game's code.
Every saved city keeps which ordinances are in force, and the maps the game saved beside them bear the rules out.
The Ordinances window on the game page is in [`../ui/ORDINANCES-NOTES.md`](../ui/ORDINANCES-NOTES.md), the
advisers' briefings on them in [`../ui/ADVISER-DISCUSS-NOTES.md`](../ui/ADVISER-DISCUSS-NOTES.md), the petitioners
who propose and oppose them in [`../ui/PETITIONS-NOTES.md`](../ui/PETITIONS-NOTES.md).

Each section says where it comes from: **the game's files**, **the game's code**, **the game's saved cities**,
**the recorded play-through**, **the manual**, or **an estimate**.

## What the port does

- **The game's 42 ordinances**, each with the first year it is offered, what it costs or brings in a month, and what
  it changes. A city opens with the ordinances the game saved as in force and on offer, and saves them back in the
  same place.
- **The money.** Each ordinance in force costs or brings in its monthly sum by the game's rule (most follow the
  population), on the budget's two Ordinances rows.
- **What they change**, each by the game's own figure and where the game applies it:
  - crime on every square (five ordinances; legal gambling adds 20 points);
  - what roads, highways and rails keep of their traffic at the month's end (five), how far a building may be from
    its road (the shuttle), and the use and the fares of mass transit (subsidized transit);
  - power used (two) and water used (two);
  - air pollution (five, car smogging on traffic's share alone) and water pollution (three);
  - garbage (five) and the landfill's air (landfill gas recovery) ([`GARBAGE-NOTES.md`](GARBAGE-NOTES.md));
  - flammability (smoke detectors, the leaf burning ban) ([`FIRE-NOTES.md`](FIRE-NOTES.md));
  - what commerce and industry want (four) ([`DEMAND-VALVES-NOTES.md`](DEMAND-VALVES-NOTES.md));
  - the chance that a new industrial lot is a farm (two) or clean industry (eight);
  - the education of the ages each names (three) and health care (four) ([`RESIDENT-NOTES.md`](RESIDENT-NOTES.md));
  - land value (the homeless shelters) ([`LAND-VALUE-NOTES.md`](LAND-VALUE-NOTES.md)), what roads cost to build and
    keep up (tire recycling), the aura (three) ([`PARKS-NOTES.md`](PARKS-NOTES.md)), earthquake damage
    ([`EARTHQUAKE-NOTES.md`](EARTHQUAKE-NOTES.md)) and the toxic cloud's odds (three)
    ([`TOXIC-LOCUST-NOTES.md`](TOXIC-LOCUST-NOTES.md)).
- **Coming on offer.** A new city is offered the six ordinances the game offers from the start. The others come
  with the years, or once the city has what they wait for (a police station, bus stops and stations, more than 25
  shops, an airport), and the adviser who files them is told. The viewer's status line says when one has come.
- **The viewer's plain window** (the button beside Budget, `src/ui/ordinance-window.js`) lists what is on offer
  under the game's seven advisers, by the game's own names, each with a box to pass or repeal it, a line on what it
  does and its monthly cost or income, and the total of those in force.
- Legal gambling's crime takes land value down, and tax is worked out on land value, so it can cost more in tax than
  it brings in.

## From the game's files

- **`Ordinances.ini`** (in `Apps/Sys/SYS.PAK`). `[ListOfOrdinances]` has 42 lines, `number = adviser; year; text;
  figure`. The number is how the game's code and its saved cities name the ordinance. The adviser is one of seven
  numbers. The year is the first year it is offered: 0 for six that are on offer from the start, 9999 for seven that
  wait for something in the city, a year from 1915 to 1990 for the other 29. The text is the number of its name in
  `Apps/Res/Text/ENGLISH/SC3StringsSim.IXF` (120 to 164; 126 and 127 are marked as cut, 140 is not in the list). The
  figure is what its monthly money is worked out from (below). `[ORDINANCE_TRIGGERS]`:
  `HOMELESS_SHELTER_PERCENT=10`, `EARTHQUAKE_PREP_BUILDINGS=300`, `TOURIST_PROMOTION_BUILDINGS=25`,
  `AEROSPACE_AVAILABLE_YEAR=1960`.
- **The effects**, each a named setting. The table gives every ordinance; the short name is the one the code here
  uses (`ORDINANCE_KEYS` in `sim/city-hall/ordinances.js` has the game's number of each).

| Text | Short name | Adviser | Year | Figure | Money | Settings that name it |
|---|---|---|---|---|---|---|
| 120 | `curfew` | Public Safety | trigger | 8000 | cost, +1 a police station | crime -8; education 10 (ages 1 to 21) |
| 121 | `gambling` | Financial | start | 1050 | income | crime +80 |
| 122 | `reading` | Health, Education, Aura | start | 8000 | cost, +1 a library | education 200 (ages 4 to 16), 100 (others) |
| 123 | `sports` | Health, Education, Aura | start | 14000 | cost | crime -8; education 40 (ages 8 to 16) |
| 124 | `parking` | Transportation | start | 1550 | income | roads keep 2 less; aura -5 |
| 125 | `shelters` | City Planner | trigger | 7250 | cost | land value 5 |
| 128 | `guards` | Public Safety | start | 2007 | cost | roads keep 2 more; health 200 |
| 129 | `shuttle` | Transportation | trigger | 1259 | cost | distance to road +1 |
| 130 | `saveWater` | Utilities | 1960 | 4125 | cost | water use 10; industry 3 |
| 131 | `quake` | City Planner | trigger | 900 | by buildings | (earthquakes) |
| 132 | `stairs` | Utilities | 1930 | 8593 | cost | power use 5 |
| 133 | `cleanAir` | Environment | 1950 | 4587 | cost | air 10; dirty industry 3 |
| 134 | `altDays` | Transportation | 1950 | 10443 | cost | roads and highways keep 10 less; aura -5 |
| 135 | `clinics` | Health, Education, Aura | 1960 | 10006 | cost | health 500 |
| 136 | `leaves` | Environment | 1960 | 9999 | nothing | air 2; flammability 10 |
| 137 | `cpr` | Health, Education, Aura | 1970 | 33057 | cost | health 200 |
| 138 | `detectors` | Public Safety | 1970 | 959 | by buildings | flammability 25 |
| 139 | `watch` | Public Safety | 1970 | 18613 | cost | crime -16 |
| 141 | `carpool` | Transportation | 1980 | 1531 | cost | roads and highways keep 5 less |
| 142 | `presort` | Environment | 1980 | 13768 | cost, +1 a recycling centre | garbage 3 |
| 143 | `smog` | Environment | 1980 | 12583 | cost | traffic's air pollution 10 |
| 144 | `smoking` | Health, Education, Aura | 1990 | 1645 | cost | health 200 |
| 145 | `nuclearFree` | Health, Education, Aura | 1990 | 39187 | cost | aura +5 |
| 146 | `subsidy` | Transportation | trigger | 1000 | nothing | transit use +20; fares 35 |
| 147 | `savePower` | Utilities | 1970 | 2364 | by buildings | power use 10; industry 3 |
| 148 | `tourists` | City Planner | trigger | 3521 | cost | everything keeps 5 more; commerce +150, industry -15; clean industry 3 |
| 149 | `corps` | City Planner | 1915 | 3011 | cost | crime -8; water pollution 7; clean industry 4 |
| 150 | `polluterFee` | City Planner | 1950 | 42659 | income | air 10; water pollution 10; dirty industry 4; toxic cloud 30 |
| 151 | `gas` | Environment | 1990 | 28703 | cost | air 3 |
| 152 | `wasteTax` | Environment | 1950 | 20828 | income | garbage 5; commerce -20, industry -85; toxic cloud 30 |
| 153 | `cleanIndustry` | City Planner | 1930 | 2546 | cost | clean industry 2, dirty 2; toxic cloud 30 |
| 154 | `electronics` | City Planner | 1950 | 3345 | cost | clean industry 3 |
| 155 | `aerospace` | City Planner | trigger | 3593 | cost | clean industry 4 |
| 156 | `jobFair` | City Planner | 1970 | 4256 | cost | clean industry 5 |
| 157 | `biotech` | City Planner | 1980 | 3542 | cost | clean industry 4 |
| 158 | `cable` | City Planner | 1980 | 3452 | cost | clean industry 2 |
| 159 | `lawns` | Environment | 1970 | 17612 | cost | water pollution 8; farms -10 |
| 160 | `compost` | Environment | 1970 | 45349 | cost | garbage 2 |
| 161 | `paper` | Environment | 1960 | 53517 | cost | garbage 2 |
| 162 | `tires` | Environment | 1940 | 39315 | cost | garbage 3; road upkeep and price 10 |
| 163 | `market` | City Planner | start | 9999 | nothing | farms +10 |
| 164 | `meters` | Utilities | 1930 | 16521 | cost | water use 5 |

  The settings are in: `SC3Crime.ini` (`...OrdEffect`, crime), `STTraffic.ini` (the `...MonthlyDecrement...` lines,
  `ShuttleServiceDistanceToRoadAdd`, `SubsidizedMassTransit...`), `SC3PowerLayer.ini` (`SavingDueTo...Ordinance`),
  `SC3WaterLayer.ini` (`WaterConservationFactor`, `WaterMeterFactor`), `SC3Pollution.ini` (twelve `...OrdEffect`),
  `SC3IndLayer.ini` (two), `SC3ValveLayer.ini` `[OrdinanceEffects]` (two ordinances, `valve,amount`), `SC3Tune.ini`
  `[IndustrialZoneDeveloper]` (twelve) and `[FlammabilityLayer]` (two), `SC3ResLayer.ini` (`Monthly...OrdEffect` and
  the ages), `SC3LandValue.ini` (`HomelessShelterOrdEffect`), `SC3BudgetLayer.ini` (`TireRecyclingOrdEffect=10:` and
  the families of roads, highways, their ramps and bridges), `SC3Aura.ini` (three) and `SC3DisasterLayer.ini` (three
  weights for the toxic cloud).
- **Clean industry by year** (`SC3Tune.ini`, `[IndustrialZoneDeveloper]`): `MinMinCleanInd=0`, `MaxMinCleanInd=1`,
  `MinCleanIndFlatYear=2100`, `MinMaxCleanInd=1`, `MaxMaxCleanInd=100`, `MaxCleanIndFlatYear=2200`, `PctChanceAg=90`.
- **`PetitionerManager.ini`** has the settings for the petitioners who propose and oppose ordinances
  (`POPULATION_FOR_GAMBLING=5000` and the like): [`../ui/PETITIONS-NOTES.md`](../ui/PETITIONS-NOTES.md).

## From the game's code

Addresses are in the DLL named, with the image at 0x10000000. An ordinance is asked for by its number through one
call (`push number; call [vtable + 0xc]`), which made every use easy to find.

- **The monthly money** (`SIMMISC.DLL` 0x1001abdd). With whole-number division:
  - most: -(population / figure + 1);
  - three add a dollar for every building of one kind: the curfew for police stations (family 13130), pro-reading
    for libraries (14130), trash presort for recycling centres (12851);
  - three count buildings in place of people: -(buildings / figure + 1) for earthquake resistance, smoke detectors
    and power conservation;
  - four bring money in: +(population / figure) for legal gambling, parking fines, the industrial pollutant fee and
    the industrial waste tax;
  - three are free: the leaf burning ban, subsidized mass transit and the farmer's market.
  A figure of 0 is taken as 100.
- **Coming on offer** (`SIMMISC.DLL` 0x1001a153). It runs from the ordinances' money pass 0x10019fc7, which the
  framework calls through the manipulator 0x1001b035 of kind 4: monthly. The counters it uses are filled at
  0x1001a057. Each call does nothing 90 times in 100. Otherwise the first ordinance in the list that is not on offer
  and whose test passes becomes available, one a call, and a message is sent; so an ordinance comes on offer ten
  months after it is due, on average. The test for one with a year: the year is before the current year. The
  others: the curfew, a police station; the shuttle, more than two rail stations, bus stops and subway stations
  together; subsidized transit, more than two bus stops and subway stations; tourist promotion, more than 25
  commercial buildings; earthquake resistance, more than 300 buildings (homes, shops, industry, stations,
  libraries, police stations, airports, bus stops); the aerospace incentive, an airport and a year after 1960; the
  homeless shelters, a percentage over 10: the game compares `[layer + 0x64]` with `HOMELESS_SHELTER_PERCENT`, a
  figure filled at 0x1001a13d from an object reached through 0x1002d8ff, its slot 0x94 (0), then 0x1c and 0x24.
  Which layer that is was not identified.
- **Crime** (`SIMSERV.DLL` 0x10007b4e). A square's crime is what the buildings add, less the police cover, plus the
  raw amounts of the five ordinances in force, the whole divided by 4 and kept within 0 to 255. So the curfew is 2
  points on the finished map, the neighbourhood watch 4, gambling 20 ([`SERVICES-NOTES.md`](SERVICES-NOTES.md),
  "Crime as the game keeps it").
- **Traffic** (`SimTransit.dll`; the month's end at 0x100093e9, a trip's set-up at 0x100087fd). The share a tile
  keeps at the month's end is `MonthlyDensityDecrement` (75) moved by the ordinances: road tiles of the first plane
  -2 (parking fines), -10 (alternate day driving), -5 (carpooling), +2 (crossing guards), +5 (tourist promotion);
  highways -10, -5 and +5; rail tiles and the subway +5. The shuttle adds 1 to the distance a building of any kind
  may be from its road. Subsidized transit adds 20 to the chance of using mass transit (capped at 255) and
  multiplies all three fares by 35/100 (the setting is named a decrease; the code keeps 35 in 100). The
  department's funding scales the chance after that.
- **Power** (`SIMUTIL.DLL` near 0x10004fd1): the supply is divided by 1 - 0.10 (power conservation) - 0.05
  (stairwell lighting). **Water** (`SIMUTIL.DLL` 0x1000e8c4): 1 - 0.10 (water conservation) - 0.05 (meters).
- **Pollution** (`SIMECO.DLL` from 0x10008379): each ordinance in force multiplies by (1 - its percent / 100), one
  after another. Air: clean air, the pollutant fee, the leaf burning ban, landfill gas recovery, and car smogging on
  traffic's share alone. Water: the conservation corps, the pollutant fee, the lawn chemicals ban. Garbage: presort,
  tire recycling, paper reduction, composting, the waste tax ([`GARBAGE-NOTES.md`](GARBAGE-NOTES.md)).
- **Demand for industry** (`SIMRCI.DLL` 0x100160b4): 3 in 100 of last month's demand less for each of power and
  water conservation ([`DEMAND-VALVES-NOTES.md`](DEMAND-VALVES-NOTES.md)).
- **The kind of a new industrial lot** (`SIMRCI.DLL` 0x100188d3, the yearly limits at 0x10018843).
  1. Where farms may be: a farm with a chance of `PctChanceAg` (90) - 10 (lawn chemicals ban) + 10 (farmer's
     market) in 100.
  2. Otherwise clean industry with a chance in 100 of (education - 85) x 100 / 65, education taken as at least 85,
     kept between two limits for the year, plus the eight ordinances' points. The lower limit rises from
     `MinMinCleanInd` in 1900 to `MaxMinCleanInd` in `MinCleanIndFlatYear`, the upper from `MinMaxCleanInd` to
     `MaxMaxCleanInd` in `MaxCleanIndFlatYear`, both in a straight line: at most 1 in 100 in 1900, 17 in 1950, 34 in
     2000, any share from 2200.
  3. Otherwise dirty industry, unless 100 less the clean chance from education, less 3 (clean air), 4 (pollutant
     fee) and 2 (clean industry association), is nothing or less: then no lot is started.
  Before step 2 the "nerdz rool" cheat forces clean industry. The whole picker is in
  [`ZONE-DEVELOPER-NOTES.md`](ZONE-DEVELOPER-NOTES.md), "The farm and industry's picker".
- **Residents** (`SIMRCI.DLL` 0x10024347). Education is kept for every year of age. Each month an age's figure
  gains what its schooling gives plus the ordinances' amounts for that age, in ten-thousandths of a point: the
  curfew 10 for ages 1 to 21, pro-reading 200 for ages 4 to 16 and 100 for everyone else, junior sports 40 for ages
  8 to 16. The figure is capped at 150. Health: a measure of health care (a ratio, about 1 when there is a bed and a
  doctor for everyone who needs one) gains 0.02 for each of crossing guards, CPR training and the smoking ban and
  0.05 for free clinics, before it is added to each age's health ([`RESIDENT-NOTES.md`](RESIDENT-NOTES.md)).
- **Land value** (`SIMRCI.DLL` 0x1001deca): a tile's value is a base times (1 + several terms); the homeless
  shelters add 0.05 to that factor, so land is worth 5 in 100 more everywhere.
- **Tire recycling** (`SC3BudgetLayer.ini` `TireRecyclingOrdEffect=10:` with the families of roads, highways, their
  ramps and bridges): 10 in 100 off what they cost to keep up and, in the game's price lookup (`SIMMISC.DLL`
  0x10008fbe, read into its table at 0x100062ec), off what each of those families costs to build: the price less
  price x 10 / 100, rounded down.

## From the game's saved cities

- **Where the ordinances are.** Every city, scenario, starter town and terrain (59 files) has, in a version-2 object
  after two planes of N x N bytes and 24 more bytes ([`SAVED-MAPS-NOTES.md`](SAVED-MAPS-NOTES.md)): a count of 42,
  then for each ordinance six bytes, its number (four bytes), a byte that is 1 while it is in force and a byte that
  is 1 once it is on offer. The order is the file's own, not the settings file's. `City.ordinanceTable()` reads it.
  22 files have ordinances in force, 277 in all; Europolis has all but gambling and tourist promotion.
- **An ordinance in force is always on offer**, and the six with year 0 are on offer in every file. Starter towns
  hold exactly those six. Terrains are dated 1/1/1900 and hold the ordinances of the year they were made in (most up
  to 1950, some up to 1990): the game must offer them afresh when a city is started.
- **Crime.** The crime maps fit with the term worked out from each city's own ordinances, with no value tried; this
  was the city-wide term of -8, 0 or about +20 the saved crime maps showed. One exception: the scenario London Fires
  fits with -8 and its ordinances say +20.
- **Traffic.** The busiest road tile a city shows can be no more than 255 times the share its roads keep. Of the 22
  cities whose busiest road is at 150 or more, 18 stand exactly at the ceiling their ordinances give: 153
  (Europolis: 0.75 less alternate day driving 0.10 and carpooling 0.05, while its subway stands at 191), 160, 173,
  186, 191 (no traffic ordinance) and 204 (tourist promotion). The other four are under it. One city is over: Seoul
  and its scenario show 198, which is 255 x 0.78, parking fines with tourist promotion, and the file has tourist
  promotion on offer and not in force.
- **Scenarios carry stale maps.** London Fires and Seoul both look as if an ordinance was changed after the maps were
  last worked out. Three files (Seoul, its scenario and one more scenario) have an ordinance on offer before its
  year: they were built in a later year and given an earlier date.

## From the recorded play-through

- **The Ordinances window** (`video/longplay-01/part-05.md`, 14:04): a list grouped by adviser, in the order
  Utilities; Health, Education and Aura; Public Safety; Environment; City Planner; Transportation; Financial, with
  each ordinance's monthly figure. All 17 figures come out to the dollar by the code's rule: the window was scrolled
  over six weeks while the town grew from about 92,000 to 92,500 people, with five police stations and no library.
  The earthquake ordinance's -5 puts "buildings" between 3,600 and 4,499 there, which is every occupied building
  counted, fillers and all (the saved cities have about 2,400 at 35,000 people and 6,200 at 150,000).
- Ordinances are proposed and opposed by petitioners (parts 1 to 10 show a dozen).
- The Budget window lists Ordinances on both tabs (`video/longplay-01/part-03.md`).

## From the manual

Ordinances mostly cost a sum each month, usually by population; a few bring income (index, p. 65). The manual has no
list of them and no numbers. It says which things ordinances act on: crime (p. 108), pollution (pp. 104 to 105),
flammability (p. 110), health (p. 112), aura (p. 113). All of those are in the settings.

## Estimates

- **The homeless shelters' trigger.** The share of homes standing abandoned, or of workers without a job, whichever
  is more, over the game's 10 in 100.
- **"Buildings"** in three costs: every occupied building, which is what fits the play-through's one figure.

## How it is put together

- `src/sim/city-hall/ordinances.js`: `readOrdinances(assets)` reads the list, the triggers and every effect into one
  object; `ordaining` is the group of `Sim`'s methods: `startOrdinances`, `enacted`, `lawTotal`, `lawShare`,
  `lawMoney`, `lawBooks`, `lawDue`, `offerLaw`, `setOrdinance`, `ordinances` (for a window), `lawSchooling`,
  `lawHealth`, `lawCrime`, `industryChances`, `keepLaws`, and the advisers' briefings (`briefLaw`,
  `ordinanceBriefings`). `sim.laws` holds every ordinance by its short name.
- Each effect is applied where the thing it changes is worked out: crime in `sim.js` (`lawCrime`, passed to
  `serviceMaps`); smoke, water pollution, power and water use in `survey.js`; demand in `demand.js`; the industrial
  lot in `developer.js` through `industryChances()`; education and health in `residents.js`; land value in
  `land-value.js`; garbage in `garbage-pass.js`; the aura in `aura.js`; traffic in `traffic.js` (`readTraffic` reads
  them and `trafficLaws()` sets what the roads keep, the reach and the fares whenever an ordinance changes).
- `src/city/city.js`: `ordinanceTable()`. `src/assets/assets.js` reads `SC3StringsSim.IXF` into
  `assets.simText`.
- The books (`sim.books`, `sim.monthly`) have `ordinances: { income, cost }`.

## Checked

- `checks/checkordinances.mjs`: the settings; the table in all 59 files; the saved traffic against each city's
  ceiling; the play-through's 17 figures; 26 ordinances passed and repealed one by one in Farmsville, each changing
  what the table above says and nothing else, and leaving the town as it was when repealed; the clean industry
  limits by year; the month's end on a road; a year's books; saving and reading again; coming on offer by year and
  by trigger.
- `checks/checkservices.mjs` uses each city's ordinances for the crime term.
- `tests/ordinances.mjs`: the viewer's window in the browser at Retina scale.

## Open questions

- **Which percentage** the homeless shelters wait for.
- **London Fires and Seoul**: maps that do not agree with the ordinances saved beside them.
