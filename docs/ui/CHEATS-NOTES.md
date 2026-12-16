# The cheat box and the cheats

The game's cheat box and every cheat it takes, on the game page, and the port's list of cheats to pick from.

Code: `src/sim/city-hall/cheats.js` (the list, the match, what each does to the city), `src/game/settings/cheat-box.js`
(the box), command 40 in `src/game/keys.js`, the hooks in `edit/editor.js` (prices), `sim/sim.js` (the year's books),
`sim/advisers/advisers.js`, `sim/advisers/petitioners.js`, `sim/city-hall/rewards.js`, `sim/advisers/inventions.js`,
`sim/growth/developer.js`, `disasters/locusts.js`, `disasters/ufo.js`, `game/buildings/building-lists.js`,
`game/news/ticker.js` (`postWords`). Checks: `checks/checkcheats.mjs`, `tests/game-cheats.mjs`.

## The box (`SC3U.exe`, `SIMSPR.DLL`)

| What | Where | Ours |
| --- | --- | --- |
| The key | the city view's key routine sends command 40 to `SIMSPR.DLL` 0x10049d93, which makes class `0x4410c2fc` and adds it to the city view, giving no place | Ctrl + Alt + Shift + C (the game's key list); the box at the top of the view beside our gear (8 to its right), since the corner is under the gear (a choice of the port's) |
| Its size | `SC3U` 0x4283e4: the field (class `0x21335c59`) from (4, 4) to (0x134, 0x18); the window 8 wider and higher | 312 x 28, the field 304 x 20 at (4, 4) |
| Its look | picture `0xc2bf4643` of the dialogs' file `0xc2bf3646` (72 x 72, a frame of red, orange, yellow, green and blue bands round a lilac middle), drawn to the window's size | the picture's outer 4 pixels round the field, its corners as they are and its sides stretched (an estimate of how the game sizes it; only that edge shows) |
| Enter | `SC3U` 0x428576: an empty line shuts the box; a line no cheat matches leaves it open with the line; a match shuts it, but with Shift or Ctrl held the line is emptied and the box stays | the same (`desk.js` hands Enter's event to the window) |
| Esc | 0x42854d: Esc (and Alt + F4) shut it | Esc |
| Paste | not followed (a Windows edit field would take Ctrl + V) | ours: Ctrl + V or Cmd + V puts the words on the clipboard into the field that has the keys, in any of the game's windows; tabs and line breaks become spaces (a line break stays in City Options' description), and only the characters a key could type are kept |
| The match | the cheat manager's 0x46ac89: the line and each cheat's words in small letters, the first cheat in the list whose words the line starts with; anything may follow | the same, the list in the order below |

The most letters the field takes (127 here) is an estimate.

## Our list of cheats (ours)

So that a player can pick a cheat instead of typing it, our settings window has a Cheats page, one of the tabs down
its side. The game has no such window, so it is the port's (plain
HTML over the canvas): `src/game/settings/cheat-list.js`, its rows in `src/game/settings/cheat-list-layout.js`.

- The Cheats tab; Beyond the game points to it. With no city open its buttons are greyed. It is not a switch
  like the extensions: the cheats are the game's. The window opens again at the page last shown.
- Every cheat of `CHEAT_LIST` is in it once, in nine groups of ours (money; ordinances, advisers and petitioners;
  buildings, rewards and deals; disasters; industry; land and water; the sky; the news ticker; taken by the game but
  not here). The ticker's words are a row of buttons, with a second button in capitals for the four whose capitals
  put up another line. The five that do nothing here ("Load terrain", "traffic lights", "tuneup", "***", "Crash") are
  listed with why, and cannot be picked.
- A pick types its line into the box's own routine (`typeCheat` in `cheat-box.js`), so it does exactly what typing
  it does: the match, Maria and Randall answering each other, Vinnie's petitioner, "zyxwvu" doing nothing until the
  mayor has said no to Vinnie. The force cheats and "simon says" take what follows the words in a field beside them
  (Enter in the field picks too); with the field empty the words alone are typed, as in the box.
- Each row says how its cheat stands, read from the simulation (`cheatState`): switches On or Off, flags On once
  set, the numbers an adviser or the petitioners were told to file, and whether the Castle waits on a no to Vinnie.
  A line under the title says which line was last used. The list stays open for the next, and the clock runs.
- While the window is up the keys are its own (Esc shuts it; the key under Esc typed into a field is a letter)
  and so is the pointer; a click beside it shuts it.

Checks: `checkcheats` part 5 (every cheat once, each row's line types its own cheat, how each stands);
`game-cheats` part 6 (the tab, the close button's cross in its middle, picks, fields, Esc).

## The cheats

The cheat manager (`SC3U`'s, interface +0xc registers words with a number, +0x14 subscribes, +0x1c and +0x20 read and
set a flag kept with the number) sends message `0x230e27ac` with the number and the whole line to every module
subscribed. Found by every program and DLL that handles that message.

| Words | Number | Module | What it does | Ours |
| --- | --- | --- | --- | --- |
| I am weak | `0x62e8630b` | SIMMISC | a switch (+0x11): the building price lookup (0x10008fbe) and the special costs (0x10008fa0) return nought | `editor.placing`, `editor.special` return 0 |
| so sue me | `0x23b4418f` | SIMMISC | a switch (+0x12): when the books are paid in (0x100082f2), funds at or below -100,000 become -99,999 | in `settle` (the year's books, where the port pays them in) |
| I love red tape | `0xc37a5aaa` | SIMMISC | every ordinance not on offer comes on offer, each with its message `0xa2d1c5b9` (0x1001ae60) | `offerEveryLaw` |
| force Mortimer / Constance / Moe / Gus / Karen to say | `0xe3110bf8`, `0x83110c50`, `0x43110c27`, `0xc310f7d4`, `0x23110bad` | SIMADV | the line past the words' own length is read with `atoi` and kept in the adviser's set (0x1001dece, +0x90); after each look's upkeep the set is filed as topics (0x1001df05) | `forcedTopics`, filed at the end of `adviserMonth` |
| force Maria to say, force Randall to say | both `0x83110c8b` | SIMADV | registered with one number (0x1001267e, 0x1000d20e), so both advisers answer either line, each reading from its own words' length: "force Maria to say 12" also gives Randall 2 | the same quirk kept |
| force petitioners to say | `0x031dce55` | SIMADV | kept (0x10021aee); each week after the queue's turn, filed as held petitions (0x10021b03) | `forcedPetitions`, at the end of `petitionWeek` |
| stop forcing advice | `0x831109b4` | SIMADV | every adviser's set and the petitioners' emptied (0x1001df36, 0x10021b32) | the same |
| power to the masses, water in the desert, garbage in, garbage out | `0xc2fa8e82`, `0x42fa93fe`, `0xc2faa2f5` | SIMADV | the flag on: the power, water and garbage menus list everything, invented or not (0x1001c69c, 0x10011590); the Nuclear Free Zone still leaves out the nuclear plant | `cheatOpens` in `buildingRows` and `whyNotInvented` |
| pay tribute to your king | `0x631dc6ba` | SIMADV | +0x309 set: the rewards menu lists every reward not standing, unlocked or not, business deals still only when taken (0x1000b264) | `buildingRows`, `whyNotOffered` |
| let's make a deal | `0xa3713d78` | SIMADV | +0x164 set: each month the Budget adviser, past its count of low months, offers every deal whose year has come, that may be offered and is neither taken nor at work, the casino with gambling legal; nothing about the treasury (0x100054f3) | `everyDeal` (a deal already at the door is not offered twice, as the queue holds one) |
| call cousin Vinnie | `0xa3558fd6` | SIMADV | files petition 0xd7, kept, 6 weeks (0x10021a60) | the same |
| zyxwvu | `0x234da4d2` | SIMADV | once the mayor has said no to Vinnie's fundraiser (the City Planner's +0x30e, set by the answer at 0x10020f05, cleared with a new city at 0x10006a86, written by no save), calls the planner's unlock (vtable slot 0x14, 0x1000ad4d) with 19999 (`0x4e1f`): the Castle's unlocked byte (+0x40) is set, as a yes to a reward's petitioner sets it (0x1000ad2a). The Castle is in the planner's business deal list but no petitioner offers it | `vinnieRefused` (set by a no to petition 0xd7, not saved), the Castle unlocked and kept in the reward record, so the Rewards window lists it |
| Locust Swarm | `0xc5326321` | SIMDSTR | a switch: a plague brings `MaxLocustsPerInstanceCheatSwarm` (50) swarms in place of the count by the crops (0x1000c06e) | `releaseSwarms` |
| UFO Swarm | `0x6303efa6` | SIMDSTR | a switch: a visit brings `MaxUFOsPerInstanceCheatSwarm` (50) saucers whatever its kind (0x1001ac4a) | `sendSaucers` |
| traffic lights (on, ON) | `0x837961ea` | SimTransit | the line past 15 letters "on" or "ON" sets flag +0x11, else clears it (0x10005896); the flag tints buildings by their trips (0x1000719a: 16-bit colours through 0x100090be) | **not built**: a makers' view |
| tuneup | `0xa42483b1` | simvariables | reads `SimTune.INI` again (0x100014ee) | **not built**: the page reads its files once |
| nerdz rool | `0x23742a09` | SIMRCI | +0x2b8 set: the industry picker, past its roll for farms, takes group 0, the clean industry, every time (0x10018a08) | `pickIndustry` |
| The Birds | `0x0367f938` | SIMSPR | a switch, the sky manager's +0x74 (the handler's +0x6c) | `motion/sky.js` moveBirds: a flock each 100 to 200 seconds while on, heading by the season (`WEATHER-NOTES.md`) |
| Terrain one up / one down / ten up / ten down | `0xa31cf2ef`, `0xc31cf2f6`, `0xc31cf2fa`, `0x831cf2ff` | SIMDIRT | every corner's land and water and the sea's height move by 1 or 10, each kept between 2 and 253 (0x1000f240) | `shiftGround` |
| Salt on | `0x831cc164` | SIMDIRT | the salt worked out from the coasts (0x1000e520): an edge with more than 60 in 100 of its corners under water is a coast; from each coast every line inward is salt for a quarter of the map's corners, until five dry corners (water more than a step under the land) are passed | `saltFromCoasts`, a square salt where its middle corner is (as a new city's) |
| Salt off | `0xa31cc169` | SIMDIRT | no salt | the same |
| Load terrain | `0xc31cc15e` | SIMDIRT | reads a terrain file named by the line | **not built**: a page cannot open a file by name |
| the ticker's words | 23 numbers | SC3U | 0x4213db posts a line of the triggered table (`0x42c1ed2d`, 0x325 to 0x341); "fund", "maxis", "help" and "sim" typed exactly in capitals post another line; "simon says" posts the line from its twelfth letter with line 0x341's settings | `cheatHeadline`, `postWords` |
| *** | `0xe37fb7b8` | SC3U | registered, no case in the routine | matched, does nothing |
| Crash | `0x8889284a` | SC3U | writes to address nought | matched, does nothing |

Not registered, though their words are in the files: "Cheesy funds cheat" (SIMMISC keeps the string, never
registers it) and "i cant spel" (only inside a joke string): the box takes neither. `SC3U` also has a switch
`0x030e27b7` (+0x168, a debug flag) registered another way (+0x28, 0x46b10a), and number `0xc3b2ed04` has a case
(line 0x340) but no words: neither was followed.

### Estimates

- Nothing a cheat sets is saved, and each city starts with none set. In the game the flags live in the modules'
  objects and the manager while the game runs; whether a new city clears them was not followed.
- The box's picture drawn as a frame (see above).
- "so sue me" is applied where the port pays the year's books in; the game's routine pays several kept sums at once
  (0x10008180 to 0x100082ef), which the port's year's books stand for.
- Salt on: which of the DirtBag's tests is "under water" (its +0x54) was not followed; here it is water above land.
  On the 10 saved cities and terrains with salt here, 99.6% of the squares it salts are salt in the file, and it
  finds 65% of the files' salt: cities whose salt runs up rivers (Berlin) or whose sea fills too little of an edge
  (Melbourne, Sydney, Tokyo) lose it, as the rule as read says they would.
