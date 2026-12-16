# Rewards, business deals and landmarks

What the port does with the game's special buildings, where each rule comes from, and what is
still an estimate. Code: `src/sim/city-hall/rewards.js` (rules), `src/city/rewards.js` (the saved
record), `src/ui/petitions.js` (the petitioner's box), `src/ui/picker.js` (the Rewards
list). Checks: `checks/checkrewards.mjs`, `tests/rewards.mjs`.

Addresses are in SIMADV.DLL unless named otherwise. The sc3kre notes `CIVIC_REWARD.md` (sections 2
and 10) and `LANDMARK_LOCKS.md` were read first and every rule below was checked against the
disassembly at the address given.

## The settings

`Advisor-CityPlanner.ini`, `[REWARD_BUILDINGS]`: `kind = name ;population;year;petition;own rule`.

| Kind | Reward | Population | Year | Petition | Own rule |
| --- | --- | ---: | ---: | ---: | --- |
| 10110 | Mayor's House | 5,000 | | 1 | |
| 10120 | City Hall | 20,000 | | 4 | |
| 13005 | Courthouse | 25,000 | | 138 | |
| 14150 | Statue | 35,000 | | 7 | |
| 14170 | Performing Arts Center | 100,000 | | 144 | |
| 13871 | University | | | 151 | workforce education over 105 and the Pro-Reading ordinance |
| 1002 | Stock Exchange | 200,000 | | 10 | funds over $50,000 |
| 14003 | National Park | 0 (industry) | | 136 | over 35 parks |
| 14550 | Lighthouse | 15,000 (industry) | | 139 | (the industry test) |
| 14370 | Golf Course | 125,000 | | 140 | |
| 11002 | Military Base | 75,000 | | 205 | |
| 13872 | Medical Research Institute | 80,000 | 1975 | 142 | life expectancy over 70 |
| 13874 | Science Center | | 1999 | 132 | workforce education over 135 |
| 14600 | Stadium | 150,000 | | 148 | |
| 14325 | Theme Park | 80,000 | | 141 | over 5 airport buildings and the Tourist Promotion ordinance |
| 11001 | Defense Contractor | | | 143 | a Military Base standing |
| 12350 | Spaceport | 350,000 | 2050 | 150 | over 50 airport buildings |
| 20001 | Haunted House | 5,000 | | 300 | July to September, not in Italy, Japan, Korea, the Netherlands or Taiwan (`HOLIDAY-NOTES.md`, "The country") |
| 20002 | Skating Rink | 15,000 | | 303 | September to November and over 29 parks |

The thresholds in the last column come from `[REWARD_BUILDINGS_2]`. Parks and airport buildings
are counted by kind, every kind under Park (14310) and under Airport (12310) in the game's tree.

## The City Planner's week

- The City Planner registers its callback on the clock's weekly list (selector 4 at 0x1000d1d5).
  Its tick (0x10009453) runs the test (0x1000a324) over every reward not built.
- The measures are read at 0x100094e7: population, date, funds, the workforce's education and life
  expectancy, parks, airport buildings, last month's industry and three ordinances.
- The Lighthouse and the National Park weigh their population figure against last month's
  industrial supply (the valve), not the population. With 0 for the National Park, that part of its
  test always passes.
- Seven rewards are unlocked as soon as the test passes, with no question (the chain at
  0x1000a7fa): the Mayor's House, City Hall, the Courthouse, the Statue, the Performing Arts Center,
  the University and the Stock Exchange. Their petitioner has no Button1 text in the game, so the
  box shows the game's notice with one button.
- The other twelve are asked for by a petitioner. A yes unlocks the reward (0x1002096a, then
  0x1000abb2).
- A petition already in the queue is not raised again (0x100208ac). An answered petition leaves the
  queue, so the game raises it again at a later passing test.
- An unlocked reward stays unlocked when it is bulldozed, so it can be built again. A reward that is
  built is not offered a second time.

**Checked:** the seven direct rewards' unlocked flag in all 38 bundled cities agrees with the test
in 153 of 154 cases. The one exception is the Courthouse in A Better Betterfeld, which has 23,006
people against 25,000. The reward was probably unlocked when the city was larger.

## Business deals

`Advisor-Budget.ini`: the deals, their monthly sums and petitions. Casino $350 (petition 149),
Prison $250 (210), Toxic waste plant $400 (16), MegaMall $300 (206). `TREASURY_LOW` = 1,500 and
`MONTHS_TILL_BUSINESS_DEAL` = 3.

- **The Budget adviser's month (0x1000548d):** a counter goes up one each month the funds are below
  1,500 and down one otherwise, never below 0.
  - An offer still waiting from last month is withdrawn and the counter reset.
  - Once the counter reaches 3, one deal is drawn at random. It is offered if its year has come, it
    is not already at work and, for the Casino, gambling is legal.
- A yes unlocks the deal for one building. Once it is built it is locked again.
- **Deal income (0x10006277):** each deal at work pays its monthly sum, and the Casino only while
  gambling is legal. The money goes on a "Business deals" row in the Budget window, and a deal
  building's Query window shows the game's "Monthly Income" row.
- The Castle (19999) has no offer in the game. The port never offers it (the cheat below unlocks it).

## Landmarks

Every kind from 18000 to 18999. They cost nothing; trees under them are still cleared at $5 a tile,
as under any building. Each can be placed once in a city. The game's landmark window greys a landmark
already placed, and the port refuses it with "this landmark is already placed".

## Rewards of four buildings

The Military Base, the University and the Theme Park are each four buildings of the same kind, each a square of the
reward's size (5 by 5, 5 by 5 and 4 by 4), which the game puts up at once with its 4-key tool (SIMGEOM.DLL
0x1000a2a9, made by 0x1000a896 with the four keys). The tool takes the four in the order they stand, across then
down: the corner, the next along x, the next along y, the far corner. The Military Base's order is fixed (8078, 8077,
8075, 8076); the University's (8088 to 8091) and the Theme Park's (8029 to 8032) are turned round by a draw at random
(`& 3`), one of four orders. All 27 complete sets in the bundled cities stand so.

The port puts up all four when one of these is placed: the preview shows the whole lot (10 by 10, or 8 by 8),
it is paid for once, and one undo takes the four back. Each piece is its own building afterwards, as in the game, so
bulldozing one leaves the others. **Estimate:** the game's draw is at random when the tool is made; here the order
goes by the corner's tile, so that the preview shows what is built.

## What the Military Base and the Spaceport do in the city

- **The Military Base** sends the battleship to the seaports: the ship producer is picked by two bits, one for a
  Military Base standing (STRTSIM.DLL 0x1000fcf0; PORTS-NOTES.md). Its own vehicles (producer 21) and valves (20
  residents, 10 workers a tile) come from the game's tables as for any building.
- **The Spaceport** is an end for trips to the shops, like an airport (SimTransit.dll 0x1000532c sorts 0x303e as
  commercial). Its valves (30,000 each of 3001, 5001 and 8001 a tile, `SC3ValveLayer.ini`) and its rocket (a moving
  part: six drawings at half a second each, `Script` in its table) work through the general code.
- **Lead:** the game runs a building's moving parts only while it has power (SIMGEOM 0x10010220, BUILDING_ROTATION.md
  in the sc3kre notes); the port runs them always. The UFO takes up to three Spaceport buildings an attack
  ([UFO-SPACE-JUNK-NOTES.md](UFO-SPACE-JUNK-NOTES.md)).

## Where a saved city keeps them

The City Planner's own record. It is saved at 0x100073b3 and loaded at 0x100071ed. Its entry in the
list of records at the end of the file has type 0x206c6e7c and group 0xc28d0b6e.

| Bytes | What |
| --- | --- |
| 0–7 | the object's head (a version, then the mark) |
| 8–11 | count |
| then 14 bytes each | the building's key (0x207edc0e, 0x57e, its number), built (0/1), unlocked (0/1) |

- The game writes only entries with a flag set, and skips a key it does not know when it reads the
  file. Every one of the 38 bundled cities has the record, 276 entries in all.
- sc3kre's landmark locks add entries of their own: a landmark's key, built 0, unlocked `'L'` (its
  `re/analysis/LANDMARK_LOCKS.md`). The port keeps any entry that is not a reward's as it came and writes
  it after the rewards, where the mods put theirs (`findRewards` `others`, `checkmodsaves`). Found by its
  place in the list of records, the record takes any entry; found by its shape, only rewards' entries and
  those of the locks.
- The built flag is "a building of that kind stands" in every file.
- The port reads the record when a city is opened and writes it back when the city is saved. An
  unchanged city is written back byte for byte. When objects change size, the save rewrites the list
  of records at the end of the file (`src/city/directory.js`).
- The number in each key is the building the game offers for that reward. A city with no entry for
  a reward gets the lowest number of that kind in the catalogue.
- In every file the record is the object just before the City Planner's own list of adviser topics
  (19 files checked: the game's cities, a tutorial, and saves made here). A city made here from a
  terrain (`city/new-city.js`) has no list of records at the end of its data, and its terrain gives
  it an empty record, which is too common a shape (12 bytes, count 0) to find by shape, so the record
  is found by that place (`findRewards`, `plannerList`). `checkrewards` section 7 saves, reads and
  saves again such a city.

## On the pages

- The viewer's Building list has a "Rewards and opportunities" heading under the Parks menu, with the
  rewards and deals listed once. A row that may not be built is grey, with a word ("Locked",
  "Built", "No offer", "Placed") and the reason under the pointer, for example "Not unlocked yet:
  15,000 industry, then a petition." Landmarks stay under their own heading and are greyed in the
  same way once placed.
- The viewer's petitioner's box appears under the bar with the game's own heading, message, signature and
  buttons from `Sc3StringsPetitioner*.IXF` (Holidays versions for 300 and 303). The mayor's name,
  the city's name and the deal's monthly sum are filled in. The reaction text goes on the line under
  the bar after an answer.
- The game page shows them as the game does: a green headline on the ticker opens the petitioner's
  window ([PETITIONS-NOTES.md](../ui/PETITIONS-NOTES.md)).

## Estimates

- **Asking again after a no:** 365 days (`ASK_AGAIN_DAYS`). The game re-queues a refused petition
  at the next passing test; how soon its petitioner comes back to the door was not read.
- **Deals only above 1,000:** the Budget adviser also wants a figure it keeps at +0xf8 to be over
  1,000. That figure was not identified and is taken as the population (`DEAL_LEAST_POP`).
- **A deal pays only with power and water.** The game asks the building through a virtual call
  (vt+0x18) that was not followed. The recorded play-through's prison read "Monthly Income: $0"
  until it had water.
- **Holiday features always on:** the Haunted House's and Skating Rink's tests also ask whether the
  holiday features are on. Here they always are.
- **The clock does not stop:** in the game a petitioner stops the clock until answered. Here the box
  waits and the city goes on.

## Not built

- The reward buildings' own Query rows (a stadium's win-loss record, the Stock Exchange's shares
  traded) and anything the rewards do once built.

## Cheats

`docs/ui/CHEATS-NOTES.md`: "pay tribute to your king" lists every reward, "let's make a deal" offers every deal, and
"zyxwvu" unlocks the Castle (19999) once the mayor has said no to Vinnie's fundraiser, by the same unlocked byte a yes
to a reward's petitioner sets.
