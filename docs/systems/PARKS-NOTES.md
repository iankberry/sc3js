# Parks and recreation

Each section says where it comes from: **the game's code**, **the game's files**, **the game's saved cities**, **the
manual**, **the recorded play-through**, or **estimate**. The short version: what a park _is_ in this game is mostly
settings (land value, crime, the cap that too little fun puts on homes), and beside them the game's Parks menu, the
marina's place on the water, the aura (the game's measure of how people feel about each part of town, which is where
parks do most of their work), the fun a park offers counted as the game counts it, parks cleaning the air and the
water, and the park rows of the Query window. The aura rule is read from the game's code and is held against the aura
map every saved city keeps.

## What the port does

- **The Parks menu**: the game's Parks menu in its order (small park, big park, fountain, pond, playground, marina,
  zoo, ballpark), each with its picture, its size and its price, by the game's own names. Choose one and click where
  it should stand. In the viewer it heads the Building tool's list.
- **A marina goes on open water** and nowhere else, and stands at the water's height.
- **Trees in the way are cleared at the bulldozer's price**, $5 a tile, added to the price tag: a big park over four
  tiles of trees costs $1,020. This holds for every building, not only parks.
- **Aura.** Every square of 4 x 4 tiles has an aura from -127 to 127 and the city has one (below, "The aura's pass").
  The viewer shows the city's in the bottom left corner of the view ("Aura 34"). Parks, zoos, marinas, libraries and
  hospitals lift it around them; jails, power plants and garbage pull it down; police and fire cover, crime,
  pollution, schooling, long lives and three ordinances all count. The parades, the riots, the zoo, the police's
  oppression, the year's approval, the scenarios and the View Data map read it.
- **Fun is counted by the tile.** A park, a zoo or a stadium offers its fun on every tile it covers, so a big park
  offers nine times what a small one does. Homes stop growing when the city's fun runs out.
- **Parks clean.** A small park takes 5 off the air and the water pollution for 8 tiles round it, a big park 20 for
  10 tiles. Pollution never goes below nothing. Land value and the Query window's pollution rows follow.
- **The Query window answers for parks**: a park's "Acres Systemwide" and "Benches in Use", a zoo's "Attendance" and
  "Manure Donated to Parks", a ballpark's "Little Leaguers" and a marina's "Boats Berthed", by the game's own rules.
- **Parks cost nothing a month.** The game's settings have no upkeep for them, and its budget has no line for them.
- **Sailboats** and the other boats sail out near marinas (`motion/boats.js`, `STREET-LIFE-NOTES.md`).

## From the game's files

- **The Parks menu** is in `MenuItem.INI` (Root, Special, Parks & Rec), eight entries in the order above. The
  stadium, Geyser Park, the country club, the lighthouse and the theme park are not in it: the game gives those as
  rewards and business deals.
- **What each is** (kind, the building's record, tiles, price from `SC3BudgetLayer.ini`, power used):

  | | kind | record | tiles | price | power |
  | --- | --- | --- | --- | --- | --- |
  | Small park | 14311 | 0x0d | 1 x 1 | $100 | 0 |
  | Big park | 14312 | 0xd5 | 3 x 3 | $1,000 | 0 |
  | Fountain | 14316 | 0x234e | 1 x 1 | $100 | 0 |
  | Pond | 14315 | 0x234c | 2 x 2 | $500 | 0 |
  | Playground | 14314 | 0x234b | 2 x 2 | $500 | 0 |
  | Marina | 14430 | 0xf8 | 3 x 3 | $3,000 | 0 |
  | Zoo | 14450 | 0xda | 4 x 4 | $5,000 | 100 |
  | Ballpark | 14313 | 0xd7 | 4 x 4 | $2,500 | 80 |

  Three more records carry kind 14311 (a gazebo among them). They are not what the menu builds: of 6,887 small
  parks in the game's own cities 6,885 are record 0x0d.

- **The game's tree of kinds** (`CitySim.ini`, `[AgentTypeHierarchy]`) makes 14311 to 14316 children of 14310,
  "Park". Where a settings table names only 14310, all six get its entry. `sim/growth/aura.js` (`forKind`) walks that
  tree; land value does the same.
- **Aura** (`SC3Aura.ini`). `[AgentIDModifiers]` gives a reach in tiles and points for 47 kinds: a park 8 and +2, a
  marina 15 and +2, a zoo 20 and +1, a stadium 20 and +2, a lighthouse 15 and +2, a library 15 and +2, a city hall 20
  and +3; a jail 15 and -2, a nuclear plant 20 and -3, garbage 8 and -6, dirty industry -1 to -3 on its own tiles;
  and every tile of trees 1 and +1. `[TuningParameters]`: police cover is best at 100 (+20), worth 0 at none and -10
  at 255; fire cover counts a tenth; crime a quarter, against; air pollution 1 in 300 and water 1 in 200, against;
  `StandingGarbageFactor=20`; radiation -100; parking fines -5, alternate driving days -5, the nuclear free zone +5;
  education over 120 up to +40 and under 70 down to -80; life expectancy over 75 up to +60 and under 60 down to -120.
  The points are read with the remark behind them, so the game takes them for hexadecimal where the remark has a
  letter a to f (`TRADE-FREIGHT-NOTES.md`): that changes one line, Quigley Castle's 30, which is 48.
- **Crime, land value, pollution and fun** by kind: a park adds 6 of crime for 3 tiles and 50 of residential land
  value; a marina and a zoo make pollution (60 of air for 10 tiles, the marina 100 of water); the pollution table's
  amounts for the six parks are below nothing (-5 for 8 tiles, the big park -20 for 10, the ballpark -10 for 8, the
  fountain -5 for 5). Fun for each tile: a park 250, a marina 1,000, a zoo 1,500, a stadium 5,000. `SC3ResLayer.ini`
  (`ExternalFunSupply`) adds 25,000 of fun from outside the city.
- **Not in the files:** any upkeep for a park.

## From the game's code

Addresses are in `Apps/SIMMISC.DLL` (image base 10000000) unless another file is named.

- **The aura's settings** are read at 10001424 to 10002065, and the table of buildings is kept up at 1000314a: when a
  building is added its points go onto every tile of its footprint grown by its reach on all four sides, and come off
  again when it is removed. Only a building in use counts (the game asks its state).
- **The calculation** is at 10002d0b. It goes through the squares in 16 passes. For each square it adds, over all 16
  tiles, the points from the table; then for each tile **under a building in use** it adds
  - police cover `p` (0 to 255): `20 - (100 - p) x 0.2` up to 100, `20 - (p - 100) x 30 / 155` above;
  - fire cover / 10; crime / -4; air pollution / -300; water pollution / -200;
  - 20 where garbage lies; -100 where there is radiation;
  - the three ordinances' points, and the education and life expectancy terms of the whole city.

  The sum is divided by the number of tiles that counted and kept between -127 and 127. A square with no building
  in use has no aura. So a lone house among parks feels them very strongly: the points of all 16 tiles are shared
  by the tiles that count.
- **The city's aura** (10002b98) is the mean of the squares weighted by their counted tiles. The game keeps it, and
  pushes it plus 127 onto a list of 32, which is the "Approval Rating" graph.
- **Garbage lifts the aura.** `StandingGarbageFactor` is +20 in the file and the code adds it where garbage lies. It
  reads like a slip of the game's (every other bad thing has a figure below nothing), but it is what the game does,
  and it is built as the game does it.
- **Pollution** is kept by `SIMECO.DLL` for squares of 2 x 2 tiles: 15 bits of air and 15 of water in one word (read
  at 10008ddd and 10008e0d), moved each month a limited step toward a quarter of the square's sources, and never
  below nothing (10008249). That is why a park's negative amount cleans and cannot make "less than none".
- **Fun** is valve 3001. `SIMRCI.DLL` 100212a6 puts the 25,000 from outside onto it.
- **The Query rows** (1000d398 to 1000e8b4), with `aura` the aura of the square the building is in:
  - **Acres Systemwide**: the tiles of all six kinds of park in the city.
  - **Benches in Use**: the workforce is the people aged 20 to 65. With a job for each of them, 1. Otherwise the
    jobless divided by the acres, at most 5, times the tiles of this park. Halved by the homeless shelters ordinance.
  - **Attendance** (zoo): people x 0.1 x (aura + city aura + 255) / 512, shared among the zoos.
  - **Manure Donated to Parks**: (aura + 128) x 0.25, a quarter more for each recycling center, half as much again
    under the industrial waste disposal tax.
  - **Little Leaguers**: the people aged 6 to 10 x (aura + 128) / 255 x 0.25, shared among the ballparks, at most
    210.
  - **Boats Berthed**: people x (aura + 128) / 255 x 0.01, half as many again for each university and a quarter more
    for each city college, shared among the marinas, at most 400.
- **Sailboats** are sent out near marinas by `STRTSIM.DLL` (`MaxMarinaToBoatDistance=30`).

## From the game's saved cities

- **The aura map.** The twelfth object after the tile grid holds two planes of a byte a tile, 24 bytes, the
  ordinances (a count, then six bytes each), and then the aura map: a signed byte for each square of 4 x 4 tiles, in
  the file's order of tiles. After the map come a byte (the pass the calculation was on), four numbers of the running
  sum, the city's aura as a signed byte (17 bytes after the map) and the list of 32 for the graph.
- **The fit.** With the rule above, fed by the port's own police and fire cover, crime and pollution, the map has a
  figure where the game has one and none where it has none, and is within 10 of the game's figure in at least 8
  squares of 10, in **21 of the 25 files** that have an aura. The city's aura is the game's to within a few points in
  most (Madison 48 and 48, Moscow -13 and -13, Liverpool 22 and 22, Sacramento 43 and 44, Berlin 68 and 64, Europolis
  89 and 82). Not fitting: London (64 in 100), Top of the World (63), A Better Betterfeld (86 in 100, its city -57
  against the port's -68) and the Seoul World Cup scenario (7), whose map does not look like its city at all. Three
  files were saved before their first month and have no aura yet. What is left of the error is mostly the port's
  cover and crime not being the game's to the point. The air is the game's own, kept in the file and moved a month at
  a time (`AIR-POLLUTION-NOTES.md`); on the file's air Betterfeld falls short of 8 squares in 10.
- **Fun.** With the residents' figures a saved city keeps valve 3001: what is offered, what is asked for, what comes
  from outside. Counting what each building offers on **every tile it covers** gives the game's own figure to the
  last unit in **16 of 24 files** (Madison 739,500, Europolis 1,826,250, Madrid 2,005,250) and within 2 in 100 in 20.
  Counted once a building, it is far too low wherever there are big parks. Seoul is the one far off (900,500 against
  1,157,750), for a reason not found.
- **Marinas.** All 84 in the game's cities stand with every corner of every tile under water, at the water's height,
  often with no land beside them. That is the rule built.

## From the recorded play-through

- **Price tags over trees** read the list price and a little more: a school $505, a ballpark $2,525, the stadium
  $75,010, which is $5 (the bulldozer's price) for each tile of trees under them. A few tags are odd amounts not
  explained ($522, $640, $2,656); the code that makes them was not found.
- The play-through never opens the Query window on a park, a zoo, a ballpark or a marina, so the rows above are held
  against the game's code only.

## Estimates and choices

- **The clearing price** is built as $5 a tile of trees. That is from the price tags, not from code.
- **Which tile's aura the Query rows read.** The code asks the aura layer about one tile of the building; the port
  takes its first tile, and which the game passes was not checked.
- **Which window a ballpark has.** The game has one routine for parks and another for the ballpark. The port gives
  the ballpark only its little leaguers and counted it as park land in the others' acres, which is what the two
  routines do; whether the game's window for a fountain, a pond or a playground is the park's was not checked.
- **Where the viewer shows the aura.** In a corner of the view, because the bar's rows are full.
- **The viewer's aura figure** is written once a month while the clock runs fast, because working the map out takes a
  moment in a big city (about a tenth of a second for Berlin).
- **Where the viewer's menu is.** The game has Parks under its build menu. The viewer puts it at the head of the
  Building list instead of a button of its own: its row of tools is full.
- **The marina's refusal sentence** is the port's.

## Elsewhere

- The city's aura plus 127 is the Approval Rating graph (`docs/ui/HISTORY-NOTES.md`); the View Data map shades by it
  (`app/data-maps.js`, `docs/ui/DATA-MAPS-NOTES.md`).
- The stadium, Geyser Park, the country club, the lighthouse and the theme park come as rewards and business deals
  (`REWARDS-NOTES.md`).
- Trade and freight by the tile: `TRADE-FREIGHT-NOTES.md`.

## The aura's pass

Read from `SIMMISC.DLL` 0x10002d0b (the day), 0x10002b98 (a round's end) and the table at 0x10049130. The aura is the
map the game keeps, worked a square of 4 x 4 tiles at a time: each day the next squares of its sweep, the map's tiles
over 16 times `UpdatePeriod` (50). A sweep goes 16 tiles at a time along x, then along y, from one of 16 starting
places ((4, 8), (0, 12), (4, 0) ... (0, 0)); a square's figure is the rule above as the city stands that day, and it
adds its aura times the tiles that count in it to the round's sum and those tiles to the count. After the 16th sweep
the city's aura (the approval) is the sum over the count, toward nothing. The file keeps the map, the sweep, the
place, the sum, the count and the city's aura after the ordinances in the twelfth record after the tile grid; the
port reads and writes them there (`src/city/aura-record.js`), so a city opened by the port starts from the game's
own map and approval. What reads the aura (the parades, the riots, the zoo, the police's oppression, the year's
approval, the scenarios, the View Data map) reads that map; `sim.aura()` is what the rule makes today, the figure the
checks hold against the saved maps.

## Where the code is

- `src/sim/growth/aura.js`: the settings, the table of points, the map, `sim.aura()`, `sim.auraAt(x, y)`,
  `sim.cityAura()`.
- `src/sim/growth/parks.js`: the Query window's figures.
- `src/edit/tables.js` (`PARK_MENU`, `ON_WATER`), `src/edit/land.js` (`parkMenu`, `standsAt`, `whyNotBuild`),
  `src/edit/editor.js` (`buildCost` with the trees), `src/ui/picker.js` (the menu at the top of the list).
- `src/sim/survey.js` (fun by the tile), `src/sim/tuning.js` and `src/sim/growth/demand.js` (amounts below
  nothing, and the floor at nothing).
- `checks/checkparks.mjs` and the browser test `tests/parks.mjs`.
