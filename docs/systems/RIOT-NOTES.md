# Riots and police units

Riots break out by themselves where too many people are out of work, or from the "Start a riot" button, as the
game's Disasters menu does. While a riot
rages the game holds its clock. The player sends police units with the **Police unit** tool, as fire units are sent,
and a riot under strong police ends sooner. Crowds of the game's rioters come out on the roads round it.

The code is `src/disasters/riot.js` (the rule), `src/motion/rioters.js` (the crowds) and
`src/ui/disasters.js` (the page). `checks/checkriots.mjs` and `tests/riots.mjs` check them.

Each section says where its facts come from: **the game's code** (with addresses; image base 0x10000000), **the
game's settings files**, **the video**, or **an estimate**, which is the port's own.

## The settings (the game's files)

`SimTune.INI [Tunables]`, read by `SIMDSTR.DLL` at 0x1000dd72. The code's own fallback is in brackets.

| Key | Value | What it is |
| --- | --- | --- |
| 0x6484a25d | 8 (10) | The least unrest that sets riots off |
| 0x2484a264 | 48 (0) | Months between riots at unrest 100 |
| 0x6484a26a | 300 (0) | Months between riots at the least unrest |
| 0x4484a270 | 50 (50) | A riot starts only where the aura is below this |
| 0x4484a278 | 40 (40) | How far from the tile drawn at random the search goes |
| 0xe484a27d | 240 (180) | Ticks a riot rages with no police |
| 0xa484a283 | 20 (0) | Ticks a riot rages under the strongest police |
| 0x2484a289, 0x2484a290 | 300000, 600000 | Passed to the street code with the crowd; not used here |
| 0x2484a29e | 0 (0) | Ticks of warning before a riot gathers |
| 0x2484a2a5 | 80 (80) | Ticks a crowd gathers before it rages |
| 0x4484a2ac | 5 (5) | What a raging riot adds to its cost each tick |

`SC3DisasterLayer.ini [RiotDisaster] 0x4296380e=3,63`: no more than 3 riots at a time, and headline 63.
`SC3Police.ini`: `DispatchRadius=4`, `DispatchEffect=200`, as for the fire units.

## What sets riots off (the game's code)

- **Unrest.** The riot manager reads a figure from the city's statistics object (city vt+0x160, interface 811bdde9 in
  `SIMMISC.DLL`, vt+0x1c, read at `SIMDSTR.DLL` 0x1000d3bf). `SIMMISC.DLL` fills it at 0x100287a1 from the workers
  X and the jobs J: 0 with no workers, 100 with workers and no jobs, `50 * (X - J) / X` while jobs are short, 0
  otherwise. It is half the share of workers without a job, in percent. The ticker's riot headline ("What Do You Get
  When You Cross Unemployment Sims With Molotov Cocktails?") points the same way. Workers are taken as the residents
  over `JobToResFactor`, as everywhere in the port; the factor the game multiplies by comes through another
  object and is **a reading, not proved**.
- **The month** (0x1000dfc5). A counter goes up each month. Below 3 riots and at unrest of 8 or more, the wait is
  `48 + (100 - unrest) * (300 - 48) / (100 - 8)` months (the slope is made at 0x1000df36), drawn afresh each month
  between 0.8 and 1.2 times that. When the counter reaches it, it goes back to 0 and riots break out.
- **How many** (0x1000d246): `(1 - (cityAura + 128) / 256) * (3 - riots now)`, at least 1 and at most 3. At the
  lowest aura three, at an aura of -43 two, from 0 up one.
- **Where** (0x1000da7f). A tile is drawn at random. The search runs row by row over the square 40 tiles round it,
  each row and the rows themselves starting at the drawn tile and wrapping round at the square's edge (the iterator
  at 0x10005b42 and 0x10005ba5). The riot starts at the first tile whose aura is below 50 and whose building has the
  kind flag 0x8000 (0x1001f91b). That flag was not traced to the building table; **here any building that stands
  counts**, other than a landfill heap or what has burnt or fallen.

The saved cities all have more jobs than workers (unrest 0), so **none of them riots by itself**. The Start a riot
button starts one anyway, as the game's menu does.

## A riot (the game's code)

The riot object is built at 0x1000e1dc and ticks at 0x1000e853.

1. It gathers for 80 ticks. The clock runs.
2. A riot that broke out by itself comes to nothing if the unrest has fallen below 8 by then (0x1000e927); any riot
   whose building has gone does too (0x1000e12a).
3. Otherwise it rages. The game declares an emergency, so the clock is held and the streets are the emergency
   services' (`docs/systems/FIRE-ENGINES-NOTES.md`). The first riot to rage runs the headline.
4. While it rages it adds 5 a tick to its cost, and every 8th tick it looks at the police on its tile (the police
   layer, city+0xdc, interface 00abf2d9 in `SIMSERV.DLL`): it lasts `240 - police * 220 / 255` ticks, so 240 with no
   police and 20 under the most. Every police unit sent out adds 200 within 4 tiles of it.
5. Then it is over. When the last riot is over the police units go home.

The game's **riot tick** is taken to be the fire's, half a second (`FIRE_TICK`). **This is a reading of the
disaster manager, not measured for riots.** The longplays hold the clock 20 to 27 seconds for a riot; at half a
second a tick that is a riot under police of about 200.

**Not built:** the cost the riot counts (nothing in the budget reads it here), and the game's marks on the
buildings a crowd is in (0x1000e5a6 and 0x1000e635 switch something of the building off and on again).

## Police units

One for every police station and one more, as for fire (the manual, p. 108). Units are sent only while there is a
riot; with all of them out, the one sent first moves. A unit stands as the game's Police Dispatch post (occupant
13003), with its blue light, and the game's police dispatch sound (34) plays.

The police cover a unit adds to is the services' police (`sim/services/services.js`). The penalty the game gives the
police while prisoners have nowhere to go (`SERVICES-NOTES.md`) comes in through `sim.policeEffectAt`
(`sim/services/police.js`). `MaxJailOvercrowding` in `SIMSERV.DLL` (0x1002453c) is used only in filling the jails, not
in the riot's code: **jails feed riots only through the police**.

## Fires

The crowd calls back to the riot's code to set fire to a building (0x1000e2ec, which lights it with the fire's own
ignite, 0x10005e59). How often is in the street code's script and was not read. **Estimate:** every 40 ticks of a
raging riot there is a 15 in 100 chance that a building within 2 tiles of it catches. Two of the five riots of
Longplay #3 came with a fire.

## The streets (the game's files; where they go is the port's)

- **The crowd** is the street code's vehicle type 84, "Rioters" (building table 11406; the riot makes it at
  `STRTSIM.DLL` vt+0x68, 0x10012310). Its picture table has 576 pictures: four drawings of a car's 144 (three
  zooms of 48 headings and slopes). They are people with flags and sticks. Its speed is 110000, 0.95 of a tile a
  second.
- **Here** two crowds go on the roads round every raging riot, starting within 6 tiles of it, and wander as a car
  on no trip does at their own pace, showing their four drawings a quarter of a second each. One that goes more
  than 20 tiles from the riot (the square the game keeps a riot's doings in, 0x1000e348) goes, and another comes
  out. When the riot is over they go. Two crowds, the 6 tiles and the quarter second are **estimates**.
- The emergency vehicles gather on the road by a raging riot as they do by a fire (`motion/crews.js`).

- **Grey puffs** of smoke rise over a raging riot's district in the longplays (`docs/video/longplay-01/part-09.md`,
  11:58; part 16, 8:34; part 18, 8:10). Which of the game's effects they are was not found. Here the game's grey
  smoke (`Smoke.DAT`, effect 0xfc) rises at 6 places within 3 tiles of the riot, each place with its own bursts, while
  it rages (`motion/paint.js`, `RIOT_PUFFS`). The effect, the 6 and the 3 are **estimates**; nothing shows while a
  riot gathers, as in the game, whose crowds come only once it rages.

**Not built:** the debris the longplays show with the puffs.

## The sound (the game's code and files)

`SC3DisasterLayer.ini` has `[RiotDisaster] 0x4296380e=3,63`: at most 3 riots, and sound 63. The riot manager starts
the disaster sound (event 1) with sound 63 when the first riot rages (`SIMDSTR.DLL` 0x1000d3e1), and sends event 5
with 1 or 0 as a riot comes into the view or leaves it (0x1000d408, 0x1000d21c), as the tornado's does. Here the
riot's loop plays as the other disasters' loops do (`sound/engine.js`, `ragingRiots`), from the first riot to rage
until the last is over. Nothing plays while a riot only gathers.

## The page

- **Riot** in the viewer's Start a disaster menu. A riot needs a building where the aura is below 50; the line says so where
  there is none.
- A riot from the Disasters menu gathers and rages with the clock stopped too, as the storms do
    (`disasters/wreck.js`, `stormsRunning`); one that broke out by itself runs only while the clock does. The game's
  riot counts its ticks in the disaster manager, which was not read for a paused game: this is an **estimate**.
- **Police unit** among the tools. Its help line says what a unit does.
- The red line counts the riots raging and gathering and the police units out. The view goes to a riot as it begins
  to gather and as it begins to rage, with the headline "Riots! Rioters run amok". The Disasters box cannot be
  unticked while a riot goes on, as for fire.

## Checks

- `node checks/checkriots.mjs`: the settings; unrest, the wait and how many at once; where a riot starts (the
  scan made again by hand in four cities); a riot's ticks with no police, under police and with a unit beside it;
  the units; riots by themselves over 3000 months; riots and fires together; the posts, the crowds and the emergency
  vehicles; a riot from the menu running with the clock stopped, sound 63, and the puffs over a raging riot.
- `node tests/riots.mjs`: a riot in Farmsville in the browser, from the button to the end.
