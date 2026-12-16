# Parades

Parades are the disaster layer's one happy event: a petitioner asks the mayor to let the city hold its holiday's
parade, and a yes brings floats and crowds to a shopping street on the day. Both longplays show "Parade Proposed"
waiting on the ticker.

Code: `src/disasters/parade.js` (scheduler, route, procession), `src/motion/parade.js` (floats and people in
the street sim), `src/city/parade-record.js` (the saved record). Check: `checks/checkparades.mjs`. Browser
test: `tests/game-parade.mjs`.

Each part says whether it is from the game's code (**code**), its files or settings (**files**), saved cities
(**saved**) or film, or is an **estimate**.

## Where it lives in the game (code)

| What | Where |
| --- | --- |
| The parade's class (its key in the advisers' list of emergencies) | `SIMDSTR.DLL` 0xc4c90997; constructor 0x1001eddd |
| Settings read by name | 0x10020726 (`[ParadeEventTunables]`), 0x1001fa88 (one line of `[ParadeEventParadeConfigs]`) |
| The scheduler | 0x10020e7e; files petition 301 by message 0xa4c68296 at 0x1002100c |
| The day comes | 0x1001ec25 (route again, cost, or "no route" headline 0x3ed at 0x1002115d) |
| The route finder | 0x1001f239; piece kind test 0x1001ee68 |
| The procession | 0x10020516 (sets out), 0x10021838 (first float's headline) |
| The floats' pace | `STRTSIM.DLL` 0x1000812c: script 48, op 200 drives at 3e-5 of the game's speed units |
| Go To lists it | `SIMADV.DLL` 0x10013597 (whatever the Preferences say of going to disasters) |
| The name (%PARADENAME%) | `SIMDSTR.DLL` 0x1002b79c, a switch over the country, into `SEStringsUI` 0x258-0x260 |

## Settings (files)

`SC3DisasterLayer.ini`. The game's number reader applies (a number with any a-f letter in its line is read as hex).

- `[ParadeEventTunables]`: RoadTilesRequired, MaxParadeDuration 4500 (x 0.02 s = 90 s), ParadeCost 100, MinPopulation
  10,000, MinCommercial 30, MinAura 30, SpectatorDensity 3, PetitionerTiming 3, MinMonthsBetweenEvents 120,
  EventProbability. The constructor's own figures stand where a key is missing.
- `[ParadeEventParadeConfigs]`: one line per country, e.g. `11/25:247:8,10:1:2,3,4,5,6,7,8:9`: the holiday's
  month/day, the music (config sound 247 for all, the file in `AUDIO.INI [Disaster]`), how many floats (8 to 10),
  head block, middle blocks, tail block.
- `[ParadeEventParadeBlocks]`: nine blocks, each a street vehicle (0x64-0x6d) and how long the next waits.
- The country is the port's, by the language the game's words were read in (`assets/country.js`, an estimate: the
  game reads the registry's Country): English is the US (Thanksgiving Day), English (UK) Great Britain, Swedish
  Sweden (May Day), French France (Techno), German Germany (Rosenmontagsumzug), Dutch the Netherlands. Italian has no
  line, so no parade comes in Italian. The name's switch is read number by number (`HOLIDAY-NOTES.md`, "The
  country"): Great Britain and the Netherlands have no case in it, so their parade has no name; Japan's case is New
  Years, though Japan has no line. The scheduler runs only where the country is not Italy or Japan (`SIMADV.DLL`
  `0x100131e9`).

## The scheduler (code)

A state: 1 ready; 0xd-0x12 asked (counts on each call); 0x13 agreed; 0 held.

- **Ready.** All must pass: rand(100) under EventProbability; the holiday's petitioner month no more than
  PetitionerTiming months ahead and the day of the month under 7; funds over the cost; population over MinPopulation;
  the C valve at least MinCommercial (or below nothing: the game compares unsigned); the city's aura at least MinAura
  (or below nothing, the same way); a street (below). Then petition 301 is filed held, for PetitionerTiming weeks,
  and the state goes to 0xd.
- **Asked.** A yes in time (`answerPetition`) makes it 0x13; past 0x12 it is back to ready. A no changes nothing (the
  asking runs out).
- **Agreed.** It sets out when |today - holiday| is under 7 days, the days counted the game's way (31 to a month);
  then `last` = y*12 + m, the cost is spent and the state goes to held. No street left: headline 0x3ed and the parade
  waits on.
- **Held.** Back to ready after MinMonthsBetweenEvents - PetitionerTiming = 117 months.
- **Estimate:** the scheduler runs once a day (the advisers' update calls it; how often was not traced).
- Petition 305 has the same answer path but no filer in any DLL read; only 301 is filed.

## The street (code; fits the saved cities)

From a random tile, a spiral search outward for a start; then once more from the middle of the map. A start is a road
piece a float goes straight through (plain straight road 0x1d; T 0x27 along x when its turn is odd; crossroads 0x2b
both ways), with the aura there passing as above and at least 3 medium-density commercial tiles (zone 6) in the 3x3
round it. Then rand(2) picks the axis and rand(2) the direction, and the street runs while the pieces go straight
through; it must be RoadTilesRequired + 1 (6) tiles or more.

- **Saved:** the 8 saved cities with a parade record all have a street this rule accepts (an avenue's half, 0x2bc4,
  counts as straight: Separation Anxiety's street is half avenue). Seoul's start fails, worked out from the saved
  city, only because its aura has fallen since it was set.
- **Estimates:** the order of tiles within a spiral ring; which axis rand 0 picks; a straight road worn to potholes
  counts as straight.

## The procession (code)

- 8-10 floats: the head block first, middle blocks while more are to come, the tail block last. Each block names its
  vehicle and how long the next float waits (22.08 s, 25.6 s, 9 s in the shipped file).
- A float lives up to MaxParadeDuration (90 s) or until it reaches the end of the street at 13,500/115,200 tiles a
  second (**estimate**: the end of street is computed from the street's length and the pace, not by the street sim's
  own test).
- The street is closed while it runs: cars on it go as it starts, none are put on it, others stop before it. Floats
  ignore other cars and are never removed as stuck.
- Spectators: SpectatorDensity (3) people on each tile as the first float reaches it; they go when no float is left
  on the tile. **Estimate:** the people are drawn from the general people's record 1, by its dated choice.
- Headline: 0x3e9 or 0x3ea (red, in `SC3HolidaysStringsNewstickerTriggered`) as it starts, taken down at the end.
- Music: config sound 247 while any tile of the street is in view, at the disaster volume.
- Go To Disaster is live while it runs and goes to the head float. As it sets out the view goes there, at the middle
  zoom or closer (**estimate**: the game's zoom 3 of 4 is the port's 2).
- **Estimates:** the parade's time runs with the disasters' clock (it stops when the game is paused); it does not
  hold the clock.
- **Film:** no longplay shows a parade itself (both mayors let the petition wait). The Santa block's vehicle (0x6d)
  has no drawing in the files, so the tail float is not drawn.

## Saving (files, saved)

The record is 46 bytes: head `02 00 02 00 ef be ad de`, state u32 @8, running u8 @12, config u32 @13, start x @17, y
@21, direction u8 @25, street x0 @26, y0 @30, x1 @34, y1 @38, last @42. Read from 28 shipped cities (8 with a street,
7 held). A running parade is saved and set out again where it was on loading.

## Data the page loads

`AnSprAtt_Holidays.IXF`, `PAttrib_Holidays.IXF` and `VAttrib_Holidays.IXF` (the floats and holiday people) are read
with the ordinary movers' tables and listed in `game-files.json`. `PplProd_Holidays.IXF` is left out: its numbers
60-63 clash with the main file's.
