# The subway

The subway is laid, ridden and shown in a view of its own as in the game. This is what the game does, what the port
does, and which parts are read from the game and which are the port's own.

## What the game does

### The subway is the pipes' twin (the game's code)

`SIMNTWRK.DLL` (image base `0x10000000`) sets up each network with a kind number, two flags and a layer. Roads
(`0x1000e636`: 1, flags 1 and 1, layer 3), highways (`0x1000eae6`) and rail (`0x1000ef4a`) are one family; the
subway (`0x1000f3c6`: kind 6, flags 1 and 1, layer 0) and the pipes (`0x100101b6`: kind 5, flags 1 and 1, layer 0)
are set up alike. The two cost functions (subway `0x100142f6`, pipes `0x10014437`) multiply the price by the number
of tiles and add nothing for water or for what stands above. `SIMGEOM.DLL` at `0x10007efd` gives the buildings
16010 and 233, the subway's two stations, one occupant class (constructor `0x10009f1c`), as it gives the water
buildings 220, 235, 244 and 250 another (`0x10009bc8`): a station is a piece of its network as a pump is.

Prices, from `SC3BudgetLayer.ini`: subway (17400) $150 a tile, each station $500, a connection to a neighbour
(17410) $4,000.

### Which view a tool works in, and what the bulldozer takes there (the game's code)

The city view has three views: 0 the surface, 1 the subway's, 2 the pipes' (the message `0x635ee3c3` that
changes it carries the number; SIMSPR's City Layers radio buttons `0x7d0` and `0x7d1` send 1 and 2). Every tool
says which views it works in (`cISLCityViewHandler::CVIsValidHandlerByView`, vtable slot `+0x3c`), and its Execute,
run when it is picked, may ask for a view:

| tool | works in | asks for when picked |
|---|---|---|
| a plain building (police, parks, bus stop...) | 0 (SIMGEOM `0x1000a5a9`) | the surface, always (`0x1000956b`) |
| Subway Station, Subway to Rail Connection | 0 and 1 (SIMGEOM `0x10009f07`) | nothing in view 0 or 1; the surface from any other (`0x10009c2b`) |
| the subway's tube | 1 (SIMNTWRK `0x1000f5d8`) | view 1 (`0x1000f414`) |
| pipes | 2 (SIMNTWRK `0x100103cd`) | view 2 (`0x10010229`) |
| roads, rail, power lines... | 0 | |
| the bulldozer | every view (SIMGEOM `0x1000b8bc`) | nothing |

So **a station is put down in whichever view the city is shown in when it is picked**: on the surface from the
surface, in the subway's view from there (as after laying tube, which is how the longplay always does it), and only
the pipes' view sends it back to the surface. The two stations share the one tool class (SIMGEOM `0x10009f1c`).

**The bulldozer works on the view's own occupants.** When the view changes (message `0xe35ee78e`, SIMGEOM
`0x100091e2`, and at once when it is picked, `0x10009177`) it takes the occupant manager of that view: the city's
surface manager in view 0, its first underground manager in view 2 (the pipes') and its second in view 1 (the
subway's), and demolishes what that manager holds on the dragged tiles (demolition layer `vt+0x48`, by the same
removability test as on the surface, `0x10013ddf`), at the same price a tile. The Query tool reads the same
manager (`PICKER.md`), and on film it answers for a Subway Station in the subway's view (Longplay #1, part 21 at
6:04), so the stations are in the subway's manager: **in the subway's view the bulldozer takes a station as well as
tube**. The water buildings, which the pipes' view shows and answers for, go the same way there. Nothing on the
surface is touched from under the ground.

### In a saved city (the bundled cities)

The subway is the third of a city's three lists of network pieces (`city.nets[2]`; surface and pipes are the first
two), in the same 8-byte records. Sixteen of the bundled cities, starter towns and scenarios have one: 30,175 tiles
of tube and 1,745 stations.

- Every record's high word is `0x3000` and its height the height of its tile's first corner, as a pipe's.
- 13,312 tiles lie under a building, 10,257 under a road, a rail or a power line, 332 under water. Nothing above
  the ground is in a tube's way.
- No tube lies on rough ground: 390 are on an even slope of 1 or 2, the rest on level ground.
- No station has a tube under it: the station is the piece. All stand unturned on level ground.

The pieces (the name in the building table, kind number in property `0x65`):

| piece | what it is |
|---|---|
| `2d5b`, `2d5c` | straight, along x and along y ("Subway", 17400) |
| `14d` | crossing |
| `149`, `14c` | tees |
| `465a`, `465e` | ends |
| `2d65`, `2d66` and their like | diagonals and the bends on to them |
| `2d61`, `2d60` | a slope of 1, along y and along x |
| `2d5f`, `2d5e` | a slope of 2, along y and along x |
| `3e8c`, `3e8d` | "Subway Double Wide" (17415), along x and along y: two tracks side by side, open at the top |
| `3ea7`, `3ea5` | "Subway Zipperizer" (17420), along x and along y: where one tube opens into two tracks |
| building 233 | Subway Station (kind 12360), 1 by 1 |
| building 16010 | Subway to Rail Connection (kind 12361), 1 by 1. A second catalogue entry, building 108, has the same kind number and is not the one the cities use. |

### How the pieces join (the game's tables)

`Apps/Res/TilingRules/SUBW_GRND_Set.txt`, `_final.txt`, `_SIMPLERULES.txt`, `_Convert.txt`, `_COMPLEXRULES.txt` and
`_Complex_Convert.txt` are the same six tables the pipes have, and are read the same way (`TILING-NOTES.md`). The
convert tables read a station as the crossing.

- The simple rules and the final table give 15,764 of the 15,838 level pieces that are not two tracks wide (99.5%).
- The slope pieces are not in the tables. `SUBW_GRND_SlopeRULES.txt` exists and the game does not load it; the
  rule is in the code and has the pipes' shape: on an even slope of 1 or 2 along the line, the slope piece for that
  rise. All 390 saved slope pieces are the ones it gives.
- **The complex rules make the windows.** A straight run of five or more pieces becomes straight, Zipperizer
  (turned twice), Double Wide for as long as the run lasts, Zipperizer, straight. Applied until nothing changes they
  give every one of the 19,680 straight, Double Wide and Zipperizer pieces in the saved cities.

Put to every saved tile of tube again, the tool built from these leaves 30,008 of 30,175 as the game has them
(99.4%). The rest are tees that the game drew with diagonal pieces where the tables give plain ones, straight
pieces beside those, and tubes at the map's edge.

### Trains (the game's files)

- The traffic blocks (`TRBLKATT`, see `STREET-LANES-NOTES.md`) have a block for every subway piece, with two lanes 1.89
  steps above the tile's ground at a pace of 64,000 (0.56 tiles a second). The Double Wide's lanes are a third of
  a tile apart, where its picture has its two tracks.
- The Zipperizer's two lanes run from the edge it shares with the Double Wide to the **middle of its own tile** and
  stop there. Nothing joins them to the lanes of the piece on its other side, half a tile away.
- The lanes of the tees and the crossing do not lead on from one another: followed as a road's are, a train that
  comes to a tee is turned back the way it came. The stations have no block.
- `TRNPROD.IXF` record 2 is the subway's: the numbers 60 and 120 where the railway's record has 30 and 90, and one
  train of three units, vehicle types 89, 92 and 92, all with the picture table 18098 (a blue car), 67/256 of a
  tile long.

Read together: the game's subway train is seen only through a window. It comes into sight in the middle of one
Zipperizer, runs the Double Wide pieces and goes out of sight in the middle of the other.

### The longplay

The subway is laid about forty times from 1949 on (`video/longplay-01/part-06.md`, 3:38, to part 25): in the underground
view, a grey tube dragged teal first, a station box at each end, $150 a tile. The frames at part 6, 5:08 and part
14, 3:14 show the long straight runs open at the top with two tracks in them and a funnel at each end, and the
surface above as flat orange and grey tiles. A Subway Station answers the Query tool (part 9, 7:04: 490 passengers
a day).

- **A train in a window.** Part 14 at 4:58 (18 July 2006, the clock running) shows a light blue and white train on
  the tracks of an open stretch of tube: the train the game's files describe, where they put it. Five other frames
  with a window in view have none (part 6 at 5:08, part 7 at 2:32 and part 13 at 6:12, all paused; part 14 at 3:14
  and 3:31, running), so trains are not frequent.
- **Two views of the underground.** That frame at 4:58 and the one at 5:02 are of the same district. In the
  first, with the subway being laid, there are tubes and stations, no pipe, and no blue: zoned land is orange,
  roads grey, bare land brown. In the second, with the pipes being laid, the pipes are there, watered land is
  blue, and there is no tube. The game shows the subway and the pipes each in a view of its own.

## What is built

- **Two views of the underground.** The Underground switch has a choice beside it, pipes or subway. The
  pipes' view has the pipes, pumps and towers, watered land in blue) and has no tube in it; the subway's has
  the tubes and their stations and nothing of the water. The Water pipe tool goes to the first and the Subway tool
  to the second.
- **The Subway tool** (key `S`, beside Water pipe). Laying tube switches to the subway's view, as the game's does, and
  lays tube the way the pipe tool lays pipe: two clicks, straight or diagonal, under buildings, roads and water,
  for $150 a tile. The pieces are the game's tables', the slope pieces on even slopes, and long straight runs are
  redrawn two tracks wide with a Zipperizer at each end, also when a later change makes a run longer or shorter.
  Rough ground under a line is reshaped as the game's own planner does it, however far that moves it, and the line
  is refused where that would move ground beside anything built (`LINE-SHAPING-NOTES.md`).
- **Stations.** The tool's menu has the Subway Station and the Subway to Rail Connection ($500 each); both are in
  the Building tool's list as well. On the game page a station picked from the toolbar is put down in the view the
  city is shown in, the surface or the subway's, and only the pipes' view goes back to the surface. A station takes
  the place of the tube under it and the tubes beside it join it. In the subway's view a station shows the picture
  the game has for it there (property `0x75` of its
  building table), on the surface its ordinary one. A Subway to Rail Connection with no railway beside it says so
  before it is built.
- **Taking it up.** In the subway's view the bulldozer takes up tube and stations for the demolition price a tile,
  in the pipes' view pipe and the water buildings (pumps, towers, plants); on the surface it takes a station as any
  building. Wherever a station or a water building goes, the tubes or pipes beside it end where it stood. Undo and
  redo, saving and reading back work as for pipes.
- **A connection to a neighbour.** A tube brought to the map's edge is offered a connection for the game's $4,000
  (`NEIGHBOR-NOTES.md`). A connected tube at the map's edge joins on toward the neighbour, as every connected tube
  of the saved cities does (`NETWORK-ENDS-NOTES.md`); one that is not connected ends there.
- **Riders.** Nothing new was needed in the trip model (`sim/transport/traffic.js`): it rides whatever subway the city
  has, so a line laid here is ridden from the next trips on, its stations count their passengers and take their upkeep,
  and the fares come in.
- **The Query tool** names a tube in the subway's view and gives its use in the game's words; a station answers
  there as it does on the surface. Its Service Quality row reads Excellent, or Poor while the transit workers
  strike (`../ui/QUERY-ROWS-NOTES.md`).
- **Trains.** The subway's view moves, by the game's rule (`STREET-LIFE-NOTES.md`): every
  Zipperizer (kind 17420, "SubwayEndCap") sends a train into the window beside it every 60 to 120 seconds, the
  game's subway locomotive and one to four of its cars. The train runs the Double Wide pieces on the game's lanes
  and is gone in the middle of the Zipperizer at the far end. Trains do not follow trips and do not stop at
  stations. Nothing of the subway is drawn on the surface, and nothing of the surface under the ground.

Where it is: `edit/underground.js` lays, joins, widens and takes up both networks under the ground;
`edit/pipes.js` and `edit/subway.js` name its methods for each; `render/scene.js` builds either view (the option
`subway`), `app/state.js` (`underView`) says which is on; `motion/streets.js` (the windows), `trains.js` (the
trains) and `paint.js` (what the subway's view shows).

## Estimates and the port's choices

- **How the complex rules are read.** In their patterns 0 is taken as "no piece", 1 as "any piece", and where
  several rules fit a tile the last one wins. Reading 1 as "never" with the first rule winning gives the same
  19,680 pieces; the tables do not say which is meant.
- **Rough ground** under a line is reshaped by the game's planner, read from its code
  (`LINE-SHAPING-NOTES.md`, which lists what is estimated there).
- **Ground over a tube is held** when something else reshapes the ground beside it, as ground over a pipe is.
- **Going out of sight.** A unit fades over the last 0.3 of a tile before the middle of a Zipperizer.
- **One wrong side in the game's data.** The block of the Zipperizer turned twice (`3ea7`) names the side beyond
  its tile's corner for the end of one lane, which lies on the edge it shares with the Double Wide. A subway train
  whose named side leads nowhere leaves by the edge it is on.
- **The subway view's colours** are the pipes' view's without the blue. The frame at 4:58 also has some paler
  squares among the bare land that were not looked into.
- **The bulldozer under the ground** takes up what the view on shows, tube or pipe. The game's was not seen at
  work there.
- **A tube's use in the Query window** is the traffic on its tile of the subway's plane, put in the five words the
  game has under its second "Rail Usage" heading. Which heading the game shows for a tube was not seen.

## Not built

- **The odd tees** of the saved cities (diagonal pieces at a plain tee) are kept as they are but not laid.
- **Trains at stations**: the game's do not stop (`STREET-LIFE-NOTES.md`), and none is seen at one (a station has
  no window).
- **Sound** in the subway view (`SOUND-NOTES.md`).

## Checks

- `checks/checksubway.mjs`: every saved tube against the tool (99 in 100 unchanged, every slope piece, the
  straight runs), no station over a tube; in each city with a subway a line and a station laid for the game's
  prices, saved, read back, taken up and undone to the same bytes; in Craterville the trains (only the game's
  units, only on the lanes of a window, only in the subway's view), the two views (tubes and stations only in one,
  no tube in the other), the stations' passengers, and both gone with the tube and back with it.
- `tests/subway.mjs`: the tool in the browser at Retina scale: key, menu, tooltip prices, preview equal to what
  is laid, a station on the end, the Query window, the two views and the tools going to their own, the bulldozer,
  undo, every picture against a redraw from nothing, and a train drawn in Craterville's subway view.
- `checkwater`, `checktraffic` and `checkmotion` cover the pipes going through the shared code and trains of two
  kinds on the lists.
