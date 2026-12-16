# Scenario files and their scripts

What a scenario is on the game's disc: the `.SNR` file, its plain-text script, the 75 commands and which of them the
thirteen shipped scenarios use, and the windows the scenario engine builds. How the port runs them, saves them and
plays them through is in `docs/systems/SCENARIO-NOTES.md`.

Read from the thirteen `.SNR` files in the game's `Cities/Scenarios`, the scenario text tables in
`Apps/Res/Text/ENGLISH`, `SC3ScenarioLayer.ini` from `SYS.PAK`, `SCENARIO.DLL` (with sc3kre's `SCENARIO.md` and
`SCENARIO_PASS2.md`, whose addresses are ours: [`SC3KRE-NOTES.md`](../reviews/SC3KRE-NOTES.md)), `SIMUI.DLL` and the manual
(pp. 24 to 26, 34, 65, 71, 155 to 197). Strings are named by table and number.

## In short

- **A scenario is a saved city with a script in it.** The `.SNR` file is the city file every other city is, plus a
  handful of records: a header, the script, a picture, a description, the author, and the scenario's ticker lines.
- **The scripts are plain text, not compiled code.** The command names and numbers are in `SC3ScenarioLayer.ini`;
  what each does is in `SCENARIO.DLL`.
- **The thirteen use 50 of the 75 commands**, 5,865 commands in all. Almost everything those commands touch is a
  system the game has anyway: the disasters, the ticker, the advisers' faces, the petitioners, ordinances, rewards,
  neighbour deals, the clock, the camera, the sound table, and the city's averages the graphs keep.
- **User-made scenarios**: any `.SNR` from the Scenario Creator is in the same format and plays the same way. The
  Creator itself is a separate program and is left out (`docs/ui/INTERFACE-NOTES.md`).

## What is in the game folder

| What | Where | Notes |
| --- | --- | --- |
| 13 scenarios | `Cities/Scenarios/*.SNR` (270 KB to 960 KB each) | three tutorials and ten challenges; built from the bundled cities (Moscow, Berlin, Frankfurt, Madrid, Seoul and others), whose names stand in each header |
| Their words | `Apps/Res/Text/<language>/<scenario>.IXF`, one table each (about 70 to 100 strings) | the table's id is in the scenario's header; the shipped scenarios use ids 1 to 0x96 |
| Two more tables | `SC3SEStringsScenarioScrpt.IXF` (the Scenario Creator's samples) and `TAICHUNG.IXF` (a scenario with no `.SNR` in this edition) | not needed |
| The windows' words | `SEStringsUI` 1 to 0xd, 0x24 to 0x26, 0x2c0, and 0x13 to 0x23 (seventeen names, the petitioners') | |
| Command table | `SC3ScenarioLayer.ini` in `SYS.PAK`, section `CommandNameToIdMapping` | the 75 commands numbered 0 to 74 (sc3kre's numbering, 0x04 to 0x4b, is the order of the handler table, not the file's) |
| The engine | `SCENARIO.DLL` | interpreter, timers, goals, ranks, and the scenario windows' builders |
| Scenario Creator | `Apps/ScenarioCreator/*.mde`, `Scripts/*/*.SSC` | a separate Microsoft Access program |

## The file's own records

Read from all thirteen (type and group of each entry). `docs/systems/SCENARIO-NOTES.md`, "The file", has how the port
reads each.

| Entry | What |
| --- | --- |
| `c3de4d66` / `04845cbe` | Header, text: `SNR`, the source city's path, the script's class and main routine (`23dfae5f`, `23dfae8c`, the main's group), the name's string, the opening presenter (an adviser's id, see pop-ups), the text table's id |
| `23dfae8c` / `23dfae5f`, groups 0x97 and up | The script's routines, one entry each (6 to 12 a scenario) |
| `a48461a3` / `a4846144` | The scenario's ticker lines, in the shape of `SC3TickerData.INI`'s: string, priority, colour, clickable, repeats |
| `44eb6bc9` / `44eb6bc8` | A short table of id and two numbers, the same first twelve rows in every file. Not read |
| `19a6cea1` / `62b9da24` | The picture for Load Scenario: a 24-bit BMP, 163 x 152 |
| `19a6cea1` / `26e732e0` | Three numbers: the description's table, then two not read (1 to 9 and 1 to 5) |
| `3a47d7d3` / `2026960b` | The author's name (its length word is longer than the entry: the reader must take the length) |

`SCENARIO.DLL` 0x10009ffb copies exactly these kinds when it packs a scenario (its filter table `0x1001eb68`, solved
by sc3kre's second pass). A scenario saved partway is a city file that keeps these records and gains the scenario
layer's own state record (`c3de4d66` / `206c6e7c`, saved by `SCENARIO.DLL` 0x10009c3d): `SCENARIO-NOTES.md`.

## The script

Each routine is lines of text. A command is a line `time opcode count ;`, then one line per argument, `0 value` for
a number or `1 index` for a variable. Blocks are nested by commands, not by indents: `cmdIf` takes the next command
as its condition and the one after as its body; `cmdAndCondition`, `cmdOrCondition` and `cmdBeginBlock` run until
their `End` line. Variables are a file of 512 numbers. A few arguments are decimals (an earthquake's strength); the
game reads every number as a whole number.

The clock, read in `SCENARIO.DLL` 0x1000c860:

- **The main routine's times are minutes from the start.** The scenario keeps a minute count that steps on the
  game's clock and is rounded up to the next whole day when the day turns; a line runs when its time is reached.
  The shipped files time lines up to about five years ahead (1,440 is a day).
- **`cmdRepeatRegular` period** (its first argument) picks one of four lists: 0 daily, 1 weekly (the day of the year
  divisible by 7), 2 monthly, 3 yearly (0x10005b76 indexes `this + 0x870 + period * 12`). In a day the four lists
  run before the main routine.
- `cmdGetMonthsElapsed` counts from the start. Time limits are scripts comparing it, not a setting.

Goals and ranks: `cmdAddGoal` (number, table, string), `cmdMarkGoalStatus`, `cmdGoalStatusIs`, `cmdAllGoalsMet`;
`cmdAddRankInfo` (number, table, string); `cmdSetResultsDlgText` (table, string, the face's mood) then
`cmdEndScenario` (rank). Winning and losing are only ranks: rank 1 is the best, the last the worst. Every shipped
scenario has 2 to 8 goals and 1 to 8 ranks.

## What the thirteen use

| Kind | Commands (times used across the thirteen) | In the port |
| --- | --- | --- |
| Control and arithmetic | If (563), And/Or with their ends, Begin/End Block, Equal, Greater Than, Set Variable, Add, Subtract, Divide, Increment, Decrement, Random Number, Subroutine, Repeat Regular | `sim/scenario/scenario-script.js` |
| Goals and endings | Add Goal (43), Mark/Is Goal Status, All Goals Met, Add Rank Info (52), Set Results Text, End Scenario (98) | `sim/scenario/scenario-script.js`, `game/start/scenario-window.js` |
| Reading the city | Population, crime, land value, pollution (air, water, garbage), aura, unpowered and unwatered buildings, months elapsed | `sim/scenario/scenario.js`, from the city's averages (`sim/history.js`); the pollution figures are the pollution layer's air, water and garbage averages over the tiles that make or hold any, at each month's end (`SIMECO.DLL`) |
| Counting buildings | by family in the city or within a radius of a tile (109; families such as 16000 roads, 17300 pipes, 17400 subway), by kind (`0x207edc0e`, group, building id) in the city or near a tile (76) | `sim/scenario/scenario.js`: a square box round the tile (0x10006194, 0x10006314), each network piece one, buildings by their occupants |
| Other states | Is Ordinance Enacted (28) | `sim/city-hall/ordinances.js` |
| Disasters | Fire at a tile (138, 131 of them in London Fires), Riot at a tile (39), Earthquake (5), Locusts (2) | `sim/scenario/scenario.js`: fire by `ignite(x, y)`, riot by `riotAt(x, y)`; the earthquake's strength is the argument times 0.1, held between 0 and 1 (`0x1001a6dc` = 0.1, `0x1001a6d8` = 0, `0x1001a6d4` = 1), the second argument the warning |
| Offers | Offer Reward Building (4), Disable New Neighbor Deals (2) | `sim/city-hall/rewards.js`, `sim/city-hall/neighbors.js` |
| Presentation | Pop-Up Message (298), Show Newsticker (55), Make Dialog Text (102), Move Camera (95), Play Sound (77), Set Scenario Speed (20) | the ticker, the camera, the audio table (ids 178 to 226), the clock; the windows (`game/start/scenario-window.js`). Set Scenario Speed's second number is whether the player may change the speed |

Unused by the thirteen, but a user-made `.SNR` may call them: tornado, UFO, toxic cloud, whirlpool, space junk at a
place; funds, debt, taxes, surplus power and water, traffic density, the date; If Else, Less Than, Not Equal,
Multiply, Assign, Percentage; business deals and neighbour connections and deals; switching unscripted disasters.
The port answers each as read (`SCENARIO-NOTES.md`).

**Pop-ups' presenter.** A pop-up names its presenter either as an adviser (flag 1 and the adviser's id: the City
Planner `0xc28d0b6e`, Safety `0x828d0a2f`, Environment `0x828d04eb`, Health `0xc28d0f40`, Transportation
`0x028d0fc5` and Finance `0x628d0c45`) or as a number 2 to 17 (flag 0), which by count matches `SEStringsUI` 0x13 to
0x23, the petitioners' names. The last argument (1 to 5) is the face's mood.

## The windows

`SCENARIO.DLL` builds them itself: its code loads `SEStringsUI` at 0x10001f00 to 0x100053ab and 0x10015ff5 to
0x1001659a, and registers the Scenario Status command at 0x100069ac. `SIMUI.DLL` 0x1001218b tests `0x844587ae` (the
Scenario Status button). Load Scenario is the Load window in its scenario mode (`SIMINIT`, folder `Scenarios`, sc3kre
`SIMINIT_CLUSTER1.md`), with the scenario's picture and description on the left. Their builders, sizes and places:
`SCENARIO-NOTES.md`.

| Window | When | What it shows |
| --- | --- | --- |
| Load Scenario | Play Scenario, Load ▸ Scenario | the list, the picture, the description, the author; the save question first if a city is open |
| The greeting | as the scenario opens | `SEStringsUI` 3 and 4, the texts given by Make Dialog Text (kinds 1 to 5), the presenter |
| Pop-up message | Pop-Up Message | face, text, OK |
| Scenario Status | the toolbar | the goals, each met or not (manual p. 65) |
| Results | End Scenario | `SEStringsUI` 0x25, 0x26, the rank's name, the results text |
| Scenario Completed | after the results | Replay, Play Another, Return to Main Menu (`SEStringsUI` 7 to 0xa) |

Elsewhere: City Options is off in a scenario (manual p. 71); the scenario's ticker lines take their own colours.
