# The budget's departments: funding, efficiency and strikes

The budget has the game's six departments, each with its own funding: Education, Public Health, Fire, Roads,
Police, Mass Transit, in that order, each with a slider from 0 to 120%. A department's buildings cost the game's
upkeep times its funding, and more funding widens a station's reach and strengthens it. This note is the money and
the funding side of the services. What the services do is elsewhere: crime, police, jails, fire stations,
libraries and museums in [`SERVICES-NOTES.md`](SERVICES-NOTES.md); schools, colleges, hospitals, education and
health in [`RESIDENT-NOTES.md`](RESIDENT-NOTES.md); fires in [`FIRE-NOTES.md`](FIRE-NOTES.md); the roads' upkeep and
wear in [`ROAD-WEAR-NOTES.md`](ROAD-WEAR-NOTES.md); the Budget window on the game page in
[`../ui/BUDGET-NOTES.md`](../ui/BUDGET-NOTES.md).

Each section says where it comes from: **the game's files**, **the game's code**, **the game's saved cities**,
**the video**, **the manual**, or **an estimate**.

## What the port does

- **Six departments**, each funded 0 to 120% (`FUNDING_MOST`). A department pays for its buildings: education for
  schools, colleges, libraries and museums; health for hospitals; fire for fire stations; police for police
  stations and jails; mass transit for bus stops and rail and subway stations, and for the rails; roads for the
  roads. Each costs the game's optimal upkeep times its funding. Parks and the garbage buildings cost nothing a
  month, and there is no row for power lines: they cost nothing a month.
- **Funding sets how well a department works** by the game's curve (below). A police or fire station's radius and
  cover follow it: 29 tiles at full funding, 34 at 120%, 17 at 60%.
- **A station without power covers nothing.**
- **Strikes.** The police and the fire service strike by the game's daily rule
  ([`SERVICES-NOTES.md`](SERVICES-NOTES.md)); teachers and doctors by theirs
  ([`RESIDENT-NOTES.md`](RESIDENT-NOTES.md)). Mass transit's workers may walk out when a month turns while paid
  under 70%, and while they are out nothing rides ([`TRAFFIC-NOTES.md`](TRAFFIC-NOTES.md)); they come back when the
  funding is back at 70% or after 24 months, and may walk out again if it is still short. The road crews do not
  strike: the manual (pp. 96 to 97) has unpaid roads fall apart and only the transit workers walk out.
- **A city read from a file starts with the funding it was saved with**: the budget's record keeps it (Berlin's
  police at 103%, its schools at 113%, Frankfurt's fire stations at 120%). Funding set here is written back there.

## From the game's files

All in `Apps/Sys/SYS.PAK`.

**`SC3Tune.ini`**, a section for each kind of building:

| Section | What is read |
|---|---|
| `PoliceStation` | `OptimalCoverageRadius` 30, `OptimalMaxCoverage` 80, `OptimalMinCoverage` 20, `OptimalMonthlyUpkeep` 30, `OppressionThreshold` 210, `MaxEfficiency` 120 |
| `FireStation` | radius 25, max and min cover both 200, upkeep 30 |
| `School` | `OptimalDeskCount` 3000, `OptimalTeacherCount` 100, `OptimalEQEffect` 105, upkeep 30 (ages 6 to 18) |
| `College` | 7500 desks, 150 professors, EQ effect 250, upkeep 125 (ages 19 to 24) |
| `Library` | `PopServed` 41000, `EQEffect` 90, upkeep 50 |
| `Museum` | `PopServed` 83000, `EQEffect` 70, upkeep 75 |
| `Hospital` | `OptimalBedCount` 1500, `OptimalDoctorCount` 100, `OptimalHQEffect` 120, upkeep 50 |
| `Jail` | `InmateCapacity` 300, upkeep 75 |

`MysticalE=30` in the police section is not understood.

**`SC3Crime.ini` `[AgentIDModifiers]`**: building kind = radius, amount. 42 kinds. Homes add 1 to 4 (radius 1 to 6),
shops 3 to 5, industry 2 to 5, farms 1; a bus station 15, a rail station 20, a subway station 25, a stadium 20, a
casino 25; a park 6 over 3 tiles; a school 10 and a college 15 over 5. City Hall takes 20 off over 20 tiles and the
courthouse 30 over 30. The same file has what five ordinances do
([`ORDINANCE-RULES-NOTES.md`](ORDINANCE-RULES-NOTES.md)). How the game uses the table is in
[`SERVICES-NOTES.md`](SERVICES-NOTES.md), "Crime as the game keeps it". A new town's crime is not small: the tutorial
city without police has 30 points among its buildings in the game's own map.

**`SC3Police.ini`, `SC3FireLayer.ini`, `SC3ResLayer.ini`**: `MinAcceptableFunding` 70 and `StrikeEfficiency` 20 for
the police, the fire service, education and health alike; `MaxStrikeDuration` 800 days for the police and 700 for
the fire service, `MaxEducationStrikeDuration` 26 and `MaxHealthStrikeDuration` 20 months.

**`STTraffic.ini` `[TrafficLayer]`**: `MinFundingForNoStrike` 70, `StrikeChanceAtZeroFunding` 35,
`MaxLengthofStrikeInMonths` 24: the transit crews' figures, and the only monthly chance of a strike the files give.

**The advisers' files** give the marks the game itself talks about: crime 20 is medium and 40 high
(`Advisor-PublicSafety.ini`); EQ 75 is low, 100 average, 120 high, life expectancy 60 low and 80 high
(`Advisor-Demographics.ini`); the planner asks for EQ 120 before recommending high-tech industry
(`Advisor-CityPlanner.ini`). They also hold when the advisers ask for a first school (3,000 people), hospital
(6,000), fire station (4,000), library (15,000), college (20,000), museum (40,000) and a police station for every
4,500 ([`../ui/ADVISER-TOPICS-NOTES.md`](../ui/ADVISER-TOPICS-NOTES.md)).

## The game's curve, and what a station keeps

**Efficiency by funding** (the game's code, `SIMRCI.DLL`, for the schools and hospitals: `1.2 - 1 / (125 f - 120)`
for funding `f` over 1; the saved stations follow the same curve):

    funding up to 100%:   efficiency = funding
    funding above 100%:   efficiency = 100 + 20 x / (x + 4),   x the points over 100
                          (103% gives 108.6, 110% gives 114.3, 120% gives 116.7; 20 is MaxEfficiency - 100)

A station's three figures are the settings times its efficiency, and the whole number just under that (30, 80 and
20 give 29, 79 and 19 at 100%; 32, 86 and 21 at 108%). On strike a department works at its `StrikeEfficiency`.

**What a station keeps** (the game's saved cities). Each of these is a key among a building's own figures
([`AGEING-NOTES.md`](AGEING-NOTES.md), "A building's record in a saved city"):

| Kind | Key | What |
|---|---|---|
| Police station | `a352c8e8` | three bytes: radius, strongest cover, weakest cover (29, 79, 19 at full funding) |
| | `a352c8e9`, `a352c8ea` | optimal upkeep, upkeep paid |
| Fire station | `2352c88d` | radius, strongest, weakest (24, 199, 199) |
| | `2352c88e`, `2352c88f` | optimal upkeep, upkeep paid |
| School | `8352d5e9`, `8352d5ea` | efficiency in percent (also its teachers), upkeep paid |
| Hospital | `a352d404`, `a352d406`, `a352d407` | beds, upkeep paid, efficiency in percent |
| College | `2352d114`, `2352d116` | professors, upkeep paid |
| Library, museum | `a3544e00`, `63544fdd` | upkeep paid |
| Jail | `0352fbbd`, `0352fbbe` | inmates, upkeep paid (it follows the police's funding) |
| Bus, rail and subway stations | `6352cccf`, `6352ccd0` | not read |

Paid against optimal gives the funding. With the curve, the funding worked out for each city gives 647 of its 690
saved stations exactly the radius and cover the game saved, and all 1,159 schools and hospitals their saved
efficiency. The 43 that differ are the fire stations of the starter towns (saved with a cover of 224, which no
setting explains) and one scenario saved with untruncated figures. Sixteen different levels of funding are met,
from 80% to 120%. Europolis's stations have an optimal upkeep of 50 where every other city's is 30; not explained.
Funding is kept in whole percent and the upkeep paid is rounded to dollars, so paid against optimal alone can be a
point or two out; the station's own figures settle it.

**Where the funding is saved** (the game's code and saved cities). The budget's record (`SIMMISC.DLL` saves it at
0x10007519) goes on after the funds with the tax rates ([`TAX-NOTES.md`](TAX-NOTES.md)) and then the number 6 and,
for each department, 117 bytes: its number (education `02922a5d`, health `42922a6c`, fire `62963928`, roads
`8290f605`, police `a2963983`, transit `c290f609`), its funding in a byte, and fourteen sums of money
([`../ui/BUDGET-NOTES.md`](../ui/BUDGET-NOTES.md), "The year so far after a city is opened").

## From the video

**The Budget window** (Longplay #1 part 3, 1:52 to 2:02, March 1920, 38,814 people;
`docs/video/longplay-01/part-03.md`). Two tabs. Expenditures: Ordinances, Neighbor Deals and Loans, then six rows
with a slider each, in this order: Education, Public Health, Fire, Roads, Police, Mass Transit. Two columns, the year
to date and the estimate for the whole year. Income: Ordinances, Neighbor Deals, Business Deals, Transit Fares,
Disaster Relief, then a tax rate for each of residential, commercial and industrial. There is no row for power lines.

That window's figures: Education $1,620 a year, Public Health $600 (one hospital at $50 a month), Fire $720 and
Police $720 (two stations each at $30), Roads $288. Tax at 7%: residential $6,283, commercial $1,125, industrial
$5,257 for the year, which is $0.33 a person. A month is booked when it ends. A police station costs $505 to place
on screen (the price list says 500).

**The school's Query window** (part 3, 8:40): 15,000 desks, 10,593 students, 500 teachers, grade A, at about 50,000
people: five schools. **Hospitals**: the first is built in 1909 at about 20,000 people, and the ticker reports
overcrowded hospitals in 1911 at about 30,000, which is 5% of the people against 1,500 beds.

## From the manual

Strikes come after a while, not at once (pp. 88, 107, 112, 113): under-funding first makes a department work worse,
and a strike is a risk once the funding has been very low for some time.

## Estimates

- **Mass transit's strike chance.** None at 70% funding or more; under it a straight line up to the transit crews'
  35 in 100 a month with no funding (5 in 100 at 60%). The straight line is the port's. The roll is made when a
  month turns, with the city's own random numbers, so a check with a seed repeats.
- **A transit strike ends at once** when the funding is back at 70%. The files do not say.
- **A file without a budget record** (an earlier save of this page, a terrain) starts each department at the funding
  its stations, schools and hospitals were paid (`savedFunding`): the percentage nearest paid against optimal at
  which the first such building works as saved; a department with no buildings at 100%.
- **A station without power covers nothing.**

## How it is put together

- `src/sim/services/services.js`: `DEPARTMENTS`, `deptOf`, `readServices` (the settings), `efficiency` and
  `stationFigures` (funding to reach), `savedFunding` (what a saved city was paying), `strikeChance`, and
  `serviceMaps` (the stations' cover and the crime map).
- `src/sim/sim.js`: `funding`, `setFunding`, `eff(dept)`, `striking(dept)`, `walkouts()` (the month's roll for
  mass transit), and the month's books by department (`books.spend`).
- `src/city/city.js`: `funding` and `taxRates`, read from and written to the budget's record.
- The viewer's budget window is `src/ui/budget.js`; the game page's is `src/game/city-hall/budget-window.js`.

## Checked

`node checks/checkservices.mjs`: the settings; on every city the saved stations, schools and hospitals against
the starting funding; a starter town given a police station, its funding moved up and down (reach 29, 34 at 120%,
17 at 60%), the strikes, two years of books by department, and a save. `node tests/services.mjs` does the same
through the viewer at Retina scale: sliders by keyboard and mouse, the line on the services, the small map, the
Query windows.

## Open questions

- **Starter towns' fire stations** saved with 224, and **Europolis's** optimal upkeep of 50.
- **`MysticalE`** in the police settings.
