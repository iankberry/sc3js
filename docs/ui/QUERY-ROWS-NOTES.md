# The Query window's rows

What the game's Query window shows beyond the rows every building has, and how its rows are laid out: the rows of
their own for particular buildings, a building's name typed over, the reason for abandonment, Make Historical, and
the scroll bar.

Each fact is marked where it matters: **(code)** read from the game's DLLs, **(file)** for the game's own city files,
**(film)** for the longplays, or **(estimate)**. What the port does beyond the game is marked so.

Code: `src/sim/city-hall/building-figures.js` (the figures, a mixin of `Sim`), `src/query/own-rows.js` (the rows),
`src/query/query.js` (which rows and which name), `src/game/frame/query-layout.js` (`layoutQuery`: the rows' room,
the lines, the bar), `src/game/frame/query-window.js` (the name's field, the bar wired to the rows), `TitleField` and
`ScrollBar` in `src/gameui/controls.js`, `src/city/city-records.js` (`NAMED`, `withName`, `newRecord`),
`src/city/city-writing.js`, `src/sim/growth/developer.js` (the reasons, the historical flag).

Checks: `checkquerybuildings` (about 12 s), `checkquerywords` (about 3 s), `checknames` (about 3 s),
`checkgamequery` (about 5 s), `checkdeveloper.mjs` section 5, `checkquery.mjs`; browser tests `game-query` (a
stadium's window, a name typed over the Berlin stadium's and read back from the written file, the tick, the
scrolling steps) and `query` (salt water in Berlin).

## Rows of their own for particular buildings

The city's rewards, business deals, landmarks, airports, seaports and the castle have rows of their own, with their
**Date Built**; a police station has its donuts and a fire station its Dalmatian; water says **Salt Water**; a
connection says **Connected To**.

### How the game builds these rows (code)

`SIMMISC.DLL` has a class for each kind of special building, registered by a class number through factories
(0x1002a28d to 0x1002a493). A building's occupant record names its class in property 0x73. Each class's query
method adds its rows to the window with `(window +0x4c)(label, value, flag, red)` and then calls its base:

| Base | What it adds |
| --- | --- |
| 0x1000c647, 0x1000cc06 | Date Built (0xf6 / 0xf7), flag 0x100000, only when the building says it has a date (class slot 15) |
| 0x1000a5f0, 0x1000ae77 | Monthly Income (0x118 / 0x119, flag 0x20000, money format), then Date Built |

The window sorts rows by the flag: 0x20000 (a deal's income, an airport's and a seaport's traffic) first,
0x40000 (the building's own) next, 0x100000 (Date Built) last, all under the rows every building has. That is
what the film shows: Longplay #3 part 2, a prison: "Monthly Income $0, License Plates Produced 72,919, Date Built
2/17/1913". Numbers use the formatter's +0x40 (thousands with commas); money its +0x3c.

### The classes and their figures (code)

Counts are the building layer's count of a kind (`+0x60(kind)`); the port counts the occupied buildings of that kind
number (`stats.fams`). "Aura" is the city's, -127 to 127. The month is 0 to 11.

| Class (0x73) | Building | Handler | Rows |
| --- | --- | --- | --- |
| c312514d | Mayor's House | 0x1000d033 | Number of Eggs Thrown = trunc((255 - aura) / 20) |
| 83127391 | City Hall | 0x1000eac4 | Miles of Red Tape = ordinances in force (ordinance layer +0x18) |
| 83127394 | Historic Statue | 0x1000ee41 | Number of Pigeons = count of kind 13000, which takes in every kind under it (below) |
| 03127399 | Space Port | 0x1000f1b9 | Next Shuttle To: text 0x135 + (month + year × 12) mod 10 |
| a312739c | every airport building | 0x1000f49c | ratio = commerce valve's supply / (count of 12310 × 4,000). Air Traffic (0x20000): Light under 0.8, Medium under 1.1, Heavy under 1.5, else Congested in red. On Time Flights (0x20000) = min(98, trunc((aura + 128) / 255 × (1 / ratio) × 100)) "%" |
| a312739f | every seaport building | 0x1000fc5d | ratio by the industry valve (8000) and kind 12330, same words. Barnacles Removed = trunc((1 - (aura + 128) / 255) × ratio × 1,000,000) |
| e31273a4 | Stadium | 0x1001068c | v = trunc((land value at its tile + 128 + aura) / 20). Win - Loss Record "v - (25 - v)"; Season Ticket Holders = v × 2,000. The Team Name row (0x1ad) comes from another of its methods (0x10010522) |
| e31273a7 | Stock Exchange | 0x10010be9 | none: Date Built only ("Shares Traded" and "Hot Stock" are never used) |
| a31273a9 | GigaMall | 0x1000b59a | Avg. Wait for Parking Space = trunc(share aged 65 to 89 × 50 + floor(commerce demand / 500)) Hour(s); Monthly Income |
| 431273ab | Casino Row | 0x1000b947 | Drive-Through Weddings = trunc(pop × share 16 to 22 × (256 - education 16 to 22) × 0.00005); Monthly Income |
| c31273ae | Courthouse | 0x10010d8b | Civil Cases = trunc(pop × workforce education × 0.00005); Criminal Cases = trunc(pop × city crime (crime layer +0x44) × 0.0001) |
| 431273b0 | Medical Research | 0x10011308 | Researchers = trunc(workforce education × count of hospitals (13310) × 0.1) |
| 631274f8 | Science Center | 0x100116b9 | Latest Breakthrough: 0x14b + year mod 11 |
| c31274fc | Performing Arts | 0x100119b3 | Now Appearing: 0x157 + ((month + year × 12) and 7); 0x15d and 0x15e take the city's name |
| c31274ff | Military Base | 0x10011d1f | New Recruits = trunc(life expectancy 18 to 25 × share 18 to 25 × pop × 0.001) |
| 43127501 | Defense Contractor | 0x10012281 | Current Project: 0x140 + year mod 10 |
| 63127504 | Geyser Park | 0x1001257b | Visitors = 250 × (neighbours joined by road + by rail + by highway + by subway + 1) × ((32,767 - air at its tile) div 32,767), so nothing unless the air there is clean; Wild Llama Sightings = zoos (14450) + ponds (14315) |
| 83127506 | Lighthouse | 0x10012b6a | Ships Saved = water towers (12840) × marinas (14430) + seaport buildings / 4 |
| 03127509 | Country Club | 0x10012f4c | Membership Fees (money) = workforce education + (city colleges (13873) + 1) × 379; Gophers = the map's width / 5 (network manager +0xd0) |
| 4312750b | Theme Park | 0x1001349e | Favorite Attraction: 0x160 + year mod 9 |
| e312750e | every landmark | 0x10013928 | Place of Origin: the text the building names (its property 0x7c: the Landmark window's city line) |
| 83167e1d | Toxic Waste Conversion | 0x1000bc91 | Current Conversion Project: 0x16a + year mod 10; Monthly Income |
| 631e53a3 | Prison | 0x1000bef5 | License Plates Produced = trunc(national population (world layer +0x14) × 0.001); Monthly Income |
| 612a9398 | University | 0x10013bef | Most Popular Course: 0x175 + (month + year × 12) mod 10 |
| a366ec90 | Castle | 0x1001408d | Princes Primping = museums; Dragons Dancing = fire stations; Heads a Rolling = jails; Crowns a Glistening = funds / 50,000; Knights a Neighing = police stations; Jesters Joking = zoos |

The parks (2312737e), the zoo (03127388), the ballpark (a312738b) and the marina (4312738e) are in
`docs/systems/PARKS-NOTES.md`.

The neighbours' slots the geyser reads (0xbc, 0xc0, 0xd0, 0xd4 of the layer's vtable at `SIMMISC.DLL`
0x10040bf4) each count the neighbours whose record has a connection of one kind (record +0x88 rail, +0x84 road,
+0x94 highway, +0x98 subway). The air is the pollution layer's slot 22 (`SIMECO.DLL` vtable 0x1001b984, getter
0x10008ddd).

**The statue's pigeons.** `SIMGEOM.DLL`'s building layer counts the kinds listed in `SC3BuildingLayer.ini`
[BUILDING_TRACKING_GROUPS] (13000 is one), and a building adds one to every tracked kind it is or descends from in the
game's tree (0x10003c3b; the count 0x10003d85). So the pigeons are every building of the city's services: police and
fire stations, schools, colleges, hospitals, jails and the rest under 13000. Of the other kinds these rows count, none
has kinds under it.

### Date Built (code, file)

The game shows it when the building has a date (the record's year and day of the year, flag 0x00400000), written
month/day/year. In the shipped cities and starter towns 2,066 of 168,859 buildings are dated: every reward and deal,
and the utilities that wear out; no landmark, park, port building or the castle. So the port dates a reward or a deal
built in it (`DATED_KINDS`, `survey.js` with `dateNew`), and the date is saved with the city.

### The police's donuts and the fire station's Dalmatian (code)

`SIMSERV.DLL` builds those windows a row at a time (row 1 crimes, 2 arrests, 3 rating, 4 upkeep, 5 donuts for
the police at 0x10004dc1; the fire station's Dalmatian is its row 4 at 0x10001a5c, after its upkeep).

- Monthly Donut Consumption = d × 10 with no crimes round the station, d × (11 - crimes × 0.1) under 100, else
  d × 100 / crimes, cut to a whole number; d is the station's distance from the middle of the built-up city (the
  building layer's slot 3, the same middle land value uses), the longer way plus half the shorter.
- Spots on Dalmatian = trunc(land value at the station × 2 / 3).

### Salt Water (code)

`SIMUI.DLL` 0x10010ec8 names water "Salt Water" (0xc3) where the pollution layer's slot 20 (`SIMECO.DLL`
0x10008d90) says the square is salt, bit 30 of its word, else "Fresh Water" (0xc2). That is `sim.saltAt`.

### Connected To (code)

`SIMNTWRK.DLL` 0x1000ceef: a road, rail, highway, power line, pipe or subway piece that is one of the neighbours'
connection tiles gets "Connected To:" (0x54) and the neighbour's name. The neighbour is by the edge: x = 0
neighbour 0, else y = N - 1 neighbour 3, else x = N - 1 neighbour 2, else 1. At the corners this differs from the
rule a connection is counted by (`neighborOf`).

### (Decommissioned) (code, file)

`SIMUI.DLL`'s Query builder (0x10010c39) adds (Decommissioned) (0x1b4) under the name of a building on a tile of the
landfill's zone (17) whose garbage word lacks the bit in use (the pollution layer's slot 0x104, `SIMECO.DLL`
0x100093c5: bit 15). Those are the landfill's heaps on land no longer in use. None of the game's cities has one (1,110
heaps, every one in use); the port clears the bit when a landfill tile loses its use (`garbage-pass.js`).

### (No Access to City)

A power plant, a garbage burner, a recycling center or a paying deal in use whose last trip failed says (No Access to
City) (0x1b8) in place of its age. The trips it rests on (the city's services, utilities, deals, government,
landmarks and ports make trips too, by the game's test of kind) and the addresses are in
`../systems/TRIPS-NOTES.md`.

### A subway station's Service Quality (code)

Service Quality (0x181), from `SimTransit.dll` 0x1000cd1d: "Poor" (0x185) while the traffic layer's state byte +0x108
is 1, the transit workers' strike; else by the station's byte +0x3c (Poor under 40, Fair under 80, Good under 100,
Excellent from 100). That byte is set to 100 when the station is made (0x1000ca1d) and no code of the game's writes it
again, nor is it saved, so a station that runs is "Excellent".

### What the game's table has and nothing uses (code)

No code of the game asks for these Query texts, so the page does not show them either: Shares Traded and Hot Stock
(0x114 to 0x117), Still Standing (0x35), Apples for the Teacher (0xbf), Mummies (0xe2), Connected To Coast (0x66),
Connected to Fresh Water (0x19f), the treatment plant's Treatment Capacity labels (0x1a2, 0x1a3, 0x1a5; the game's
treatment plant uses the pump's Water Capacity labels, as the page does). Found by searching every module of the
game for the text's number pushed beside the Query table's group.

### Estimates

- **Counts.** The building layer's count of a kind is taken as the buildings lived in of that kind (`stats.fams`);
  when the game's count adds a building (built, or only when finished) was not read.
- **Education and life expectancy of an age band** are the port's means of those ages, rounded to whole points,
  as the workforce's education is.
- **An airport with no commerce supply** has a ratio of 0; the game would divide by it and show a meaningless
  percentage. The page shows 98%.
- **The neighbour's name** for a connection tile is asked whichever of its kinds is connected; the game asks one
  network chosen by the piece's flags.

## A building's name typed over

In the game the name at the top of a building's Query window is a field: what is typed there is the building's name
from then on. Longplay #3 ends with a small park renamed "Thanks for watching!" (part 34, 11:16 to 11:29, typed letter
by letter). The game page does the same.

### What the game keeps

- **Where the name is kept (code, file).** A building's record in the city file has a name of its own when its flags
  have bit 0x00200000: after the record's first six words, a length of 32 bits and the letters, one byte each
  (`SAVED-CITY-NOTES.md` has the layout). In `SIMGEOM.DLL` the building keeps it as a string at +0x24; its setter (vtable
  0x1002b058, slot 0x19c, 0x1001de7e) sets the flag (`or byte [esi+0xa], 0x20` at 0x1001de94) and assigns the string,
  with no test of what kind of building it is; its getter (slot 0x198, 0x1001de5b) gives the string when slot 0x4c
  says the building has one. The writer and reader test the same bit (0x1001e298, 0x1001e58c).
- **The game's own cities carry 53 names (file),** every one on a building placed by the player, none on a zoned
  one: parks, playgrounds, ponds, fountains, ballparks and zoos ("Beyer Park", "Steve Lucal Community Ballpark",
  "The Pond of Bliss", "SimSox Ballpark"), a city hall ("Atkinson Bldg. - City Hall"), a courthouse, the mayor's
  house ("Casa de Marazzani"), a marina, the statue ("W.W. "Living Legend" Memorial"), the shuttle in Europolis,
  Seoul's country clubs. Farmsville has 11, Mount Herrang 15, the starter towns 18. The window takes the
  building's own name first, as the game's getter does, and the game's table of names after.
- **Which buildings take a name (estimate).** The window that calls the setter was not found: no module read
  (`SC3U.exe` and every `SIM*.DLL`) calls slot 0x19c on a building, so the Query window reaches it some other way
  (a message to the building, or code in a module not read). The setter itself refuses no kind, so the page lets
  every building's name be typed over, zoned ones too. The game's files only show that the makers named placed
  buildings; a zoned building that is rebuilt loses its name with its record, in the game as here.
- **How many letters (estimate):** 127, as the New City window's names (`NAME_MOST`).
- **A name cleared (estimate):** a building whose name is typed away to nothing keeps none (its record's flag is
  cleared on saving), so after the city is opened again the window shows the game's name for it. While the window
  is open it shows the empty field, so the letters can be typed in again.

### How the page does it

- **The field.** For a building, the name's place in the window is a `TitleField`: drawn as the window's words in
  MAIN10 with no frame (the film shows none), cut into lines as the name was, the caret after the last letter
  while it has the keys. A click there gives it the keys; Backspace takes a letter away; Enter puts the name down
  (the keys leave the field). Pasting works as in every field of the page (the port's). Trees, roads, water and land
  keep a plain name (they are no buildings, and the game's files name none of them).
- **Typing.** Each letter becomes the building's name at once (`building.name`), the city is marked unsaved, and
  the window is laid out again from what `query.js` says, so a name that grows to two lines moves the rows down.
  The field keeps the keys through that.
- **Saving.** A building made in the port is written with its name (`newRecord`). A building read from the file is
  written as the file had it, with the name put in place of the old one where it changed (`withName`): the flag set or
  cleared and the name's bytes swapped; the rest of the record is left as it was. A building's st word is found by
  the place the reader kept (`stAt`), not by the name's length, so a name changed on a building that a disaster then
  wrecks still writes the right word (`disasters/wreck.js`).
- **`checknames`** counts the names in the game's files (53), then in three cities types a long name with a letter
  past ASCII over the first building's, a one-letter name over another, clears a name the file had, adds a building
  made in the port with a name, writes the city, reads it back and checks every name and flag, that the rest of every
  record is unchanged, and that a second write keeps the names.

## The reason for abandonment

**Where the game keeps it (code).** Each zone developer answers with a number when it has looked at a tile
(residential SIMRCI.DLL 0x10028f12, commercial 0x1000fd53, industrial 0x10017fc0; airport 0x10004784, seaport
0x1002ca1f). The zone layer's tick (0x1003372a) writes an answer of 1 to 18 into a grid of a byte a tile (the layer's
+0x18c); 0 leaves the byte as it was. The grid is made, cleared and freed and never read or written by the save code,
so **a city opened from a file has no reasons**, in the game as here. `sim/growth/developer.js` keeps it as `zoneWhy`
(`whyAt`), new for every opened city.

**The numbers** (`sim/growth/developer.js` `WHY`), and when each developer answers with them:

| | Abandonment (heading 0x2c1) | | Empty zone (heading 0x2c2) |
|---|---|---|---|
| 1 | radiation (0x2cb) | 9 | zone is too small (0x2cc): an airport where no rule took the tile |
| 2 | land value too low (0x2c3) | 10 | radiation (0x2cb) |
| 3 | lack of demand (0x2c7) | 11 | no demand for low land value (0x2cd) |
| 4 | no power (0x2c8) | 12 | no demand for high land value (0x2ce); industry also where no class fits |
| 5 | no water (0x2c9) | 13 | lack of demand (0x2c7) |
| 6 | poor transportation (0x2ca) | 14 | no power (0x2c8) |
| 7 | pollution too high (0x2c4): a farm | 15 | no water (0x2c9) |
| 8 | "Lack of chocolate sprinkles" (0x2c5) | 16 | poor transportation (0x2ca) |
| | | 17 | not on the coast (0x2cf): a seaport where no rule took the tile |
| | | 18 | "Planets not aligned" (0x2d1): homes or shops where no class fits, water or not |

The texts are in SEStringsUI, not among the Query texts; `assets.js` reads that table (`assets.uiText`, listed in
`game-files.json`).

- Empty land: demand below nothing 13; demand nothing or all met, no answer; then radiation 10, power 14, road 16,
  land value under the zone's lowest 11 or over its highest 12, no class 15 (no water) or 18 (12 for industry). A lot
  begun answers nothing.
- A standing building, at its first tile only: the abandonment rules (a) to (d) answer 1, then 4, 5 or 6 by what was
  missing (power first, then water for a class above density 1, else the road or the trip), 7, 3 and 2. A building
  under construction or abandoned answers nothing; so does a building that was not abandoned this look.
- Ports: radiation 10, power 14, road 16, water 15, then 9 or 17 when no rule takes the tile. **Beyond the game:**
  the port build asks for flat dry land before it tries a rule; such a tile is counted as the rules failing.

**The row** (SIMRCI.DLL 0x10035137, id 0x45e5f4d6, right after the zone's row): only on a zoned tile; not under a
building that is not abandoned; the reason by the table at 0x100353c5. Where the tile holds no reason, an abandoned
building gets 8 ("Lack of chocolate sprinkles") and empty land "Planets not aligned". The window asks at the
building's first tile (its position), as the game's does.

**What that means in play (code).** A reason is written only at the look that abandons a building: the developer
answers nothing for a building that is already abandoned (state 2 goes straight to the return at 0x1002956f with the
answer still 0), and the grid is not in the city file. So a building that was abandoned before the city was opened
says "Lack of chocolate sprinkles" for as long as it stays abandoned, not only until the next look; it gets a real
reason only if it is lived in again and abandoned again. A building abandoned while the city is open says the real
reason. Opening a city again starts with no reasons. This is read from the code, not seen in the running game: no
film or picture shows the row.

**Beyond the game: the page remembers them.** A city saved or autosaved in the browser's library keeps the grid
beside its file (`sim.whyKept`, `game/files/library.js` `beyondNow`, `CITY-LIBRARY-NOTES.md`), and opening it again
(Resume included) gives it back (`sim.whyRestored`), so a building abandoned in an earlier sitting still says why. The
city file is written as the game writes it, so the game's own cities, a file exported from the library and a file
brought in start with none, as in the game. Not built: working out a likely reason for a building a file already holds
abandoned.

**Beyond the game: a reason goes stale.** In the game a reason stays until a later look writes another, whatever
happens to the tile in between: in a test city a clean industry tile said "Pollution levels are too high" under clean
air, because a farm had been taken away there for foul air before the tile was tagged clean, and a clean tile that
finds no lot answers nothing. In the port (`sim/growth/developer.js` `setWhy`, `whyAt`, `whySwept`):
- a reason is kept with the tile's zone code and tag as they were when it was written (`whyStamp`: the tag as the
  city keeps it, so switching the extension off or on changes nothing); a tile zoned again, dezoned or tagged shows
  no reason at once, and on the next day the old reason is cleared for good, so zoning the tile back does not bring
  it back (a change taken back with Undo before the day turns leaves it, as the tile is as it was);
- every tile of a building begun (`placeBuilding`) forgets its reason: the reason its land stood empty, or the one
  its abandoned predecessor was left with. It gets a new one only if the new building is abandoned in its turn;
- the page's library keeps only reasons still fresh (`whyKept`), and reasons given back belong to the city as opened.
Ports write theirs the same way (`sim/transport/ports.js`).

**The port's layout.** No film shows the row. A value too wide for the window runs on to a second line under itself,
and where that leaves more lines than the window's room holds, the rows scroll (below). `checkgamequery.mjs` counts
them: 343 of 7,866 different windows in three cities.

## Make Historical

**The flag (code, file)** is bit 0x200 of the building's st word (SIMGEOM.DLL: the building's +0x1c, set and tested by
vt+0x50, +0x54, +0x58). The Query window's tick sets or clears it (0x100245ca). The building rows end with the tick
whatever the state (0x10024603), so an abandoned building has it too. The game's own cities carry it (Farmsville 440,
London 24, eight of them abandoned, Madison 8, Sacramento 15).

**What it does** (code, all read, nothing estimated):
- The zone developers never rebuild one for a richer or denser class or for no reason (0x1002943b, 0x10029480). It may
  still be abandoned by rules (a) to (d); people move back into it as it stands (0x10029315), not into a new class.
  An abandoned or half-built one of a class the zone no longer builds is not cleared.
- A historical farm is not taken away for radiation, foul air or water, or land too cheap (no reason is written).
- A lot never takes in a historical building's tile (0x10033435).
- The bulldozer leaves it (SIMGEOM 0x10013ddf refuses the removal while the bit is set): it must be unticked first.
  In the port `Editor.stays` covers it with the landfill's heaps.

**Saving.** A record the file had (`recordStart`) is written back as it was, with the st word written as it is now at
the place the reader noted (`stAt` in `city/city.js`), so a tick on a long record (a named building with figures) is
kept too.

**Which buildings have the tick and Replace** follow the film: zoned buildings, not placed ones. Replace is switched
off: it belongs to Customize Your City.

## The scroll bar

The game keeps its Query window at one of three sizes. When a building has more rows than that size holds, the rows
scroll beside a scroll bar. Longplay #1 shows this for a hospital, a college and a school, each with Replace. The page
keeps the game's size and scrolls as the game does.

### The rows' room (code)

`SIMUI.DLL` 0x10062454 sets the rows' room at +0x3c to +0x48 in the window's object:
- **Left:** 20. Where the picture is beside the rows, 23 right of the picture's room (138).
- **Top:** 10 under the name's room, or 10 under the status line's when there is one. That is 188 with a picture
  above and 70 without.
- **Right:** 8 short of the window's right edge.
- **Bottom:** 40 above the window's bottom edge.

The window's object hands that room to each of its sets of rows (the list at +0x10c) and to the object at +0x100,
through slot 0x28 (0x10063945 to 0x100639d4). The name's and status's rooms come from the routines next to it
(0x100623f5).

### Replace (code)

0x10062947 finds Replace (child 0x22ba0121), gives it its words (SEStringsUI 0x12c) and puts it 16 in from the
left. Its top is 5 above the window's bottom less the button's height, so 38 up. That matches the film.

### The bar (film)

The bar was measured on Longplay #1's crops. The hospital is part 8; the college, school and a second hospital are
part 10. All four are 308 x 395 and measure the same:
- 16 wide, at x 285 to 300, so its right edge is on the room's.
- From the room's top (188) to its bottom (354), 167 tall.
- The arrows are the kit's scroll pieces (`0xe2b99e01`), at the top and the bottom.
- The thumb is 16 tall, under the up arrow at the first line.
- The track between is the title's blue with a line etched down its middle.

### Where things sit with the bar (film)

- **Values:** they start at 150 with the bar and at 160 without it (the jail and the car factory have no bar). So
  the labels run on to second lines sooner: "Number of Doctors" / "(Systemwide):".
- **Rows shown:** 11, with capitals from 192, 14 apart. The last one shown, at 332, is whole. Nothing is drawn under
  it down to Replace.
- **Replace and the Make Historical tick box:** they stay where they were, below the rows, not among them.

### Lines left empty (film)

The hospital's doctors follow its Funding Cost with no empty line between them. Its general rows (Elevation,
Powered, Watered) do have one before Funding Cost. The college has an empty line between its grade and its Funding
Cost, which is out of sight. So a line is left empty where the rows go on to a later group, and not where they go
back to an earlier one. A hospital's window is the only kind on film that goes back.

### How the page does it

`layoutQuery` lays out the rows' lines without the bar first. If there are more lines than the room holds (its
`fits`), it lays them out again with the bar: values 10 further left, and wrapped 2 short of the bar.

Each row's text carries its `line`. The window shows lines `top` to `top + fits - 1` and moves each text up by
`top` lines. Rows outside that range are hidden, so tests and the desk's tree see only what is shown.

The bar's rectangle reaches left over the rows, so the wheel scrolls over them. A press there does nothing. The place
scrolled to is kept while the clock lays the window out again. It goes back to the top for another tile.

Every window keeps the game's size. Of the 7,866 different windows `checkgamequery` lays out in three cities, 364
take the bar:
- 12 by Replace on a placed building, as on film;
- 343 by a long reason for abandonment, which runs on under itself (the port's, above);
- 9 water buildings with "(Aging)" under the name, whose status line moves the room's top down 20, by the rows'
  room the code gives.

### Estimates

- **How far the rows reach when Replace stands over them:** with Replace and the tick box together, Replace is 58
  up, inside the room. The rows end 2 above it, as they end 2 above Replace alone. The game's code for this case
  was not read, and no film shows one with a bar.
- **How the bar scrolls:** an arrow moves the rows a line; a press on the track moves them a page (the lines shown);
  the wheel moves them its steps; the thumb moves them where it is dragged. The film shows the bar only at the top.
  The game's list control was not read.
- **Where the thumb travels:** from under the up arrow to over the down arrow, in proportion to the lines scrolled
  past.
