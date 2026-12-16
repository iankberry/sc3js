# Litter and garbage trucks in the city view

Garbage with nowhere to go (`docs/systems/GARBAGE-NOTES.md`) is seen where it lies, and garbage trucks drive in the
city view. This is what the game does, what the city view does, and which parts are read from the game's files and
code and which are **estimates**.

The short version: **litter is the game's own rule, read from its code.** A lawn, a yard or a field with garbage on
its tile is drawn as a pile of garbage, and goes back to what it was when the garbage is gone. **The trucks are the
game's own vehicles at the game's own buildings; where they drive is the port's**, as it is for every car that
follows the simulation's trips.

## What the city view does

- **Piles of garbage.** When garbage finds no room (no landfill, a full one, burners too small, no deal with a
  neighbour), what the game does not let vanish stays on the tiles it came from. On every such tile that holds a
  lot's *filler* of one tile (the lawn beside a house, a yard, a car park, a farm's field), the filler is drawn as
  one of the game's two "Piles of Garbage". Once every square has had its turn after the garbage has somewhere to go,
  the lawns are back.
- **Buildings do not change.** A house with garbage at the door looks as it did; so does bare ground. Only fillers
  change, and of those only the one-tile ones show a pile.
- **The flag in the file.** A filler with garbage on its tile carries bit 0x100 of its st word (the building's +0x1c,
  the word the game saves for each building), set and cleared the day its square's garbage is dealt with
  (`sim/utilities/garbage-pass.js`), so a saved city keeps it as the game does (`docs/reviews/ROUND-TRIP-NOTES.md`).
- **The Query window** on a littered lawn shows the pile as its picture, under the lawn's own name and rows.
- **Garbage trucks** drive between the landfill, the incinerators and the Waste to Energy plants and the town.
  **Recycling trucks** do the same from the recycling centers. They are out only from buildings that took something
  in last month: a landfill that is given nothing, or a recycling center without power, sends none.

## From the game's files

- **`SC3BuildingLayer.ini`, `[DefaultBuildingData]`.** The table of stand-in pictures (`state:size:kind=occupants`)
  that the port reads for lots being built, abandoned or burnt has a third sort of line, ending `:G`, 23 of them. The
  game's own comments call them "with accumulating garbage". For a one-tile lot that is occupied (state 1), abandoned
  (2) or being built (4) the line names occupants 10005 and 10028; for the larger sizes and for ruins (8, 16) the
  `:G` line names a plain stand-in (for most the same one as the line without a letter).
- **`Occupant.ini` and the building table.** 10005 and 10028 are both called "Piles of Garbage", one tile each, of
  kind 12854. **`CitySim.ini`** lists 12854 as `Litter`, beside 12850 `Landfill`, 12851 `Recycling` and 12852
  `Incinerator`. No program file of the game holds the number 12854 or the two occupants' numbers as a constant in
  its garbage code: the piles come about through the table alone.
- **`SC3Pollution.ini`:** `GarbagePollutedThreshold=1`. One unit, a tenth of a ton, is enough.
- **The trucks.** `VCLPROD.IXF` (the "vehicle producers", `docs/systems/STREETSIM-NOTES.md`): producer 15 has one
  vehicle, type 56, the **Garbage Truck** (occupant 11506), at a rate of 0.05; producer 16 has one, type 57, the
  **Recycle Truck** (11507), at a rate of 1. A building names its producer in property `0x6c` of its line in the
  building table. Producer 15 is named by the incinerator (10003), the Waste to Energy plant (10029) and six landfill
  heap pictures (10007, 10009, 10011, 10044, 10055, 10057; four of them are among the eight that stand in the game's
  own cities, and 10055 is the second commonest); producer 16 by the recycling center (10004) and nothing else.
- **People.** The heaps and the two piles name people producer 50, whose two walkers are the game's hobos (types 36
  and 37). Not built: see below.

## From the game's code

Addresses are as loaded at 0x10000000.

- **`SIMGEOM.DLL` 0x100044e2** reads the table. The key's optional letter is tested at 0x10004639: `F` sets one mark
  ("filler"); `G` sets a second ("garbage") and the first as well. So a `:G` line is a stand-in for a *filler with
  garbage*, never for a building.
- **`SIMGEOM.DLL` 0x100048a1** picks the stand-in for a building: its state, its size, its kind, whether its
  building-table line is a filler (bit 8 of property `0xca`) and whether the building itself carries flag 0x100.
  Where the table has no line for the kind it tries the kinds above it and at last kind 100.
- **`SIMRCI.DLL` 0x100182cd**, in the zone developer's visit to a tile: if the building there is a filler, it asks
  the pollution layer whether the tile is "garbage polluted" and compares that with the building's flag 0x100.
  Polluted and not flagged: the flag is set. Flagged and not polluted: it is cleared. Either way the building's state
  is set again (0x100187dd), which is what swaps its picture. A building that is no filler is never asked.
- **`SIMECO.DLL` 0x10008eab** is that question: the tile's garbage is at least `GarbagePollutedThreshold`.

Put together: **a filler whose tile holds any garbage shows the table's `:G` stand-in, which for a one-tile filler is
a pile of garbage.** That is what `Assets.shownAs(building, littered)` and `City.litterAt(x, y)` do.

## From the saved cities, the play-through and the manual

- **No saved city has litter.** None of the 38 cities, scenarios and starter towns has garbage on a tile outside its
  landfill (`docs/systems/GARBAGE-NOTES.md`), none has a building of kind 12854, and so nothing in them is drawn as a
  pile. There is no saved picture to compare with.
- **The play-through** never lets garbage pile up either: the index of all 26 parts has landfills, incinerators and
  recycling centers but no piles in the streets. It was not searched frame by frame for garbage trucks. Parts 2 to 4
  show the landfill and the incinerator up close and are where to look.
- **The manual** says garbage with nowhere to go "piles up in the city, visibly" (pp. 47, 102 to 103), and that
  zoomed in, garbage trucks can be seen going to the landfill (p. 18).

## Estimates

- **When the picture changes.** The game changes a filler when its zone developer next visits the tile. The port
  changes it on the day the tile's square has its turn in the pollution pass and its garbage is written.
- **Which tiles have garbage** is the game's rule (`docs/systems/GARBAGE-NOTES.md`, "From the game's code"): each
  square's garbage is dealt with on its day in the pollution layer's shuffled list, and the squares whose turn comes
  while the landfill has no room keep theirs.
- **Where the trucks drive.** The game's street life puts a building's vehicles on the road beside it and has them
  drive on like any car. The port's truck drives a *round*: from its building to the road by a home, shop or factory,
  or from such a door back to its building, half each, and goes when it arrives. A round is found lane by lane (the
  two sides of an avenue are different roads to a truck), reaches up to 100 lanes' drive (`TRUCK_REACH`) and is never
  shorter than 6 tiles (`TRUCK_LEAST`). On a road that leads to no door the truck drives to the far end.
- **Which buildings send trucks.** The game's: every building that names producer 15 or 16. The port's: only while it
  works. A burner counts if it burned something last month, a recycling center if it has power and a road and
  something was recycled, a heap if it stands on a landfill tile that can take garbage and something was buried. The
  truck's road may be up to six tiles from the building (`TRUCK_ROAD`), as far as a landfill tile may be from a road.
- **How many trucks.** How a producer's rate becomes a number of vehicles is not known
  (`docs/systems/STREETSIM-NOTES.md`). The port adds up the rates of the buildings at work for each of the two
  producers, and two trucks are out for a sum of 1 (`TRUCKS_A_RATE`), one at the least and twelve at the most
  (`MOST_TRUCKS`). One recycling center keeps two recycling trucks out; a landfill of 40 heaps, about half of which
  name the truck, keeps two garbage trucks out; a lone incinerator one.
- **Without a simulation** (the viewer alone) every such building that is occupied sends trucks.

## A neighbour's garbage

The game sends no truck for a garbage deal either. `STRTSIM.DLL` keeps the neighbours' layer in one global
(0x10032f24, set at 0x1000fc67 and cleared at 0x1000fca4), and the only code that reads it is the seaport's ship
producer (0x1000fcf0): a deal of kind 4 or 5 (garbage out or in) lets it send the garbage barge (`PORTS-NOTES.md`).
No street producer asks about deals; the garbage trucks come only from the buildings that name producer 15 or 16, in
the port too. So an import deal's garbage arrives with no truck in the game as in the port.

The hobos by the piles and the heaps (people producer 50) come out as every building's own people do
(`motion/people.js`), and the trucks carry their sounds as every vehicle does (`docs/sound/SOUND-NOTES.md`).

## How it is put together

- `src/formats/settings.js`: `parseStates()` keeps the `:G` lines under `state:size:kind:G`.
- `src/assets/assets.js`: `shownAs(building, littered)`.
- `src/city/city.js`: `litterAt(x, y)`.
- `src/render/scene.js` and `src/query/query.js` pass the tile's litter to `shownAs()`.
- `src/sim/utilities/garbage-pass.js` counts the tiles with a building on which litter came or went, each day
  (`sim.step()` returns it as `litter`, and `app/clock.js` has the picture made again) and for the month
  (`trash.turned`); `garbage.js`'s `carted(building)` says what a garbage building took in, and `trashStamp` counts the
  months done.
- `src/motion/trucks.js`: a group of `Motion`'s methods. `readTrucks()` finds the buildings at work, `roundsOf()`
  the rounds from one (kept until the streets change), `spawnTruck()` puts a truck on one, `followTrucks()` runs with
  every tick. A truck is a car with a route, so the lanes, the queues, the tunnels and the drawing are the cars' own.
  `motion/rules.js` has the numbers.

## Checked

- `checks/checklitter.mjs`: the table's 23 lines and the two piles; which fillers show a pile and that no
  building ever does; no litter in any of the game's 38 files; Farmsville with its landfill full has garbage on 179
  tiles with a building after two months, the city view draws 102 piles, exactly the one-tile fillers among them,
  every filler's mark agrees with its tile, the Query window shows the pile, and none is left two months after a
  neighbour takes the garbage; the producers' vehicles, rates and who names them; in Farmsville and Frankfurt every
  round is a run of road tiles side by side that begins or ends by a garbage building, trucks arrive and none loses
  the way, there are never more out than wanted, and they stop coming when nothing is buried.
- `tests/litter.mjs`: the same in the browser at Retina scale: the block of homes looks different with piles in
  it and the piles go with an export deal; a garbage truck is out in Farmsville and drives; Frankfurt has both kinds
  out.

## Open questions

- The zone developer's visiting period, which would say how soon a pile appears and goes in the game.
- What the game's street life does with a producer's rate, and whether a truck there does anything a car does not.
- Whether the play-through shows trucks by its landfill, and how many.
