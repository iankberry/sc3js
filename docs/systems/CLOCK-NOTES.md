# The clock

How time runs in the port: the game's speeds, how many days a frame runs, and what happens in a day. The code is
`src/app/clock.js` (shared by both pages) and `Sim.step()` in `src/sim/sim.js`. The date is kept in the city
file ([`../formats/SAVED-CITY-NOTES.md`](../formats/SAVED-CITY-NOTES.md), "The funds and the dates").

## The speeds

**Pause, Turtle, Llama, Cheetah, African Swallow.** `SIMCITY.DLL` sets the clock's rate when the speed changes
(0x10005b6b, read with sc3kre's notes): 10,080, 43,200, 129,600 and 525,600 for the four speeds, and 0x1000a066 makes
a game day last 86,400,000 ms divided by that rate. So Turtle runs a week a minute (7/60, 0.117 days a second), Llama
a month a minute (0.5), Cheetah a quarter (1.5) and African Swallow a year a minute (6.08).

| Speed | The game's rate | Measured on the longplays | The port |
|---|---|---|---|
| Turtle | 0.117 | eleven days in 95 seconds, 0.12 (one speed light: two days in 15 s, 0.13) | 0.117 |
| Llama | 0.5 | 96 days in 207 seconds, 0.46 | 0.5 |
| Cheetah | 1.5 | 1.4 in every part (three lights: 120 days in 85 s) | 1.5 |
| African Swallow | 6.08 | 4.1 to 6, most stretches 5.2 to 5.7 (326 days in 55 s and 672 in 111 s in part 5); sc3kre measured 5.27 to 5.9 | **5.5** |

At the fastest speed the shipped game falls short of its rate, so the port keeps the 5.5 measured
(`docs/video/index.md`, `docs/reviews/LONGPLAYS-NOTES.md`, `docs/reviews/SC3KRE-NOTES.md`). Four small lights under the
play arrow show the speed in the game.

**At the fastest speed the date jumps six days at a time**, about once a second (8/22, 8/28, 9/4, 9/10, 9/16 ... in
part 5 of the longplay; a seven now and then), and everything in the city that changes, changes at a jump. The port
shows six days together: a jump's days run ahead of it, one a frame as each comes due, and what they changed is held
back until the last has run.

## Running the days

- Every city opens paused, as the game's new cities do. `P` pauses and resumes.
- Each frame adds the time passed times the speed to the days owed, and runs at most four of them (one at the
  fastest speed, where the jump gathers them). The picture is made again at most five times a second, in a frame of
  its own, and not while a jump's days are ahead of it.
- No day passes while the game holds the clock for a disaster, or while a window the city must wait for is up (the
  game page's building windows); fires and riots go on. A fire, a riot or a power plant blowing up ends a frame's
  days early.
- Cars and smoke are looked over again at most every two seconds after the city changes
  ([`MOVEMENT-NOTES.md`](MOVEMENT-NOTES.md)).
- Undo and redo are emptied whenever a day changes the city (a lot starts or finishes, a building is abandoned, a
  port piece or a heap changes), since time does not run backwards. They work while the clock is paused and nothing
  has changed.

## A day (`Sim.step`)

`sim.step()` moves one day and returns what happened (`built`, `started`, `moved`, `month`, `year`, `paid` and the
events of the systems). It surveys the city again first if the player built or bulldozed something
(`survey()`: road distances, power, water, people and jobs, free land), and again after any day that changed it.
In order, broadly: the traffic's month and the trips on their Mondays; the police; on the 1st the month's garbage,
the water's month and the neighbours, ordinances on offer, inventions, fires, riots, plants wearing out, the
disasters' months, the valves, the weather, the advisers and, on 1 January, the year's books and budget; the
pollution, land value, crime and aura layers' daily share of the map; the rewards and petitioners on their weeks;
the port tiles' turn; the zone developers' share of their pass ([`ZONE-DEVELOPER-NOTES.md`](ZONE-DEVELOPER-NOTES.md));
on the 1st the population shown is counted again ([`POPULATION-NOTES.md`](POPULATION-NOTES.md)). Each system's note
says what its part does. A seed (`new Sim(city, editor, { seed })`) makes a run repeatable, which the checks use.

## Saving

**Save city** writes the day, the half-built and abandoned lots and the year's books into the file; a save taken part
way through a year reopens on the same day with the same people, lots and books (`docs/ui/BUDGET-NOTES.md`, "The
year so far after a city is opened").

## Checked

- `checks/checkclock.mjs` (no browser, no game files): at the fastest speed no frame works out more than one day
  and the date shown moves six days at a time; the page hears of a jump once; a fire, a riot, a broken plant, a
  window the city waits for, a slower speed, a pause or another city ends a jump early; the picture is never made
  again in a frame that ran a day.
- `checks/checksim.mjs`: a town run with a fixed seed; saves part way through read back as the same city on the
  same day; the same seed gives the same town.
- `tests/clock.mjs` (browser, high-density screen): Farmsville opens paused with its date and population; a town
  laid out with the tools grows; the picture on screen matches a redraw from nothing while lots go up; the budget
  follows the year; a road can be laid while the clock runs; a save from the middle of the year reopens on the same
  day and goes on growing.
