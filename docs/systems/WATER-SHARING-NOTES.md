# How the water is shared out

How the game shares the water of its pumps, towers and desalination plants among the buildings, read from its code:
each pipe network has only its own sources' water, spread outward from the sources over the network's watered land.
What a source gives in the first place (its distance from the water, pollution and age) is in
`WATER-POLLUTION-NOTES.md`.

## What the game does (SIMUTIL.DLL, addresses at 0x10000000)

The water layer's month is `0x1000e8c4` (called from `0x1000de9a`). It works on bit maps of the city,
one bit a tile, 32 tiles to a word, in rows of y.

1. The two water ordinances set a factor (1 less WaterConservationFactor and WaterMeterFactor in
   hundredths, `0x1000e8f5` to `0x1000e946`). Then each source's output is worked out (`0x1000f771`,
   pumps, see `WATER-POLLUTION-NOTES.md`).
2. **A network for each source not yet counted** (the loop at `0x1000e9c1` to `0x1000ee7c`). It starts
   from that source's tile and grows over the pipe map (`0x1000bbfc`, at most 500 rounds, 500 being
   pushed at `0x1000eab9`). Every source whose tile falls in it and that gives something has its output
   added to the network's supply (`0x1000eb08` to `0x1000eb84`). **A network has only its own sources'
   water.** That loop does not ask whether a source was counted before. A network too long for 500 rounds
   is found again from a later source and counts the sources in both parts twice.
3. The network's watered land is its tiles grown 7 rounds, WaterFromPipe (`0x1000b85c`): the square seen
   in the underground view.
4. **The water spreads from the sources' tiles** over that land (`0x1000f163` then `0x1000f345`, in turn,
   until nothing grows or nothing is left). A round is one step along x, row by row (`0x1000f163`), then
   one step along y (`0x1000f345`). The second goes down strips 32 columns wide, one word of the map, and
   counts the tiles the first just added. Each tile it reaches that wants water (the map at `this+0x6c`)
   is served if the network has more than the tile wants, and the amount is taken off
   (`0x1000f0be`). The first tile it cannot serve sets the supply to nothing. Either way the round is
   finished, so the rest of that round's tiles are reached but not served. Served tiles are taken off
   the list of tiles that want water, and that list is shared by every network: a tile is served once.
5. The tiles reached are added to the watered map (`this+0x68`, `0x1000edbe`). Each source in the network
   is given its share of what the network used: output × (supply − left) / supply, in whole numbers
   (`0x1000ede0`). That is the Query window's Usage.
6. Neighbour deals. The tiles at the edge of a neighbour where pipes leave the map are sources of their
   own, with an output of 1 (`0x1000fb7b`). A network joined to a neighbour the city buys water from has
   no limit (`0x1000fd94` type 2, `0x1000ec37`). One joined to a neighbour it sells to gives the sale
   from what it has left, up to the deal's amount (`0x1000ff16`).
7. When tiles are left unserved, their count is kept (`this+0xc4`, `0x1000eec2`). That count is what
   says the city needs more water.

## What each building wants (the game's code)

- **One tile a building.** When a building is placed (`0x1000dd9f`, any occupant of the building
  kind other than a pump 12810, a desalination plant 12830 or a tower 12840) the water layer sets one
  bit in its map of tiles that want water (`this+0x6c`, `0x1000dff3`), at the middle of the building:
  `(first + last) / 2` each way, rounded down. The bit is cleared when the building goes
  (`0x1000e054`). Nothing looks at the building's state, so an abandoned or half-built building, or
  rubble, wants water as much as one in use.
- **How much** (`0x1000fa58`, asked when the spread reaches that tile): the building's width times
  its depth times the figure `SC3WaterLayer.ini`'s `[AgentIDModifiers]` gives its kind. The kind is
  looked up as it stands, in a table sorted by kind (`0x10028c20`, figures at `0x10028b90`, read at
  `0x1000d16b`), with no parent kind: a police station (13130) finds no line ("13001 Police Station
  (parent)" is never asked for) and wants `DefaultConsumption`, 0. Fillers find no line either.
- **The ordinances** do not cut what a building wants: they divide the network's supply. The
  budget is `supply / factor`, cut to a whole number (`0x1000ec9a`), with factor 1 less
  WaterConservationFactor and WaterMeterFactor in hundredths when each is in force; what is left at
  the end is multiplied back by the factor (`0x1000ed4a`). So a network uses what its buildings want
  times the factor. A network joined to a neighbour the city buys from starts from a supply with no
  end, and what it uses comes out the same way (`0x1000ff88` then counts what was bought).
- **A tile the water reached has water.** The spread map of each network is added to the watered map
  (`0x1000b830`) whether the tile on it was served or not. The want bits left over are only counted
  (`this+0xc4`): that count is the city's need for more water.

**Checked against the saved cities.** A pump's, tower's or desalination plant's Usage is saved with it
(key `8351fdf4`, the low word; `8351fdf3` holds its most and what it gives now). With the rule above,
1,582 of the 2,021 sources in the game's files (each city once) use what the game saved, within 2 in
100 (731 exactly). Leaving out abandoned buildings brings that down to 1,220, leaving out half-built ones
to 845, and looking up the parent kind for police stations to 1,562. Still off: Madrid (its network found twice),
Europolis (it buys water; the port's buildings ask for 4 in 100 less than the game's), London Fires
(the fires) and Mount Herrang (8 in 100 over).

## What the port does (`src/sim/survey.js`, `flow`)

All of the above. Sources go in the city's building order, then the bought edge tiles. The 500-round
limit is kept on the game's maps; on a map larger than the game makes it is 500 for every 128 tiles of
the map's side (`docs/formats/BIG-MAPS-NOTES.md`). `sim.waterUse` holds each source's share for the Query window, and `stats.water` gains
`networks` and `short` (`wanted` is what the buildings in reach want, times the ordinances' factor).
"City Needs More Water" goes by `short`, the tiles in reach of a pipe whose building went without, as
the game's count does.

## Checked

- `node checks/checkwater.mjs`: the game's 59 files hold 221 pipe networks, and no network is short.
  The game saved them with their denser buildings watered: 75,222 of 75,228 have water. Madrid and Rags To
  Riches each have one network too long for 500 rounds, which the game counts twice; with that they have
  all the water they need, as the game saved them.
- In the test town, the main pipe cut in two makes two networks, each tower serving its own half. With
  the south tower gone too, the south has no water although the north tower has some to spare.
- `node tests/water.mjs`: the water in the browser.

## Estimates and limits

- That the table of what each building wants is sorted is a reading: the binary search at `0x1000fa58` needs it, and
  in the file's order it would find 10 of the
  72 kinds, which the saved Usage figures rule out; the sort itself was not seen.
- Within a round, once the supply runs out, the game skips the rest of that row's words but still
  takes the last word of the row (`0x1000f163`); the port takes the whole round. It only moves which
  tiles at the edge of a dry network count as reached.
- The game's growing reads a whole word of 32 tiles at a time and so carries a tile at x = 0 into the
  row above (x = N − 1). This only matters at the map's edge and is not copied.
- Each source starts the spread from the tile it is listed at (the game keeps one position for each).
  That is the same tile for a pump; for a desalination plant it is its first corner.
