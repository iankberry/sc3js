# The advisers' topics

All seven advisers look at the city once a month and file what they have to say by the game's own rules. Each
topic puts its headline on the ticker, and a click on the headline opens that adviser's window on the topic
(`ADVISER-TICKER-NOTES.md`). The lists are saved with the city. The lists the game saved in its own cities are the
best check there is of the rules ("The rules against the game's own lists").

Code: `src/sim/advisers/advisers.js` (the list of topics, filing, upkeep and saving, a mixin of `Sim`) and
`src/sim/advisers/adviser-looks.js` (the seven advisers' rules), run from `Sim.step` after the month's own work.
`game/news/ticker.js` turns what the looks posted and took back into headlines. `sim/growth/developer.js` records why a
building was abandoned (`building.why`), which the City Planner reads. `src/city/adviser-lists.js` and
`src/city/directory.js` read and write the lists. Check `checks/checkadvisers.mjs` (sections 6 to 10),
browser test `tests/game-advisers.mjs` (sections 3 and 5).

The game's words are named by number here, never quoted. All numbers are hex unless said otherwise.

## The list of topics (SIMADV.DLL)

Each adviser keeps a list at `+0x80` of its object. A topic is a 0x1c-byte record: the message number, a slot,
a life (in looks), its age, and flags (read, heard, kept, renews, invention).

### Filing (`0x1001db07`)

1. **Already listed** (`0x100015e1`). A topic that renews itself is taken back and filed afresh, with a new
   headline. Any other is marked as heard again, and nothing more happens.
2. **The slot.** A new topic with a slot first takes back the topic in the same slot, with its headline
   (`0x100016f8`). This is how an adviser moves from one state of a thing to another: the Budget adviser's
   treasury slot holds one of 0x47, 0x49, 0x4a, 0x125, 0xcd or 0xce at a time.
3. **The headline** goes on the ticker (`0x10001466`, `0x1000287e`).

The rules file through five wrappers:

| wrapper | kind here | life | kept | renews |
| --- | --- | --- | --- | --- |
| `0x1001dabb`, `0x1001daa8` | plain | 0 | no | no |
| `0x1001dad1` | lasting | given | no | no |
| `0x1001da74` | renewing | given | yes | yes |
| `0x1001da5a` | kept | given | yes | no |
| `0x1001da8e` | invention | given | yes | yes |

Asking whether a topic is listed is `0x1001da36` (`0x1000158c`, `hasTopic`); it does nothing to the topic. Where a
look asks it (0x13/0x14, 0x1b/0x1c, 0x7e/0x7f, 0xbc/0xc5) it then files the next topic in the same slot, which takes
the old one back (`dropTopic`). `0x1001da48` (`0x100015e1`, `touchTopic`) asks too, and hears a listed topic again so
the look's upkeep keeps it (a renewing one it takes back): the looks that pick one of two topics at random ask it
first (0xb3/0xb4, 0xf/9, 0x10/0xa), so the one picked stays. (Asked with a plain "is it listed", the topic would stay
unheard, the upkeep would take it off, and the next look would pick again: the headline would go off and come back
every month.)

An invention's life is each adviser's own: 24 looks with Utilities (`0x1001a568`) and Environment
(`0x10011044`), 120 with Transportation (the byte at `0x10037ae4`).

### Upkeep, at the end of each look (`0x1000273c`, then `0x1000270b`)

For each topic:

- **Kept, or an invention.** Once its age reaches its life, it is marked read and its headline comes off the
  ticker. The topic stays on the list. Until then its age goes up by one.
- **Renews but not kept.** Once its age reaches its life it is deleted, with its headline. (No wrapper makes
  this kind, so it never happens.)
- **Plain, heard again this look.** If it has been read, its age goes up. When the age reaches the life, the
  age goes back to 0, it is unread, and its headline is posted again (`0x1000299b`).
- **Plain, not heard again.** It is deleted, with its headline.

Then every topic is marked not heard. So a plain topic stays only as long as the rule that filed it keeps
filing it.

### Reading (`0x10001ceb`, `0x10001817`)

A click on a headline opens the adviser's window on that topic. If the topic has a life, or is kept, or renews,
it is marked read and its headline comes off the ticker. A plain topic of no life keeps its headline when read.

### Saving

A city file is a list of records ([`re/analysis/formats/CITY_SAVE.md`](https://github.com/nanofives/sc3kre/blob/8004598/re/analysis/formats/CITY_SAVE.md), the sc3kre project's reading):
the records one after another, then 16 bytes for each one (its type, the class that wrote it, an instance, where
it starts). Each adviser writes one record of type 0x013dee82 under its own class, instance 11 (save
`0x1001d310`, load `0x1001d251`):

| bytes | what |
| --- | --- |
| 8 | the head: version 1, the number 2, the mark |
| 4 + 4 | 1, then the number of topics |
| 4 + 4 | 1, 1 |
| each topic: 21 | the message, the headline's handle on the ticker (0 with none on it), the slot, then five bytes: 1 for an invention, one always 0, the life, the age, the flags (1 read, 2 kept, 4 renews, 8 heard at the last look); then the number of names to put into its words |
| each name | a number, a text, two numbers, a value |

All 59 of the game's files (cities, starter towns, scenarios, terrains) have the seven records, and each reads to
its last byte and packs back the same.

- **On load** the game drops every topic already read and posts the rest again: a city opens with its unread
  headlines on the ticker. One topic to a slot, as when filing (`0x10001466`).
- **As a city starts** each adviser then runs its rules once, without the upkeep (`0x1001d3e4`, called from
  SIMCITY `0x10006d95`). So a city opened has its current topics before the first month.
- **Here** `City` reads the lists (`adviserLists`), `Sim.startAdvisers` takes the unread topics, `adviserStart`
  runs the rules, and the save writes every topic back (`topicsToSave`), read ones too, as the game does. The
  records change size, so the save rewrites the list of records (`City.joinRecords`); every other record
  stays as it was, to the byte.
- **Names in the words** are kept as the bytes they are and written back. Nothing here files a topic with names.
- **The headline's handle** is the ticker's own number in the game. Here it is a count, 0 for a topic with no
  headline on the ticker.

## The look

Each adviser's routine at vtable `+0x48` gathers its figures, runs its rules, files its extras (inventions,
explosions), and ends with the upkeep. The game runs it once a month (the agent's flag is set at `0x100094dd`).
Here all seven look once a month, after the month's own work, in the order the simulator makes them (SIMCITY
`0x10006480`), which is also the order of their records in a file: Utilities, Health and Education, Public
Safety, Environment, City Planner, Transportation, Budget. The rules alone also run once as a city
starts (see "Saving").

**The welcome.** On a new city (the city's state 4 or 7), the Utilities, City Planner, Transportation and Budget
advisers file 0x10e, 0x10f, 0x118 and 0x128 (`0x1001874f`, `0x100075d6`, `0x10015d7d`, `0x10004416`). The
Utilities adviser also has 0x10e among its own rules, in the power slot.

**A city that has not seen a month.** Some figures are kept by a layer's own monthly pass, so a new city or a
starter town has none yet: the zone layer's codes for empty tiles and abandoned buildings, and the crime layer's
average. The rules see nothing there until the first month. The game's starter towns show it: their lists have
no topic that leans on those figures.

The settings are read from `Advisor-*.ini` in SYS.PAK, with the game's own figures where a file has none.

### Budget (gather `0x10004e80`, rules `0x10005052`)

- **Each tax**, in its own slot. The tax's effect on its demand (the budget's table for the rate, SIMMISC
  `0x1000892f`, in ten-thousandths) against `TaxDeclineThreshold` and `TaxGrowthThreshold`:
  - residential 0x38, 0x39, 0x3a;
  - commercial 0x3c, 0x3d, 0x3e;
  - industrial 0x40, 0x41, 0x42.
- **The year's books** as the budget estimates them (`GetEstIncome` `0x10008ae1`, `GetEstExpenses`
  `0x10008d92`: the year so far, and the months left at this month's figures) (slot 0xc2ebe5e9):
  - income over 110% of spending, with funds over 4 × `TREASURY_LOW`: 0x44;
  - income under 98%: 0x45 if the funds cover half the gap plus `TREASURY_LOW`, otherwise 0xd0;
  - in between, with funds between 1 and 3 × `TREASURY_LOW`: 0x10d.
- **The treasury** (slot 0xc2ebe7f2):
  - rich (funds over 2 × `TREASURY_LOW` + 5 × a year's spending, over 10,000 people): 0x47;
  - low: 0x49;
  - in debt: 0xce at `LOSE_GAME_LEVEL`, 0xcd past 80% of it, 0x4a over 50,000 people, otherwise 0x125.
- **Short of money with nothing to sell garbage through** (no import deal, road connection or seaport): 3 or 4,
  by whether there are four neighbours.

### City Planner (gather `0x100094e7`, rules `0x10009ea8`)

The zone layer's counts are read by zone and by status:

- **Empty zoned tiles** (SIMRCI's `UpdateCell`, `0x10004784`): 9 nothing built, 0xa radiation, 0xe no water,
  0xf no power, 0x10 no road near. A landfill tile has its own (`0x1001aa11`): 0x10 with no road within 10
  tiles or when its trip fails, 9 when it is not part of a block of 2 by 2.
- **Abandoned buildings:** 1 radiation, 2 land too cheap, 3 demand below nothing, 4 no power, 5 no water,
  6 no transport.

The rules:

- **The commerce and industry caps** over `COMMERCIAL_CAP_PROBLEM` and `INDUSTRIAL_CAP_PROBLEM`: 0x2b, 0x84 or
  0x83, and 0x82, 0xe5 or 0x86, by airports, seaports and connections.
  - The commerce rules also ask for two flags (`+0x1a4`, `+0x1a5`). The game asks the wrong object for them:
    the simulator's getter it uses (SIMCITY `0x10002c0c`) hands the City Planner back to itself, and what
    answers is the low byte of the Planner's own address (`0x10006c6d`). That is next to never nothing, so the
    flags are taken as set.
- **A town (under `SMALL_SIZE_CITY`):** 0xbf, 0xd7, 0xc9, 0xe4 and 0xde. These weigh zoned tiles against
  `NON_DEV_SENSITIVITY`, demand now and its average over `RESPONSIVENESS_IN_MONTHS`, abandonment for demand,
  and pollution against farms.
  - The farm rule (0xde) keeps only the low byte of each pollution average (`0x10009bd9`, `0x10009bea`)
    against `LOW_AIR_POLLUTION_FARMS` and `LOW_WATER_POLLUTION_FARMS`, so a dirty town can pass for a clean
    one. Kept as the game has it.
- **A medium city:** 0xd8, zones held back with demand for them.
- **Every look:**
  - abandonment for power, water or transport over `NON_DEV_SENSITIVITY`: 0xd1, 0xd2, 0xd3 (renewing, life 4);
  - any for radiation: 0xd9;
  - land too dear: 0xda.
- **Firsts** (kept, life 8): clean industry 0xc8, and the two kinds of commerce 0xdc and 0xdd.
- **Other:** land value under `LOW_LAND_VALUE` 0xdb; a seaport zone held back 0xe2; the landfill held back 0xe0
  (landfill tiles with code 0x10); the landfill full 0xe1 (tiles in use, the eco layer's count at SIMECO
  `0x1000944d`, and no room left on them).

### Health and Education (gather `0x1000e4f8`, rules `0x1000e748`)

- **Health** (slot 0xe2a49484):
  - a strike 0x65; a strike threatened 0x66;
  - full hospitals on a good budget 0x131;
  - the grades: best 0x69, good 0x68, other 0x67;
  - no hospital: 0xbd over `HOSPITAL_POPULATION_MINIMUM`, otherwise 0x121.
- **Education** (slot 0xa2a4947c):
  - strikes 0x6a and 0x104; threats 0x6b and 0x13a;
  - crowded on a good budget 0x135 and 0x139; empty on a poor one 0x134 and 0x138;
  - the grades 0x6c, 0x137, 0x6d, 0x136, then 0x6b;
  - none: 0x6e or 0x126.
- **Slot 0:** crowded schools 0xad, the library 0xab, the museum 0xac, crowded hospitals 0xb8.
- **The figures** are the residents layer's own (SIMRCI class 0xc106c4f5): the grades for health, schools and
  colleges it keeps (4 the best, saved with the city), its counts of patients, pupils and students against the
  beds, desks and seats, the education quotient and the life expectancy as rounded averages over the ages 20
  to 65 that have people (`0x100251f6`, `0x10025292`).
- **Over 50,000:**
  - life expectancy 0xae or 0xb1;
  - education 0xb3 or 0xb4 (one at random, unless one is listed), 0xb5, 0xb6, 0xb7.
- **The stadium:** 0x27 over 150,000 with none; 0x26 when the city is dreary. Dreary is the cap on the
  residential valve (`0x10025cb6`): how much of the city's fun is used.

### Public Safety (gather `0x100140c4`, rules `0x10014314`)

- **Police** (slot 0x42a498c9): a strike 0x9f; a threat 0xa0; a high budget with crime 0x132, without 0xfb; a
  middling budget 0xa2, otherwise 0xa0; no station 0x11f.
- **Fire** (slot 0x22a498d1): 0xa7, 0xa8, 0x130, 0xaa, 0xa9; no station 0xfc over `FIRE_STATION_MIN_POP`,
  otherwise 0x120.
- **Crime:** 0xbc over `HIGH_CRIME_LEVEL`, 0xc5 over `MED_CRIME_LEVEL`. The figure is the crime layer's average
  (SIMSERV `0x10009cd8`), a whole number.
- **Over 1,000 people:**
  - jails 0xba, 0xb9 or 0xbb;
  - police cover 0x9b, 0x9c, 0x9d, 0x9e or 0xc2;
  - fire cover 0xa3, 0xa4, 0xa5 or 0xc4.
  - Cover is counted by squares of 4 by 4 tiles that have something on them (`0x1000fbcb` for fire): a square
    is bare when its cover over 16 comes to nothing, and the percentage is 100 less the bare squares' share.
- **A nuclear plant that explodes:** 0x11d (renewing, life 8, on the ticker for ever, red).
- **Every look ends** (`0x100145a5`, whatever the city's size) with the later edition's warnings: 0x193
  "Industry Ethics Raise Major Safety Issues" (slot 0xd9fddf6d) when the toxic cloud's likelihood (+0xb4) is over
  0.8, and 0x199 "Danger! The Sky Is Falling" (slot 0x1a4a387f) when space junk's (+0xb8) is. The likelihoods are
  the disaster layer's (`SIMDSTR.DLL`): the toxic cloud's 1 where no cloud is under way, the months counted since
  the last have come to 0.8 of those due (`0x10014fc8`) and the city's score is over the threshold; space junk's 1
  while junk is under way (`0x100107a9`). Built in `sim/advisers/adviser-looks.js` `safetyWarnings`, `toxicRisk`,
  `junkRisk`.

### Disaster reports (let go `0x100136db`; `disasters/reports.js`)

The Public Safety adviser reports on a disaster as it is let go from the advisers' list of emergencies
(`disasters/alerts.js`). The kind is the disaster's class id (+0x20). Each report is a renewing topic
(`0x1001da74`), and `0x10013a9c` puts two names into its words: %X% the disaster's count (+0x30, kind 2, a
number) and %Y% its cost (+0x34, kind 3, money). The game's files keep them so: the fire report 0x9a in A Better
Betterfeld.SNR and Seoul has %X% 1 and %Y% 0 and 8.

| Kind | Files when | Topic by the siren state (0 / 3 / 4) | Slot, life |
| --- | --- | --- | --- |
| Tornado 0x02963821 | count not 0 | 0x90 / 0xec / 0x8f (1, 2: nothing) | 0, 6 |
| UFO 0xe2963828 | count not 0 | 0xea / 0xeb / 0x93 (1, 2: nothing) | 0, 8 |
| Toxic cloud 0x22963800 | count not 0 | 0x191 / nothing / 0x192 | 0, 8 |
| Space junk 0x13873256 | count not 0 | 0x19b, 0x19a for state 4 | 0, 8 |
| Whirlpool 0x13873254 | count not 0 | 0x194 | 0, 8 |
| Earthquake 0x42963812 | count not 0 | by class 1, 2, 3: 0x8c, 0xc0, 0xbe; with the quake ordinance (0xc2bf1dd1, read at the report) 0x8d, 0xc1, 0xc3 | 0x8330844f, 12 |
| Riot 0x4296380e | the last riot, police cover 0 at its tile (layer +0x114 +0x34) | 0x96 | 0x83277afd, 6 |
| Fire 0x621cda33 | fire cover at the fire (layer +0x110 +0x34) under `FIRE_COVERAGE_CUTOFF` (30) | 0x9a | 0, 6 |

The siren state is the advisers' +0x13c (`0x10014015`, on 0x3417E94 from `SIMDSTR.DLL` 0x100076a2): 1 a false
alarm heeded, 2 one not heeded, 3 an emergency's siren not heeded, 4 one heeded; back to 0 as the siren's hold is let
go (0x23417EC0, `0x1001406d`). In the port, `wreck.js` `sirenState`; the report is filed before the siren is
forgotten (`app/disasters.js`).

What each counts (`SIMDSTR.DLL`):
- Tornado (+0x80, +0x7c, `0x10013b70`), UFO (four counters by class, +0x7c, `0x1001b247`), earthquake (+0x289c,
  +0x28a0, `0x10003e56`), whirlpool and space junk (+0x70, +0x74, `0x10011ba1`): one for each thing the layer
  destroys (a building or a network piece) and the demolition cost it gives back. In the port, the disaster acting
  is `wrecker` (`wreck.js` `wreckingBy`) and `year-end.js` `wreckCounted` adds to it as it adds to the relief.
- Space junk also counts each fire it sets, at no cost (`0x10012133`).
- Toxic cloud (+0x58, +0x54, `0x1001690c`): one for everything a drop lands on in both branches, destroyed,
  emptied or not; the cost of what it destroyed.
- Fire: +0x30 is whether +0x38 is set, 1 in every saved report; the cost (+0x3c) of what burnt.
- Riot: the count (+0x54) is set only as it is made, so 0; the cost +0x50, five a tick it rages (`riot.cost`).

The words of 0x191 to 0x19d are in `Sc3MBEStringsAdvisorHeading`, `Message` and `Ticker`: the same IXF type
as the first edition's tables, numbered on from 0x191, so the game finds them as one table. The page reads them
(`gameui/art.js` `LATER_EDITION`), and the page's kept copy of the game's files holds them (`COPY_HOLDS`).

Never filed by any code read: 0x11e, 0x19d, 0xe3 (only offered as a cut petition), and the locusts' 0x195 to 0x198
(not in `SIMADV.DLL` or `SIMDSTR.DLL`). Seoul's file has 0xb ("Power Plant Explodes") on the Public Safety list with
%X% 1,178 and %Y% 66,053; no code read files 0xb there or names it (perhaps an earlier build).

### Environment (gather `0x10010853`, rules `0x10010b87`)

Over 100 people. The two pollution figures are the eco layer's averages (SIMECO `0x10007a9e`, from its monthly
sweep `0x100089d0`): what the squares of 2 by 2 tiles make in a month (the air before it is quartered, the water
after the treatment plants), over four for every square that makes any or has litter on it. Clean land does not
thin them. The settings are percentages of `MaxAirPolluteForUI` and `MaxWaterPolluteForUI`, worked out once as
the adviser meets the layer.

- **Water pollution**, once the treatment plant is invented: 0x7c or 0x7b. When the topic is taken back,
  0xf4 (renewing, life 6).
- **Air pollution:** 0x7e or 0x7f; when the topic is taken back, 0x80.
- **Garbage** with no export deal, by the year and what is invented: 0x76, 0xef, 0xf0, 0xf2, 0xf1; more made
  than handled 0x77 or 0xf8; otherwise 0x78.
- **With an import deal:** 0xf9 or 0xfa. 0xf9 (the garbage problem) names the deal's neighbour (0x10010d59): the
  rule finds the deal (the neighbours' slot 0x90, kind 5), files the topic, gives it %NEIGHBOR% of kind 4 with the
  neighbour's place in the list (0x1001db9f, 0x1000151f, the format at 0x100379d0) and words it again (0x1000299b):
  the headline is taken off the ticker (message 0x82684131) and put on again with the name (0x82684130), between
  0xe3865c7a and 0xc3865c83. It does so at every look while the topic stands, so the headline comes round again
  each month. The name is kept with the topic in the file, as a disaster report's figures are. Both the message and
  the headline ("Hey %NEIGHBOR%! ...") take it; no other adviser text has %NEIGHBOR%.
- **A problem over six months:** 0x70 or 0x6f; solved, 0xf3 (lasting, life 60).
- **Inventions:** see `ADVISER-TICKER-NOTES.md`.

### Transportation (gather `0x10016de2`, rules `0x10017002`)

- **No roads or rails at all:** 0x53.
- **Roads**, by funding and wear (slot 0xc2a499ba): 0x59, 0x5a, 0x5b, 0x5c. No roads: 0x123.
- **Transit** (slot 0xe2a499be): a strike 0x61; 0x5e, 0x5f or 0x60; none 0x124.
- **Rails against roads:** 0x11b or 0x11c.
- **Road traffic:** 0x4f, 0x50 or 0x51, or 0x52 when few trips fail.
- **Trips:** 0x56 when more than a fifth fail.
- **The airport:** 0x62, airport zone tiles held back and no airport standing.
- **Inventions** 99, 100, 135, 272, each taken back once the thing has been built (`0x1000165c`): subway tiles,
  a bus stop, airport zone tiles, highway tiles.

### Utilities (gather `0x10019b78`, rules `0x10019f09`)

- **Deals offered:** 5, 6, 7, 8 (sell or buy power or water, when there is a neighbour and no connection).
- **Power** (slot 0x62a49a83):
  - no plant and not buying 0x10e;
  - buying 0x11;
  - near the limit 9 or 0xf (one at random, unless one is listed);
  - high 0xa or 0x10;
  - middling 0x11; low 0x12, but nothing when the city sells power (`0x1001a188`).
- **Demand over capacity:** 0xe.
- **The grid** (slot 0x23440d97): dark buildings over half the lit ones 0x13 or 0x14; when taken back, 0x15
  (renewing, life 6).
- **Water** (slot 0x22a49afa): 0x16, 0x17 or 0x18, 0x19, 0x1a; dry buildings 0x1b or 0x1c; when taken back,
  0x1d. Every standing building that wants water counts, lived in or not (the water layer marks each where it
  stands, SIMUTIL `0x1000dff3`, `0x1000eea5`).
- **Old plants** 0x100, an old nuclear plant 0xff, old pumps 0x101, old incinerators 0x102.
- **Any other plant that explodes:** 0xb (renewing, life 8, red).

## What the ticker shows

`SC3TickerData.INI` has 212 lines for the adviser table (0x2a4932b8):

| lines | priority | look | showings |
| --- | --- | --- | --- |
| 162 | 3 | green, underlined | 2 |
| 18 (inventions) | 4 | green, underlined | 2 |
| 18 | 2 | red, underlined | 3 |
| 2: 0xce (fired), 0x11d (nuclear plant explodes) | 1 | red, underlined | for ever, until taken back |
| 12: 0x191 to 0x19d | | | no English words |

The 18 red lines are 9, 0xa, 0xb, 0xf, 0x4a, 0x61, 0x65, 0x6a, 0x9f, 0xa7, 0xcd, 0xfe, 0xff, 0x104, 0x10e,
0x10f, 0x118 and 0x128.

- **Topics with no line.** A few topics have a heading and a message but no headline and no line, such as 0x6c,
  0x131 and 0x132. The game files them, and they wait in the adviser's list without a headline. Here they
  are filed and nothing goes on the ticker.
- **Taking back.** A topic taken back takes its headline out of the ticker's queues (`Newscast.remove`). A
  headline shown its last time leaves by the ticker's own rules, whatever its topic does.

## The rules against the game's own lists

Twenty-five of the game's files carry lists with topics on them. A plain topic on a saved list was filed at the
adviser's last look, so the list says what the game's rules made of that city. `checkadvisers` section 10 runs
the rules here on each of the thirteen cities with people as it opens, and compares.

In those thirteen cities the rules file 312 topics that the game has on its lists, and 21 differ (a topic of
the game's the rules do not file, or one of the rules' the game does not have):

| adviser | differ |
| --- | --- |
| Utilities | 12 |
| Health and Education | 1 |
| Public Safety | 2 |
| Environment | 0 |
| City Planner | 1 |
| Transportation | 2 |
| Budget | 3 |

Europolis, Liverpool, Moscow, Sacramento and Seoul agree in whole.

What still differs, all at the margin of a figure and none in a rule:

- **Utilities.** The port's water use runs a little under the game's (Craterville, Madison and Farmsville offer
  to sell water, 0x7, where the game's did not; Frankfurt is at 39.8% against a line at 40%; Mount Herrang's
  power at 39.3% against 40%), Berlin's dry buildings (16 against more than 20), Madrid's water supply (the game
  uses all of its own when short), and Frankfurt's old plants (2 of 6).
- **Health.** Farmsville's 0xad is on the game's list unheard: left from an earlier sitting, not filed by the
  last look.
- **Public Safety.** London's fire cover: the game says 75 to 98%, six stations here cover 30% of the built
  squares. Not explained. The other twelve cities' cover agrees for both services.
- **City Planner.** Farmsville's 0xe0: the game gives a landfill tile code 0x10 when its trip fails, a test not
  built here.
- **Transportation.** Mount Herrang's failed trips (over a fifth in the game, under here).
- **Budget.** The year's estimate against spending in Berlin, London and Madison. The estimate takes the file's
  year so far (`BUDGET-NOTES.md`, "The year so far after a city is opened") and the months left at this month's
  figures, which are the port's simulation's.

The starter towns' lists were left by the game's makers at some earlier state of each town (Transitville's says
the treasury was low; every town's taxes read as 8%, 7%, 8% where the file keeps 7% for all). They are compared
for the welcomes only.

## What a city file keeps of the budget

The budget's record keeps the tax rates and each department's funding (`BUDGET-NOTES.md`, "The record's head"), which
the Budget and Transportation rules read.

## Estimates

Settled from the game's code:

- **The look's cadence**: monthly, and once as a city starts.
- **Pollution** (Environment, City Planner): the eco layer's averages against percentages of the interface's
  most. All thirteen cities' air and water topics agree.
- **Dreariness**: the residential valve's cap.
- **The City Planner's cap reasons**: the game asks itself by mistake; taken as set.
- **Crime and cover**: the crime layer's average; cover by squares.
- **The inventions' life**: 24, 24 and 120.
- **The Budget's year's books**: the budget's own estimates of income and spending.
- **The landfill full** (0xe1): tiles in use and no room on them.

Still estimates:

- **Strike threats.** The game keeps a department's unrest, which the advisers read over 100 and speak of over
  15. Here a department threatens when it is paid under the funding its workers accept. No saved city has a
  strike or a threat on its lists to check against.
- **Traffic.** Road traffic is the average jam over road tiles (the game's own history figure). Rail traffic is
  the same over rail and subway tiles. The failed share is the port's trip count. Twelve of thirteen cities
  agree.
- **Status 0xc** (an empty zoned tile on land too dear for its zone), and the empty-land codes for homes, shops
  and industry, which were read from the airport's `UpdateCell` only.
- **The garbage problem** (the month's garbage not dealt with) and the capacity (landfill, burners, recycling).
- **The landfill's reach.** The game takes garbage on tiles up to 10 from a road; the landfill here stops at 6
  (`sim/utilities/landfill.js`).

## Not built

- **The toxic cloud's months due.** The game draws them between none and twice AverageDurationBetweenOccurrences
  (`SIMDSTR.DLL` 0x10014e93); the port takes the gap itself, for the cloud and for 0x193's likelihood.
