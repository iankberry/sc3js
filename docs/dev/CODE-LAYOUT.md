# How the prototype's code is laid out

`src/` has a folder for each subject and, in it, a module for each part of the subject. Aim for
modules of about 600 lines; split a module that grows past that by the subject's parts (see "Big
classes over several files"). Each begins with a comment that says what it is for and which note in
`docs/` describes the format or the rule behind it.

The two biggest folders have a folder for each part of the game. `sim/` keeps the clock and what
every part shares at its top (`sim.js`, `rules.js`, `tuning.js`, `random.js`, `survey.js`,
`growth.js`, `history.js`) and the rest in `growth/`, `utilities/`, `environment/`, `services/`,
`transport/`, `city-hall/`, `advisers/` and `scenario/`. `game/` keeps the page itself at its top
(`main.js`, the screen, input, keys, pointers, `game.html`, `game.css`) and its windows in `frame/`
(the frame round the city and its tools), `news/`, `advisers/`, `city-hall/`, `data/`,
`buildings/`, `start/` (the opening screens and new cities), `files/`, `settings/` and
`snapshots/`; each window's `-layout.js` sits beside its `-window.js`. A new module goes in the
folder of the part it serves.

Two pages are built from it. The viewer (`ui/`) is the sandbox with its tools and side panel; the game page
(`game/`) is the game's own interface, drawn with the kit in `gameui/`. What both pages need is in
`app/`. A page never imports from the other page's folder.

Everything outside those four folders leaves the browser alone: Node runs it as it is, which is how
the checks in `checks/` work. Of the four,
`gameui/art.js`, `gameui/pieces.js` and `game/frame/query-layout.js` leave it alone too, so that checks can
read the interface's files and lay a window out in Node.

## The modules

| Folder       | Module                            | What is in it                                                                                                                                                                          |
| ------------ | --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `formats/`   | `refpack.js`                      | RefPack, the compression the game's files use: unpacking and packing.                                                                                                                  |
|              | `zip.js`                          | A zip of files stored as they are, for exporting the saved cities in one download.                                                                                                     |
|              | `ixf.js`                          | IXF, the container most of the game's files are.                                                                                                                                       |
|              | `sprite.js`                       | The game's sprites, its BMP palettes and colour tables.                                                                                                                                |
|              | `tables.js`                       | TKB1 property lists (an occupant's attributes) and the BIN picture tables, with the scripts that move a building's parts.                                                              |
|              | `settings.js`                     | The settings files, which are text: the .PAK archive, ini sections, the price list, building states and families.                                                                      |
|              | `xa.js`                           | Maxis XA sound files: the header, and the decoder, whole or a piece at a time.                                                                                                         |
|              | `audio-table.js`                  | AUDIO.INI, the game's table of sounds: every sound by its number, the songs, the options.                                                                                              |
|              | `ui-picture.js`                   | A picture of the game's interface: 16-bit pixels with magenta for see-through (`docs/ui/GAME-PAGE-NOTES.md`).                                                                          |
|              | `fbf.js`                          | A `.FBF` font: its sheet of letters and where each is.                                                                                                                                 |
|              | `text-table.js`                   | A text table: the game's words, each by its number.                                                                                                                                    |
|              | `pointer.js`                      | A mouse pointer from its `.cur` and `.bmp`.                                                                                                                                            |
|              | `menu-items.js`                   | `MenuItem.INI`, the toolbar's own list: menus, buttons, commands.                                                                                                                      |
|              | `hotkeys.js`                      | The game's lists of keyboard shortcuts.                                                                                                                                                |
|              | `city-preview.js`                 | The record a city file carries for the Load City window: its small map and figures.                                                                                                    |
|              | `fsc.js`                          | The game's ambience scripts (`.fsc`): grids of sound cells the script player walks through.                                                                                            |
|              | `lzma.js`                         | LZMA and LZMA2 unpacking, in pieces: what an Inno Setup installer packs with.                                                                                                          |
|              | `inno-setup.js`                   | Inno Setup installers read without running them: the files they install, GOG's form included, and their bytes.                                                                         |
| `city/`      | `city.js`                         | `City`: a saved city, starter town, terrain or scenario, read into grids and lists and written back.                                                                                   |
|              | `city-writing.js`                 | `City`'s writing: the big chunk serialized, the records joined, the file packed (added with `extend()`).                                                                               |
|              | `city-records.js`                 | What reading and writing a city share: record types, a building's record and the simulator's record as the game writes them.                                                           |
|              | `calendar.js`                     | The city's date as a day number and as year, month and day.                                                                                                                            |
|              | `neighbors.js`                    | The neighbours as a saved city keeps them: the four cities, deals, offers and connected tiles, read and written.                                                                       |
|              | `residents.js`                    | The residents by age as a saved city keeps them: the four tables, grades, strikes and counts, read and written.                                                                        |
|              | `petition-queue.js`               | The petitioners' queue as a saved city keeps it (SIMADV's record): every petition, answered or not, read and written.                                                                  |
|              | `service-strikes.js`              | The police and fire strike records: on strike or not, and the days, read and written.                                                                                                  |
|              | `adviser-lists.js`                | Each adviser's list of topics as a saved city keeps it, read and written.                                                                                                              |
|              | `books.js`                        | The year's power and garbage books the Charts page draws its pies from, read and written.                                                                                              |
|              | `directory.js`                    | The list of records at the end of a city's data: where each part of the simulator keeps what it saves.                                                                                 |
|              | `history.js`                      | The city's history as a saved city keeps it: sixteen figures, each by month, year and decade.                                                                                          |
|              | `new-city.js`                     | A brand-new city file of any of the four sizes, with generated ground and the mayor's choices.                                                                                         |
|              | `rewards.js`                      | The City Planner's record of rewards and business deals, read and written.                                                                                                             |
|              | `scenario-state.js`               | A scenario in progress as a city file keeps it (the scenario layer's own record), read and written.                                                                                    |
|              | `scenario.js`                     | A scenario's own records in its `.SNR` file: header, script routines, ticker colours, picture, author.                                                                                 |
|              | `terrain-generator.js`            | The game's terrain generator, ported step by step, so that the same seed gives the same ground.                                                                                        |
| `assets/`    | `assets.js`                       | `Assets`: everything needed from the game's Apps folder, read once and looked up by number.                                                                                            |
|              | `movers.js`                       | The part of `Assets` that reads vehicles, people, lanes, pavements and scripts.                                                                                                        |
| `render/`    | `look.js`                         | Tile sizes, the options a view takes, and the colours and light levels measured off the game.                                                                                          |
|              | `rotation.js`                     | Turning map coordinates and a piece's drawing for a view's rotation.                                                                                                                   |
|              | `scene.js`                        | `Scene`: one view of a city, and everything that stands on the ground as a list in drawing order.                                                                                      |
|              | `scene-draw.js`                   | Drawing a `Scene` into a `Surface`, back to front.                                                                                                                                     |
|              | `scene-pick.js`                   | Where a tile is drawn, and which tile is under a point of the picture.                                                                                                                 |
|              | `surface.js`                      | `Surface`: a rectangle of pixels with the triangle, line and sprite drawing the renderer needs.                                                                                        |
|              | `moving-parts.js`                 | Buildings with moving parts: signs, sails, fountains.                                                                                                                                  |
| `edit/`      | `tables.js`                       | What build mode can lay: record numbers, the networks and their pieces, bridges, zones, prices, the picker's groups.                                                                   |
|              | `editor.js`                       | `Editor`: changes a `City` in place, with prices and undo.                                                                                                                             |
|              | `networks.js`                     | Roads, rail and power lines: which piece the game's tiling rules put on each tile.                                                                                                     |
|              | `curves.js`                       | The wide curves the game lays where a straight road turns diagonal.                                                                                                                    |
|              | `bridges.js`                      | A road or rail line drawn across water becomes one of the game's bridges; a power line crosses on tall pylons.                                                                         |
|              | `tunnels.js`                      | A road or rail line drawn to the foot of a steep hill is offered a tunnel under it, as in the game.                                                                                    |
|              | `highway-tables.js`               | The highway's pieces and prices, as the game numbers them.                                                                                                                             |
|              | `highway-rules.js`                | The game's own tiling rules for the highway: which piece stands on each tile round a change.                                                                                           |
|              | `highways.js`                     | The Highway tool: two lanes over the ground and over what they cross, and taking them away.                                                                                            |
|              | `highway-ramps.js`                | On-ramps, and the corners of an interchange where two highways cross.                                                                                                                  |
|              | `highway-bridges.js`              | A straight highway drawn across water becomes a bridge in both lanes.                                                                                                                  |
|              | `highway-tunnels.js`              | A highway drawn to the foot of a steep hill is offered a tunnel, as in the game.                                                                                                       |
|              | `pipes.js`                        | Water pipes, by the methods the two networks under the ground share.                                                                                                                   |
|              | `subway.js`                       | The subway, by the same methods.                                                                                                                                                       |
|              | `underground.js`                  | Laying, joining and taking up pipes and subway; the subway's two-track runs.                                                                                                           |
|              | `power-lines.js`                  | Power lines: where the poles stand, pylons and bare wire on a slope.                                                                                                                   |
|              | `grading.js`                      | Reshaping rough ground under a road, a rail line, a power line or a pipe so that a piece fits, as the game does.                                                                       |
|              | `land.js`                         | Zoning, trees, placing buildings, the bulldozer.                                                                                                                                       |
|              | `links.js`                        | Connecting a line on the edge of the map to the neighbour there.                                                                                                                       |
|              | `terrain.js`                      | The Landscape menu's Raise, Lower and Level Terrain and Place Water, by the game's own tools.                                                                                          |
| `sim/`       | `rules.js`                        | The simulation's own constants, each with what it rests on.                                                                                                                            |
|              | `tuning.js`                       | The game's numbers for the simulation, read from its settings files.                                                                                                                   |
|              | `random.js`                       | A seeded random number generator.                                                                                                                                                      |
|              | `sim.js`                          | `Sim`: the clock, the month, the year's budget, ageing.                                                                                                                                |
|              | `survey.js`                       | What is built, what has power and water, how far each tile is from a road.                                                                                                             |
|              | `growth.js`                       | Small helpers for growth: a draw by weight, a building's state.                                                                                                                        |
|              | `history.js`                      | The city's history kept month by month for the Graphs page.                                                                                                                            |
|              | `growth/demand.js`                | Demand for homes, shops and industry: the game's valves, the tax table, the economic cycle.                                                                                            |
|              | `growth/land-value.js`            | What a tile is worth to homes, shops and industry, by the game's formula; the city's average.                                                                                          |
|              | `growth/developer.js`             | The zone developers: what is begun, finished, rebuilt and abandoned on zoned land, by the game's rules.                                                                                |
|              | `growth/residents.js`             | The residents by age: ageing and births, what schools and hospitals add to each age, grades, teachers' and doctors' strikes, the workforce.                                            |
|              | `growth/aura.js`                  | The aura: how people feel about each square of the city and the city as a whole, by the game's rule.                                                                                   |
|              | `growth/parks.js`                 | Parks and places to play: what the Query window counts for a park, a zoo, a ballpark and a marina.                                                                                     |
|              | `utilities/garbage.js`            | What buildings throw away each month and where it goes: recycling, burners, the landfill and its heaps, what is left in the streets.                                                   |
|              | `utilities/landfill.js`           | The landfill: which of its tiles take garbage, the start and the rings it is filled in, the heap's picture.                                                                            |
|              | `utilities/grids.js`              | Power shared out grid by grid, as the game does each month.                                                                                                                            |
|              | `utilities/radiation.js`          | Power plants run too hard, explosions, meltdowns and the radiation left behind.                                                                                                        |
|              | `utilities/garbage-pass.js`       | Garbage day by day, as the game shares it out, and the landfill's own developer.                                                                                                       |
|              | `environment/water-pollution.js`  | The water's pollution: what every source adds, the month's pass, what it takes off a pump, how a pump stands to its water, treatment plants.                                           |
|              | `environment/air-pollution.js`    | The air's pollution: what a square's sources, ordinances and traffic make of it, and the month's pass.                                                                                 |
|              | `environment/trees.js`            | Trees and pollution: what every tile of trees takes off the air and the water round it, by the game's rule.                                                                            |
|              | `environment/pollution-pass.js`   | The pollution layer's day: a thirtieth of the map's squares worked each day, in the game's order.                                                                                      |
|              | `environment/weather.js`          | The weather layer: the season and the state of the weather, for the view's clouds and rain.                                                                                            |
|              | `services/services.js`            | Crime and the police, fire cover, schools and hospitals, the budget's departments, strikes.                                                                                            |
|              | `services/police.js`              | Arrests and jails, the police's and fire service's strikes, the police, jail, fire, library and museum Query figures (`SERVICES-NOTES.md`).                                            |
|              | `services/crime-pass.js`          | The crime layer's day, as the game keeps it.                                                                                                                                           |
|              | `transport/traffic.js`            | Trips from each building along roads, rails, subway and bus stops; the traffic they leave, fares, riders.                                                                              |
|              | `transport/ports.js`              | Airports and seaports grown by the game's port developers.                                                                                                                             |
|              | `transport/road-wear.js`          | Road wear and the road crews: roads not paid for fall apart, roads paid for are mended.                                                                                                |
|              | `city-hall/cheats.js`             | The cheats: their words, the game's match, what each does to the city.                                                                                                                 |
|              | `city-hall/ordinances.js`         | The game's ordinances: which are on offer and in force, their monthly money, and the amounts by which they move the rest.                                                              |
|              | `city-hall/neighbors.js`          | The neighbours: what connections add to demand, who can deal, offers, deals for power, water and garbage, their money and their month.                                                 |
|              | `city-hall/loans.js`              | Loans: borrowed in steps of $5,000, paid back month by month over ten years.                                                                                                           |
|              | `city-hall/rewards.js`            | Rewards, business deals and landmarks: which special buildings the city may put up, and when.                                                                                          |
|              | `city-hall/year-end.js`           | The year's turn: the year-end budget, disaster relief, Hard's loan, the approval rating, the end of a term.                                                                            |
|              | `city-hall/building-figures.js`   | The figures the Query window gives for rewards, business deals, landmarks and ports, worked out when it opens.                                                                         |
|              | `advisers/advisers.js`            | The seven advisers' topics and the headline each puts on the ticker.                                                                                                                   |
|              | `advisers/adviser-looks.js`       | The seven advisers' looks (Budget to Utilities): the figures each gathers and the rules that file its topics.                                                                          |
|              | `advisers/inventions.js`          | Inventions: what may be built comes with the years.                                                                                                                                    |
|              | `advisers/petitioners.js`         | The petitioners beyond rewards and deals: who comes, when, how long they wait, what an answer does.                                                                                    |
|              | `scenario/scenario-script.js`     | A scenario's script as the game runs it: commands, variables, routines, lists, timeline, goals.                                                                                        |
|              | `scenario/scenario.js`            | A scenario running in the city: its script day by day and the city's side of what it asks.                                                                                             |
| `disasters/` | `wreck.js`                        | What every disaster leaves and the clock it holds: a ruin, a piece torn away, a building swept off, whether a storm is out and holds the clock.                                        |
|              | `fire.js`                         | Fire: how readily things burn, where a fire starts, how it grows, spreads and dies, what stations and fire units do about it, the ashes it leaves and the clock the game holds for it. |
|              | `riot.js`                         | Riots: the unrest that sets them off, how many and where, gathering and raging, the police and the units sent.                                                                         |
|              | `tornado.js`                      | Tornadoes: when one comes, where it touches down, its path and what it wrecks, its warnings and headlines.                                                                             |
|              | `whirlpool.js`                    | Whirlpools: where one opens on open water, how it drifts, and the boats and shore pieces it swallows.                                                                                  |
|              | `earthquake.js`                   | Earthquakes: their size, the fault, what they wreck and set alight, the retrofit ordinance.                                                                                            |
|              | `locusts.js`                      | Plagues of locusts: the swarms, the crop fields they eat, and the crop dusters sent against them.                                                                                      |
|              | `toxic.js`                        | Toxic clouds: when one comes, where, how it drifts, and what its rain destroys and empties.                                                                                            |
|              | `alerts.js`                       | The red emergency headlines on the ticker: when they go up and when they come down.                                                                                                    |
|              | `junk.js`                         | Space junk: the warnings, the pieces coming down and what each does where it lands.                                                                                                    |
|              | `ufo.js`                          | UFOs: when one comes, the kind of visit, the saucer's flight and what it does to the city.                                                                                             |
| `query/`     | `query.js`                        | What the game's Query window says about a tile.                                                                                                                                        |
| `motion/`    | `rules.js`                        | Speeds, spacing and timings of what moves.                                                                                                                                             |
|              | `motion.js`                       | `Motion`: cars, people, smoke and the no-power bolt; where each is at a moment.                                                                                                        |
|              | `streets.js`                      | The lanes and pavements of every road piece joined into a graph; which buildings stand by which road.                                                                                  |
|              | `cars.js`                         | Which cars a building sends out and how one follows the lanes.                                                                                                                         |
|              | `walkers.js`                      | People on the pavements, each kind walking and acting as its script says.                                                                                                              |
|              | `routes.js`                       | A truck or an emergency vehicle put on the first tile of its route.                                                                                                                    |
|              | `trains.js`                       | Trains out of the ends of the railway and of the subway windows (the game's rule).                                                                                                     |
|              | `people.js`                       | People out of the buildings round them (the game's people producers).                                                                                                                  |
|              | `boats.js`                        | Boats out on open water near the marinas (the game's boat manager).                                                                                                                    |
|              | `trucks.js`                       | Garbage and recycling trucks on their rounds between the garbage buildings and the town, and fire engines on theirs from the fire stations.                                            |
|              | `emergency.js`                    | The streets in an emergency: everybody runs, and the cars give way to fire engines, ambulances and police cars.                                                                        |
|              | `crews.js`                        | Firefighting in the streets, this project's own: a crew at every fire unit and from every fire station, and the way the emergency vehicles take to a fire.                             |
|              | `rioters.js`                      | Riots in the streets: the game's crowds of rioters on the roads round a riot that rages.                                                                                               |
|              | `pictures.js`                     | The pictures of a car or a person at a zoom and heading, the bolt, smoke by the frame.                                                                                                 |
|              | `paint.js`                        | Which movers fall in a view, and drawing them over a finished picture.                                                                                                                 |
|              | `craft.js`                        | Planes over the airports, ships at the seaports, helicopters over the city.                                                                                                            |
|              | `producer.js`                     | The cars on the roads as the game's street code puts them there and takes them off.                                                                                                    |
| `sound/`     | `engine.js`                       | `SoundEngine`: the one door the page knocks on with the game's event numbers, and the log of what it started.                                                                          |
|              | `one-shots.js`                    | The numbered sounds the viewer plays, and which one each tool makes.                                                                                                                   |
|              | `music.js`                        | Which song comes next, the quiet between songs, the stop for a disaster.                                                                                                               |
|              | `buildings.js`                    | What a tile answers with on Query and on placing: a building's own sound or the general one, in the three views.                                                                       |
|              | `ambience.js`                     | The view as a whole: its tiles by kind, the steady loops' volumes, a fire's, the buildings heard by chance.                                                                            |
|              | `blasts.js`                       | The sound of something a disaster blows up.                                                                                                                                            |
|              | `engine-scripts.js`               | Methods of `SoundEngine`: the ambience scripts, their volumes, rows and tempo from what is in view.                                                                                    |
|              | `script-player.js`                | The game's player of ambience scripts: walks a grid of small sounds in time with a beat.                                                                                               |
|              | `vehicles.js`                     | Methods of `SoundEngine`: sirens, horns and the train, one actor for each kind of vehicle sound.                                                                                       |
| `app/`       | `state.js`                        | What a page holds while it runs: which city is open, how it is looked at; and `page`, the hooks a page fills in (below).                                                               |
|              | `loading.js`                      | Reading the game's files, listing the cities, opening one.                                                                                                                             |
|              | `folder-store.js`                 | The page's store in the browser, where the game folder is remembered; looking through a folder; the copy of the files.                                                                 |
|              | `city-library.js`                 | The library of cities kept in the browser (a database of its own): list, read, write, delete.                                                                                          |
|              | `save-file.js`                    | The open city as a file, its Load window record brought up to date; a download.                                                                                                        |
|              | `save-aside.js`                   | What the simulation holds that a city file keeps (petitions, strikes, rates, rewards, topics), moved into the city before it is written.                                               |
|              | `game-files.js`                   | Which files of the game folder the pages read.                                                                                                                                         |
|              | `installer.js`                    | The game read out of its installer in place of a folder: the files the pages read, unpacked in memory.                                                                                 |
|              | `view.js`                         | Building the `Scene` for the current zoom and rotation; moving between views.                                                                                                          |
|              | `draw.js`                         | Drawing a frame: the city, what moves, the tool's preview.                                                                                                                             |
|              | `pick.js`                         | What of the city is under a point of the canvas.                                                                                                                                       |
|              | `clock.js`                        | The game's speeds, and running the simulation in step with them (at the fastest, a jump's days one a frame).                                                                           |
|              | `disasters.js`                    | The disasters' own time, which runs on while the game holds the clock.                                                                                                                 |
|              | `settings.js`                     | Our own settings (interface scale, full screen at the start), in the browser's local storage.                                                                                          |
|              | `figures.js`                      | Figures about the running page: frames a second, how long a frame and a day take, what is open.                                                                                        |
|              | `tool-preview.js`                 | What the tool in hand would lay and cost under the pointer, and laying it: both pages' tools.                                                                                          |
|              | `tool-marks.js`                   | The colours a preview marks tiles in, and the words of the bridge question.                                                                                                            |
|              | `highway-tool.js`                 | The Highway tool: its preview, the tunnel question, the on-ramp.                                                                                                                       |
|              | `audio.js`                        | Sound in a page, the one module that touches Web Audio: the three volumes, songs in pieces; both pages' sound.                                                                         |
|              | `data-maps.js`                    | The ten data maps of View Data: the colour each tile has on each, shared by the Data Map window, the small map and City Layer Views.                                                   |
|              | `language.js`                     | Which of the game's seven languages the words, keys' names and lanes are read in.                                                                                                      |
|              | `snapshot-store.js`               | The snapshots kept in the browser, where the game writes them into its Albums folder.                                                                                                  |
| `ui/`        | `main.js`                         | Where the viewer starts.                                                                                                                                                               |
|              | `state.js`                        | The viewer's own corner of the state: finding its controls, its status line.                                                                                                           |
|              | `loading.js`                      | The viewer's screens while the game is read, its list of cities.                                                                                                                       |
|              | `folder.js`                       | The game folder: choosing it, remembering it from one visit to the next, changing it.                                                                                                  |
|              | `input.js`                        | The pointer and the keyboard.                                                                                                                                                          |
|              | `controls.js`                     | The buttons, tick boxes and menus of the bar, the tools and the side panel.                                                                                                            |
|              | `dock.js`                         | The side panel: its tabs, the data maps laid over the city, the list of what happened.                                                                                                 |
|              | `rules.js`                        | The sandbox's switches for the game's mechanics (money, inventions, petitioners, questions, disasters).                                                                                |
|              | `inspect.js`                      | Every layer at the tile inspected, pinned tiles, and the buttons that act on the tile.                                                                                                 |
|              | `sim-panel.js`                    | The Sim tab's city-wide figures and the Trends tab's chart of the city's history.                                                                                                      |
|              | `tools.js`                        | Choosing a tool, previewing what it would lay and cost, undo, redo, saving.                                                                                                            |
|              | `picker.js`                       | The list of buildings to place.                                                                                                                                                        |
|              | `clock.js`                        | The speed and step buttons, and the date, funds, population and demand in the bar.                                                                                                     |
|              | `budget.js`                       | The budget window and its small map.                                                                                                                                                   |
|              | `query-window.js`                 | The viewer's Query window.                                                                                                                                                             |
|              | `ordinance-window.js`             | The Ordinances window: the list by adviser, passing and repealing.                                                                                                                     |
|              | `neighbor-window.js`              | The Neighbours window: neighbours, connections, deals and offers; the engineer's question at the edge of the map.                                                                      |
|              | `petitions.js`                    | The petitioners who come about rewards and business deals.                                                                                                                             |
|              | `question.js`                     | The box that asks before going on: connect to the neighbour at the edge of the map, bore a tunnel, build a bridge.                                                                     |
|              | `disasters.js`                    | Disasters in the viewer: starting one, sending units, the line that says what burns, the headlines.                                                                                    |
|              | `audio.js`                        | The viewer's Sound window: the sliders, the mute, the next song, the song's line.                                                                                                      |
|              | `viewer.html`, `viewer.css`       | The page itself and its styles.                                                                                                                                                        |
|              | `flyby.js`                        | The single locusts that fly across the screen as a plague comes.                                                                                                                       |
| `gameui/`    | `art.js`                          | `UiArt`: the game's interface pictures, fonts, words and pointers, read from the folder and looked up by number.                                                                       |
|              | `pieces.js`                       | Which picture each piece of a window is cut from, and its frames.                                                                                                                      |
|              | `paint.js`                        | Drawing with the game's pictures and letters at whole pixels; the kit's colours.                                                                                                       |
|              | `controls.js`                     | The controls: label, plate, picture box, picture and pill buttons, tick box, radio, slider, list, drop-down.                                                                           |
|              | `desk.js`                         | A window, the pile of open windows, the pointer's way to a control.                                                                                                                    |
|              | `message.js`                      | A message box in the game's look.                                                                                                                                                      |
|              | `sampler.js`                      | A window with one of everything, for the kit's test and a look from the console; no button opens it.                                                                                  |
| `game/`      | `main.js`                         | Where the game page starts.                                                                                                                                                            |
|              | `screen.js`                       | The canvas in whole blocks of screen pixels, the windows' layer over it, the interface scale.                                                                                          |
|              | `input.js`                        | The pointer and the keys of the game page: the windows first, then the city.                                                                                                           |
|              | `fullscreen.js`                   | Full screen: Alt + Enter, the button, at the start.                                                                                                                                    |
|              | `pointers.js`                     | The game's pointers given to the browser.                                                                                                                                              |
|              | `keys.js`                         | The game's keyboard shortcuts.                                                                                                                                                         |
|              | `elements.js`                     | Finding the page's own elements.                                                                                                                                                       |
|              | `game.html`, `game.css`           | The page itself and its styles.                                                                                                                                                        |
|              | `frame/query-layout.js`           | The Query window's layout as numbers, measured on the longplays.                                                                                                                       |
|              | `frame/query-window.js`           | The Query window drawn with the kit.                                                                                                                                                   |
|              | `frame/frame-layout.js`           | Where every piece of the frame round the city goes at a screen size, as numbers.                                                                                                       |
|              | `frame/frame.js`                  | Opens the frame with a city and draws it again when what it shows changes.                                                                                                             |
|              | `frame/toolbar.js`                | The toolbar from the game's own list: root buttons, menus, a button's list.                                                                                                            |
|              | `frame/tools.js`                  | From a toolbar command to the shared tool code: the tool in hand, clicks on the city.                                                                                                  |
|              | `frame/info-bar.js`               | The information bar, pause and the speeds, the demand meter.                                                                                                                           |
|              | `frame/small-map.js`              | The small map with its zoom and turn buttons.                                                                                                                                          |
|              | `frame/city-layers-window.js`     | The View City Layers window: what is shown above and below the ground.                                                                                                                 |
|              | `frame/emergency.js`              | The toolbar's Emergency menu: Go To Disaster, the warning siren, the dispatch tools and Start Disaster.                                                                                |
|              | `frame/zone-tags-kept.js`         | Beyond the game: a city's clean industry and farm zones kept in the browser, put back after the game saves it.                                                                         |
|              | `frame/undo.js`                   | Beyond the game: undo and redo of a tool's change alone, while the simulation changes the city around it.                                                                              |
|              | `news/headlines.js`               | The ticker's triggered headlines: which the game sends, and when.                                                                                                                      |
|              | `news/newscast.js`                | The news ticker's rules: which headline comes next.                                                                                                                                    |
|              | `news/ticker-strip.js`            | The ticker's headlines on a strip over the bar that the browser moves while the script is busy.                                                                                        |
|              | `news/ticker.js`                  | The news ticker along the information bar: headlines in their colours, clicks on them.                                                                                                 |
|              | `advisers/adviser-layout.js`      | The adviser's window as measures and lookups for one topic; no drawing.                                                                                                                |
|              | `advisers/adviser-window.js`      | The adviser's window a click on an adviser's headline opens: face, message, picture.                                                                                                   |
|              | `advisers/discuss-layout.js`      | An adviser's Discuss window and the help pages it leads to, as measures and lists.                                                                                                     |
|              | `advisers/discuss-window.js`      | An adviser's Discuss window: news, briefings and ordinance briefings, the pages of help with their back arrow.                                                                         |
|              | `advisers/fired-window.js`        | The end of a term: the Budget adviser's "YOU'RE FIRED!" window.                                                                                                                        |
|              | `advisers/meet-layout.js`         | The Meet window's measures and lists, readable in Node.                                                                                                                                |
|              | `advisers/meet-window.js`         | The Meet window: the advisers' small faces and the petitioners waiting.                                                                                                                |
|              | `advisers/petition-layout.js`     | The petitioner's window as measures and lookups for one petition.                                                                                                                      |
|              | `advisers/petition-window.js`     | The petitioner's window: name, face, words, Accept and Reject.                                                                                                                         |
|              | `city-hall/budget-layout.js`      | The Budget window as data and rules, readable in Node.                                                                                                                                 |
|              | `city-hall/budget-window.js`      | The Budget window: Expenditures and Income, the sliders, tax rates and the foot.                                                                                                       |
|              | `city-hall/business-layout.js`    | The Business Deals window as data: places and words.                                                                                                                                   |
|              | `city-hall/business-window.js`    | The Business Deals window: the deals that stand in the city and what each brings in.                                                                                                   |
|              | `city-hall/loan-layout.js`        | The Loans window as data: places, words, colours, how a loan is written.                                                                                                               |
|              | `city-hall/loan-window.js`        | The Loans window: the loans out, what is borrowed and the limit, the new loan.                                                                                                         |
|              | `city-hall/neighbor-layout.js`    | The Neighbors window's measures, words and rows.                                                                                                                                       |
|              | `city-hall/ordinance-layout.js`   | Where everything is in the Ordinances window, and what it lists, in what order and colour.                                                                                             |
|              | `city-hall/region-map.js`         | The land round the city on the Neighbors window's map, made up from the city's edges as the game does.                                                                                 |
|              | `city-hall/neighbor-window.js`    | The Neighbors window: the land round the city, the four neighbours and their deals, the national population.                                                                           |
|              | `city-hall/ordinance-window.js`   | The Ordinances window: every ordinance on offer under its adviser, with its tick box and what it costs.                                                                                |
|              | `data/charts-layout.js`           | The Charts page of View Data as data: places, words, colours, what each chart shows.                                                                                                   |
|              | `data/charts-page.js`             | The Charts page: three bar charts over the residents' ages and two pies over the year's books.                                                                                         |
|              | `data/data-map-layout.js`         | The Data Map and View City Layers windows as data: places, words, map colours.                                                                                                         |
|              | `data/data-map-window.js`         | The Data Map window: the whole city with one of the ten maps over it, the strip of buttons, the compass.                                                                               |
|              | `data/graphs-layout.js`           | The Graphs page of View Data as data: places, the sixteen figures' words and colours, the graph's rules.                                                                               |
|              | `data/graphs-page.js`             | The Graphs page: the city's history as lines over a year, ten years or a hundred.                                                                                                      |
|              | `buildings/building-layout.js`    | Where everything is in the five building windows, measured on film.                                                                                                                    |
|              | `buildings/building-lists.js`     | What the five building windows list, in what order, and what each says of the building chosen.                                                                                         |
|              | `buildings/building-window.js`    | The five building windows (power, water, waste, landmarks, rewards), one window in five guises.                                                                                        |
|              | `buildings/list-editor-layout.js` | Where things go in the Building List Editor (Customize Your City), and the rules of its two lists.                                                                                     |
|              | `buildings/list-editor-window.js` | The Building List Editor: the active and inactive lists of user-made buildings.                                                                                                        |
|              | `buildings/manager-layout.js`     | Where things go in the Building Replacement Manager, and what it shows.                                                                                                                |
|              | `buildings/manager-window.js`     | The Building Replacement Manager: the user-made buildings of each lot size, and what replaces what.                                                                                    |
|              | `buildings/replacement-layout.js` | Where things go in the Building Replacement window, and what it shows.                                                                                                                 |
|              | `buildings/replacement-window.js` | The Building Replacement window: the Query window's Replace, a user-made building put in a building's place.                                                                           |
|              | `start/credits-layout.js`         | The credits the maker's sign opens, as data: logo, column, pace and the rows' styles.                                                                                                  |
|              | `start/new-city-layout.js`        | The New City Options window and Terrain Edit screen as data and rules.                                                                                                                 |
|              | `start/new-city-window.js`        | The New City Options window: names, difficulty, start year, size, switches, add-on sets.                                                                                               |
|              | `start/opening-layout.js`         | The opening screens as data: which pictures, where on the 800 by 600 screen, how it fits a window.                                                                                     |
|              | `start/opening.js`                | The title picture and the main menu with its animated buttons.                                                                                                                         |
|              | `start/scenario-layout.js`        | The scenario windows as data: places, pictures, words.                                                                                                                                 |
|              | `start/scenario-window.js`        | A scenario on the game page: the greeting, pop-ups, Scenario Status, headlines and results.                                                                                            |
|              | `start/terrain-edit.js`           | A new city from New City Options to the city: the Loading box, then the Terrain Edit screen.                                                                                           |
|              | `start/tips-window.js`            | The tips window, "The Llama Suggests . . .".                                                                                                                                           |
|              | `files/folder.js`                 | The game page's start and loading screens, and reading what it needs from the folder.                                                                                                  |
|              | `files/library.js`                | The library of cities on the game page: Save, Save As, autosaves, the resume offer, import, export.                                                                                    |
|              | `files/library-layout.js`         | The library's rules as data (folders, row names, autosave slots and timing, names).                                                                                                    |
|              | `files/file-commands.js`          | The main menu's buttons and the Settings menu's file commands: load, save, Exit and its questions.                                                                                     |
|              | `files/load-layout.js`            | The Load City window as data and rules: places, texts, how cities are listed, the small map.                                                                                           |
|              | `files/load-window.js`            | The Load City window: the folder's cities, each with its small map and figures.                                                                                                        |
|              | `files/progress-box.js`           | The Loading and Saving box with its red bar.                                                                                                                                           |
|              | `settings/settings-window.js`     | Our own settings and information window, in plain HTML: its tabs and pages.                                                                                                            |
|              | `settings/saved-cities.js`        | Its Saved cities page: the cities kept in the browser, to open, export, delete or bring in.                                                                                            |
|              | `settings/page-extras.js`         | The frame counter in the corner and pausing the city while another window is in front.                                                                                                 |
|              | `settings/cheat-box.js`           | The cheat box (Ctrl + Alt + Shift + C): the line typed handed to the cheats.                                                                                                           |
|              | `settings/city-choices.js`        | What City Options opens with for a city already running, as data.                                                                                                                      |
|              | `settings/city-options.js`        | The City Options window: the New City Options window in the mode for a running city.                                                                                                   |
|              | `settings/preferences-layout.js`  | The Preferences window as data and rules, by the game's own numbers.                                                                                                                   |
|              | `settings/preferences-window.js`  | The Preferences window: what moves and at which zooms, sound and music, tips, going to a disaster.                                                                                     |
|              | `settings/cheat-list-layout.js`   | Our list of cheats: every cheat the game's box takes, in groups, each with a line on what it does.                                                                                     |
|              | `settings/cheat-list.js`          | The Cheats page of our settings window: a cheat picked from the list is typed into the cheat box.                                                                                      |
|              | `snapshots/snapshot-layout.js`    | Snapshots as numbers: the taker's three sizes, the View Snapshots window, the words kept.                                                                                              |
|              | `snapshots/snapshot-taker.js`     | The frame that takes a snapshot, following the pointer.                                                                                                                                |
|              | `snapshots/snapshot-window.js`    | The View Snapshots window: the viewfinder, arrows, count, Delete, Zoom In, the albums.                                                                                                 |
| `util/`      | `extend.js`                       | Lets the methods of a big class live in several files (see below).                                                                                                                     |
|              | `numbers.js`                      | Small helpers for numbers.                                                                                                                                                             |

## Big classes over several files

`Assets`, `Scene`, `Editor`, `Sim`, `Motion` and `SoundEngine` each have more methods than one file can hold and stay
readable. The class, its constructor and the methods everything else leans on are in the module
named after it. Each further group of methods is an object in a module of its own, and the class's
module adds them:

    // edit/pipes.js
    export const pipeEditing = {
      planPipe(tiles, alongX, removing) { ... },
      applyPipe(plan) { ... },
    };

    // edit/editor.js
    import { pipeEditing } from './pipes.js';
    export class Editor { ... }
    extend(Editor, networkEditing, curveEditing, bridgeEditing, pipeEditing, landEditing);

Inside such a method `this` is the instance, as in any method. A module of methods must not import
its own class: the class's module imports it.

To add to a class, put the method in the group it belongs to. For a new subject, add a module with
a new group and name it in the class's `extend(...)` line.

## Two pages and the hooks between them

The shared code in `app/` knows that things happen (a day ran, the view changed, a sound is due) but
not what a page shows of them. `app/state.js` has `page`, an object of functions that do nothing
until a page puts its own in: `canvasSize`, `drawOver`, `playSound`, `soundEvent`, `viewChanged`,
`runDisasters`, `dayRan`, `daysRan`, `pictureRemade`. `ui/main.js` fills them for the viewer and
`game/main.js` for the game page, before anything runs. Shared code calls `page.x()` and never
touches a page's controls.

To share something more, move it from `ui/` to `app/` in a step that changes nothing the viewer
does, with a hook where the viewer did something of its own, and run the viewer's tests before and
after.

`gameui/` knows nothing of cities: it is given the art and draws windows. `game/` puts the two
together.

## The four rules of the bundle

`build.py` makes each page by following the imports from its entry (`ui/main.js`,
`game/main.js`) and joining every module it reaches into one script, each after the modules it
imports. `python3 build.py` builds both; `build.py viewer` or `build.py game` builds one. There
is no bundler and nothing to install. That puts four rules on a module, and `build.py` stops with a
message when one of the first three is broken:

1. A name declared at the top of a module must not be declared at the top of any other module of
   the same page: in the page they share one scope.
2. Imports and exports are the plain kind: `import { a, b } from './x.js'` and `export` in front of
   a declaration. No default exports, no `import * as`, no renaming with `as`.
3. Modules outside a page's own folder (`ui/`, `game/`) must not import each other in a circle.
4. A name at the top of a module must not be one the browser already has (`Window`, `screen`,
   `location`, `top`): the bundle is one plain script, so such a name either stops the page as it
   loads or hides the browser's own from every other module. `build.py` does not catch this; the
   browser tests do.

A new module needs nothing more than to be imported by something a page reaches.

## Style

ESLint and Prettier are set up at the top of the repository (`npm install` once, then `npm run lint`, `npm run format`
and `npm run format:check`). The rules: ESLint's recommended set, braces round every block, `===`,
`const` where a name is not assigned again, one declaration to a statement; Prettier at 100 columns
with single quotes.

Names say what a thing is: `building`, `piece`, `tileWidth`, not `b`, `p`, `TW`. The short names
kept are the ones the arithmetic reads better with: `x`, `y`, `z`, `i`, `j`, `k`, `N` for the map's
size, `w` and `h`, `u` and `v` for a position in the turned view, and the numbered corners in the
renderer's inner loops. The fields of records that mirror the game's files keep the short names the
notes use for them (`fam`, `st`, `pos`), and each kind of record is described where it is made.

Every function has a comment above it that says what it gives back or does. Comments sit above the
code they are about, at most 100 columns wide.
