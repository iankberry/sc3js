# Fire

Fire is readable from end to end. How a fire grows, shrinks, spreads and dies, where one starts, what protects a
tile and how readily a thing burns were read from the game's code, with the numbers of its settings files. Every
saved city keeps the game's own flammability map, and the rule here gives the saved number for 99 of 100 buildings
in 21 of the 25 files that have enough buildings to tell. What is the port's own is the timing (how long a tick
lasts, and how long the game holds its clock) and a few choices about what the page shows.

Elsewhere: what the game's streets do in an emergency (people run, emergency vehicles) in
[`FIRE-ENGINES-NOTES.md`](FIRE-ENGINES-NOTES.md); the fire crews, engines and water, which are the port's own, in
[`FIRE-ENGINES-NOTES.md`](FIRE-ENGINES-NOTES.md); the Emergency menu, the dispatch tools, Go To Disaster, the siren and
the red headlines in [`../ui/EMERGENCY-NOTES.md`](../ui/EMERGENCY-NOTES.md); a fire station's Query rows (Number of
Fires, Number of Calls, its rating) and the fire fighters' strike in [`SERVICES-NOTES.md`](SERVICES-NOTES.md);
disaster relief in [`YEAR-END-NOTES.md`](YEAR-END-NOTES.md).

Each section says where it comes from: **the game's code**, **the game's files**, **the game's saved cities**, **the
manual**, **the recorded play-through**, or **an estimate**.

## What the port does

- **Things burn.** A fire sits on one building or one tile of trees and has three sizes. It takes a step every 10 to
  40 ticks: it grows or shrinks, and tries to light what stands beside it. A small fire that shrinks is out; a large
  one that grows burns its building down.
- **A fire nobody fights takes the block.** Outside all cover a fire always grows, and lights nearly everything that
  touches it. In Farmsville, away from its one fire station, one burning house became 208 burnt buildings and cost a
  fifth of the population. No more than about 20 fires spread at a time, so it moves as a front.
- **Fire stations fight fires.** Their cover is the chance a fire shrinks at each step: 200 of 255 inside a station's
  reach at full funding. In Madrid, under full cover, 7 of 10 fires go out with nothing burnt. On half pay the cover
  is smaller and weaker, and on strike nearly gone, and far more burns.
- **Fire units can be sent out**, one for every fire station and one more: in the viewer with the **Fire unit**
  tool, on the game page with the Emergency menu's Dispatch Firefighters. A click puts the game's red-topped post
  there. A unit protects four tiles around it more strongly than a station does. With all units out, the one sent
  first moves. Units are taken only during an emergency, and go home when the last fire is out or no emergency is
  left ([`../ui/EMERGENCY-NOTES.md`](../ui/EMERGENCY-NOTES.md)).
- **Burnt buildings stay as ashes**, drawn with the game's own pictures, until they are bulldozed. The Query window
  calls them "(Destroyed)" and gives the clean-up cost, in the game's words. The city is saved with them as the game
  saves them. **Burnt trees** become the game's "Burned Tree" (7057), which stands until it is cleared
  ([`TREES-NOTES.md`](TREES-NOTES.md) has how a city saves it).
- **The game holds the clock.** From the first fire until the last is out, and for at most eight minutes, no day
  passes, the speed buttons are grey and take no clicks, and a line in red says how many fires burn and how many
  units are out. The fires themselves burn on in real time.
- **Starting a fire** from the viewer's "Start a fire" or the game page's Start Disaster menu starts one somewhere,
  and the view goes to it.
- **With disasters on** (the viewer's "Disasters" box, the game page's City Options) a fire breaks out by itself
  every 48 to 240 months. The switch cannot be changed while something burns, as in the game.
- **Flammability is worked out as the game does**: a building's or a tree's own number, a quarter more without
  water, 25 in 100 less with mandatory smoke detectors and 10 less with the leaf burning ban. The Query window's
  "Flammability" row follows it.
- **Flames are drawn** with the game's own pictures: smoke for a small fire, flames for the two larger sizes. In the
  viewer they are part of what moves, so they show with "Movement" ticked ("Movement" is the viewer's own switch,
  which the game does not have); the game page always draws them, and the game's "Other Animations" preference is
  taken to cover only the moving parts of buildings ([`../ui/PREFERENCES-NOTES.md`](../ui/PREFERENCES-NOTES.md)).

## From the game's code

`Apps/SIMDSTR.DLL` (image base 10000000) holds the disasters. All addresses below are in it unless another file is
named.

- **The fire disaster** is a class with its tables at 1003241c and 100323ec: it starts at 100054d8, reads its
  figures at 1000613e, is ticked at 100064f6 and starts a fire at 10005000. One burning thing is an object of its own
  (table 10032498), set up at 100065e4 and ticked at 1000677c.
- **One step of a fire** (1000677c). Every tick a counter goes up; when it passes the wait, the fire takes a step:
  - `A` is the fire protection of its tile, a byte. The fire **grows when a number drawn from 0 to 254 is above
    `A`**, and at every step once it has taken ten (10006820).
  - `F` is the flammability of the thing. The next wait is `most - F x slope` when it grew and `least + F x slope`
    when it shrank, with `slope = (most - least) / (255 - catches)`: what burns readily grows fast and is slow to go
    out.
  - Its chance of lighting each thing in reach is `high - A x (high - low) / 255` in 100, with `high` and `low` by
    its size.
  - Then the size changes: 0, 1, 2 and burnt down going up, 2, 1, 0 and out going down. Burning down gives the
    building state 16.
- **Spreading** (10006004), only while no more than the game's most fires burn. First everything that touches the
  thing's footprint gets the chance above. Then, on four strips two tiles off the footprint (10005068), up to six
  things a strip (100060e9) whose flammability is above a second mark (1000544d) get the same chance: this is how a
  fire crosses a road.
- **Catching fire** (10005e59) fails under a least flammability and for what burns already. A new fire's first wait
  is drawn between the least and the most.
- **Starting a fire** (10005000), by itself or from the menu: by a chance it looks for trees and otherwise for a
  building (10005d35: a tile at random, then outwards to the first thing of that kind that catches); failing that,
  anything (10005a69). It posts a headline on the ticker.
- **By itself** (100064f6): a counter runs to a number drawn between two figures, then a fire starts and the next
  number is drawn. The disasters' manager ticks it only while disasters are switched on.
- **The emergency**: the manager raises it when the first fire starts (100076a2), counts while it lasts (100082b1)
  and ends it when the count passes `MaxEmergencyDuration` or nothing burns any more (1000837a, 100080e4).
- **Saved fires**: the class reads and writes its fires as (x, y, size) triples (100056e0, 10005917). The record is
  type 0xe1f6abe2 under the fire's class 0x621cda33, instance 0 (the head, then a count and for each fire its x, z
  and size, four bytes each); every city the game ships keeps it with none. The load puts the triples in a list at
  +0x78 of the fire manager (its save interface is at +0xc), which nothing reads but the load itself (to empty it
  first) and the destructor (to free it): the fires burning in the set at +0x68 are not made from it. So in the game
  too a saved city opens with nothing burning, as here.

`Apps/SIMSERV.DLL` holds the two maps a fire reads.

- **Flammability of a tile** (1000c608): the occupant's own number; minus `LeafBurningBanOrdEffect` percent with that
  ordinance, minus `SmokeDetectorsOrdEffect` percent with that one, plus `NoWaterEffect` percent on a tile without
  water; nothing if the percentages come to 100; at most 255.
- **Fire protection of a tile**: each station adds its cover as the police stations do (1000b36a,
  [`SERVICES-NOTES.md`](SERVICES-NOTES.md)), and each unit sent out adds `DispatchEffect` within `DispatchRadius`
  (1000aeba).

## From the game's files

All in `Apps/Sys/SYS.PAK`.

- **`SimTune.INI`, `[Tunables]`** holds the fire's figures under numbered keys. The code has fallbacks for each, and
  they are not what the game plays with:

  | Key | In the file | Fallback | What it is |
  | --- | --- | --- | --- |
  | 047df002, 647df00f | 48, 240 | 5, 30 | ticks between fires that start by themselves |
  | c47df01a, a47df024 | 10, 40 | | ticks between two steps of a fire |
  | 647df02b | 1 | 50 | least flammability that catches |
  | 647df032 | 100 | 150 | flammability above which a fire reaches two tiles |
  | 247df038, a47df03e | 0, 20 | | chance in 100 to light a neighbour, smallest fire: under full protection, with none |
  | 047df044, e47df04a | 5, 50 | | the same, middle size |
  | 047df051, a47df05a | 15, 95 | | the same, largest |
  | 047df061 | 15 | 10 | of 100 fires that start, how many look for trees |

- **`SC3DisasterLayer.ini`**: `[FireDisaster] 0x621cda33=20,62` (the most fires that still spread and start, and the
  number of the ticker's headline); `[MiscDisasterTunables] MaxEmergencyDuration=8`.
- **`SC3FireLayer.ini`**: `DispatchRadius=4`, `DispatchEffect=225`.
- **`SC3Tune.ini`, `[FlammabilityLayer]`**: `LeafBurningBanOrdEffect=10`, `SmokeDetectorsOrdEffect=25`,
  `NoWaterEffect=25`. `[FireStation]`: reach 25 tiles, cover 200
  ([`BUDGET-DEPARTMENTS-NOTES.md`](BUDGET-DEPARTMENTS-NOTES.md)).
- **`SC3BuildingLayer.ini`**: state 16 is "Fire Damaged" and has stand-ins by lot size, 9003 to 9007 "Building
  Ashes" and 9040 "Charred Lot" for a filler; state 8 "Destroyed" has rubble (9027 to 9031, 9039). The renderer picks
  stand-ins by state, so ashes need nothing of their own.
- **`SC3BudgetLayer.ini`**: `DemolishRubbleTile=5`, the same as `Demolish`.
- **Flames**: `EffectSprites.dat`, numbers fffe1000 + 5 x kind + zoom for four kinds and five zooms, each a strip of
  15 pictures, with a strip 20 (hex) further on that says how solid each pixel is, 0 to 31, as for smoke. Kind 0 is
  smoke starting, 1 smoke, 2 flames, 3 large flames.
- **The post of a fire unit** is building 13004, "Fire Dispatch".
- **Query texts** (`SC3StringsQuery.IXF`): c7 "(Destroyed)", 31 "Clean-up Cost:", 9c "Number of Fires:" with 9d
  "%s/Month", 9e "Number of Calls:".

## From the game's saved cities

- **The flammability map** is the 23rd object after the tile grid ([`SAVED-MAPS-NOTES.md`](SAVED-MAPS-NOTES.md)): 8
  bytes, then one byte a tile, at `(N - 1 - x) x N + y`. Bare land is 0.
- **Buildings.** The rule above gives the saved byte for at least 99 of 100 buildings in 21 of the 25 cities and
  scenarios with 100 buildings or more, and for all of them in most. Buildings with water have their own number,
  those without a quarter more (Farmsville), those under smoke detectors a quarter less. An abandoned building or one
  being built has the number of the picture that stands in for it.
- **The four that do not fit**, none of them through the fire rule:
  - Madrid and Rags to Riches (the same city, 68%). Its pumps make less water than it wants. The saved map shows
    which buildings the game left dry, and they are not the ones the port leaves dry. **A lead for the water rule**:
    the flammability map of a city short of water is a record of who the game gives water to.
  - London Fires (55%) and Top of the World (15%): scenarios whose map was saved before the scenario was made (the
    map has water where the city now has no pipes).
- **Trees** fit on 94 of 100 tiles over all. Where they do not, the map is empty in cities never run (Roadless
  Paradise). The thickest clump of trees is saved with one of two figures about half the time each (120 or 110 for
  palms, 210 or 200 for deciduous trees): the biggest trees have two pictures with a record each, and the game
  tosses a coin between them ([`TREES-NOTES.md`](TREES-NOTES.md)).
- **State 16** is in the files: Seoul has 11 buildings in it.

## From the manual

- There is one unit to send for every fire station and a volunteer one; a third click moves the first unit; a unit
  left beside a fire long enough puts it out (pp. 22 to 23, 108). The marker is red.
- Fires start at random, as readily inside cover as outside; inside, the firefighters answer at once. A firebreak
  can be bulldozed. Disasters cannot be switched off while a fire burns (p. 108).
- The speed cannot be changed during a disaster, and the view can go to a disaster by itself (pp. 56 to 59).
- Zones without water are at high risk of fire.
- A fire station's Query window: "Number of Fires 34/Month", "Number of Calls 45/Month" (p. 109).

## From the recorded play-through

- Fires broke out by themselves in 1906, 1919 and 1936: 82, 149 and 212 months after the start or after the fire
  before, all inside the file's 48 to 240. That is why the counter's tick is read as a month.
- The speed lights go grey while the game holds the clock (parts 22 and 26); a dim light is the player's pause.
- The 1906 fire burnt for 47 seconds in trees, with no fire station in the city (part 1, 12:08). For the fire of 2070
  the lights were grey for 45 seconds, and it left ashes the player then asked about (part 22, 5:29 to 8:40):
  clean-up cost $45 for a 3 x 3 lot, $20 for 2 x 2, $80 for 4 x 4, which is 5 a tile.
- In the last part the player starts fires and the lights stay grey for the eight minutes that are left. The fires go
  from house to house and into parks and plazas (part 26), and the fire of 2070 took a district and 32,000 people in
  a city with fire stations (part 22): a fire that gets away is as bad there as it is here.
- Burnt-out lots stand in the town for years (part 1, 7:45 and 8:30; part 2, 8:15).
- The dispatch markers are thin posts with red tops (part 6, 3:46), which is building 13004's picture.

## Estimates

- **A tick is half a second** of the player's time (`FIRE_TICK`). A fire that burns something down takes three steps,
  about 80 ticks for a building and 60 for trees, and both timed fires above lasted about 45 seconds.
- **The clock is held for at most eight minutes** (`MaxEmergencyDuration` read as minutes, from the last part of the
  play-through).
- **A clock the player has stopped stops the fires too**, unless the game is holding it for the disaster.
- **The self-starting counter ticks once a month.**
- **Which flame for which size**: smoke for the smallest, flames and large flames for the other two. The code gives
  the three sizes effects 2, 3 and 4, and the strips grow in that order. A flame's picture changes every tenth of a
  second; that has not been measured. One flame is drawn in the middle of what burns.
- **Burnt trees and ashes stand until they are cleared.** They stand for years on the video; whether the game ever
  clears a zoned lot by itself is not known.
- **Things that touch at a corner count as touching.**
- **The heaps of a landfill do not burn.**

## How it is put together

- `src/disasters/fire.js`: the rules (methods of `Sim`). `src/ui/disasters.js`: the viewer's part;
  `src/game/frame/emergency.js`: the game page's menu.
- `src/motion/pictures.js`, `paint.js`, `rules.js`: flames and posts.
- `src/query/query.js`, `src/ui/ordinance-window.js`, `clock.js`, `tools.js`, `input.js`, `controls.js`:
  what they show and take.

## Checked

- `checks/checkfire.mjs`: the settings; every saved flammability map; a fire nobody fights, the ashes it leaves
  and the saved file; stations at full pay, half pay and on strike; fire units; the two ordinances and water; fires
  by themselves; the fire station's rows; the Query window and the bulldozer; the flames and posts drawn.
- `tests/fire.mjs` in a browser: the red line, the grey buttons, the held clock, a flame on the building, a unit
  sent with a click, the fire going out, ashes and their Query window, "Start a fire" and the Disasters box.
