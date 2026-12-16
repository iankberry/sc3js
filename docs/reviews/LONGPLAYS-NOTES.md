# The longplays

Two recorded play-throughs of the game, from a new city to the end, are the film the port is measured against. Each
is indexed part by part in `docs/video/` (`index.md` and the part files); the recordings stay in `local/`. This note
says what each is, what the film settled, what it leaves unexplained, and where the index needs reading with care.

| | Longplay #1 | Longplay #3 |
| --- | --- | --- |
| Length | 6 h 23 min 17 s, 26 parts of 15 minutes | 8 h 26 min 26 s, 34 parts |
| City | "JoJo City", 1 January 1900 to June 2092, about 535,000 people at the end | "Fainefield", Mayor Ben, 1 January 1900 to 25 December 2174, another player's game |
| Of note | Query windows with figures through the whole game, eleven Budget windows; a zero budget in 2091 and its strikes; the player sets off disasters from the menu in the last part | The Disasters menu is never opened, so every disaster is the game's own: 66 in 275 years; land made and dug throughout |

Both are 1920 x 1080 at the game's own size, the screen laid out the same way (`docs/video/index.md` has the pixels).
Other recordings (the beginner's guide video, a scenario speedrun) are in `docs/video/VIDEO-NOTES.md` and
`docs/systems/SCENARIO-NOTES.md`.

## What the film settled

| Rule | On film | Now |
| --- | --- | --- |
| **The clock's speeds.** One light 0.12 to 0.13 days a second, two 0.46, three 1.2 to 1.4, four 4.1 to 6 (most 5.2 to 5.8). At four lights the date jumps about six days once a second, and everything in the city changes at the jump. The fastest speed slows as the city grows (6 in L1 part 5, 5.4 in part 24): the game runs it as fast as the computer lets it. | L1 part 4, 9:38 to 13:05; part 5, 13:00 to 15:00 (8/22, 8/28, 9/4, 9/10, 9/16); part 9, 10:02 to 10:23; part 24, 2:03 to 3:42; every part of L3 | The three slower speeds are the game's rates; the fastest stays at the measured 5.5 ([`SC3KRE-NOTES.md`](SC3KRE-NOTES.md), `src/app/clock.js`)     |
| **The clock holds itself.** During a disaster the lights go grey and the date, population and funds stand while the disaster and the player go on (the player builds farms and a plant during L3's locusts). The date also stands, lights lit, while a Query, Budget or Landmarks window is open; the lights go grey while a petition, the Rewards or the Ordinances window is open. | L1 parts 21 to 26; L3 part 10, 2:14 to 4:38 | `FIRE-NOTES.md`, `docs/ui/EMERGENCY-NOTES.md` |
| **Disasters are drawn monthly.** 18 of L3's 20 whirlpools and 11 of its 14 fires stop the clock between the 2nd and the 9th of a month. L3's counts: whirlpool 20, fire 14, tornado 9 and 4 over water, riot 5, UFO 4, space debris 5, locusts 3, toxic cloud 2, earthquake 2. L1's: whirlpool 20, tornado 10, toxic cloud 4, riots 4, falling satellite 3, UFO 3, a saucer passing 1. | `docs/video/index.md` | the disasters' notes in `docs/systems/` |
| **Schools, colleges and hospitals.** Staff follow the department's efficiency building by building (at 120% funding, 116.7%: 117 teachers a school, 175 professors a college, 117 doctors a hospital); every school and college window of both films fits the game's grade rule. | L1's thirteen windows; L3 part 32, 11:48 and 12:28 | `docs/systems/RESIDENT-NOTES.md` |
| **Strikes come months after a cut**, the transit workers' among them; an unpaid road becomes "Road Needing Repair" | L1 part 25, 14:06 to part 26, 0:35; part 25, 14:46 | `RESIDENT-NOTES.md`, `SERVICES-NOTES.md`, `ROAD-WEAR-NOTES.md` |
| **The money comes once a year.** The funds move only on 1 January and when the player builds; the January step is the year's cash flow. The Budget's estimate is the year so far plus this month's figure for each month left; tax is in proportion to the rate. | L1 parts 17, 24, 25 (residential at 3%: $74,992 = 36,604 + (87,788 − 36,604) x 3/4); L3 December 2030 (estimate $52,394, step +$50,042), May 2158 | `YEAR-END-NOTES.md`, `docs/ui/BUDGET-NOTES.md` |
| **Tax and the city's average land value.** With the game's constant, L1's four Budget windows give an average of 40, 40, 55 and 74, inside what the saved cities hold. | L1's Budget windows | `LAND-VALUE-NOTES.md`, "The tax puzzle" |
| **The ordinances' money.** All 26 figures of L1's window fit the rule for a population of 531,671 to 531,763 (the readout: 531,725); the 1988 and 2059 windows fit too and give 14 police stations, 4 libraries and 5 recycling centres in 1988, 26, 5 and 11 in 2059. | L1 part 25, 11:48 | `ORDINANCE-RULES-NOTES.md` |
| **Ageing.** Every "Age (Max)" is the setting within 15%: microwave 69, 71, 76, 76, 86; oil 61, 62, 66, 68, 72, 73, 74, 75, 76; solar 111; fusion 66; Waste to Energy 62 (twice), 63, 64, 75. Treatment plants 70, recycling centres 75, incinerators 80, pumps 110 and the water tower 130 every time. A pump declines from half its life (82 of 110 years: 762 of 1,500, the rule 764); an incinerator from `DeclineAge` 768 months (64 of 80 years: 4,266 of 4,500). An oil plant at 50 of 62 years gives 6,440 of 7,000, which fits only if the decline age scales with the plant's drawn life (49.6 years, not 56). | L1's Query windows; L3 part 10, 8:40; part 12, 2:42; part 29, 13:16 | `QUERY-WINDOW-NOTES.md` |
| **Water pollution at a pump.** "Low" takes 0.3% to 0.7% off a pump of any age. | L3 nine pump windows | `WATER-POLLUTION-NOTES.md` |
| **Prices.** Every tag is the list price plus clearing what is under the footprint (a school $505, the stadium $75,010). Tags that are not a multiple of 5 ($522, $640, $2,656 over trees) say a tile of trees costs by how many trees it holds, or that uneven ground is levelled for a fee. A bridge is $100 a tile ($1,710 for 17, $1,900 for 19); a neighbour connection $2,500, $4,000 for the subway; marinas stand on open water. | L1 parts 5, 7 (10:40); L3 part 20, 14:40; part 31, 7:52 | `BRIDGE-QUESTION-NOTES.md`, `NEIGHBOR-NOTES.md`, `PARKS-NOTES.md` |
| **The bridge question and its refusal** where an end would land among buildings | L3 part 3, 11:40 to 12:54; part 7, 11:08 to 11:16; part 11, 2:00 | `BRIDGE-QUESTION-NOTES.md` |
| **Inventions.** The menus grow with the years and the headlines run a year or two after the manual's year; the nuclear plant leaves the power menu from 2049 (the Nuclear Free Zone). | L3 parts 1, 5, 8, 11, 19, 22, 26 | `INVENTION-NOTES.md` |
| **The population breathes**: a rise, then a quarter to two thirds lost within weeks in the early town, 4% to 12% later; L3 has 83 falls of 3% or more in 1915 to 2160, in every month of the year. | L1 1901 to 1921 and parts 15, 19, 23, 24; L3 throughout | `POPULATION-NOTES.md`, "The dips" |
| **Abandoned buildings last.** A district of flats stands boarded up from early 1976 to February 1978; an abandoned block is gone in one jump with a timber frame in its place and a tower two months later. | L1 part 10, 0:52 to 3:36; part 9, 6:11 | `ZONE-DEVELOPER-NOTES.md` |
| **Water reaches a newly piped block when the month turns.** | L1 part 5, 6:30 and 11:04 | `WATER-SHARING-NOTES.md` (the water layer's month) |
| **Salt and fresh water.** The river answers "Fresh Water, Depth: 26 Meters", the big northern water "Salt Water, Depth: 169 Meters"; dug ponds serve pumps. | L3 part 1, 2:32; part 9, 0:40; part 29 | `docs/ui/QUERY-ROWS-NOTES.md` (the salt bit) |
| **Ports.** A seaport zone fills only once it touches open water, its piers reaching over the water beyond the zone; an airport zone grows a tower and hangars within days, then a runway. | L1 part 5, 11:50; L3 parts 11, 12 (1:36 to 2:08), 28 | `PORTS-NOTES.md` |
| **The prison pays $250 a month, only once it has water.** | L3 part 2, 4:46 and 4:58 | `REWARDS-NOTES.md` |
| **Jobs for every resident.** By the Budget windows' sums: 0.53 shop and industry jobs a resident (L1 2028, 2084, 2091; L3 2158, 36% of them industrial); 0.70, 71% industrial, in L3's December 2030 just after a seaport, a military base and several connections. | the Budget windows | `DEMAND-VALVES-NOTES.md` |

Figures kept here and nowhere else: the roads' cost for a year in L1's Budget windows, $115 (1906), $288 (1920),
$1,164 (1990), $1,531 (2002), $2,664 (2059), $3,348 (2091); the airport zone's colour, about (107, 171, 180) (L3 part
28, 10:20), the port drawing (104, 176, 186) at zoom 3/5.

## Not explained

- **L1's January income of 2035**: $43,140, against $16,000 to $22,000 in the years either side, with no window
  opened that says why. In 2004 the step fell by $21,600, of which the residential cut explains $13,750.
- **L3's January steps**: about $15,000 a year below what the 2158 tax cut explains, the single step of $113,900 in
  2168, and the fall from $50,000 to $31,000 in 2032 and 2033 (a subway network and three disasters' damage fall in
  those years).
- **L3's fall of 1974**: 120,005 people in May to 74,276 in November, then a riot among abandoned buildings (part 9,
  7:20 to 9:00). The ticker, read every two seconds through it, says only that some Sims are too far from water.
- **What makes a district riot.** In L3 twice among abandoned buildings, once in dirty industry, twice with a fire.

## Reading the index with care

- **L1 part 13, 5:14**: the tax rate lowered in the December 2002 Budget window is the residential one, not the
  industrial: the estimated income falls by $1,146, one month of one point of residential tax ($4,585 a month at 4%).
- **L3's "airport" by the far bank's lake** (parts 9, 14 and 15) is a military base: olive hangars, camouflaged
  aircraft and vehicles, flagged guard towers. It was offered in 1949 (part 6, 2:24) and stands there by 1970. The
  true airport is the zone of 2119 (part 28). The green zone beside the base is a seaport zone on the shore, a port by
  2014.
- **"White posts" on new zones** in L3 (parts 11, 12, 19) are the no-power bolts in their pale phase: over newly
  zoned land without power they stand about one to every four tiles and blink between yellow and a pale grey.
