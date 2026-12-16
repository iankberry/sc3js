# Scenarios

The game page plays the game's thirteen scenarios: the scenario's records, the script's interpreter and clock, the
adapters into the simulation, the game's own windows, and saving and opening a scenario in progress. The rules are
read from `SCENARIO.DLL`, `SC3ScenarioLayer.ini` and the thirteen `.SNR` files; recordings of scenario play were
compared where a rule or a window needed them (frames kept out of the repository). No game text is copied here:
strings are named by table and number.

## What the game page does

- **Play Scenario** (main menu) and **Load ▸ Scenario** (`0x610438a4`/`0xa42c7725`) open the Load window in its
  scenario mode: titled with `SEStringsUI` 2, in the `Scenarios` folder, the scenario's picture (163 x 152) in the
  map's box and its description (string 0 of its table, which holds the level and playing time) with "Author:"
  (`SEStringsUI` 0x2c0) under it.
- **Opening a scenario** opens its city, starts its script and shows **the greeting**: the scenario's name and its
  presenter, `SEStringsUI` 3, the dialog text the script gave, `SEStringsUI` 4 and the goals. The tips window is
  not shown. A scenario carried on from a save opens with Scenario Status instead (below).
- **Pop-up messages**, **ticker headlines** in the scenario's own colours, **camera moves**, **sounds**, the
  **speed**, the **disasters** a script starts (fire, riot, earthquake, locusts and the others at a tile), reward
  offers and neighbour deals off.
- **Scenario Status** (`0x844587ae`, the toolbar): the goals, each met or not.
- **The results** when the script ends it: the results text, the rank, and three buttons: replay, another
  scenario, the main menu (`SEStringsUI` 8, 9, 0xa).
- The clock waits while a scenario's window is up. **City Options** is off while a scenario runs (the manual, p. 71).

## How it is put together

`src/city/scenario.js` (the file's records), `src/sim/scenario/scenario-script.js` (the interpreter, no simulation in
it), `src/sim/scenario/scenario.js` (the mixin `scenarioRunning`: the adapters; `sim.step()` runs it each day),
`src/city/scenario-state.js` (the saved state), `src/game/start/scenario-window.js` (the windows and events),
`game/start/scenario-layout.js` (the windows' measures), `game/files/file-commands.js`, `game/files/load-window.js`,
`game/news/ticker.js` (`postNamedHeadline`), `gameui/art.js` (scenario tables by id), `disasters/earthquake.js` (a
scripted strength), `sim/city-hall/neighbors.js` (`noNewDeals`), `app/save-aside.js` (the state goes into the city
before saving).

## The file (read from all thirteen)

| Entry | What |
|---|---|
| `c3de4d66` / `04845cbe` | Header, text lines: `SNR`, the source city's path, `class type main` (the routines' type and class, the main group), the name's table, the presenter (`flag id`), the text table's id. |
| `23dfae8c` / `23dfae5f`, groups 0x97 up | One routine each. Plain text: `time opcode count ;` then one `isVar value` line per argument. Numbers are read as integers (sscanf `%d`), so a `2.5` is 2. |
| `a48461a3` | Ticker lines: the SC3TickerData shape with a decimal table: string, priority, colour, clickable, repeats. |
| `19a6cea1` / `62b9da24` | The picture, a 24-bit BMP 163 x 152 (`readBmp`, exported from `formats/pointer.js`). |
| `19a6cea1` / `26e732e0` | Three numbers: the description's table, then two unknowns (1 to 9 and 1 to 5). Not used. |
| `3a47d7d3` / `2026960b` | The author. Its length word runs past the entry; the name is read up to its end. |

Command names come from `SC3ScenarioLayer.ini` (section `CommandNameToIdMapping`), read at run time: 75 commands,
0 to 74. The thirteen use **50 kinds in 5,865 commands**.

Three strings the scripts name are not in the game's own tables: Criminalville table `3a47d7d3` 130, Frankfurtfest
`da47d878` 108, Transportation `3a47d82c` 113 (`KNOWN_MISSING` in the check). The game would show nothing there
too.

## The interpreter (SCENARIO.DLL)

- A routine is a flat list. A command that is passed over (the body of a false If) is still walked, with nothing
  done, so its nested commands are skipped whole. `If` takes the next command as its condition and the one after
  as its body; `IfElse` takes three. `And` and `Or` stop at the first answer and run to their `End`; so do blocks.
- 512 variables. Getters write to the variable named by their first argument; `Increment`/`Decrement` add 1 to it.
- Division by 0 and a percentage of 0 give -1. `GenerateRandomNum` includes both ends.
- `RepeatRegular` period: 0 daily, 1 weekly (the day of the year divisible by 7), 2 monthly (the 1st), 3 yearly
  (1 January).
- **The main routine is walked in order** on a timeline in minutes (1,440 a day). The layer keeps a place in it
  (`ScenarioScript.at`): the next command runs once its time is not past the minute count, and the first not yet
  due holds back the rest. Every command of the thirteen main routines falls on a whole day and their times only go
  up. The minute count is rounded up to the day as the day turns (0x1000c860).
- **The order in a day:** the clock runs the four lists as the day, week, month and year turn, then the main
  routine.
- `GetMonthsElapsed` = (year now - year begun) x 12 - month begun + month now.
- A routine that ends inside an If (Rags To Riches does) ends there.
- Earthquake: strength = argument x 0.1 held to 0..1 (replaces the quake's own draw); the second argument is the
  warning.
- `MoveCamera(x, y, zoom)`: tiles from 1; a zoom of 5 or more becomes 2. The port's zoom numbers are the script's.
- Counting near a tile is a square box `[x - r, x + r]`. Buildings count first, then network pieces, each piece
  one (0x10005ee7). Families match through the type hierarchy (0x1000135a), so a family counts the ones under it.
  `CountStructuresWithAppearance…` matches a building's id in group 0x57e.
- Crime, aura and land value are each layer's average byte. The pollution figures are below.
- **Set Results Dialog Text** keeps one text, replaced at each call, and its third number is the face's mood
  (0x1000a320), not a rank.
- **Set Scenario Speed's second number** is whether the player may change the speed: 0 takes the speed controls
  away (0x1000a448 posts 0x54e23ee9 with it; `SIMUI.DLL` 0x10025a39 and 0x10026144 switch the speed controls off,
  window flag 2, while it is 0, and keep them off over a game's start). The scripts take it away for their opening
  messages and give it back (Frankfurtfest gives it at once; Criminalville never does). On the page the bar's pause,
  play and lights and the pause and speed keys do nothing while it is taken.
- The words in a scenario's strings: `%SCNVN n%` (variable n), `%MAYOR%`, `%CITYNAME%`, `%POPULATION%`.
- **A window followed directly by a camera move.** In a recording of Frankfurtfest, after the greeting is put away,
  the first pop-up comes up with the view already on the first party site at zoom 3, though the script moves the
  camera after the pop-up. So the port, when a window is followed directly by a camera move, moves first.

## The pollution figures

Get Pollution Value (`SCENARIO.DLL` 0x10007455) calls the city's slot +0x16c, which hands back the pollution layer
(field 0xd4: `SIMECO`'s class 0xc0a81498, its interface at +0x1c). (Slot +0x170 is the power layer; the layer's
start-up code works from the scenario object + 4 and its handlers from the object itself.) Kinds 0, 1 and 2 are the
interface's slots +0x78, +0x7c and +0x80, which read the layer's 0xec, 0xf0 and the 16 bits at 0x154. All three are
set together at each month's end (0x10007a9e):

| Kind | What | Over |
|---|---|---|
| 0 | the month's air made, before it is quartered (0xf4) | four for each square of 2 x 2 tiles with air or water made or litter lying (0x10c, counted by the daily sweep 0x100089d0 at 0x10008a27) |
| 1 | the month's foul water, after the treatment plants (0xf8) | the same count |
| 2 | the garbage lying (0x16c) | the same count, kept in 16 bits |

These are the averages the advisers read (`cityPollution` in `sim/advisers/advisers.js`), and the Graphs' pollution
figure (0x10007ddb) reads the same two first ones; the hospitals' patients read the first two too (`RESIDENT-NOTES.md`).
The script reads the figures of the last month's end, so the port keeps them a month (`scenarioPollution` in
`sim/scenario/scenario.js`). At these figures every pollution goal starts unmet:

| Scenario | Goal | At the start |
|---|---|---|
| Top of the World | the three's sum over 187.33 under 4 (sum under 749) | 1,156 |
| Lord of the Locusts | the first two's sum under 500 | 756 |
| Rags to Riches | the three's average under 600 | 1,435 |
| Fall of the Wall | the three's average under 500 | 926 |

## The windows

Each window is the game's own, from its builder in `SCENARIO.DLL` (sizes, plates, pictures, most places) and a
recorded "all scenarios" speedrun of the game (the rest of the places, the fonts and the colours). The speedrun is
the game at 1024 x 768 recorded at 960 x 720, so a game pixel is a film pixel / 0.9375. The page, screenshot at
1024 x 768 and laid over the film's frames (Frankfurtfest's greeting, first pop-up and Scenario Status;
Criminalville's results; Load Scenario with Frankfurtfest chosen), has its plates, paper, faces, words and buttons
within a pixel or two of the film's. Every window opens in the middle of the screen, where the film shows each.
Measures are in `src/game/start/scenario-layout.js`; the windows in `game/start/scenario-window.js`.

| Window | Builder | What |
|---|---|---|
| Greeting and Scenario Status | 0x100036a1, 474 x 432 | The scenario's name as the title. "Greetings Mayor:" (`SEStringsUI` 3) and the mayor's name in a field, 50 letters at most, that changes the city's mayor; or "Scenario Status:" (5), no field. The last Make Dialog Text's words on paper. The presenter's face (92 x 115) in its sunken line on its plate, the name under it. "Scenario Goals:" (4) and the goals' list: each goal with a sign, a warning triangle (`DLG.IXF` 0x252a754f) while not met, the SimCity mark (0xe50ed85a) with the words greyed once met; a scroll bar where they do not all fit. The tick at (422, 394). |
| Pop-up | 0x10001859, 391 x 237 | The presenter's role as the title (an adviser's window title; a stock presenter's name). The yellow sign (`SYS.IXF` 0x42e55fd5) on paper, the words in the builder's 190 x 143 box beside it, the face in the message's mood and the name, the tick. |
| Results | 0x100044c7, 445 x 398, no X | The scenario's name as the title; "Scenario Completed!" (7); "Results for Mayor ..." (0x25) and every rank the script named, the one reached marked with the SimCity mark, the others greyed; the last Set Results Dialog Text's words; the face and name; three boxes, each its words (8, 9, 0xa) over the round SimCity button (`DLG.IXF` 0xc5171c41, 73 x 34 a state). |
| Load Scenario | the Load window | As the Load window, but the picture on paper at (11, 69), the description in MAIN10 navy on paper under it, "Author: ..." in grey under File Name, no Show City Stats. The port's Open Other File and Export go in its row under the window. |

- **Faces.** `SCENARIO.DLL` 0x10003174 picks an adviser's face by class: utilities 1, finance 2, planner 3 (also any
  other class), environment 4, safety 5, transportation 6, health 7; the picture is the face's set, the face, then
  the mood (0 is taken as 3), and the plain mood where the file has none. Every adviser window, note and petition
  of the game page uses the same classes (`adviser-layout.js`); the film agrees (Fall of the Wall's presenter is
  the transportation adviser, faces 0x6xx).
- **Moods.** A pop-up's mood is its face's mood; the sign is always the yellow one. The greeting, Scenario Status
  and the results show the scenario's presenter (its header) in the mood the last Make Dialog Text or Set Results
  Dialog Text gave (+0x8b4, 3 until one does; 0x1000a23d).

## Saving a scenario in progress

Read in SCENARIO.DLL: the save (0x10009c3d), the load (0x10007ed0, the state at 0x10008e4f), the start and the
resume (0x1000acd1 with 0 or 1), the start message (0x1000a9d9, handled at 0x10007a0b and 0x10006984), the clock
(0x1000c860) and the main routine's walk (0x1000741f).

- **What file a saved scenario becomes.** A city file like any other. It keeps every record the `.SNR` had (the
  header, the routines, the ticker lines, the picture, the card, the author) and gains the scenario layer's own
  record, entry type `c3de4d66` (the header's type), group 0, number `206c6e7c`. The game writes that record only
  while the scenario runs (the save asks the layer first).
- **Opening one.** The layer reads the file's path: an `.SNR` is always a fresh start (Load Scenario). Any other
  file that carries a scenario's header loads the header and routines, then the state record: with it, the
  scenario carries on (0x1000acd1(1), and the layer marks itself resumed); without it, the scenario starts afresh
  (0x1000acd1(0)). The start message then carries "fresh" or not, and the one window the greeting and Scenario
  Status share opens in greeting mode only when fresh: **a scenario carried on opens with Scenario Status.**
- **The record**, in the game's order (little-endian): the minute count (+0x58), the month and the year it began
  (+0x5c, +0x60: the start's day is not kept, and the months-elapsed rule needs none); the 512 variables; the four
  lists (daily, weekly, monthly, yearly), each a count and a key a routine; the count of routines being walked (1,
  the main routine, between days) and for the first only its place less one (the resume moves it on one) and its
  key; the presenter, the mood, the adviser flag (+0x8b0, +0x8b4, +0x8b8); the goals (count, then number, met as a
  byte, table, string); the ranks (count, the rank reached or -1 at +0x8d8, then number, table, string); the
  results' words and the greeting's words as text keys; and whether the player may change the speed (+0x9a9,
  true until `SetScenarioSpeed` says not). A key is three words as the game holds one: number, type, group. A
  routine's is `{23dfae5f, 23dfae8c, group}`, a text's `{2026960b, table, string}`.
- **The words carried on.** The game keeps a text's key alone and puts the variables into it as it shows it, so
  the greeting's and the results' words take the variables as they are when the city is opened again.

The port: `city/scenario-state.js` (`packScenarioState`, `unpackScenarioState`, `readScenarioState`),
`ScenarioScript.saveState` / `restoreState`, `Sim.resumeScenario` and `scenarioToSave`, `app/save-aside.js`,
`City.toFile` (writes the record in place of the file's, or adds the entry), `game/start/scenario-window.js`
`beginScenario` (an `.SNR` fresh; another file carries on from its record, or starts afresh without one; Scenario
Status in place of the greeting; the speed lock as saved).

The port's own, beyond the game:

- A city whose scenario is over is saved with an empty state record, so that an autosave made after the end does
  not carry on from before it (the game writes nothing then; its results window leaves no way to save). Opened
  again, such a city starts its scenario afresh, by the game's rule for a header with no state.
- Play Again on the results opens the `.SNR` again where that is the open file; otherwise (a scenario carried on
  from a save, or saved since it began) it opens Load Scenario.

## Play-throughs

Not part of the game: a test. A scripted player (`checks/checkplaythrough.mjs`) plays five scenarios headless
through the editor and the simulation, as the game page would, and each must end at rank 1. Every goal is written
for the game's counts and averages, so a goal the port could never meet would show as a scenario that does not end
at rank 1.

| Scenario | What the player does on the first day | Ends | The figures at the end (the script's bar) |
|---|---|---|---|
| Tutorial on Getting Started | roads, zones, a coal plant, a pump, pipes, power lines, an incinerator, a landfill | rank 1, day 31 | (counts of each, all met) |
| Tutorial on Sea and Air | two seaports (the second after clearing a road stub and levelling the shore from the water down), two airports; pipes to each | rank 1, day 57 | seaports 25 (over 15) and 16 (over 8); airports 49 (over 23) and 27 (over 16) |
| Tutorial on Transportation | three road bridges, two tunnels (lines ended against slopes the game offers a tunnel for), on-ramps at a highway over a road and at an interchange | rank 1, day 13 | bridge tiles 11, 5, 10 (over 3); tunnel mouths 1 and 2 (over 0, over 1); ramp tiles 32 (over 26) and 20 (over 16) |
| Criminalville | the casino (8027) bulldozed; curfew, sports, watch and the youth corps enacted, gambling repealed; six pollution ordinances; police funding 120%; 40 police stations on the worst crime | rank 1, day 972 | crime 26 (under 30), land value 95 (over 90), 980,820 people (over 975,000) |
| Rags To Riches | the crime ordinances and eight against pollution; police funding 120%; a row of buildings west of the stadium cleared and a road run along it; every loan the city may take; the 25 coal plants bulldozed and five fusion plants built where they stood; 27 police stations on the worst crime while the money lasts; the incinerators, waste to energy incinerators, the toxic waste conversion plant, the mines and the factory parking lots bulldozed | rank 1, day 82 | crime 5 (under 15), pollution 562 (under 600: air 1,280, water 327, garbage 79), roads 9 (over 8); 1,135,366 people |

What they show:

- **A land value over 90 can be reached.** Criminalville starts at 61. Taking gambling's crime away (it adds 80
  to every tile's crime) brings the city's crime from 57 to 27 at once, and the land value follows as the layer's
  pass goes round: 82 after two months, 89 after four. With the pollution ordinances it passes 90 by the fourth
  month and holds 93 to 96. The population passes 975,000 in the second year.
- **The counts see what the scripts count.** A road bridge's tiles are family 16003 (under 16002, under roads); a
  tunnel's mouths 16006; on-ramps and the interchange's loop pieces 17202 (under highways). A rail bridge counts
  as none of these, as the hierarchy says.
- **The start figures sit where the scripts expect.** Criminalville's riots wait for crime over 50 (57 at the
  start) and its goals are all unmet at the start.
- The second seaport's shore and the tunnels' and bridges' places are found by trying, as a player would; a step
  the editor refuses fails the check.

- **A pollution goal can be met.** Rags To Riches starts at an average of 1,435 (air 3,449). The ordinances and the
  coal plants' going take the air to about 1,670 at once; the incinerators, the toxic plant, the mines and the
  factory lots to about 1,220. The water falls from 802 to about 200 with the next month's figures, as the coal
  plants' water goes with them. The average passes under 600 in the first month and stays under it while the city
  holds its 1.1 million people on the fusion plants; crime falls under 15 in the third month, which ends it.
  Without the fusion plants (one plant where 25 stood) the city loses a third of its people in a year and the
  pollution goal is met the same.

For Top of the World the six pollution ordinances, an industry tax of 14 or bulldozing the dirtiest industry each
bring the pollution goal within reach (with land value over 70 by trees and ordinances), but not together with the
population goal by month 48.

## Estimates

| What | Estimate | Where to read |
|---|---|---|
| Where a scripted riot starts | the building at the tile, or the nearest within 4 | SIMDSTR's start by place |
| The earthquake's strength as a size | the quake's own share, replaced | `EARTHQUAKE-NOTES.md` |
| PopUp's third argument; Make Dialog Text's kinds | kept, not shown | the window builders |
| The card's two numbers; the `44eb6bc9` table | not read | |
| `EnableDisableBusinessDeal`, `EnableDisableDisasters` | kept (`item.barred`, `sim.scenarioDisasters`); nothing reads them | |
| Air pollution in the first month | 0 until the first air pass | |
| A stock presenter's face and name | the petitioners' face of the same number (0xff00 + n); names `SEStringsUI` 0x13 on for 2 to 17, 0x23 for 19 (Malcolm Landgraab is 13 and Vinnie 19 in both lists; face 18 is a neighbour's mayor, with no name) | the list 0x100032fe reads (`[app]+0x1b4`), not found |
| The words' colours | sampled through the film's compression (navy, grey) | the fonts' colours in the builders |
| The fonts | MAIN9 for the windows' words, TITLE12 for the headings, MAIN10 for Load Scenario's description, by laying over the film | the builders' font numbers (0xd, 0xf ...) |
| A name wider than the face's plate | centred and let run over | not on film |
| The results' face when no text gave a mood | the plain mood | |
| The saved state's stream sizes | a key as twelve bytes in the order above, true-or-false as one byte | the game's file code (the database's stream); no file the game saved in a scenario was at hand to compare with |
| What the script switched in other layers | the game keeps disasters on or off, new neighbour deals off and a barred business deal in those layers' records; the port keeps `sim.noNewDeals`, `sim.scenarioDisasters` and `item.barred` in memory only, so a scenario carried on has them back as the city's own (only `noNewDeals` is read by anything) | those layers' saved records |

## Not built

- The scenario's ticker colours checked against the recordings.
- The saved state's stream sizes checked against a file the game saved in a scenario; the switches the script
  makes in other layers saved with them.

## Checked

- `checks/checkscenarios.mjs`. Part 4, headless runs: each scenario runs from its file with no player until it
  ends or six years pass, saved on its sixth day and run on from the file. Every one ends on its own except the
  Transportation tutorial (it waits for the player to build). Getting Started reaches rank 1 (its script steps on
  after a month by itself); Top of the World and London Fires rank 3; most others their last rank. Part 5 saves each
  of the thirteen on its sixth day, opens the file again and compares the script's whole state (all thirteen the
  same), runs it on from the file to its end, and saves it a second time (one record, replaced). The record on a
  state of its own reads back as written, at the game's offsets.
- `checks/checkplaythrough.mjs`: the five play-throughs above.
- `tests/game-scenarios.mjs` (in the browser), part 8: Frankfurtfest saved partway into the browser's library
  and opened: Scenario Status, not the greeting; the goal met, a variable, the place and the speed lock kept.
