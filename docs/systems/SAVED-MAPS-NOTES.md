# The simulation's maps in a saved city

A saved city is a run of objects (the file format is in the notes on the saved city). Those after the tile grid hold
the simulation's own maps: the game's answer for crime, land value, flammability, garbage, traffic, people per tile
and the aura is in every saved city, to hold a rule against. This note is an index of where each is; the subject
notes have the layouts. Counted from the grid object, with a map stored as the tile planes are,
`plane[(W-1-x)*W + y]`, W = N, N/2 or N/4:

| Object | What it holds | Where it is described |
|---|---|---|
| +12 | two planes of a byte a tile: last month's and this month's map of the demand valves' layer (what a tile of a building supplies plus its jobs: a small home 23, a small shop 35); 24 bytes; the ordinances (a count, six bytes each); the aura, a signed byte for each square of 4 x 4 tiles, then the aura's pass and history | [`TRIPS-NOTES.md`](TRIPS-NOTES.md), [`ORDINANCE-RULES-NOTES.md`](ORDINANCE-RULES-NOTES.md), [`PARKS-NOTES.md`](PARKS-NOTES.md) (`city/aura-record.js`) |
| +13 | the pollution layer: the water's and the air's pollution and the salt bit by the square, the garbage of every tile, what every square makes, the 12 months' garbage books (the eighth object in a starter town) | [`WATER-POLLUTION-NOTES.md`](WATER-POLLUTION-NOTES.md), [`GARBAGE-NOTES.md`](GARBAGE-NOTES.md) |
| +14 | **crime**: N/2 x N/2 bytes at the start, then where the layer's pass stands, the history, the list of squares, a plane and the cached table | [`SERVICES-NOTES.md`](SERVICES-NOTES.md), "Crime as the game keeps it" (`city/crime-record.js`) |
| +15 | **the residents by age**: education, health, share of the people and life expectancy for ages 0 to 89, grades and strikes | [`RESIDENT-NOTES.md`](RESIDENT-NOTES.md) |
| +18 | **land value**: N/2 x N/2 bytes at the start (0 on roads), then the pass and the history of the city's average | [`LAND-VALUE-NOTES.md`](LAND-VALUE-NOTES.md) |
| +19 | the traffic planes, shown and today's, with the bitmaps of each tile's last trip; the funds; the budget's record (tax rates, funding, the year's sums, loans) | [`TRAFFIC-NOTES.md`](TRAFFIC-NOTES.md), [`TRIPS-NOTES.md`](TRIPS-NOTES.md), [`TAX-NOTES.md`](TAX-NOTES.md), [`BUDGET-DEPARTMENTS-NOTES.md`](BUDGET-DEPARTMENTS-NOTES.md), [`../ui/BUDGET-NOTES.md`](../ui/BUDGET-NOTES.md) |
| +22 | an N x N bitmap: not identified | |
| +23 | **flammability**: 8 bytes, then N x N bytes, each building's or tree's own number as the fire rule moves it | [`FIRE-NOTES.md`](FIRE-NOTES.md) |
| +24 | a 64 x 64 map, mostly empty: not identified | |

Two smaller objects sit round the pollution layer: the 660-byte one after it is the electricity chart (12 months by
10 kinds of plant), and the 717-byte one before it the population and jobs histories
([`../ui/HISTORY-NOTES.md`](../ui/HISTORY-NOTES.md)).

Only one land value map is kept, not one for each kind of zone: it is valued at each place for the kind of building
that stands there ([`TAX-NOTES.md`](TAX-NOTES.md), "Land value and the buildings on it").
