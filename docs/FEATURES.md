# What the port does, feature by feature

Each feature with the note that has its rules. The notes are indexed in [`README.md`](README.md); what is still to
build, or rests on estimates, is in [`reviews/COMPLETION-INVENTORY.md`](reviews/COMPLETION-INVENTORY.md).

## The two pages

- **The game page** (`SC3JS.html`) is the game's own interface, drawn from the game's pictures, fonts and words: the
  title screen and main menu, the toolbar and information bar with the demand meter and the small map, the Query
  tool, every building window, and the game's windows for the budget, loans, ordinances, neighbours, business deals,
  advisers, petitioners, data maps, graphs and charts, snapshots, preferences, new cities and scenarios. It scales by
  whole pixels, sharp on a Retina screen, and goes full screen; a settings window of the port's own sits beside the
  game's ([`ui/INTERFACE-NOTES.md`](ui/INTERFACE-NOTES.md), [`ui/GAME-PAGE-NOTES.md`](ui/GAME-PAGE-NOTES.md),
  [`ui/FRAME-NOTES.md`](ui/FRAME-NOTES.md), [`ui/OPENING-SCREENS-NOTES.md`](ui/OPENING-SCREENS-NOTES.md)).
- **The viewer** (`SC3JS-Viewer.html`) is a sandbox for the simulation on the same engine: the game's mechanics
  (money, inventions, petitioners, the engineers' questions, disasters by themselves) are switches, off as it comes;
  the terrain tools, every layer of the simulation at a tile, the city-wide figures and the history as a chart, data
  maps over the city, clock steps, and the budget, ordinances and neighbours in a side panel
  ([`ui/VIEWER-NOTES.md`](ui/VIEWER-NOTES.md), [`systems/BUILD-MODE-NOTES.md`](systems/BUILD-MODE-NOTES.md)).
- **Files.** The game's own formats are read in the page: IXF and RefPack, sprites, palettes, the settings files,
  saved cities and scenarios ([`formats/`](formats/)). Cities are saved back in the game's format
  ([`formats/CITY-WRITING-NOTES.md`](formats/CITY-WRITING-NOTES.md),
  [`reviews/ROUND-TRIP-NOTES.md`](reviews/ROUND-TRIP-NOTES.md)), and kept in the browser in a library with autosaves
  ([`ui/CITY-LIBRARY-NOTES.md`](ui/CITY-LIBRARY-NOTES.md)). Start New City makes terrain by the game's generator
  ([`ui/NEW-CITY-NOTES.md`](ui/NEW-CITY-NOTES.md)).

## The city view

- Any saved city drawn with the game's artwork at its five zooms and four turns, the ground coloured by height, the
  beach at the water's edge, water darker with depth, the zone colours and the underground view as measured on film
  ([`systems/CITY-VIEW-NOTES.md`](systems/CITY-VIEW-NOTES.md), [`systems/GROUND-NOTES.md`](systems/GROUND-NOTES.md),
  [`systems/ZONE-COLOURS-NOTES.md`](systems/ZONE-COLOURS-NOTES.md)).
- What moves: smoke from the stacks, the flashing bolt over land with no power, shop signs, sails and fountains by the
  scripts in the buildings' tables ([`systems/MOVEMENT-NOTES.md`](systems/MOVEMENT-NOTES.md),
  [`systems/MOVING-PARTS-NOTES.md`](systems/MOVING-PARTS-NOTES.md)).
- The streets by the game's street code: cars put out and taken off by its rule (only in view, 0.008 of a road's
  traffic, 200 at most), on its own lanes at each lane's speed; trains from the ends of the rails and subway, buses
  by the district's mix, boats by the marinas, and people from each building's producer, walking, stopping and acting
  as their scripts say ([`systems/STREETSIM-NOTES.md`](systems/STREETSIM-NOTES.md),
  [`systems/STREET-LANES-NOTES.md`](systems/STREET-LANES-NOTES.md),
  [`systems/STREET-CARS-NOTES.md`](systems/STREET-CARS-NOTES.md),
  [`systems/STREET-LIFE-NOTES.md`](systems/STREET-LIFE-NOTES.md)).
- Garbage piles, garbage and recycling trucks ([`systems/LITTER-TRUCKS-NOTES.md`](systems/LITTER-TRUCKS-NOTES.md));
  the weather's clouds, rain and lightning at the furthest zoom ([`systems/WEATHER-NOTES.md`](systems/WEATHER-NOTES.md));
  the game's holiday records and how it names its pictures ([`systems/HOLIDAY-NOTES.md`](systems/HOLIDAY-NOTES.md)).
- Customize Your City: user-made buildings in place of the game's, the Building Replacement window and Manager, and
  the Building List Editor ([`systems/CUSTOMIZE-NOTES.md`](systems/CUSTOMIZE-NOTES.md)).

## Building

- Roads, rail, highways, power lines, pipes and subway, straight or diagonal, pieced by the game's tiling rules, at
  the game's prices; zones, trees, buildings and the bulldozer ([`systems/TILING-NOTES.md`](systems/TILING-NOTES.md),
  [`systems/PRICES-NOTES.md`](systems/PRICES-NOTES.md), [`systems/ZONE-TOOL-NOTES.md`](systems/ZONE-TOOL-NOTES.md)).
- Lines reshape rough ground by the game's own planner ([`systems/LINE-SHAPING-NOTES.md`](systems/LINE-SHAPING-NOTES.md),
  [`systems/PIPE-GRADING-NOTES.md`](systems/PIPE-GRADING-NOTES.md), [`systems/POWER-LINES-NOTES.md`](systems/POWER-LINES-NOTES.md)).
- A road or rail line across water becomes one of the game's bridges after the engineers' question; through a hill it
  can tunnel ([`systems/BRIDGES-NOTES.md`](systems/BRIDGES-NOTES.md),
  [`systems/BRIDGE-QUESTION-NOTES.md`](systems/BRIDGE-QUESTION-NOTES.md),
  [`systems/TUNNEL-NOTES.md`](systems/TUNNEL-NOTES.md), [`systems/NETWORK-ENDS-NOTES.md`](systems/NETWORK-ENDS-NOTES.md)).
- Avenues, highways with ramps and interchanges, the subway with its stations and the Subway to Rail Connection
  ([`systems/AVENUE-NOTES.md`](systems/AVENUE-NOTES.md), [`systems/HIGHWAY-NOTES.md`](systems/HIGHWAY-NOTES.md),
  [`systems/SUBWAY-NOTES.md`](systems/SUBWAY-NOTES.md)).
- Raise, Lower and Level Terrain and Place Water by the game's rules
  ([`systems/TERRAIN-TOOLS-NOTES.md`](systems/TERRAIN-TOOLS-NOTES.md)).

## The simulation

- **The clock** with the game's four speeds, held during a disaster ([`systems/CLOCK-NOTES.md`](systems/CLOCK-NOTES.md));
  **inventions** by the year and the advisers' monthly draw ([`systems/INVENTION-NOTES.md`](systems/INVENTION-NOTES.md));
  **the year's turn**: the year-end budget, relief, the approval rating and the end of a term
  ([`systems/YEAR-END-NOTES.md`](systems/YEAR-END-NOTES.md)); **ageing** of plants and pumps
  ([`systems/AGEING-NOTES.md`](systems/AGEING-NOTES.md)).
- **Growth** by the game's zone developers: lots, building families, fillers, rebuilding as land value moves
  ([`systems/GROWTH-NOTES.md`](systems/GROWTH-NOTES.md), [`systems/ZONE-DEVELOPER-NOTES.md`](systems/ZONE-DEVELOPER-NOTES.md)).
- **Demand** by the game's valves, held against the valves every saved city keeps
  ([`systems/DEMAND-VALVES-NOTES.md`](systems/DEMAND-VALVES-NOTES.md)); **the population** on the bar
  ([`systems/POPULATION-NOTES.md`](systems/POPULATION-NOTES.md)); **residents by age** with schooling, health and
  strikes ([`systems/RESIDENT-NOTES.md`](systems/RESIDENT-NOTES.md)); **trade and freight**
  ([`systems/TRADE-FREIGHT-NOTES.md`](systems/TRADE-FREIGHT-NOTES.md)).
- **Money**: tax by the game's monthly sum ([`systems/TAX-NOTES.md`](systems/TAX-NOTES.md)), six departments with their
  funding, efficiency and strikes ([`systems/BUDGET-DEPARTMENTS-NOTES.md`](systems/BUDGET-DEPARTMENTS-NOTES.md)), road
  wear and upkeep ([`systems/ROAD-WEAR-NOTES.md`](systems/ROAD-WEAR-NOTES.md)), loans
  ([`ui/LOANS-NOTES.md`](ui/LOANS-NOTES.md)), the 42 ordinances
  ([`systems/ORDINANCE-RULES-NOTES.md`](systems/ORDINANCE-RULES-NOTES.md)), rewards, business deals and landmarks
  ([`systems/REWARDS-NOTES.md`](systems/REWARDS-NOTES.md)), neighbours' connections and deals
  ([`systems/NEIGHBOR-NOTES.md`](systems/NEIGHBOR-NOTES.md)).
- **Land**: land value as the game's kept map ([`systems/LAND-VALUE-NOTES.md`](systems/LAND-VALUE-NOTES.md)), parks,
  fun and the aura ([`systems/PARKS-NOTES.md`](systems/PARKS-NOTES.md)), trees ([`systems/TREES-NOTES.md`](systems/TREES-NOTES.md)),
  air pollution ([`systems/AIR-POLLUTION-NOTES.md`](systems/AIR-POLLUTION-NOTES.md)), garbage and the landfill
  ([`systems/GARBAGE-NOTES.md`](systems/GARBAGE-NOTES.md)).
- **Utilities**: water by pipe network, polluted water and treatment plants
  ([`systems/WATER-NOTES.md`](systems/WATER-NOTES.md), [`systems/WATER-SHARING-NOTES.md`](systems/WATER-SHARING-NOTES.md),
  [`systems/WATER-POLLUTION-NOTES.md`](systems/WATER-POLLUTION-NOTES.md)); power grid by grid, overworked plants,
  explosions and radiation ([`systems/POWER-GRID-NOTES.md`](systems/POWER-GRID-NOTES.md),
  [`systems/RADIATION-NOTES.md`](systems/RADIATION-NOTES.md)).
- **Traffic** by the game's trip count, held against the traffic its saved cities keep; airports and seaports that
  grow by the game's rules, with planes, ships and helicopters ([`systems/TRIPS-NOTES.md`](systems/TRIPS-NOTES.md),
  [`systems/TRAFFIC-NOTES.md`](systems/TRAFFIC-NOTES.md), [`systems/PORTS-NOTES.md`](systems/PORTS-NOTES.md)).
- **Services**: crime and police, arrests and jails, fire cover, schools, colleges, hospitals, libraries and museums
  ([`systems/SERVICES-NOTES.md`](systems/SERVICES-NOTES.md)).
- **Disasters**: fire, riots, tornadoes, whirlpools, earthquakes, locusts, toxic clouds, UFOs and space junk, power
  plants that break down, and parades, each by the game's rule, from the Emergency menu or by themselves; fire engines,
  police and ambulances in the streets, and fire crews beyond the game
  ([`systems/FIRE-NOTES.md`](systems/FIRE-NOTES.md), [`systems/RIOT-NOTES.md`](systems/RIOT-NOTES.md),
  [`systems/TORNADO-WHIRLPOOL-NOTES.md`](systems/TORNADO-WHIRLPOOL-NOTES.md),
  [`systems/EARTHQUAKE-NOTES.md`](systems/EARTHQUAKE-NOTES.md), [`systems/TOXIC-LOCUST-NOTES.md`](systems/TOXIC-LOCUST-NOTES.md),
  [`systems/UFO-SPACE-JUNK-NOTES.md`](systems/UFO-SPACE-JUNK-NOTES.md), [`systems/PARADE-NOTES.md`](systems/PARADE-NOTES.md),
  [`systems/FIRE-ENGINES-NOTES.md`](systems/FIRE-ENGINES-NOTES.md), [`ui/EMERGENCY-NOTES.md`](ui/EMERGENCY-NOTES.md)).
- **Scenarios**: all thirteen play by their scripts in the game's windows, and can be saved part way
  ([`systems/SCENARIO-NOTES.md`](systems/SCENARIO-NOTES.md), [`formats/SCENARIO-FILES-NOTES.md`](formats/SCENARIO-FILES-NOTES.md)).
- **Beyond the game**, opt-in: clean industry and farm zones, and undo and redo on the game page ([`systems/EXTENSIONS-NOTES.md`](systems/EXTENSIONS-NOTES.md)).
- **Maps larger than the game's**: cities of 512 to 1,024 tiles a side, as the copies of the game changed to allow them save them, open, play and save, and with the opt-in "Larger maps" New City Options makes one ([`formats/BIG-MAPS-NOTES.md`](formats/BIG-MAPS-NOTES.md)).

## Advisers, news and data

- The news ticker, the advisers' topics and reports, their Discuss window, triggered headlines, petitioners and the
  Meet window ([`ui/ADVISER-TICKER-NOTES.md`](ui/ADVISER-TICKER-NOTES.md), [`ui/ADVISER-TOPICS-NOTES.md`](ui/ADVISER-TOPICS-NOTES.md),
  [`ui/ADVISER-DISCUSS-NOTES.md`](ui/ADVISER-DISCUSS-NOTES.md), [`ui/HEADLINES-NOTES.md`](ui/HEADLINES-NOTES.md),
  [`ui/PETITIONS-NOTES.md`](ui/PETITIONS-NOTES.md), [`ui/MEET-NOTES.md`](ui/MEET-NOTES.md)).
- The Query window in the game's words with the simulation's figures
  ([`ui/QUERY-WINDOW-NOTES.md`](ui/QUERY-WINDOW-NOTES.md), [`ui/QUERY-ROWS-NOTES.md`](ui/QUERY-ROWS-NOTES.md)).
- View Data's ten data maps and city layers, and the city's history in graphs and charts
  ([`ui/DATA-MAPS-NOTES.md`](ui/DATA-MAPS-NOTES.md), [`ui/HISTORY-NOTES.md`](ui/HISTORY-NOTES.md)).

## Sound

The game's own sound files decoded in the page: the 17 songs by the game's rule, the sounds of the tools, the view and
the clock, what a building answers with on Query, the city's background mixed from what is in view, the vehicles'
sirens, horns and trains, the disasters' loops and the windows' clicks
([`sound/SOUND-NOTES.md`](sound/SOUND-NOTES.md), [`sound/SOUND-FORMATS-NOTES.md`](sound/SOUND-FORMATS-NOTES.md),
[`sound/AMBIENCE-NOTES.md`](sound/AMBIENCE-NOTES.md), [`sound/WINDOW-SOUNDS-NOTES.md`](sound/WINDOW-SOUNDS-NOTES.md)).

## The rest of the game

Snapshots ([`ui/SNAPSHOTS-NOTES.md`](ui/SNAPSHOTS-NOTES.md)), the credits
([`ui/CREDITS-NOTES.md`](ui/CREDITS-NOTES.md)), the game's seven languages
([`ui/LANGUAGES-NOTES.md`](ui/LANGUAGES-NOTES.md)) and the cheat box ([`ui/CHEATS-NOTES.md`](ui/CHEATS-NOTES.md)).
