# Bridges

A straight road or rail line drawn from one bank to the other becomes a bridge, with the game's own bridge
artwork, a ramp on each bank and the banks reshaped. What is here was read off the bridges in the bundled cities
(273 road and 71 rail) and off five bundled terrains that can be compared with the cities built on them. The game's
own bridge routine (`SIMNTWRK.DLL` 0x1000122a: its price, its question, how it shapes the banks and when it gives
up) is in [`BRIDGE-QUESTION-NOTES.md`](BRIDGE-QUESTION-NOTES.md); the two plain tiles behind each ramp and the
shortest line that bridges in [`NETWORK-ENDS-NOTES.md`](NETWORK-ENDS-NOTES.md). Power lines over water are in
[`POWER-LINES-NOTES.md`](POWER-LINES-NOTES.md), highway bridges in [`HIGHWAY-NOTES.md`](HIGHWAY-NOTES.md).

The code is `src/edit/bridges.js` (`waterRuns`, `planBridge`, `bridgeRun`, `bridgeAt`) with the table `BRIDGES`
in `edit/tables.js`.

## Which bridge

The number of tiles between the ramps chooses it, as in the saved cities:

| Tiles between the ramps | Road | Rail |
|---|---|---|
| 2 to 5 | plain bridge on piers | rail bridge (any length) |
| 6 to 9 | arch bridge (the game's "Harbour" pieces) | |
| 10 to 17 | suspension bridge with stone towers ("Brooklyn") | |
| 18 and more | long red suspension bridge ("Golden Gate") | |

The saved cities have road bridges of every length from 2 to 13, and of 15, 17, 19, 21 and 24 tiles; the long
suspension bridge is only seen at 19, 21 and 24, so its fill rule rests on three bridges. Rail bridges run from 2 to
19. On the longplay a plain road drag across 17 tiles of water became the stone-towered suspension bridge.

## How the game stores a bridge

- Ordinary network pieces (list 0 of the save), one a tile: a **ramp** on the last tile of each bank and a bridge
  piece on every tile between. The ramp at the low-numbered end is turned 2, the one at the high end 0.
- Every bridge piece has its height `z` at the water's level. **The roadway in their pictures is seven above it**
  (measured from the yellow line in all 46 road bridge pieces). A ramp's `z` is 5 above the water for a bridge along
  x and 7 above for one along y (the two ramp pictures are anchored differently).
- The ground under a ramp tile is always the same shape: the edge toward the land 5 above the water, the edge toward
  the water 3 above (546 of 546 road ramps); the ramp's roadway rises from five to seven. Behind the ramp the ground
  comes back to its natural height on ordinary slope pieces. How the game sets it is in
  [`BRIDGE-QUESTION-NOTES.md`](BRIDGE-QUESTION-NOTES.md), "The banks".
- Ground under the bridge that stood above the water is cut down to the water's level; ground below it is left.

### The pieces

`W` is the number of tiles between the ramps. A "unit" is laid `floor(W / unit length)` times in the middle (once
only for the arch); the tiles left over get the fill piece, half before the units (rounded down) and the rest after.
`/2` is a piece turned 2.

| Bridge | Ramp (x, y) | Along x | Along y |
|---|---|---|---|
| Plain, W 2-5 | `4683`, `4682` | `57`, `58` in turn, the last always `58` | `2c07`, `2c01` in turn |
| Arch, W 6-9 | `4684`, `4685` | unit `4693 4691 468f 468d 468b 4689`, fill `4695` | unit `468a 468c 468e 4690 4692 4694`, fill `4696` |
| Suspension, W 10-17 | `4683`, `4682` | unit `2c04 2c05 53 52 51`, fill `58` | unit `2c06 2c08 2c0b 2c0a 2c09`, fill `2c07` |
| Long suspension, W 18+ | `3ec3`, `3ec6` | unit `2c28/2 2c27/2 2c26/2 2c25/2 2c24/2 2c25 2c26 2c27 2c28`, fill `2c02` | unit `3eb5 3eb4 3eb3 3eb2 3eb1 3eb2/2 3eb3/2 3eb4/2 3eb5/2`, fill `3eb0` before and `3eb0/2` after |
| Rail | `3b`, `3c` | `5a`, `3e82` in turn, the last always `3e82` | `3e83`, `5b` in turn |

The pieces' own family numbers are plain and suspension 16003, arch 16004, long suspension 16007, ramps 16011, rail
17003; the price does not follow them ([`BRIDGE-QUESTION-NOTES.md`](BRIDGE-QUESTION-NOTES.md): $100 a tile of water
for every style, rail too).

### Where a bridge begins and ends

Five bundled terrains (Berlin, Frankfurt, London, Madrid, Moscow) have a city of the same name built on them, so the
ground before and after 120 bridges can be compared.

- A bridge covers every tile on the line that has **a corner at the water's level or under it**, not only the tiles
  under water: in practice the water and one shore tile at each end. The ramp stands on the first tile wholly above
  the water. Starting from the wet tiles and taking one such shore tile at each end gives exactly the game's bridge
  for 102 of the 113 bridges that still have water under them in the terrain file (taking only the wet tiles gives
  49).
- Two tiles that meet at a ditch whose corners are at the water's level get a bridge too, although neither is under
  water. Madison has seven of these.
- The deck is at the lowest water level found under the bridge. A lake can sit a step above the sea beside it in the
  water map (Sacramento, Craterville); the deck is at the lower of the two in 343 of the 344 bridges.

## What the tools do

- With the Road or Rail tool, a straight line that crosses water is laid as a bridge; the tooltip names it and prices
  it before the second click ("21 tiles, with a suspension bridge over 15" and the price), and the engineers'
  question comes before it is built.
- **The bulldozer** takes a whole bridge, ramps included, from a click on any of its tiles (`bridgeAt`). The banks
  stay as the bridge left them (the game does the same), and drawing the same line again gives the same bridge
  without moving any more ground.
- **Undo** puts back the pieces and the ground; **Save city** writes the new ground, so a saved bridge reopens as it
  was.
- A bridge is refused, with the reason in the tooltip, when the line does not start and end on dry land, is not
  straight, has a building or another network's piece on a ramp tile or under the bridge, would put a ramp at a
  junction, or would move ground beside something the game's test forbids (`BRIDGE-QUESTION-NOTES.md`). Water the
  line's own network already crosses does not count.
- **Two bridges on one line need room between them**: where two stretches of water on a line have a single tile of
  land between them, both bridges would need it for a ramp, and the line is refused. The banks are shaped once every
  bridge on the line is in place, and the bank of one leaves the ground under another alone.

## Estimates

- **One shore tile, no more.** A line that runs a long way beside the water with a corner touching it is not turned
  into a bridge; only wet tiles and ditches start one.
- The game lets the player choose among the styles a length allows; here the length chooses.

## Not built

- Choosing a bridge's style. A diagonal bridge (the game has none).
- Ships do not check that a bridge leaves room for them.

## Checked

- `checks/checkbridges.mjs` (about five minutes): 272 of the 273 road bridges and all 71 rail bridges in the
  bundled cities have exactly the pieces, turns, heights and ramp ground build mode would lay over the same number of
  tiles. Each is bulldozed from one tile and drawn again with the tool and comes back the same, but for the three
  the bank test now refuses ([`BRIDGE-QUESTION-NOTES.md`](BRIDGE-QUESTION-NOTES.md), "How it is checked"). On the 15
  terrains 3,172 new bridges of every length the maps offer, along x and along y, are laid, saved and read back,
  bulldozed whole, laid again on the banks the first left (same bridge, no ground moved) and undone to the original
  bytes.
- Three of the game's own bridges do not fit: one in the scenario Separation Anxiety stands a step above the water,
  and two in Craterville's crater lake are re-laid a tile shorter, because that lake's water map does not reach its
  shore.
- `tests/bridge.mjs` (browser): on the Bonn terrain a plain, an arch, a suspension and a long suspension bridge
  are laid with the Road tool and a rail bridge with the Rail tool, through the question; the tooltip names and
  prices each; the pieces laid are the ones previewed; the picture matches a redraw from nothing after each; one
  click of the bulldozer takes a bridge and its ramps, and undo puts it back; a road started in the water is refused
  with the reason.
