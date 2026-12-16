# Prices, and what building costs

Everything build mode does costs what the game charges, and it comes out of the city's funds. The prices are the
game's own price list; how a bill is counted is partly the game's code and partly this port's reading. The code is
`src/edit/editor.js` (`special`, `placing`, `netCost`, `zoneCost`, `plantCost`, `buildCost`, `bulldozeCost`,
`afford`, `pay`) with the prices read by `parseCosts` (`src/formats/settings.js`). Where the funds are kept in a
city file is in [`../formats/SAVED-CITY-NOTES.md`](../formats/SAVED-CITY-NOTES.md). What the city earns and spends
over a year is in the budget notes (`docs/ui/BUDGET-NOTES.md`, [`YEAR-END-NOTES.md`](YEAR-END-NOTES.md),
[`ROAD-WEAR-NOTES.md`](ROAD-WEAR-NOTES.md)).

## The price list (`SC3BudgetLayer.ini`, "SimCity 3000 Costly Business")

- **`[SpecialCosts]`**: LowDensityZone 10, MedDensityZone 20, HighDensityZone 50, LandfillZone 50, AirportZone 500,
  SeaportZone 250, Dezone 2, Demolish 5, DemolishRubbleTile 5, Level/Raise/LowerTerrain 25, DecorativeWater 150.
- **`[BuildingPlacementCosts]`**: 63 prices keyed by the kind number a building carries in property `0x65`. Road
  16000 = 10, rail 17000 = 10, power line 17100 = 5, tree 300 = 3, pipe 17300 = 5, highway 16001 = 150, subway
  17400 = 150, bridges 16002 to 16004 = 100 / 500 / 1,000, tunnel 16006 = 1,000, police 13130 = 500, fire 13002 =
  500, school 13010 = 500, hospital 13310 = 500, pump $300, tower $150, desalination plant $1,500, treatment plant
  $15,000, coal plant 12111 = 5,000, fusion 12116 = 50,000, space port 12350 = 250,000, a pipe to the map's
  edge $2,000 ...
- Homes, shops, factories, landmarks, rewards and business deals have no price: they cannot be bought in the game
  either, and are free here.

## What a change costs

| Change | Charge |
|---|---|
| A road, railway, power line, pipe | its price for each tile that gains it; a tile already carrying it is free; a crossing pays for the network being added |
| A bridge, a tunnel, a highway | `BRIDGE-QUESTION-NOTES.md`, `TUNNEL-NOTES.md`, `HIGHWAY-NOTES.md` |
| A zone | its price for each tile that changes, plus Demolish for each power line it takes away (`SIMRCI.DLL` 0x1003559f); only the tiles actually zoned are paid for (`ZONE-TOOL-NOTES.md`). Remove zone costs Dezone a tile |
| Trees | 3 a tile planted or thickened |
| A building | the price of its kind, plus Demolish for each tile of trees under it (the price tags on a recording: a school at $505, a ballpark at $2,525; `PARKS-NOTES.md`) |
| The bulldozer | Demolish for each tile cleared: every tile of a building, each network piece, each tile of trees |
| Raising, lowering, levelling land, placing water | `TERRAIN-TOOLS-NOTES.md` |

- An ordinance in force can take a share off a family's price (the tire-recycling ordinance's tenth off roads,
  highways, ramps and bridges), rounded down as the game's price lookup does (`SIMMISC.DLL` 0x10008fbe;
  `NETWORK-ENDS-NOTES.md`).
- If the total is more than the funds, nothing happens and the reason is given beside the pointer ("not enough
  money: this costs ... and the city has ..."). The price of what the tool in hand would do is shown beside the
  pointer ("12 tiles  $120", "Police Station  $500"), the building list shows each price, and anything the city
  cannot pay for is tinted red.
- Undo gives the money back and Save writes the new funds into the file. The funds never go below zero through
  building.
- **Free building** (`editor.free = true`, the viewer's Money switch off) charges nothing; so does the "I am weak" cheat
  (`docs/ui/CHEATS-NOTES.md`). With no price list or no funds in the file nothing is charged either.

## Estimates

- That the game's bulldozer bill is Demolish times the tiles cleared; the price itself is the game's.
- That rezoning a zoned tile costs the new zone's price with no dezoning fee.

## Checked

- `checks/checkedit.mjs`: on every city with room, each step takes exactly the game's price, the saved file
  carries the new funds, undo and redo move the money back and forth; a city with $9 gets no road, zone or building
  and loses nothing. All 59 files give a funds figure.
- `tests/money.mjs` (browser): the pointer shows $10 a tile for road and rail, $5 for power line, $10 / $20 /
  $50 for the three zone densities, $50 landfill, $250 seaport, $500 airport, $2 to remove a zone, $3 a tree, $500 for
  a police station, "free" for a building with no price (Bleak's Abode), $45 to bulldoze a 3 x 3 building; the
  funds fall by exactly that; a $50,000 fusion plant is refused with too little in hand and built at no charge with
  the Money switch off; undo returns the money; the saved file reopens with the funds that were left.
