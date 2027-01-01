# What is left to finish the game

What the port still lacks, by area: what is not built, and what is built on estimates or with known gaps. Everything
not listed here is built as the game does it. The subject notes give the detail of each item; their own "Not built"
lists can lag behind, and this page is the one to go by.

**Keep this page up to date.** A change that builds, fixes or settles an item here updates this page in the same
change: take the item out, or cut it down to what is still left, and add anything new that is found missing. The
table under "In short" goes with it.

## How the list is made

- **The toolbar.** Every button of the tree in the game's `MenuItem.INI` (the nine root buttons, the 54 under them
  and the 46 in the lists of the third level) against what the page wires (`game/frame/tools.js` `TOOL_FOR`, and every
  `onCommand` in `src/game/`).
- **The keys.** The 114 commands of the game's shortcut table (`SIMSPR.DLL` 0x10049a80, listed in
  `docs/ui/FRAME-NOTES.md`, "The keys") against `game/keys.js`.
- **The settings.** Every section and named key of the 51 settings files in `SYS.PAK` looked for in `src`. What
  nothing reads is down to the makers' own files (`default.ini`, `test.ini`, `testsettings.ini`), a few advisers'
  thresholds the game's own code does not ask for, and nine of SimTune's figures.
- **The game's layers.** The list of the city's layers (each a class of the game's) against the port's parts: each
  has a counterpart.
- **The game's words.** The window, toolbar, message and Query text tables read through for windows, rows and
  questions the page never shows; the longplays' indexes searched where a text had no user.
- **The notes.** Every "Not built", "Estimates" and "Open questions" section under `docs/`, each item looked for in
  the code.

Each item says where it is confirmed: **(code)** the code was read for it; **(notes)** it is from a note and nothing
in the code contradicts it; **(film)** a recording shows it.

**Sizes** are guesses: **S** a few hours, **M** about a day, **L** several days, **XL** a project of its own.

## In short

- Every button of the toolbar's tree does what the game does, and every key of the game's list is wired but three
  of the makers' own.
- **Not proved against the real game:** no city saved by the port has been opened in the original. That is the one
  check that would show whether the files the port writes are whole (3.3). What can be checked without the game is
  (`checkroundtrip`, [`ROUND-TRIP-NOTES.md`](ROUND-TRIP-NOTES.md)).
- Left out on purpose: the intro film, SimCity 2000 cities, the Building Architect, the Scenario Creator,
  multiplayer chat and the web exchange.

| Area | Not built | Built on estimates or with known gaps | Biggest piece |
| --- | --- | --- | --- |
| Toolbar and keys | 3 makers' keys; the top edge scrolling in full screen | 2 keys' meaning, the scroll's pace | S |
| Windows and screens | the intro film, SimCity 2000 cities (both left out); 3 makers' cheats | small estimates in about a dozen windows | S each |
| Ticker, advisers, petitioners | none | a few | none |
| Simulation | a few loose ends on the map | about 60 estimates | M (the diagonal drag behind the odd tees) |
| Saving | fires burning (on purpose) | saved city never opened in the game; a few figures of buildings made here | the round trip in the game (S, needs the game) |
| Sound | two windows' clicks | levels by ear, the horn's echo | S |
| Beyond the game | writing back over a file on disk | the speed of a big city's day | M |

## 1. The toolbar and the keys

### The toolbar (code)

Every button of `MenuItem.INI`'s tree is live: Landscape, Zone, Transportation, Utilities, Civic, Meet (`0x724a82d0`,
the Meet window), Adjust & Review with **Scenario Status** (`0x844587ae`, live in a scenario), Settings with **Load
Scenario** (`0x610438a4` with `0xa42c7725`, the Load window in its scenario mode), and Emergency. The main menu's Play
Scenario opens Load Scenario and its maker's sign rolls the credits. The globe at the top of the demand meter
(`0x52fb06f0`) is the game's **Visit SimCity Exchange** (button `0x7d1`, tip SEStringsUI `0x190`): it asks with the
game's words and opens the game's long-gone address in a new tab.

| What | State | Size |
| --- | --- | --- |
| Visit SimCity Exchange | Estimate: the language's spelling in the address. | S |

### The keys (code)

`game/keys.js` wires every command of the game's table but these:

| Command | What | Size |
| --- | --- | --- |
| 113, 114 (Ctrl + Shift + A, S) | ask the game's frame for an object and call it; the makers' own, not followed | S to read, if ever |
| 115 | flips a flag of the view that no drawing was found to read | S to read, if ever |

32 has no work in the table. A browser keeps some keys for itself (Ctrl + N, T, W and Q in Chrome), so New City,
Load Terrain, Neighbors and Exit by those letters reach the page only where the browser lets them; their other keys
(F5, F7, the toolbar) work. Estimates: which way Page Up and Page Down turn the map (43, 44), and that G is the grid
(63).

### Scrolling (code)

The game's own scrolling is built (`game/input.js`): the right button held scrolls from the anchor, with the early
mover pointer inside 24 game pixels, the pan arrows beyond, half the distance a step at most 80, and a right click
that does not move centres. The left drag of the port's own stays beside it.

| What | State | Size |
| --- | --- | --- |
| The time between steps | Estimate: 50 ms (the game steps on its own clock). | S |
| The top edge in full screen | Not built: the pointer held by the page so that the top edge scrolls (the browser's bar comes down there). | S |

## 2. Windows and screens

| Window or screen | What is missing or uncertain | Confirmed | Size |
| --- | --- | --- | --- |
| Main menu | **The intro film**: not built, left out (TGQ, needs a decoder of its own). The farm picture seen while a city starts on film is not the game's own (a file the registry can name; none in the game's install), so nothing to build. The credits' estimates: what ends them, the line's height, smooth fades, the sound (`CREDITS-NOTES.md`). | code | film L, left out |
| SimCity 2000 cities | The manual says Load City reads them. Not built, left out. | code | L, left out |
| Meet | Estimates: where it first opens (the middle, as the other advisers' windows), the small arrow's shape in its list, and that a petitioner's headline still comes back each month while they wait (`MEET-NOTES.md`). | code | S |
| Scenario windows | Estimates: a stock presenter's face and name (the petitioners' faces by number), the words' colours and fonts (by the film) (`SCENARIO-NOTES.md`). | code, film | S |
| Graphs and Charts | Estimates: the pie's shading, the colours within a few steps (frames of a video) (`HISTORY-NOTES.md`). On the viewer, the Budget window's plain chart of the residents by age stands in for the game's charts. | code | S |
| New City | Starter Town Options and Real City Terrain Options: estimates of the titles (texts 0x2d9, 0x2da, named by no code read) and the X back to the Load window (`NEW-CITY-NOTES.md`). | code | S |
| Query | Estimates: how far the rows reach when Replace and the tick box are both there, how the scroll bar steps (`QUERY-ROWS-NOTES.md`); a name typed over is taken by every building, at most 127 letters (the window's call to the setter was not found; the setter refuses none) (`QUERY-ROWS-NOTES.md`). Beyond the game: a reason too long runs on under itself, the page keeps the reasons with the cities it saves (the game forgets them), and a reason is forgotten when its tile is zoned again or tagged or a building starts on it (`QUERY-ROWS-NOTES.md`). | code, film | S |
| Budget | Estimate: whether the game greys a department's question mark with no topic (`BUDGET-NOTES.md`). | code | S |
| Neighbors Map | Colours from the manual's grey picture (`NEIGHBORS-NOTES.md`). | code | S |
| Business Deals | No picture of the window anywhere (`LOANS-NOTES.md`). | notes | S |
| Loans | Estimates: where it opens, the amount reset to $5,000 (`LOANS-NOTES.md`). | notes | S |
| Ordinances, Snapshots, Preferences, City Options, Load, Save As, the five building windows, the Emergency menu, View City Layers, the data maps | Small estimates in their notes (sizes, colours, defaults). Preferences are kept by the browser, not with each city as the manual says (where a file keeps them was not found). The Water Tower's and Desalinization Plant's figures in their window are not on film. | notes | S each |
| The cheat box | Not built: "Load terrain" (a file by name, which a page cannot open), "traffic lights" and "tuneup" (the makers' tools). Estimates: nothing a cheat sets is saved, each city starts with none, the box's picture drawn as a frame, Salt on's test for water (`CHEATS-NOTES.md`). | code | none planned |
| Texts nothing shows | 0x17e, 0x1b0 to 0x1b2, 0x1cd, 0x186, 0x1bc, 0x1bd, 0x125, 0x126 of the window table are loaded by no module of the game: the makers' leftovers, not built (`NETWORK-ENDS-NOTES.md`). | code | none |

### The ticker (code, and the game's tables)

Every headline the game's code sends is built. Most of the table is never sent by the game: population milestones,
firsts of highway, rail and subway, the economy, taxes, "Game Saved" and the 43 jokes while paused have words and
ticker lines but no code that posts them, here or in the game.

Estimates: only the clock at speed 0 counts as paused; a kept line already crossing the strip finishes its way. The
red headlines of an emergency (`EMERGENCY-NOTES.md`): the fires are one emergency, of the kind where the first began;
each storm counts from when the port holds the clock for it. A scenario's ticker lines are drawn in the colours its
file gives; that they match the game is not yet checked against the recordings (`SCENARIO-NOTES.md`).

## 3. The simulation

### 3.1 Not built

| What | Notes | Confirmed | Size |
| --- | --- | --- | --- |
| **Networks** | The saved cities' odd tees (12 tiles of subway where a diagonal meets a tee) are kept as read, not laid: the game's diagonal drag writes them by a path of its own (0x1000abde), not read. What the game's bulldozer leaves under a lane over a road, a railway or a power line (`NETWORK-ENDS-NOTES.md`, `HIGHWAY-NOTES.md`). | code | M, S |
| **Moving parts** | A part starts again from its first step when the view is turned or zoomed; the game's own way is not known (the code that runs the scripts was not found; `MOVING-PARTS-NOTES.md`). | notes | S |

### 3.2 Built, but on estimates or with known gaps

The ones most likely to show in play first. The full lists are in each note's "Estimates" section.

| What | The estimate | Size to settle |
| --- | --- | --- |
| **The history's figures and the power books** | The figures are the port's own simulation's, so where one rests on an estimate (land value, pollution) its history drifts from what the game would keep; a saved city's own history is kept as read. The power ring's month is filled from each plant's load at the month's turn (the game adds to it during the month) (`HISTORY-NOTES.md`). | S |
| **Pollution's and the maps' passes** | Air, water, garbage, land value, crime and the aura are the game's kept maps worked a share of the squares a day (`LAND-VALUE-NOTES.md`, `PARKS-NOTES.md`, `SERVICES-NOTES.md`, `GARBAGE-NOTES.md`, "From the game's code"). Estimates: what waits in the landfill and its free room after a city is opened (the file keeps both; where was not found), the landfill's start in a city read from a file (one start each, worked out from what its tiles hold), the bounds on the landfill's room, the litter marks following the tile the day it changes rather than at the developer's visit. The sums a square is moved toward are counted afresh every fifth day, not kept up as things are built; the plants' month and the treatment plants' share turn with the calendar, not with the list's end. | S |
| **Land value: what still differs** | With the game's own saved crime 73 squares in 100 are within 2 points of the game's map; with the port's crime 40 in 100 (a city opened here starts from the crime the game saved). Madrid's crime is about 5 points under the game's in its built-up parts, not explained (`SERVICES-NOTES.md`). Hilly maps fit poorly for a reason not found (London, Mount Herrang, Top of the World; the hill height read again and found the same as the page's). The average's history after the map is not written to the file. The game keeps the city's average in a byte without a cap (a true 259 is kept and taxed as 3); the port stops at 255, a choice of the port's (`LAND-VALUE-NOTES.md`). | M |
| **The year's turn** | What relief counts for a network piece (its network's price, as the game's pieces have none of their own), radiation and toxic abandonment counting nothing, the fired window's words in MAIN9 navy and its message scrolling, Hard's loan as one loan of $10,000 (`YEAR-END-NOTES.md`). | S |
| **Disasters** | One tick of half a second for every disaster, the clock held for at most eight minutes, the locusts' length fitted to one video, the whirlpool's site rule. The toxic cloud's months due: the game draws them between none and twice the gap (`SIMDSTR.DLL` 0x10014e93), the port takes the gap (`ADVISER-TOPICS-NOTES.md`). The parades' estimates: `PARADE-NOTES.md`. | S each |
| **Services and residents** | A school or hospital on strike works twenty times as well, as the game's code has it (`RESIDENT-NOTES.md`, "Oddities"). Madrid's patients are 9% short of the game's. | none |
| **Ordinances** | The homeless shelters' trigger (the game's figure is read from an object not identified), the unit of `[OrdinanceEffects]`, education and health applied to the port's own measures (`ORDINANCE-RULES-NOTES.md`). | S to M |
| **Traffic and street life** | How long a person stays (a walk of 40 pieces at most), the people's box taken as the cars', people part of the way through their scripts when the streets first fill, the readings of "has track" and of water, a train's units coming out one behind the other, the boats' headings on the port's axes (`STREET-LIFE-NOTES.md`); the game's drawing order for craft not read, and ships and boats going round towers, pillars, pylons and piers, which the game's sail through (`PORTS-NOTES.md`); lanes that end a tile short, slopes not slowing cars; how often the cars' producer takes its turn (`STREET-CARS-NOTES.md`). The game counts the traffic again weekly, the page every second, which agree in practice. The traffic hum's figure is read (half the cars wanted); its scale is set by ear. | M |
| **Power and water** | That a building's power byte is its property 0xc9 (a reading), why half-built and abandoned buildings ask for no power (the saved purchases say so, the code was not read), how bought power is shared with a grid's plants, and the last word of a dry round (`POWER-GRID-NOTES.md`, `WATER-SHARING-NOTES.md`). | S |
| **Inventions** | What a saved city was already given is not read from the file (the game does the same for a city it opens) (`INVENTION-NOTES.md`). | S |
| **Rewards and petitioners** | Asking again 365 days after a no; deals pay only with power and water. Which object some petition tests read where only the call is seen (industry's demand, the planner's built tiles, the Utilities adviser's water figures, the deal's months), the unrest that brings a strike threat, a neighbour's offer keeping its terms while it stands, the toxic dump's protest yes ending only the money (`PETITIONS-NOTES.md`). | S |
| **Neighbours** | The bulldozer's stroke over connections is cleared once every connection in it has been answered, and only what goes is paid for (`NEIGHBOR-NOTES.md`). | S |
| **Zone developer** | Short of power; industry's richer and denser pickers (taken to keep to the group) (`ZONE-DEVELOPER-NOTES.md`). | M |
| **Fire** | Flammability's neighbours (a 90 that reads Medium), ashes never rebuilt, corners counting as touching (`FIRE-NOTES.md`). | S |
| **Query words** | 13 m a step of height; the bounds between words for land value, pollution and flammability. | S |
| **Highways** | Prices of ramps and connections, the bulldozer at a crossing, which tiles a drag covers, what stops the two tiles behind a ramp, the avenue's direction under a highway. The game's Highway tool lays straight lines only; the page also lays them diagonally, beyond the game, and a diagonal takes no bridge, tunnel or on-ramp (`HIGHWAY-NOTES.md`). | S |
| **Scenarios** | The stock presenters' faces and names, a scripted riot's start, the state record's byte sizes (no file the game saved in a scenario to compare), `EnableDisableBusinessDeal` and `EnableDisableDisasters` kept but read by nothing, and with `DisableNewNeighborDeals` not saved (the game keeps them in other layers' records) (`SCENARIO-NOTES.md`). | S |
| **Customize Your City** | A building put on from a `.bld` is drawn from the file's one picture: as large as `BAT.DAT`'s in the first view and covering 98% of it; the other views are that picture, turned over for two of them (`CUSTOMIZE-NOTES.md`). The list of buildings is kept in the browser, as a page may not write `BAT.DAT`. Touches nothing in the simulation. | S |
| **Weather and the sky** | The layer on the monthly list by its list number; the view's time taken as microseconds; the game's frame rate for the rain's chance to move; which turn of the view is the game's turn 2 for the bolt's side; the switch and flag the strike asks (taken as disasters on, a building); clouds moving while hidden; the end of the flocks' timer sum and their leaving the map; the shadows' pictures (0xfffc1200, by their shape) (`WEATHER-NOTES.md`). | S |

### 3.3 Saving

| What | State | Size |
| --- | --- | --- |
| **The round trip through the original game** | No city saved by the port has been opened in the game. Left: open a port file in SimCity 3000 (a played city and a new one), play, save there, and open it in the port; with it, whether a file with the port's extension record opens in the game (`EXTENSIONS-NOTES.md`). Needs the game running (`ROUND-TRIP-NOTES.md`, "What still needs the game"). | S |
| Not written | Fires burning (SIMDSTR records tied to the map's objects, none in a bundled city: left out so as not to write one wrong); the station figures the port does not understand (written back unchanged). The preferences are the program's, not a city's. | S |
| Estimated | For buildings made here: the argument of a petition that is not a neighbour deal (0), the waste-to-energy plant's extra keys, other families' own figures (schools, jails, stations). Transit strikes (the port's estimate, no record known). | S each |

## 4. Sound

Not built (`SOUND-NOTES.md`, `WINDOW-SOUNDS-NOTES.md`): the tips window's clicks (its code not found), and the main
menu sounds as a button comes up rather than as it goes down. S.

Estimates to settle by ear: the slider starting points (music 60, effects 60, ambience 40), how far left or right a
sound pans, the traffic figure's scale, at what loudness a siren and a horn are heard, and the horn's effect (the
stone corridor reverberation on half the horns, an estimate of the sound card's effect). All S.

## 5. Beyond the game

- **Speed.** The slowest checks spend their time in the game's own code (`docs/dev/TESTING.md`): the power spread in
  `Sim.survey`, curve fitting, RefPack compression on save. Making these faster speeds up the page in big cities as
  well: at the fastest speed a day is worked out in a frame of its own, so a day's own length is what the page stops
  for. A day in London is about 70 ms on one core, a trip day (four Mondays a month) about 150 ms more; the survey
  and the traffic's trips are most of it. S to M, if wanted.
- **The city library** (`CITY-LIBRARY-NOTES.md`): the settings window's Saved cities page lists it, opens, exports,
  deletes and brings in cities. Writing back over a file on disk where Chrome allows it is not built; renaming a city
  of the library without opening it is not built (rename it in City Options and save). S each.
- **The game from its installer** (`GAME-FILES-NOTES.md`): both pages take GOG's installer in place of a folder.
  Tried on one installer; not read: an installer with a password, bzip2-packed chunks, Inno Setup before 5.5. S each,
  if one turns up.
- **Extensions** (`EXTENSIONS-NOTES.md`): pieces beyond the game, each off until switched on in the settings
  window's "Beyond the game" page. With all of them off the page plays and saves as the game does. A city opened
  on the game page with clean industry or farm zones in its record switches that extension on and says so. Undo
  and redo on the game page are one of them, taking back a tool's change alone while the clock runs. Left: opening
  a file with them in the game (3.3).
- **Cities saved with sc3kre's mods** (`SAVED-CITY-NOTES.md`, `REWARDS-NOTES.md`): the mods' record of building
  styles and the landmark locks' entries in the rewards record are read past and written back as they came
  (`checkmodsaves`). Not tried on a city the modded game saved. S.
- **Maps larger than the game's** (`BIG-MAPS-NOTES.md`): cities of 512 to 1,024 tiles a side, which sc3kre's
  `sc3bigcity` and Te Tāone 3000 make, open, draw, play and save, and New City Options makes one with "Larger
  maps" switched on (`checkbigmaps`, `game-bigmaps`). Left: a city written here opened in the changed game, and one
  of theirs with something built past tile 255 read here (S each, with such a file); how a full city of that size
  plays (not measured); a zoom that shows the whole of such a map (M).
- **Not counted here:** the Building Architect (`Baapp.exe`, `BACustom`, `BARender`) and the Scenario Creator
  (`ScenarioCreator`) are programs beside the game, not parts of it (`docs/ui/INTERFACE-NOTES.md`). Customize Your City reads
  what the first one makes. A native Mac app is not planned.
