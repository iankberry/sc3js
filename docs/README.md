# The notes

Everything known about the game and how the port follows it. Each note says what the game does, where that was read
(the game's code with its DLL and address, its settings files and tables, its saved cities, the manual, film of the
game), what the port does and in which module, which figures are still estimates, and what is not built. Read the
notes for a subject before changing its rules.

[`FEATURES.md`](FEATURES.md) goes through what the port does, feature by feature, each with the note that has its
rules. [`reviews/COMPLETION-INVENTORY.md`](reviews/COMPLETION-INVENTORY.md) lists what is still to build or rests on
estimates.

## Folders

| Folder | What is in it |
| --- | --- |
| [`formats/`](formats/) | The game's files: the installer, IXF and RefPack, sprites, palettes, settings, saved cities and scenario files. |
| [`systems/`](systems/) | The game's rules, one note per part of the simulation, the city view and the building tools. |
| [`ui/`](ui/) | The game's interface: where it is kept, and every window and screen of the game page. |
| [`sound/`](sound/) | How the game stores and plays its sounds, and what the port plays. |
| [`reviews/`](reviews/) | The port against the longplays, the manual and the sc3kre project; what a city file keeps; the release rules; what is left. |
| [`video/`](video/) | What the recorded play-throughs show, indexed by part and time. |
| [`dev/`](dev/) | How the code is laid out and how to run the checks and tests. |

## The game's files

- [Its files and the installer](formats/GAME-FILES-NOTES.md): what is where in an unpacked game, the GOG installer,
  the tools that unpack and decode it.
- [IXF and RefPack](formats/IXF-REFPACK-NOTES.md): the container every resource file uses, and its compression.
- [Sprites](formats/SPRITES-NOTES.md) and [palettes](formats/PALETTES-NOTES.md): the city's pictures, the tables that
  pick them, from a placed piece to a picture.
- [The settings files](formats/SETTINGS-NOTES.md): `SYS.PAK`'s INI files, how the game reads a number, where the
  figures are.
- [The saved city's layout](formats/SAVED-CITY-NOTES.md), [the simulation's maps in it](systems/SAVED-MAPS-NOTES.md),
  [writing a city file](formats/CITY-WRITING-NOTES.md) and [maps larger than the game's](formats/BIG-MAPS-NOTES.md).
- [Scenario files](formats/SCENARIO-FILES-NOTES.md): the `.SNR` file, its script and its 75 commands.

## The city view and building

| Subject | Notes |
| --- | --- |
| Drawing | [How a city is drawn](systems/CITY-VIEW-NOTES.md), [ground, water and zone colours](systems/GROUND-NOTES.md), [zone colours](systems/ZONE-COLOURS-NOTES.md), [holiday records and picture names](systems/HOLIDAY-NOTES.md), [buildings with moving parts](systems/MOVING-PARTS-NOTES.md), [the weather, clouds and rain](systems/WEATHER-NOTES.md) |
| Building | [Build mode in the viewer](systems/BUILD-MODE-NOTES.md), [prices](systems/PRICES-NOTES.md), [how a line's pieces are chosen](systems/TILING-NOTES.md), [the zone tool](systems/ZONE-TOOL-NOTES.md), [the terrain tools](systems/TERRAIN-TOOLS-NOTES.md), [Customize Your City](systems/CUSTOMIZE-NOTES.md) |
| Lines | [Lines over hills](systems/LINE-SHAPING-NOTES.md), [pipes over rough ground](systems/PIPE-GRADING-NOTES.md), [power lines](systems/POWER-LINES-NOTES.md), [bridges](systems/BRIDGES-NOTES.md), [the bridge question](systems/BRIDGE-QUESTION-NOTES.md), [tunnels](systems/TUNNEL-NOTES.md), [networks' loose ends](systems/NETWORK-ENDS-NOTES.md), [avenues](systems/AVENUE-NOTES.md), [highways](systems/HIGHWAY-NOTES.md), [the subway](systems/SUBWAY-NOTES.md) |
| In the streets | [Movement and signs](systems/MOVEMENT-NOTES.md), [the street sim's tables](systems/STREETSIM-NOTES.md), [lanes, pavements and people's scripts](systems/STREET-LANES-NOTES.md), [the cars on the roads](systems/STREET-CARS-NOTES.md), [trains, buses, boats and people](systems/STREET-LIFE-NOTES.md), [litter and garbage trucks](systems/LITTER-TRUCKS-NOTES.md), [fire engines and crews](systems/FIRE-ENGINES-NOTES.md) |

## The simulation

| Subject | Notes |
| --- | --- |
| Time | [The clock](systems/CLOCK-NOTES.md), [inventions by the year](systems/INVENTION-NOTES.md), [the year's turn](systems/YEAR-END-NOTES.md), [ageing](systems/AGEING-NOTES.md) |
| Growth and demand | [What a zone needs, building families and fillers](systems/GROWTH-NOTES.md), [the zone developers](systems/ZONE-DEVELOPER-NOTES.md), [demand by the game's valves](systems/DEMAND-VALVES-NOTES.md), [the population on the bar](systems/POPULATION-NOTES.md), [residents by age](systems/RESIDENT-NOTES.md), [trade and freight](systems/TRADE-FREIGHT-NOTES.md) |
| Money | [Tax](systems/TAX-NOTES.md), [the departments](systems/BUDGET-DEPARTMENTS-NOTES.md), [road wear and upkeep](systems/ROAD-WEAR-NOTES.md), [ordinances](systems/ORDINANCE-RULES-NOTES.md), [rewards, business deals and landmarks](systems/REWARDS-NOTES.md), [neighbours and deals](systems/NEIGHBOR-NOTES.md) |
| Land | [Land value](systems/LAND-VALUE-NOTES.md), [parks and the aura](systems/PARKS-NOTES.md), [trees](systems/TREES-NOTES.md), [air pollution](systems/AIR-POLLUTION-NOTES.md), [garbage](systems/GARBAGE-NOTES.md) |
| Utilities | [Water](systems/WATER-NOTES.md), [how it is shared out](systems/WATER-SHARING-NOTES.md), [polluted water](systems/WATER-POLLUTION-NOTES.md), [power grids](systems/POWER-GRID-NOTES.md), [plants that break down, and radiation](systems/RADIATION-NOTES.md) |
| Traffic | [Trips](systems/TRIPS-NOTES.md), [traffic](systems/TRAFFIC-NOTES.md), [airports and seaports](systems/PORTS-NOTES.md) |
| Services | [Fire, police, education and health](systems/SERVICES-NOTES.md) |
| Disasters | [Fire](systems/FIRE-NOTES.md), [riots](systems/RIOT-NOTES.md), [tornadoes and whirlpools](systems/TORNADO-WHIRLPOOL-NOTES.md), [earthquakes](systems/EARTHQUAKE-NOTES.md), [locusts and toxic clouds](systems/TOXIC-LOCUST-NOTES.md), [UFOs and space junk](systems/UFO-SPACE-JUNK-NOTES.md), [parades](systems/PARADE-NOTES.md) |
| Scenarios | [Scenarios: the interpreter, the windows, saving one in progress, play-throughs](systems/SCENARIO-NOTES.md) |
| Beyond the game | [Opt-in extensions, clean industry and farm zones](systems/EXTENSIONS-NOTES.md) |

## The interface

- [The viewer, a sandbox for the simulation](ui/VIEWER-NOTES.md): its layout and the switches for the game's mechanics.
- [Where the game keeps its interface](ui/INTERFACE-NOTES.md), and how the game page is built from it.
- [The game page and its window kit](ui/GAME-PAGE-NOTES.md), [the frame round the city](ui/FRAME-NOTES.md) (toolbar,
  information bar, demand meter, small map, pointers, tips, keys), [the opening screens](ui/OPENING-SCREENS-NOTES.md).
- Building: [the five building windows](ui/BUILDING-WINDOWS-NOTES.md).
- Query: [what it says](ui/QUERY-WINDOW-NOTES.md) and [the rows of particular buildings, names, reasons and the
  scroll bar](ui/QUERY-ROWS-NOTES.md).
- Money: [Budget](ui/BUDGET-NOTES.md), [Loans and Business Deals](ui/LOANS-NOTES.md),
  [Ordinances](ui/ORDINANCES-NOTES.md), [Neighbors Map](ui/NEIGHBORS-NOTES.md).
- Advisers and news: [the ticker and the adviser's window](ui/ADVISER-TICKER-NOTES.md), [the advisers'
  topics](ui/ADVISER-TOPICS-NOTES.md), [their Discuss window](ui/ADVISER-DISCUSS-NOTES.md), [triggered
  headlines](ui/HEADLINES-NOTES.md), [petitioners](ui/PETITIONS-NOTES.md), [Meet](ui/MEET-NOTES.md).
- Data: [View Data's maps and layers](ui/DATA-MAPS-NOTES.md), [history, graphs and charts](ui/HISTORY-NOTES.md).
- Settings and files: [Preferences and City Options](ui/PREFERENCES-NOTES.md), [Start New City and Terrain
  Edit](ui/NEW-CITY-NOTES.md), [cities kept in the browser](ui/CITY-LIBRARY-NOTES.md),
  [snapshots](ui/SNAPSHOTS-NOTES.md).
- The rest: [the Emergency menu](ui/EMERGENCY-NOTES.md), [credits](ui/CREDITS-NOTES.md),
  [languages](ui/LANGUAGES-NOTES.md), [the cheat box](ui/CHEATS-NOTES.md).

## Sound

- [Sound](sound/SOUND-NOTES.md): what the port plays and by which rule: music, tools, Query, vehicles, disasters.
- [The sound files and the sound engine](sound/SOUND-FORMATS-NOTES.md): XA, `AUDIO.INI`, the FSC scripts, the
  engine's events.
- [The city's background sound](sound/AMBIENCE-NOTES.md) and [window sounds](sound/WINDOW-SOUNDS-NOTES.md).

## Reviews and reference

- [What is left to finish the game](reviews/COMPLETION-INVENTORY.md).
- [The longplays](reviews/LONGPLAYS-NOTES.md): the recorded play-throughs and what they settled.
- [The manual against the game](reviews/MANUAL-NOTES.md) and [an index of the manual](reviews/manual-index.md).
- [The round trip](reviews/ROUND-TRIP-NOTES.md): what a city file saved by the port keeps, and the checks for it.
- [The sc3kre project](reviews/SC3KRE-NOTES.md): which of its notes agree with the port and which to read first.
- [Release rules](reviews/RELEASE-RULES.md): what must never be committed, and how to cite the game's text.

## Video

- [The video index](video/index.md): which parts of which recording are indexed, with one file per part in
  [`longplay-01/`](video/longplay-01/) and [`longplay-03/`](video/longplay-03/).
- [The beginner's guide video](video/VIDEO-NOTES.md).

## Working on the code

- [`CODE-LAYOUT.md`](dev/CODE-LAYOUT.md): every module of `src` and the rules for new code.
- [`TESTING.md`](dev/TESTING.md): running the checks and browser tests.

## Adding or changing a note

Put a note in the folder for its kind, name it `SUBJECT-NOTES.md`, add a line to this page, and link it from
[`FEATURES.md`](FEATURES.md) where the feature is described. Write it as reference, in the present tense: the game's
rule with where it came from (DLL and address, table, saved files, film), what the port does and where, every figure
that is still an estimate, and what is not built. When a rule changes, change the note to say what is true now
rather than adding to it. Don't quote the game's text at length (see [Release rules](reviews/RELEASE-RULES.md)).

A change that builds, fixes or settles an item of [`COMPLETION-INVENTORY.md`](reviews/COMPLETION-INVENTORY.md)
updates it in the same change: the item taken out or cut down to what is left, and anything newly found missing
added.
