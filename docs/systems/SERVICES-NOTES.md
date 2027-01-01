# Fire, police, education and health services

The police arrest people and fill jails by the game's own rule, and the Query windows of police stations, jails,
fire stations, libraries and museums show the game's own figures. The arrest rule was read from SIMSERV.DLL and held
against the saved cities: the inmates it settles at are within 15% of what six saved cities hold, and Frankfurt's 27
inmates, who never leave, are explained by the game's rounding. Police and fire strikes follow the game's daily
rule. Schools, colleges and hospitals follow the game by age ([RESIDENT-NOTES.md](RESIDENT-NOTES.md)); riots and
police units are in [RIOT-NOTES.md](RIOT-NOTES.md). Each fact says whether it comes from **the game's files**, **the
game's code**, **the game's saved cities**, **the recorded play-throughs**, **the manual**, or is **an estimate**.

## What the port does

- **Arrests.** Every day the police go over a share of the city. The crime they meet where they reach, up to their
  own strength there, adds up, and 4% of it is arrested. Arrests wait for a cell.
- **Jails.** Arrests are shared out among the jails in the order they were built: each is filled up to its 300
  cells before the next. Once all are full, all are filled alike up to 120% (360 inmates each). Anyone left over
  waits for a cell, and while anyone waits the police work at 75% of their strength. With no jail at all, 95 in
  100 of those waiting are kept a day and the rest go free. Each day 1.8% of a jail's inmates are let out
  (rounded, so a jail of 27 keeps all 27). A jail that is bulldozed lets its inmates out among those waiting, and
  they are shared out again. A saved city opens with the inmates the game saved with each jail and saves them back.
- **A police station's window:** Number of Crimes and Number of Arrests a month, and the rating Poor, Fair, Good or
  Oppressive, all by the game's formulas.
- **A jail's window:** Inmates, Cells and Conditions (Good, Fair, Poor, Overcrowded).
- **A fire station's window:** Number of Fires and Number of Calls a month, and the rating Poor, Fair, Good or
  Excellent by its pay. Calls are more than fires where the city's aura is low.
- **A library's and a museum's window:** books systemwide, books in circulation, attendance last year, dinosaur
  bones, and the grade, A to F, by what the city pays and how much of the city it reaches.
- **Strikes.** The police and the fire service strike by the game's rule: a chance each day while paid under 70%,
  only when the city's crime (or how readily it burns) is high, and over at 100% or after 800 days (fire 700).
  Saved in the game's own records (groups 0x00abf2ec and 0xa0f42214, byte 9 on strike, the days at 10), so a
  strike carries on after a load (`city/service-strikes.js`, `docs/reviews/ROUND-TRIP-NOTES.md`). Education, health
  and transit strikes have rules of their own.
- **Crime** is the game's map, worked out square by square in the game's daily pass, and read from and written to
  the file (below).

## From the game's files

- `SimTune.INI`, `[Jail]`: InmateCapacity 300, UpdatePeriod 30, ReleaseRate 18 (in 1,000 a day), ConvictionRate
  40 (in 1,000), NoJailPenalty 75 (in 100), MaxOccupancy 120 (in 100).
- `[Police]` MaxAcceptableCrime 20 and `[Fire]` MaxAcceptableFlam 100: the unrest under which nobody strikes.
- `[Library]` upkeep 50 and `[Museum]` upkeep 75 a month, which the grade is measured against.
- The building families: police station 13130, jail 13881, fire station 13002, library 14130, museum 14140.
- The Query texts and their ids: police 0x88 crimes, 0x8a arrests, 0x8c rating (0x8d to 0x90); jail 0x93
  inmates, 0x95 cells, 0x97 conditions (0x98 Poor, 0x99 Fair, 0x9a Good, 0x9b Overcrowded); fire 0x9c fires, 0x9e
  calls, 0xa0 rating (0xa1 to 0xa4); library grade 0xd8 (0xd9 A to 0xdd F); museum grade 0xe4 (0xe5 to 0xe9).

## From the game's code

All addresses are in the game's own DLLs as shipped.

- **The police day, SIMSERV.DLL 0x1000fa07.** The strike check first, then the jails' release (0x1000fd0b: each
  jail loses round(inmates × 0.018)), then the sweep. The sweep visits N × N / (30 × 16) points a day, 16 tiles
  apart, starting from corner offsets in a table at 0x10024558, so every fourth tile each way is visited once in
  30 days. At each point, if the crime there is over 0 and the police effectiveness over 0, min(crime, effect) is
  added up. The day's arrests are round(sum × 0.04) and go to those waiting for a cell, then shared out.
- **Sharing out, 0x1000f3bd.** With no jails those waiting become floor(waiting × 95 / 100). Otherwise all inmates
  are pooled with those waiting, and ratio = min(pool / cells, 1.2). While the ratio is at most 1 the jails are
  filled in order with min(300, what is left); past 1 each gets round(300 × ratio). What is left waits, and while
  anything waits the police effectiveness map is multiplied by NoJailPenalty.
- **A police station's window, 0x10004dc1.** Crimes = trunc(sum × 10 / count) + sum mod 13, over a diamond of
  radius 30 around the station's middle tile on the crime map (one figure for each 2 × 2 tiles). Performance =
  trunc(average effectiveness over the station's own radius, the diamond one step wider than the radius except
  at the middle) × 100 / 40 (40 = 20 + trunc(60 / 3), from the police's minimum and maximum). Arrests =
  trunc(performance × crimes / 210). Rating: Poor under 50, Fair under 80, Oppressive over 210 when there is any
  crime, otherwise Good.
- **A jail's window.** Overcrowded over 300 inmates; Good under 75% full, Fair under 90%, Poor from 90%.
- **A fire station's window, 0x100023ae.** Fires = trunc(sum of flammability / (2 × count)) over a diamond of
  radius 25; calls = trunc(fires × (1.5 − 0.3 × (aura + 127) / 255)) with the aura at the station; rating by
  pay against the optimal: Poor under 0.4, Fair under 0.7, Good under 1.0, Excellent from 1.0.
- **Strikes, 0x1000edf4 (police) and 0x1000af08 (fire).** Rolled each day with a chance of (70 − funding)² in
  10,000, only while there are stations, funding is under 70 and the city's average crime is over 20 (fire: its
  average flammability over 100). A strike ends after more than 800 days (fire 700), at funding of 100 or more, or
  when no stations are left.
- **Library and museum grades, SIMRCI.DLL 0x10008597 and 0x10009390.** Grade = trunc(paid × min(100, served × 100
  / needing) / upkeep). Library: over 87 A, over 71 B, over 63 C, over 46 D, else F. Museum: over 83, 65, 51, 39.

## Crime as the game keeps it

Read in `SIMSERV.DLL`:

- **The building's amount, 0x10007d35.** Each occupied building adds its kind's amount from `SC3Crime.ini` to every
  tile of its footprint grown by its kind's radius (the footprint's last tile counted, so a square of
  width + 2 x radius). A kind not in the table takes the nearest kind of the type tree and the answer is cached in
  the table the file saves; in every saved city that table holds the settings file's figures, so the port's lookup
  is the same. The table is rebuilt from the buildings when a city is opened (0x10007635); it is not in the file.
- **The cover of a station, 0x1000f557 (police) and 0x1000b36a (fire), the same routine.** Measured from the
  station's middle tile ((last - first) / 2 + first, rounded down), the distance `floor(sqrt(dx^2 + dy^2))` in
  whole tiles; within the radius `max - (max - min) x distance / radius`, the division toward nothing.
- **A square's crime, 0x10007b4e.** The crime layer keeps one byte for each square of 2 x 2 tiles. A square's figure
  is the four tiles' amounts summed, less the police cover on each of the four (each divided by `PoliceFactor`,
  1), plus the raw `[TuningParameters]` figure of each of the five ordinances in force (youth curfew -8, legal
  gambling +80, junior sports -8, neighbourhood watch -16, conservation corps -8), the whole divided by 4 toward
  nothing and kept within 0 to 255.
- **The pass.** The layer does not work the map out when something changes. Each day it works out the next squares
  of a shuffled list: the map's tiles over four times `UpdatePeriod` (40), so every square once in 40 days
  (0x10006aca). Each square some building makes crime in adds four times its crime to the round's sum and 4 to its
  count; when the list is done the city's average is the sum over the count in a byte (0x10007a59), the list is
  shuffled anew (0x10006efd, 0x1000830e) and a new round starts. That byte is what the strike rule, the history,
  the Public Safety adviser and the scenarios read.
- **The record, 0x100073b0.** After the map: the tile to work out next (x, y), the round's sum and count, the
  average byte, the crime history, then the list (a head, the count twice, a 16-bit number a square: y in the low
  byte, x in the high), a plane and the cached table. The port reads and writes the map, the pass and the list in
  the file (`src/city/crime-record.js`), so a city opened here reads the crime the game saved and saves its own,
  and its land value starts from the game's figure. The list's two bytes name 256 squares a side, a map of 512
  tiles: on a larger map, which only a changed copy of the game makes, the pass walks a list of its own
  (`docs/formats/BIG-MAPS-NOTES.md`).

Against the game's saved crime maps (25 cities, `checks/checkservices.mjs`): 80.7% of squares exactly the game's;
the mean error 1.34 points. Madrid (and Rags To Riches, the same map) is the worst, about 5.5 points, the game's
figure higher in its built-up parts, police or none; a modifier table that drifted in the game's own play (it is
kept up building by building, never rebuilt until the city is opened) would do that, but it was not proved. Land
value, worked out with the port's crime, has 39.7% of zoned squares the game's; with the crime the game saved,
47.3%.

## From the game's saved cities

- **Inmates.** Each jail keeps its inmates in property 0x0352fbbd. The rule's steady state is inmates ≈ sweep sum
  × 0.04 / (30 × 0.018). Against the cities whose jails have room:

  | City               | Saved inmates | The rule's steady state |
  | ------------------ | ------------- | ----------------------- |
  | Berlin             | 798           | 725                     |
  | Liverpool          | 560           | 541                     |
  | London             | 766           | 813                     |
  | Madison            | 136           | 119                     |
  | Sacramento         | 323           | 285                     |
  | Separation Anxiety | 640           | 647                     |

  Berlin's jails are full in the order they were built (300, 300, 198, 0...), as the sharing-out rule fills them.
  Frankfurt's single jail keeps 27 inmates, the number the rounding never lets out. Craterville, Europolis, Seoul
  and London Fires are off by far; they look like scenario or history edits and are reported, not held to the rule.
- **No penalty on the crime map.** The saved crime maps fit without NoJailPenalty, so the penalty is put on the
  police effectiveness only (arrests and performance), not on crime.

## From the recorded play-throughs and the manual

- **Longplay #1, part 6 at 7:02:** a jail's window reads 360 inmates, 300 cells, "Overcrowded" in red. 360 is
  exactly 120% of 300, the most the sharing-out rule puts in a jail, and over 300 the conditions read Overcrowded,
  as the code says. At 7:38 a new jail reads 152 inmates, "Good" (51% full, under 75%). Part 7 at 7:36: "Good",
  300 cells. The port gives the same rows and words.
- **Part 8 at 1:22:** the Public Safety adviser's "Jails Overcrowded" message. The Safety adviser's jail rules are in
  `sim/advisers/adviser-looks.js` (from 1,000 people, 0x10014314).
- **The manual (pp. 54, 107):** with too few jails "the police must let new prisoners go, and police effectiveness
  drops", which is what the code does with NoJailPenalty (`MANUAL-NOTES.md` places the penalty with arrests rather
  than crime).

## Libraries and museums

**From the game's code (SIMRCI.DLL).** Both windows ask the residents' layer (its interface vtable at 0x1004c99c)
and the game's clock. The residents' layer gives the people the city's libraries have room for (slot 0x6c: their
number times PopServed 41,000), the same for museums (slot 0x70: times 83,000), the city's population (slot 0x78),
the workforce's education (slot 0x84: the mean over ages 20 to 65) and the schools' grade (slot 0x40, 0 to 4 with 4
an A).

- **Books Systemwide** (0x10008324) = 19 × the workforce's education + 10 × the libraries' room + 13 × the schools'
  grade + (a figure of the date mod 17) − 52. It is the whole city's, the same in every library.
- **Books in Circulation** (0x100084dc) = the workforce's education × the books / 303 + (another figure of the date
  mod 17), at most the population.
- **Grade** (0x10008592) = trunc(paid × min(100, room × 100 / population) / upkeep), against 87, 71, 63, 46. The
  share is of all of its kind's room against the whole population, not of the ages served.
- **Attendance (last year)** (0x10009316): each museum's PopServed (83,000) while the museums' room is no more than
  the population; past that 83,000 × population / (room + 1). It is a figure for each museum.
- **Dinosaur Bones** (0x10009a64) = (the game's smoothed population, SIMMISC.DLL 0x1002872d, mod 53) − (the year mod
  3): a small figure, 0 to 52, that only seems to count something. The row is shown whenever the city has its
  statistics layer, which is always.
- **Mummies:** the game's text file has a "Mummies:" row (text 0xe2), but no code in the game ever puts it in a
  window. It is a leftover, so it stays out of the port too.

**From the recorded play-through.** Longplay #1, part 13 at 14:38: a library reads Books Systemwide 1,642,619, Books
in Circulation 264,599, Grade B, $60 a month. The rule explains all three: with four libraries (164,000 room) and
264,599 people, the grade is 60 × 61 / 50 = 73, a B (three libraries would give a D, five an A); the circulation is
the population, the cap; and the books leave 2,671 for 19 × the education + 13 × the grade + the date term, which a
workforce education of 137 to 140 fills. The check rebuilds this window from Madrid with four libraries and 264,599
people: Grade B, 264,599 in circulation and 1,642,508 books, 111 short because Madrid's workforce is 6 points less
educated. Longplay #3, part 29 at 2:20 shows a museum's rows in the game's order: Attendance, Grade, Dinosaur Bones.

## Estimates

- **The jails' order** is the order of the city's building list, which for a saved city is the game's order and
  for a new one the order they were built.
- **Which tiles the fire strike averages over:** the tiles with any flammability. The rule that reads the average
  is the game's; what the game averages over was not pinned down. Worked out again once a month. (The police
  strike's average crime is the game's byte, above.)
- **Where the crime pass goes on after a city is opened:** after the square the file says is next. The game's list
  of squares keeps no place of its own in the file, and whether the game starts its list again on opening was not
  read.
- **The order of the crime and land value layers in a day:** land value first, then crime, then the aura. Which
  goes first in the game was not traced; each works a share of its own squares, so it moves a day at most.
- **The sweep starts** at the first corner of the game's table on a city's first day.
- **The library's date terms.** The code asks the clock for two numbers; here the days since 1900 go into the books
  and the month into the circulation. The bones use the population the port shows, not the game's smoothed one.
  The game would print a bones figure under 0 (when the population is a multiple of 53 or one over) as a huge
  number; here it is 0.

## Not built

- The donut shop's and the Dalmatian's rows.
- `disasters/fire.js` keeps `firesNear` and the fire log, which the Query window does not read.

## How it is put together

- `src/sim/services/police.js`: the `policing` mixin (arrests, jails, the strikes of police and fire, the Query
  figures).
- `src/sim/services/services.js`: the settings (`unrest`, `strikeDays`, `jail`, library and museum upkeep), the crime
  rule and the stations' cover (`serviceMaps`, `stampCover`).
- `src/sim/services/crime-pass.js`: the crime layer's day (`crimeDay`, `crimeRound`, `crimeTiles`, `crimeMean`);
  `src/city/crime-record.js`: where the file keeps the map, the pass and the list.
- `src/sim/sim.js`: starts the police and runs `policeDay` each day, `policeMonth` each month; `walkouts` rolls
  only transit.
- `src/query/query.js`: the police, jail, fire, library and museum rows.

## Checked

- `checks/checkpolice.mjs`: the settings; every saved jail against the rule (cities with room must fit within 15
  in 100); the sharing out on a starter town with three jails (in order, alike, up to 120%, the waiting, the
  penalty, the release, a bulldozed jail); Berlin over 60 days (arrests a month, inmates steady); Madrid's police,
  fire, library and museum windows and how they move with funding; Berlin's jail windows; Madrid's books,
  circulation, attendance and bones by the formulas, and the longplay's library window.
- `checks/checkservices.mjs`: the police strike by the game's rule (about 1 day in 100 at 60% while crime is over
  20, none in a quiet town, 801 days long, goes on at 70% and ends at 100%); the crime map against the saved maps.
- `checks/checkfire.mjs`: the fire station's rows equal the game's formulas.
