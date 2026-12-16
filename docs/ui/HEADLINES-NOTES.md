# The ticker's triggered headlines

The headlines the game posts on the news ticker for events of its own: a building put down, the city's birthday, a
city opening, the clock paused. The ticker itself is in `ADVISER-TICKER-NOTES.md`; the advisers' topics in
`ADVISER-TOPICS-NOTES.md`; the petitioners' headlines in `PETITIONS-NOTES.md`.

Code: `src/game/news/headlines.js` (the rules, pure), `src/game/news/ticker.js` (`pauseNews`, `placedNews`,
`yearNews`, the opening lines), hooked from `game/main.js` (each frame, each day), `game/frame/tools.js` (a building put
down) and `app/tool-preview.js` (what was built and how many of its kind stand). Checks:
`checks/checkheadlines.mjs`, `tests/game-headlines.mjs`, and the plant and landmark steps of
`tests/game-buildings.mjs`.

## What the game sends (code)

`SC3StringsNewstickerTriggered` holds 328 headlines (0x64 to 0x341) and `SC3HolidaysStringsNewstickerTriggered` 9
more (0x3e8 to 0x3f0), all in table `0x42c1ed2d`. The game posts a headline with message `0x82684130` (table,
number) and takes one off with `0xa460ed02`. Every place in `SIMCITY.DLL`, `SIMGEOM.DLL`, `SIMADV.DLL`,
`SIMDSTR.DLL`, `SC3U.exe` and `SCENARIO.DLL` that names the table or posts those messages was followed. They are:

| Where | When | What |
| --- | --- | --- |
| `SIMGEOM` 0x10008599 (called at 0x10007c2d) | the first building a tool puts down stands | a headline by the building's kind (switch at 0x100085b5); see below |
| `SIMCITY` 0x100054e7 | the turn of the year | the city's birthday at 10, 25, 50, 100, 250, 500, 1000 and 2000 years (0x1f4 to 0x1fb) |
| `SIMCITY` 0x10006bfa | a city opens | by the city's +8, its file's kind entry `0x43598384` (3 where it has none): 7, a city the New City window made, posts 0x64 to 0x72 (the welcome, "Founded In", "The Simulator Is Paused" and the hints), all kept; 3, a saved city, one of 0x2ed to 0x2f2 at random, once, then 0x2f9 "Simulation Paused", kept; anything else (the starter towns are 5) 0x2f9 only, kept |
| `SIMCITY` 0x100056bb | the pause count goes from 0 to 1 | 0x2f9, kept, where no kept line stands |
| `SIMCITY` 0x10005773 | the clock runs again | every kept line taken off |
| `SIMDSTR`, `SIMADV` 0x100132ce and 0x1001406d | disasters | built with the disasters (`game/frame/emergency.js`), with the MBE table `0x547ba060`, which only these name |
| `SC3U.exe` 0x4213db | the cheat box's answers | built with the cheat box (`CHEATS-NOTES.md`): lines 0x325 to 0x341, "simon says" with the words typed |
| `SCENARIO.DLL` | scenarios | not built: scenarios are not built |

### A building put down

- 28 kinds send theirs every time one is put down, 8 only for the first of their kind in the city (the city's count
  method, +0x60, equal to 1): the water pump, recycling centre, incinerator, fire station, school, police station,
  hospital and college. The table is `PLACED_HEADLINE` in `headlines.js`.
- The bus stop sends 0x20a for the first in the city and 0x20b for the tenth.
- A landmark (family 18000) sends one of the twelve from 0x1fc at random, with its name for `%LANDMARK%`.
- The Holidays' two buildings send one of three at random: the Haunted House 0x3e8, 0x3eb or 0x3ec, the Winter
  Wonderland rink 0x3ee, 0x3ef or 0x3f0.
- The arcology's kind (1001) is in the switch (0x2a9), but no building of that kind comes with the game.

### The year founded

The city's +0x13c, 1900 where the record says none (0x1000287b). The file keeps it in the simulator's record, as
the fourth number after the names (the u32 at the day's place + 12: day of the year, year, a figure 1 to 4,
founded). `City.founded` reads it. The game's cities: 1900 (Berlin, Craterville, Farmsville, London, Madison,
Madrid, Moscow, Sacramento), 1950 (Seoul, the tutorial), 2000 (Europolis, Frankfurt, Liverpool, Mount Herrang,
Roadless Paradise). The starter towns say 1900, but for one 2000 and one 1950. A city the New City window makes writes its starting year there
(`city/new-city.js`).

## What nothing sends

No code in this build names the rest of the table. Their words and ticker lines are in the files, but nothing posts
them: the population milestones, the first highway, rail and subway, the treasury and land area lines, "Founded In"
0x222 to 0x224, the first zones, the airport, seaport and landfill, taxes, loans, sports, the city's mood, the
surplus funding lines, "Game Saved", the speeds' lines and the 43 jokes while paused (0x2fa to 0x324). The port does
not send them either.

The Holidays' parade lines (0x3e9, 0x3ea, 0x3ed) belong to the parade petitions (301, 305); see
`PETITIONS-NOTES.md`.

## Estimates

- **What counts as paused.** The game's pause count also rises for things that hold the simulation. The port
  counts only the clock at speed 0: a window or a disaster that holds the clock does not post "Simulation Paused".
- **Lines already on the strip.** When the clock runs again, kept lines come off the newscast's queues; one already
  scrolling across the ticker finishes its way.
- **How many of a kind.** The port counts the buildings of that kind in the city after the build, divided by the
  pieces the item is made of. The game asks the city's own count.
- **The landmark's name** is the catalogue's name for the item.
- **"%YEAR%"** is this year by the simulator's date.
