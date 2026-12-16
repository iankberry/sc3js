# Neighbours: connections and deals

Neighbour connections and the deals (power, water and garbage). This says what the game does, what the port does, and
which parts are read from the game's files and code and which are **estimates**.

The short version: **the deals are the game's own, read from its code.** Who can deal, what a neighbour offers, what
it costs, when it ends and what the saved city keeps are the game's rules and the game's numbers, and all 18 deals
and 21 offers in the game's own files follow them to the dollar. **How bought power and water spread through the
city, and what counts as failing to deliver, are the port's.**

## What the port does

- **Four neighbours.** Every city has four neighbouring cities, one beyond each edge of the map, each with a name, a
  mayor and a population. They are read from the saved city and written back with it. Their populations change every
  January.
- **Connections.** A road, a rail line, a power line or a water pipe brought to the edge of the map can be connected
  to the neighbour there. When the line tool reaches the edge the engineer asks, as in the game, and the answer costs
  the game's price: $2,500 for a road or a rail line, $2,000 for a power line or a pipe. Bulldozing the piece on the
  edge takes the connection away, after the engineer has asked "Are you sure you want to destroy the connection …"
  (below).
- **Trips to the neighbours** leave the map only by a connected tile, each way of travelling by its own kind of
  connection: a car or a bus by a connected road, a trip on the highway by a connected highway, a train by a
  connected railway, the subway by a connected subway tube (below). The connections a saved city has are kept, and a
  highway (one connection for its two lanes, `HIGHWAY-NOTES.md`) or a subway tube (`SUBWAY-NOTES.md`) brought to the
  edge is offered one as the other lines are.
- **Trade and freight.** Every road, rail, highway and subway connection a neighbour counts adds the game's own
  amount to the supply of trade (which commerce needs) and freight (which industry needs), on top of what the world
  outside supplies anyway (`TRADE-FREIGHT-NOTES.md`).
- **Six kinds of deal**: buy power, sell power, buy water, sell water, send garbage away, take garbage in. Power goes
  over a connected power line, water through a connected pipe, garbage over a connected road, rail line or highway to
  a neighbour on land, or by sea from any seaport.
- **Offers come from the neighbours**, on the first of a month, when the city's figures invite one, each with a
  neighbour's petitioner (`sim/advisers/petitioners.js`, `docs/ui/PETITIONS-NOTES.md`): a neighbour sells power or water
  once the city uses 80% of its own, buys while it uses under 40% and has more than 1,000 to spare, takes garbage once
  the city's room for it is 90% full and sends some while it is under 60%. An offer waits in the Neighbours window until
  it is accepted or refused.
- **A deal in force.** Buying covers whatever the city is short of each month, at the deal's rate and never for less
  than its smallest fee. Selling is a fixed amount every month for a fixed sum. Ending a deal before 60 months costs
  its penalty, 25 monthly sums. At 60 months the neighbour draws new terms; they can be accepted, or refused, which
  ends the deal for nothing.
- **A deal the city cannot keep ends by itself**, with the penalty: the connection is gone, or there is no power or
  water at it, or the city does not have the amount it sold.
- **The viewer's Neighbours window** (button "Neighbours") lists the four neighbours, the connections to each, the
  deals in force, the offers, and for every other kind of deal why no neighbour offers it. The game page has the
  game's Neighbors Map window (`docs/ui/NEIGHBORS-NOTES.md`). The budget has the deals' income and costs. Garbage
  deals are made like the others.

## From the game's files

- **`NeighborDeals.ini`.** Rates in dollars for each 1,000 units: power 8 to buy and 8 to sell, water 8 and 8,
  garbage 5 and 5, each with 0 to 5 more by chance (`DEAL_RATE_VARIABLE`). `PercentPopForSell=25`,
  `PercentPopForBuy=10`. Units for 1,000 people: power 500, water 200, garbage 650. Smallest monthly fees:
  `MIN_POWER_BUY=30`, `MIN_WATER_BUY=25`, `MIN_GARBAGE_EXPORT=20`. `DEAL_PENALTY_MULTIPLIER=25`.
- **`Advisor-Utilities.ini`, `[NEIGHBOR_DEAL_CONSTANTS]`.** `MINIMUM_DEAL_POPULATION=5000`,
  `LOW_TREASURY_LEVEL=10000`. The three `MIN_..._SELL` and `..._IMPORT` lines of 1000 are in the file, but the code
  does not read them by name: it has 1000, 1000 and 500 built in.
- **`SC3BudgetLayer.ini`, `[BuildingPlacementCosts]`.** The price of a connection: 16017 `RoadNeighbor` 2500, 17006
  `RailNeighbor` 2500, 12102 `PowerNeighbor` 2000, 17207 `HighwayNeighbor` 5000, 17310 `PipesNeighbor` 2000, 17410
  `SubwayNeighbor` 4000.
- **`SC3ValveLayer.ini`, `[ConnectionValveEffects]`.** What a connected tile supplies: a road 12,000 of trade (5001)
  and 12,000 of freight (8001), a rail line 25,000 of freight, a highway 10,000 of trade and 7,000 of freight, a
  subway 25,000 of trade. The world outside supplies 25,000 of trade and 70,000 of freight before any connection
  (`InitialConnectionSupply`; `TRADE-FREIGHT-NOTES.md`).

## From the game's code

Addresses are as loaded at 0x10000000. The neighbours belong to an object of `SIMMISC.DLL` (its table of functions is
at 0x10040bf4).

- **The six kinds**, by number: 0 buy power, 1 sell power, 2 buy water, 3 sell water, 4 send garbage, 5 take garbage.
- **Which neighbour an edge leads to** (0x10016f13): the edge x = 0 is neighbour 0's, y = 0 neighbour 1's, x = N - 1
  neighbour 2's, y = N - 1 neighbour 3's.
- **Connections** are tiles kept in six lists, one for each kind (rail, road, pipes, power, highway, subway), and
  each neighbour counts the tiles that lead to it (0x10016df0 adds one, 0x10016e7e takes one away).
- **Who can deal** (0x10017b64). Buying power: a power line connected to that neighbour. Selling power: the same, and
  one of those tiles has power. Water: the same with pipes and water. Garbage: a neighbour on land with a road, a
  rail line or a highway connected to it, or any seaport in the city (a neighbour across the water only by seaport).
- **Which neighbour** (0x1001701e): none while a deal of that kind is in force; otherwise the first, starting from
  one picked by chance, that can deal and has no deal in that commodity in either direction.
- **The offer** (0x1001761c). The rate is the kind's constant plus 0 to 5; a neighbour never sells for less than it
  pays for the same thing. _When the city sells or takes garbage:_ the size is the neighbour's population times 25
  over 100,000 (at least 1) times the commodity's units, no more than the city can spare (power and water), rounded
  up to a whole 1,000; the monthly sum is the size times the rate over 1,000; the penalty is 25 monthly sums. _When
  the city buys or sends garbage:_ the quote is the city's population times 10 over 100,000 (at least 1) times the
  units, rounded up to a whole 1,000, at the rate; the smallest monthly fee is the quote or the setting's minimum,
  whichever is more; the penalty is 25 quotes; the size is whatever the city comes to buy.
- **Accepting** (0x10017d45) makes the offer the deal in force from today. **Ending** (0x10017f89) costs the penalty
  before 60 months and nothing after.
- **Every month** (0x100190a1, 0x10018cd5) each deal is a month older and its condition is asked again; a deal whose
  condition fails is ended with the penalty.
- **Every January** (0x10018f14) each neighbour's population changes by twelve draws of 0 to 3,800 less 1,200; with a
  chance of 15 in 1,000 it is halved; it is kept between 1,000 and its ceiling (4,000,000 in every file).
- **The money.** Income (0x10018f95) is rate times size over 1,000 for every sale. Cost (0x10019000) is the same for
  every purchase, never under its smallest fee. Penalties are paid once (0x10019077).
- **After 60 months** (0x100170e6; `SIMADV.DLL` 0x1001b516) new terms are drawn. For a purchase they are offered only
  if the rate is higher. For a sale the rate is never lower and the size follows the neighbour's population again;
  they are offered if the size or the rate has grown. With nothing to offer the count starts again at 0. New terms
  left unanswered are taken by themselves after 66 months.
- **When a neighbour offers** (`SIMADV.DLL`, the utilities adviser, 0x1001a860 on): sell power or water while use is
  under 40% of capacity, more than 1,000 is spare and the city has more than 5,000 people; buy at 80% of capacity;
  take garbage while it is under 60% of capacity with more than 500 spare and more than 5,000 people; send garbage at
  90%.
- **Demand** (`SIMRCI.DLL` 0x1002efe8): the number of connected tiles of each kind, all neighbours together, times
  the figures of `[ConnectionValveEffects]`. A highway is two tiles wide and so counts twice.
- **Water bought** (`SIMUTIL.DLL` 0x1000fb7b): with such a deal in force every pipe tile connected to that neighbour
  is a place water comes from.
- **The ways out for trips** (`SimTransit.dll` 0x10005983). When a road, highway, railway or subway piece is placed,
  the traffic layer marks its tile in its own tile flags, and asks the neighbours object (+0x58, with the kind and
  the tile) whether the tile is a connection of that kind: 1 for a road (bit 0x400), 4 for a highway (0x800), 2 for a
  railway (0x1000), 6 for the subway (0x2000). Only those bits make a way out. The arrival test (0x10008a94): a trip
  by car (1) or by bus (0x41) has arrived on a 0x400 tile, and otherwise looks for a building of the kind it wants
  within reach; on a highway (2, or 0x42 by bus) it arrives only on a 0x800 tile, by train (4) only on 0x1000, by
  subway (8) only on 0x2000.
- **The question before a connection goes** (`SIMNTWRK.DLL`). The bulldozer (`SIMGEOM.DLL` 0x10007980) hands each
  network piece it takes to the network manager's 0x1000909f, which calls 0x100090f4 with "ask" set. That asks the
  neighbours object whether the piece's tile is a connection of any kind the piece carries (road 1, rail 2, power 3,
  highway 4, pipes 5, subway 6); if so it puts up the Engineer's Report (0x10006018: title SC3StringsWindow 0x252,
  text 0x268 "Are you sure you want to destroy the connection …", Yes and No, the same window as the offer of a
  connection, 0x251). Yes takes the piece and its connections (+0x54 for each kind); No leaves that piece where it
  is. The same manager's 0x1000929a takes a piece without asking (the bridge and tunnel drag's own clearing).
- **Seaports and airports are not connections.** The demand layer's connection supply (`SIMRCI.DLL` 0x1002efe8)
  counts only the neighbours' road, rail, highway and subway connections (+0xdc, +0xd8, +0xec, +0xf0) against
  `[ConnectionValveEffects]`. A seaport, an airport and the Spaceport supply trade and freight as buildings, by
  `[AgentValveEffects]` 12310, 12330 and 12350, and are ends of trips by `SimTransit.dll` 0x1000532c
  (`PORTS-NOTES.md`); a seaport also lets garbage travel (above).

## From the saved cities

- **Where it is.** The neighbours are an object of their own after the tile grid, with version 505 in its header. All
  59 files have one (38 cities, scenarios and starter towns, and the terrains). It holds 20 bytes that are kept as
  read; the four neighbours (name, mayor, population, ceiling, a byte for "on land", six counts of connected tiles in
  the order road, rail, power, pipes, highway, subway, six bytes for "a deal of this kind is in force"); the deals in
  force and then the offers (the neighbour's name, a text, size, monthly sum, neighbour, kind, months, penalty,
  smallest fee, rate, year); and the six lists of connected tiles in the order rail, road, pipes, power, highway,
  subway, each tile as x times 65,536 plus y.
- **The arithmetic holds.** Every one of the 18 deals in force and 21 offers in the files has a rate within its
  kind's range; every sale has a size that is a whole 1,000, a monthly sum of size times rate over 1,000 and a
  penalty of 25 of them; every purchase has a monthly sum of what was bought at the rate or its smallest fee. Berlin
  takes 11,900 tons of garbage a month at $9 for $1,071; Sacramento sells 45,000 of power at $12, Seoul 31,000 at
  $10; Moscow buys power and water, London water; Frankfurt has an offer waiting, Madrid three.
- **Who can deal holds too.** Every deal and offer in the cities is with a neighbour that can make it by the rule
  above (the right kind of connection to that neighbour, or a seaport), and all of them are still standing after a
  month in the port.
- **Moscow's purchase.** The file says Moscow bought 32,897 of power last month. The port's count of what Moscow
  uses, less what its plants make, comes to 34,757 by the ordinary fillers' figures and about 32,170 with the holiday
  records the game uses (`HOLIDAY-NOTES.md`).
- **A connection is made, not implied.** 877 tiles are connected in the 59 files, every one on the edge. But most
  edge tiles that carry a road, a pipe or a line are _not_ connected (36 of Seoul's 147 road tiles on the edge are; 4
  of London's 438 power-line tiles). The ones that are have the line coming to the edge from inside the map (in the
  cities and starter towns, 160 of 162 such road ends); a line running along the edge is almost never connected (4 of
  137 such road tiles, 2 of 470 for power lines). The pieces on connected tiles are ordinary pieces.
- **The counts and the lists can disagree** (Frankfurt's 16 connected highway tiles are counted as 0). The game asks
  the counts whether a neighbour can deal, and so does the port.

## From the play-through and the manual

- **The play-through** shows the Engineer's Report asking "Do you want to make a connection to your neighbor for
  $2,500?" with No and Yes when a road or a power line reaches the edge (18 times). No deal is ever taken in it, and
  Neighbor Deals is $0 in every budget.
- **The manual** (pp. 62, 97, 104, 119 to 120): power needs a line to the border, water a pipe, garbage a road, a
  highway, a rail line or a seaport; buying supplies what the city is short of, for a monthly charge by the amount
  with a minimum fee and a penalty to cancel; selling is a fixed amount, and failing to deliver ends the deal with a
  penalty; a deal can be ended for nothing when the neighbour comes to renegotiate.

## Estimates

- **Where a connection can be made.** The game asks when a line reaches the edge. The port asks when a line laid with
  the road, rail, power or pipe tool has an end on the edge and comes to it from inside the map. A line along the
  edge is not asked about. Laying over an unconnected end again asks again.
- **Bought power.** The power layer's side of a deal was not read. In the port the tiles connected to the neighbour
  have power, as a plant does, and the neighbour covers whatever the city uses beyond what its own plants make.
- **Bought water.** The game's water comes in at the connected pipes (read). How much is drawn there was not read. In
  the port the neighbour covers whatever is wanted beyond what the city's pumps make. London shows that the game does
  it otherwise: its pumps make more than the city uses, and it still bought 20,752 last month, so in the game the
  buildings near the connection must drink the neighbour's water first.
- **Sold power and water.** A sale is added to what the city uses. It is delivered while the city's power covers its
  own use and the sale together, and while water still reaches the connected pipe after everybody nearer has drunk. A
  sale that is not delivered on the first of a month ends with its penalty.
- **Room for garbage.** The adviser's two garbage figures were not traced. The port takes the load as what the
  landfill holds, what the burners took last month and what found no room; the capacity is what the landfill's tiles
  can hold and what the burners take in a month.
- **When offers are looked at**: on the first of each month. An offer that was refused is not made again for 12
  months. An offer whose neighbour can no longer deal is withdrawn.
- **The penalty** is taken from the funds at once, not with the year's books.
- **The bulldozer's question** comes up for each connected tile of a stroke, one after another, and the stroke is
  cleared once every one has been answered; only what goes is paid for. In the game each piece is asked about as it
  is taken; when the money is taken there was not read.
- **The text of a deal** in the file is a placeholder in every one of the game's deals; deals made by the port leave
  it empty.

## Not built

- **What `LOW_TREASURY_LEVEL` does**: in the game it only changes how urgently the adviser speaks.

Garbage from a neighbour arrives with no truck, in the game as in the port (`LITTER-TRUCKS-NOTES.md`, "A neighbour's
garbage"). Seaports and airports are not trade connections in the game (above). The national population is grown by
the game's rule (`docs/ui/HISTORY-NOTES.md`).

## How it is put together

- `src/city/neighbors.js`: reading and writing the object, the six kinds of deal, `neighborOf()`, adding and
  dropping a connected tile. `City` reads it into `city.neighbors` and writes it back in `serialize()`.
- `src/edit/links.js`: `linkOffers()` (what a line just laid could connect), `link()`, `linkCost()`,
  `unlinkGone()` after the bulldozer. Undo keeps the connections.
- `src/sim/city-hall/neighbors.js`: `canDeal()`, `pickNeighbour()`, `termsOf()`, `propose()`, `accept()`, `decline()`,
  `cancel()`, `wantsDeal()`, `dealBooks()`, `neighbourMonth()`, `linkSupply()`.
- `src/sim/survey.js`: bought and sold power (`stats.power`), bought and sold water (`stats.water`), and the
  connections' trade and freight.
- `src/sim/utilities/garbage.js` asks `dealOf()` for the two garbage deals.
- `src/ui/neighbor-window.js`: the viewer's window, the engineer's question, the status line's news.
- `src/edit/links.js` `linksGoing()`: the connected tiles a bulldozer stroke would take; `bulldoze(tiles, keep)`
  and `bulldozeCost(tiles, keep)` leave the kept ones. `app/tool-preview.js` `linkGoneQuestion()` asks for each, on
  both pages; the game page shows it as the Engineer's Report.
- `src/sim/transport/traffic.js`: the four way-out bits, from `city.neighbors.links`.
- `src/game/frame/tools.js` (the game page): `askLinks()`, the engineer's question in the game's own look and words
  once a line laid with the toolbar reaches the edge: the Engineer's Report (SC3StringsWindow 0x252), a warning sign,
  "Do you want to make a connection to your neighbor for %s?" (0x251) and No, Yes (SC3StringsMessage 0x1c, 0x1b), as
  on film (longplay #1, part 12 at 3:10).

## Checked

- `checks/checkneighbors.mjs`: all 59 files read and write back byte for byte, their connected tiles lie on the
  edge and their deals follow the arithmetic; the settings; Moscow buys what it is short of, Sacramento and Seoul
  sell, Berlin takes garbage, Farmsville's seven connections add 48,000 of trade and 123,000 of freight; in Capitol
  City a road to the edge is offered to the right neighbour for $2,500, connected, saved, undone and bulldozed (the
  connected road is a way out for trips and the road beside it is not; a bulldozer stroke names the one connection,
  keeps it when told to and charges only for what goes); in Farmsville power and water are sold and bought through a
  new line and a new pipe, a deal ends with its penalty when its line is cut, the term of 60 months works and the
  neighbours grow in January.
- `checks/checkgarbage.mjs`: the garbage deals.
- `checks/checktraffic.mjs` with trips leaving only by connected tiles: the middle city's road traffic 1.01 of
  the game's, all 25 cities within the check's range, the middle correlation 0.48; the subway, which leaves the map
  by its own connections, comes to 0.93 of the game's in two cities and 1.02 in two more.
- `tests/neighbors.mjs` (browser, Retina scale): the window in Berlin with the file's deal; the engineer's
  question and a connection made with the road tool in Capitol City; an offer that comes by itself in Farmsville and
  is refused.
- `tests/game-links.mjs` (the game page, Retina scale; needs the game's UI files): in Riverfront the Engineer's
  Report for a road to the edge, No leaving it unconnected, Yes connecting it for $2,500; a road along the edge asks
  nothing; a power line asked about for $2,000 and connected; the bulldozer over the connected road asks the game's
  question, No keeping that tile and clearing the rest, Yes taking it.

## Open questions

- How the game shares bought water and power between the connection and the city's own plants (see London).
- The second measure, "more than 30", beside the 80% in the adviser's conditions for buying power and water.
- What switches a kind of deal off for the adviser (a flag for each kind beside the conditions).

