# The viewer: a sandbox for the simulation

`SC3JS-Viewer.html` runs the same engine as the game page without the game's interface and without the
game's mechanics in the way. It is for trying the simulation: open a city, change it, run the clock and watch
what the simulation does. The code is `src/ui/`.

## The layout

The city fills the window. Over it:

- **The bar along the top**: the city list, Open (a `.sc3`, `.st3`, `.sct` or `.snr` file), Folder (another game
  folder, where the page was not served with the game), the clock (Pause and the four speeds), three steps
  (+Day, +Month, +Year), the date, the population, the demand bars, the aura, the funds (only with the Money
  rule on), Undo, Redo, Save, Sound and the button that shows or hides the side panel.
- **The tools down the left**: Move, Inspect; Road, Rail, Highway, Power, Pipes, Subway; Zone, Build, Trees,
  Clear, Terrain; Fire unit, Police, Duster. Their keys are those of the old bar (1 to 9, 0, H, S), and T for
  Terrain.
- **The tool in hand**, beside the tools: its name, what it lays (the zone, the highway or subway piece, the
  building list) and how it is used. Hidden with the Move tool.
- **The side panel** on the right, in tabs:
  - *Inspect*: what the Inspect tool found, the rows the game's Query window gives, then every layer of the
    simulation at that tile as numbers (below), and what can be done there.
  - *Layers*: zones, grid, movement, the underground view (pipes or subway), and the game's eight City Layer
    data maps laid over the city (aura, crime, density, power, fire cover, land value, pollution by air, water
    or garbage, traffic) with the Data Map window's water map, drawn by `app/data-maps.js` and laid on by
    `app/view.js`, made again as each month begins. Under them the key: the overlay's colours from the game's
    own tables, from the least to the most. The keyboard's keys.
  - *City*: Budget, Ordinances and Neighbours, each shown or put away by its button, any of them at once, and the
    city's water.
  - *Sim*: the city-wide figures of the running simulation (below), drawn again each day while the tab is open.
  - *Trends*: the sixteen figures of the game's Graphs window over the last 12 months, 10 years or 10 decades.
  - *Events*: the game's Start Disaster list, and a list of what happened (disasters, inventions, ordinances on
    offer, deals, the year's books), latest first, emptied when another city opens. Its buttons show all of it,
    the disasters alone or the rest alone.
  - *Rules*: the switches below, and the switches beyond the game.
- **The line along the foot**: what the page last did and the city's size, and zoom and rotate buttons. The
  disaster alarm and what the city needs stand just above it when there is something to say.
- The engineers' question and the petitioners appear at the top of the map, in the middle, when their rule is on.

## The rules

The simulation always runs by the game's rules. The Rules tab holds the game's mechanics around it, each a
switch; all are off as the page comes, which makes it a sandbox. "As in the game" turns all on, "Sandbox" all
off. The switches are kept in the browser (local storage, `sc3k-viewer-rules`).

| Switch | On | Off |
| --- | --- | --- |
| Money | Building costs the funds at the game's prices and is refused when they run out. | Nothing costs anything (`editor.free`). The funds are not shown. |
| Inventions by the year | Buildings and tools wait for their year (`sim/advisers/inventions.js`). Turning it on takes effect when a city is next opened: what is invented cannot be taken back. | Everything is invented (`inventAll`). |
| Rewards and petitioners | Rewards, deals and landmarks wait to be offered; petitioners wait for an answer. | Every reward, deal and landmark can be placed (a landmark still once); the petitioners' queue waits unseen. |
| Engineers ask first | Bridges, tunnels and connections to a neighbour wait for a yes. | Every question is answered yes at once. |
| Disasters by themselves | Fires, riots and storms come by themselves, as in the game. | None comes unless started from the Events tab. |

The Money switch cannot be turned on where the price list or the city's funds are missing, and the disasters'
switch cannot be turned off while one is under way, as in the game.

`?game` in the page's address turns every switch on for that visit and keeps nothing; the browser tests open the
viewer so, and turn single switches off by their ids (`#rule-money`, `#rule-disasters`). `?invented` still makes
everything invented whatever the switch says.

## Beyond the game

Under the rules, the Rules tab has a switch for each of the port's pieces beyond the game (`app/extensions.js`,
`docs/systems/EXTENSIONS-NOTES.md`). They are kept in the settings the game page keeps (`sc3k-settings`), so a
switch moved on either page holds on both, and the presets leave them as they are. With Clean industry and farm
zones on, the zone list has Clean industry light, medium and dense and Farms after the game's zones, each laying
the game's industrial zone with its tag, and the game's own industrial zones lay the game's tag.

## The terrain tool

One button on the rail (T) holds the game's four Landscape tools (`edit/terrain.js`), chosen in the list beside
it: Raise ground, Lower ground, Level ground, Place water. The button takes up the one last used. Raise, Lower
and Place water work on the tile clicked, and with the button held on every tile the pointer passes, as the
game's do; Level ground levels the rectangle dragged out to the height where the drag began. The previews,
prices and refusals are the game page's (`app/tool-preview.js`).

## Every layer at a tile

Under the Query rows, `ui/inspect.js` gives the simulation's own figures at the tile inspected, read from the
same functions the simulation and the data maps use, each with a bar over its range (point at a layer's name
for the range):

| Layer | Read with | Range |
| --- | --- | --- |
| Land value | `landValue` for the tile's zone (residential where it has none) | 0 to 255 |
| Aura | `auraAt` | -127 to 127 |
| Crime | `crimeAt` (one figure a square of 2 x 2 tiles) | 0 to 255 |
| Police | `policeAt`: the stations' cover and units sent | 0 to 255 |
| Fire cover | `protection`: the stations' cover and units sent | 0 to 255 |
| Flammability | `flammabilityOf` what `burnable` finds | 0 to 255 |
| Density | `density`, the valves' layer at the last month's end | 0 to 255 (the map darkest from 160) |
| Air, water pollution, garbage | `airAt`, `foulAt`, `lyingAt` | to 27,000, 32,000, 16,000 (the maps' most) |
| Traffic | `trafficAt`, the higher of the road and highway planes | 0 to 231 |
| Power, water, radiation | `powered`, `watered`, `radioactive` | on or off |

Pin this tile keeps a tile in the table, beside whatever is inspected next, and its figures follow the clock;
two may be pinned, and the cross over one unpins it. Opening another city forgets them.

The buttons under the table work on the tile inspected: Light a fire (`ignite`, refused under the game's least
flammability), Start a riot (`beginRiot` at the building, up to the game's most at once), Historical (the st
word's bit, as the game's Query window sets it). A fire or riot started so is written in the Events tab, and
comes whatever the Disasters rule says.

## Sim and Trends

The Sim tab (`ui/sim-panel.js`) reads the simulation's own figures, nothing worked out for the page:

- *Demand*: each kind's valve (`sim.valves`, -2,000 to 2,000, a bar from the middle) and last month's supply and
  demand; pointing at a kind gives its cap and tax.
- *People*: residents (`population`), jobs, the share of working age, workers without jobs, mean EQ and life
  expectancy (`ageMean`), approval.
- *Buildings*: occupied buildings, and for each kind what is supplied, what is coming and the empty lots
  (`stats.have`, `coming`, `empty`).
- *Power* and *Water*: made, bought, used, sold, spare; wanted, short and the pipe networks (`stats`).
- *Garbage*: last month's figures (`trash`): made, recycled, burned, buried, sent away, left lying, the
  landfill's load against its room.
- *Services*: the city's mean crime (`crimeMean`, the Graphs window's), crime where people live and work, the
  share of buildings the police and fire stations cover, strikes (`report`).
- *Environment*: the mean air and water pollution (`cityPollution`) and land value (`average`).
- *Traffic*: the mean, the share of tiles jammed and the tiles of each kind (`trafficReport`).
- *This page*: frames a second, the time a day of the simulation and a frame's drawing take, the days run
  (`app/figures.js`).

The Trends tab draws the history the city keeps (`sim.history`, `city/history.js`). Each figure is drawn against
the number the game's graph draws it against (fixed, or the greatest kept value x 1.1), so all share one axis
from nothing to that number. Up to eight can be ticked; a figure takes the first free colour of a fixed eight and
keeps it while it is shown. Pointing at the chart gives every line's number there, and The numbers opens them as
a table. Funds are kept in thousands over -100,000, as the game keeps them, and shown in simoleons. The Sim tab's
workers without jobs and the Graphs window's unemployment differ: the game halves its share.

## Stepping the clock

+Day runs one day; +Month runs to the first of the next month; +Year to the first of January after. The days
run as fast as the page can, fifteen between drawings, with the clock paused; the picture and what the days
brought are shown at the end, as after a jump of days at the fastest speed. A disaster that starts or holds the
clock ends the step there.
