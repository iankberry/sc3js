# Residents by age: education, health and the people who work

The residents are the game's own, read from its code and from the saved cities. The four tables the game keeps for
every age from 0 to 89, the rule that moves them each month, the grades and the strikes are the game's rules and the
game's numbers. A saved city opens with the ages the game saved in it, and writes them back. All 39 grades in the
saved cities and all 13 school and college windows of the longplay follow the rule, and the ten starter towns hold
exactly the tables the rule makes for a new city. One thing in the game's code looks like a mistake and is kept as
the game has it: **a school or hospital on strike works twenty times as well, not a fifth as well** (see "Oddities").

## What the port does

- **Four tables by age.** For every age from 0 to 89 the simulation keeps the share of the people who are that old,
  their education (EQ), their health (HQ) and their life expectancy. A city read from a file starts with the game's
  own tables; a new town starts with the game's tables for a new city (nobody over 64, an education of 52 on
  average and 57 among those who work, a life expectancy of 59).
- **Ageing.** Each month an age that is older than its life expectancy loses a share of its people. Each January
  everybody is a year older and children are born, a few more or fewer than the year before, by a trend that turns
  now and then.
- **Education by age.** A school teaches ages 6 to 18, a college 19 to 24, libraries and museums everyone from 25.
  A child without a desk learns nothing at school. Children under 15 also learn from the adults of 20 to 40, and
  after 26 a little is forgotten every year. A city's education therefore changes over a generation, not over a
  year, as in the game: what the schools do now shows in the workforce when today's pupils reach 20.
- **Health by age.** Hospitals add to every age's health each month, less when there are more patients than beds;
  with no working hospital health falls. Life expectancy follows health. Patients are 5% of the people and more
  where it is dirty.
- **Grades.** The schools', colleges' and hospitals' grades are the game's own formula, so the budget and Query
  windows show what the game would.
- **Strikes of teachers and doctors** follow the game's rule for them, which differs from the other departments':
  they walk out only while their grade is a D or an F and the funding is under 70%, and come back when paid in full
  or after 26 months (teachers) or 20 (doctors). A strike the game saved is still on when the city is opened.
- **What reads the ages.** The education that draws clean industry is that of the people who work (ages 20 to 65).
  The milk containers a recycling center takes are counted from the children of 0 to 4. The reading, sports, curfew
  and health ordinances add to the ages the game gives them to.
- **The budget window** has a line on the residents (how many are under 20, of working age and older, the
  education of those who work, the oldest ages there are) and under it a plain chart: a bar for every five years
  of age, the working ages on a lighter ground, and a line for each band's education. It is laid out like the
  game's Education chart (manual p. 67) but is not the game's artwork.
- **Saving.** The ages, grades, strikes, the counts of pupils, students, patients and staff and the room in the
  schools and hospitals are written back into the city's file where the game keeps them.

## From the game's files

`SC3ResLayer.ini` (in SYS.PAK), section `TuningParameters`. All are used.

| Setting | Value | What it is |
|---|---|---|
| `NewbornPopPct`, `NewbornPopPctMin`, `NewbornPopPctMax` | 136, 76, 196 | newborns as a share of the people, in 10,000ths: 1.36%, kept between 0.76% and 1.96% |
| `AgeCohortDecay` | 997 | in a new city each age has 0.997 of the people of the age before |
| `BabyTrendChangeProb` | 20 | the chance in 100 that the trend of births turns in a year |
| `AgeOfRebellion` | 15 | under this age children learn from their parents |
| `EQDecay`, `HQDecay` | 9809, 9870 | what is kept of education each year after 26, and of health in a month without care |
| `OptimalYearlySchoolEQ`, `OptimalYearlyCollegeEQ`, `OptimalYearlyHQ` | 126, 300, 144 | a year's best gain (1.26, 3.00, 1.44), which the grades are measured against |
| `PollutionFactor` | 999 | patients added for each point of pollution, in 100,000,000ths of the people |
| `MaxEfficiency`, `MysticalE` | 120, 30 | the curve of efficiency over 100% funding |
| `EducationStrikeEfficiency`, `HealthStrikeEfficiency` | 20, 20 | see "Oddities" |
| `MaxStrikeDuration` | 26 education, 20 health | months |

Each building's capacity, ages and monthly effect are in the same file by kind of building: a school 3,000 desks
for ages 6 to 18 at 0.105 a month, a college 7,500 seats for 19 to 24 at 0.25, a library 41,000 people of 25 and
over at 0.09, a museum 83,000 at 0.07, a hospital 3,000 beds at 0.12. The ordinances' amounts are in
`Ordinances.ini`.

## From the game's code

`SIMRCI.DLL`. The month is the function at 0x10024347, a new city's tables are made at 0x1002532e, the settings are
loaded at about 0x10022b00 and a saved city's object is read at 0x10021cf3.

**A new city.** Education is `trunc(age x 85 / 20)` up to 20 and then falls by `EQDecay` for each further year.
Life expectancy is 65 for a newborn and 0.99696726 of the age before for each further age; health is what gives
that life expectancy. The share of newborns is `NewbornPopPct` and each age up to 64 has 0.997 of the one before;
what is missing to 1 is spread evenly over those 65 ages. Ages 65 to 89 are empty.

**Each month**, for every age that has people, from the oldest down:

- If the age is over its own life expectancy its share is divided by 1.1. If that leaves less than one person the
  age is emptied.
- Education gains what the ordinances give the age, what its schools give (below), and under `AgeOfRebellion`
  also `min(120, the rounded mean education of ages 20 to 40) / (15 x 12)`. Up to 26 it is at least
  `age x 85 / 26`. It is never over 150.
- Health gains what the hospitals and the health ordinances give. If that is nothing, it is multiplied by `HQDecay`.
- Life expectancy is `50 + health / 1.44 x 24 / 89`, at most 89.

Then what the shares are short of 1 is spread evenly over every age from 0 to the oldest that has people.

**Schools.** For each kind of building, its capacity times the number of working buildings is shared among the ages
it serves in proportion to their shares, rounded for each age. An age gains `effect x min(1, desks / people of that
age)`. The gains of different kinds add. A school's and a college's effect is multiplied by the department's
efficiency; a library's and a museum's is not. Capacity does not grow with funding; the staff and the effect do.

**Efficiency.** Up to 100% it is the funding. Over it, `1.2 - 1 / (125 f - 120)` for funding `f` as a fraction,
which fits the saved stations exactly (103% gives 108.6, 120% gives 116.7).

**Hospitals.** Patients are `trunc(people x (0.05 + pollution x PollutionFactor / 100,000,000))`. The pollution
(0x100247ed to 0x10024833) is half the sum of the pollution layer's slots +0x78 and +0x7c, cut to a whole number:
the month's air and water averages over the dirty squares that the advisers, the Graphs and the scenarios read
(`SCENARIO-NOTES.md`, "The pollution figures"). Garbage does not count. With it the saved cities' patients come out
within 3.5% of the game's (Farmsville 3% over, Liverpool 2% under), but Madrid's, 9% under (its air average here is
the likely reason). Every age gains `0.12 x efficiency x beds / max(beds, patients)` a month, plus the health
ordinances (guards 0.02, clinics 0.05, CPR 0.02, the smoking ban 0.02).

**Grades**, 0 to 4 with 4 an A: `round(4 x gain / (the year's best gain / 12) - 0.4)`, kept within 0 and 4. For
schools the gain is the mean over ages 6 to 18, for colleges over 19 to 24, for hospitals the care before the
ordinances. A city with no patients gets an A.

**Strikes**, separately for schools, colleges and hospitals. While the grade is under 2 (a D or an F), the funding
is under 70% and there is at least one building, the chance each month is `(70 - funding)^2 / 10,000`. A strike
ends after `MaxStrikeDuration` months, when the funding is 100% or more, or when the last building is gone.

**January.** Every age moves up a year, and education after 26 is multiplied by `EQDecay`. The share of newborns is
last year's divided by 0.997, plus `(k - a chance number from 0 to 1) x 0.001`, where `k` is 0.75, 0.25 or 0.5 by
the trend (more, fewer, neither). At 0.76% the trend is set to more, at 1.96% to fewer; otherwise it turns with a
chance of 0.2.

**The two readers in `SIMMISC.DLL`:** the share of ages 6 to 10 is the ballpark's Little Leaguers (0x1000e2a9,
`PARKS-NOTES.md`), and the life expectancy and share of 18 to 25 the Military Base's New Recruits (0x10011dc2,
0x10011ddc, `QUERY-ROWS-NOTES.md`). Both are built.

**What the game reads from the tables.** The education and life expectancy it shows are plain means over the ages
that have people. The workforce is ages 20 to 65: its share of the people, and its education, which is what draws
clean industry (0x10018a29). The milk containers of a recycling center are the people of 0 to 4 times the center's
percent (`SIMECO.DLL` 0x10003cd2).

## From the saved cities

The residents are the object 15 after the grid in a city (`.sc3`, `.snr`) and 10 after it in a starter town
(`.st3`); the object 13 after the grid is pollution. It is always 1,986 bytes and starts with the 32-bit numbers 2
and 3,000. Counted back from its end:

| Bytes from the end | What |
|---|---|
| 12 | teachers, professors, doctors (three 32-bit counts) |
| 1,440 before those | four tables of 90 floats: education, health, share of the people, life expectancy |
| 52 before those | figures: strike flags and months for schools, health and colleges; the three grades; patients; the people of school and of college age; desks, seats, beds, museum and library capacity; one byte not understood; the trend of births |

The exact offsets are in `src/city/residents.js`. The population is the 32-bit number at offset 8. The start of
the object holds more that is not decoded (see "Not built").

37 files have it: 15 cities, 12 of the 13 scenarios and the 10 starter towns. What they show:

- The ten starter towns hold, to the last bit, the tables the rule above makes for a new city.
- All 39 saved grades (13 built-up cities, three grades each) are what the grade rule gives from the saved desks,
  beds, ages and funding.
- London opens with an education of 103 (113 among those who work), a life expectancy of 75 and 67% of its people
  of working age. A new city has 52 (57), 59 and 68%.

## From the play-through and the manual

- All 13 Query windows of schools and colleges in the longplay (teachers and grade, two of them right on the
  boundary between two grades) follow the staff and grade rules.
- The manual's Education chart (p. 67) shows education by five-year bands of age with the workforce from 20 to 65,
  and gives a life expectancy of 59 as average, which is a new city's here.

## Estimates

- **The chart** in the budget window is the port's own layout.

## Oddities in the game's code, kept as they are

- **Strikes help.** On strike, the code multiplies a school's, college's or hospital's effect by
  `EducationStrikeEfficiency` or `HealthStrikeEfficiency` as it stands, 20, where the police and fire code divide
  theirs by 100. So children learn twenty times as fast while their teachers are on strike (still limited by the
  top of 150), and the grade is an A while it lasts. It is surely meant as 20%. The port does what the code
  does; reading it as 20% means dividing by 100 in two places (`teaching()` and `care()` in
  `src/sim/growth/residents.js`). A strike needs funding under 70% with a D or an F first, so it is rarely met.
- **Health stays with the age.** In January education and life expectancy move up with the people; health does
  not. The health of the 30-year-olds is what the hospitals have added for age 30 over the years, whoever was 30.
- **The oldest age in January.** When people first reach an age, that age has an education and a life expectancy
  of 0 until the next month sets them. The city's averages dip a little each January while it grows older.
- **Every age that has people counts the same** in the education and life expectancy the game shows, however few
  they are.

## Not built

- **The game's charts** (Education, Health, Population) as it draws them. The budget window's chart stands in.
- **The start of the saved object**: two records of supply and demand, one of them "fun" (parks and the like, with
  `ExternalFunSupply` 25,000), and three histories. Not decoded; kept as they are in the file.
- **Aura, crime and land value from education**: nothing found in the code that ties them to the ages.

## How it is put together

- `src/city/residents.js` finds, reads and writes the object in a saved city. `City` keeps it as
  `city.residents` and writes it in `serialize()`.
- `src/sim/growth/residents.js` is the rule: a new city's tables, the month, January, schools, hospitals, grades and
  strikes, and what the rest of the simulation asks (`workforce()`, `ageShare()`, `ageBands()`, `folkNow()` for the
  budget and Query windows). They are methods of `Sim`. Its settings are read in `sim/services/services.js`.
- `sim/city-hall/ordinances.js` gives the ordinances' amounts by age (`lawSchooling(age)`, `lawHealth()`),
  `sim/utilities/garbage.js` counts the milk containers, `ui/budget.js` draws the line and the chart.

## Checked

- `checks/checkresidents.mjs`: the object in all 37 files and written back unchanged; the starter towns' tables
  against the new-city rule; the 39 saved grades and the longplay's 13 windows; London's figures; a month and a
  January against the rule, age by age; desks, crowding and funding in schools and colleges; beds, patients and
  pollution in hospitals; the chance, length and end of a strike; the ordinances by age, clean industry from the
  workforce, milk containers from the youngest.
- `tests/residents.mjs` (in the browser): London's line and chart, a January, a teachers' strike and its end in
  the budget window, the saved file, a starter town.
- `checkservices`, `checkordinances` and `checkgarbage` check education and health by age in their own parts.

## Open questions

- Is the strike factor of 20 really what the shipped game does? The code is plain about it (0x10024749 for
  schools and colleges, 0x10024939 for hospitals: the setting is read as a whole number and multiplied in, and
  nothing divides it afterwards), but it has not been seen in play. A saved city with a school strike in progress
  and a rising education would settle it; none of the 37 files has a strike.
- What the byte before the trend of births is (0 in every file).
