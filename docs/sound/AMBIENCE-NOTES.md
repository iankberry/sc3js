# The city's background sound

What the game plays under the city from what is in view: steady loops, the buildings near the middle of the view
heard by chance, and the ambience scripts mixed by the kinds of land in view. All of it is the engine's look at the
city about once a second (AUDIO.DLL `0x10009890`) and its mix (`0x1000a995`), with the script player they drive (the
class at `0x1000cb23`). Everything here was read from `AUDIO.DLL` (image base `0x10000000`), the traffic figure from
`STRTSIM.DLL`, except where it says estimate. The file formats and the engine's events are in
`SOUND-FORMATS-NOTES.md`; music, tools, Query, vehicles and disasters in `SOUND-NOTES.md`.

Code: `src/sound/ambience.js` (the view counted by kind, the steady loops' volumes, the buildings heard by chance,
the mix's arithmetic and the figures the scripts follow), `sound/script-player.js` (one script played by the game's
rule), `sound/engine-scripts.js` (which script plays, how, at each look), `formats/fsc.js` (the scripts),
`sound/engine.js` (the look), `app/audio.js` (`viewLook`, the voices).

## What you hear

By zoom, on the surface:

| Zoom | What plays |
|---|---|
| 1/5, 2/5 | wind (`Wind.fsc`) |
| 3/5 | the middle distance (`zm3.fsc`) and, over a built-up view, the city heard from afar (`zm3city.fsc`), from a bigger city's column past 50,000 and 150,000 people; traffic. The mix is silent |
| 4/5 | the mix of the kinds of land in view, from each script's first column; a steady loop of the city (`Sfx/Zones/ambzoom4.wav`), louder the more of the view is homes, shops and factories; crime, no power, traffic; buildings by chance |
| 5/5 | the mix from each script's last column, the sounds of close by; crime, no power, traffic; buildings by chance |

- **The mix**: the suburb (lawnmowers, dogs, children, a doorbell), the shops, the factories, the farm (animals, a
  tractor, and a steady loop under them), the waves, open land (birds, crickets; the desert's, the jungle's or the
  arctic wind in a city of those sets), abandoned buildings, the seaport, the airport, a building site, the landfill.
  Each kind's script plays more sounds and louder the bigger its share of the view, from the quiet or the busy end of
  its grid by how busy its buildings are.
- **Crime** (sirens, shouts, glass) beats faster the more crime there is in view; **no power** is the hum and crackle
  of a city without power, fuller the more of the view is dark; **traffic** is busier and faster the more traffic
  there is in view.
- **Buildings by chance**: near the middle of the view at 4/5 and 5/5, every building with a sound of its own is now
  and then heard by itself: the fire station's bell, the school's children (only from September to May), a power
  plant, a landmark. Each about once a minute or two on average, never twice over itself, and none during a disaster.
- **Under the ground**, in the pipes' view or the subway's, the dripping (`Sfx/Zones/SubLoop.wav`) at every zoom, and
  over it the pipes' script in the pipes' view and the subway's in the subway view, while any pipe or subway is in
  view. All surface ambience stops.
- **During a disaster** the homes, the farm, open land and building sites fall silent, and so do the buildings heard
  by chance; the shops, factories, water, ports and the rest play on (a byte on each line of the mix). A disaster's
  own loop is in `SOUND-NOTES.md`, "Disasters".
- A script that is no longer wanted fades out over about four seconds; a loop swells in and fades out over a second
  and a half. Moving under the ground or to 3/5 stops the mix at once. All of it is on the **Ambience** slider.

## The look (`0x10009890`)

Ten times a second the engine lets every sound do its work, and every eleventh time it looks at the city again; when
the view moves, zooms, turns or goes under the ground it looks at once, as long as four ticks have passed since the
last look (`0x10009928`). Setting the ambience volume runs a look straight away. The port's engine keeps the same
ticks on its own clock, and the page lets the engine run ten times a second, so a sound starts within a tenth of a
second of its beat. The page tells the engine the tile in the middle of the view whenever it changes (event 3000),
and the engine asks for the tiles in view when it looks.

What is in view: the game is told the screen's box in map tiles and its middle (`0x1000a459`) and counts a tile when
it is inside the box and close enough to the middle in a diamond stretched along the screen's long side
(`0x100097b2`). The port asks the same thing directly: a tile is in view when its ground is drawn inside the window
(`viewLook` in `app/audio.js`). That the two pick the same tiles near enough is an estimate. At zoom 3/5 the game
counts every second tile each way from the corner of its box, and so does the port.

## The view counted by kind (`0x1000a995`, the bridge at `0x10011a6e`)

The engine asks the city what kind of land each tile in view is. The bridge's answer, the first that fits:

| Kind | Number | Which tiles |
|---|---|---|
| landfill | 14 | a tile of the landfill's zone with 16,000 of garbage or more (the bridge's slot `0x50`; `SOUND-NOTES.md`, "Query"); any other tile of the zone is counted as any tile is |
| water | 6 | nothing on the tile, under water |
| nature | 1 | no building: bare ground, trees, roads and other lines alike; a road or bridge over water counts as nature too, as the bridge asks what stands on the tile before it asks about water |
| abandoned | 9 | a building abandoned, burnt or wrecked |
| construction | 5 | a building being built |
| farm | 8 | a building in group 9300 (nature instead in a city whose buildings are of the set whose scheme number is 1, see "The nature script") |
| industry | 4 | another building of group 8000 |
| commerce | 3 | a building of group 5000, and the denser homes (groups 3700 to 4700) |
| homes | 2 | other homes (group 3000) |
| seaport, airport | 11, 10 | groups 12330 and 12310 |
| building | 7 | any other building of group 100 (civic buildings, plants, landmarks) |
| other | 0 | anything else |

The groups are the game's tree of kinds (`CitySim.ini`, `AgentTypeHierarchy`). Each kind's share of the tiles is kept
as a whole number of hundredths.

How busy a tile is (the same bridge): trees 100 and bare ground or a line 0 (nature); a building being built 0 for
homes and 100 for anything else; commerce 0 for groups 5100 and 5500, 100 for 6300 and 6700, 50 for the rest; the
densest homes (4300, 4500, 4700) count as commerce at 100, the next (3700, 3900, 4100) as commerce at 0; clean
industry (8700, 8900, 9100) 100, other industry 0; everything else 50.

## The steady loops

**Zoom 4/5's loop** (line 81 of `[Fading]`). How built-up the view is: twice the shares of homes, commerce and
industry added, at most 100 (`0x1000997c`). Up to 10 the loop is silent; above, its volume is 400 plus `ZoomLoopVol`
(1024) times the built-up share over 100, at most 1024 (`0x100099a4`). Only on the surface, at zoom 4/5, with the
ambience volume above nothing, in a city (`0x10009f2c`). The table's line marks it to follow the ambience volume, so
what it plays at is that volume times the ambience volume over 1024. The table also names loops for zooms 3 and 5
(lines 82, 83); their files are not on the disk and the code never starts them. A loop called `AMBLP5.WAV` is on the
disk, and nothing asks for it.

**The underground loop** (line 94). In either view of the underground, in a city, the engine sets the loop to the
ambience volume (`0x10009cc2`); the line follows the ambience volume too, so the game scales it twice, and so does the
port: at half the ambience volume the dripping is at a quarter.

**A held loop's fade** (`0x10014c6c`). A held sound has a volume it is going to and the one it is at. Every tick the
second moves 70 toward the first, so from silence to full takes about a second and a half. The loop starts as soon as
it is above silence and stops once it is back to silence with nowhere else to go. The page glides between the steps.
The held tool sounds and the disasters' loops use the same step.

## Buildings by chance (`0x1000a145`, `0x100143c8`)

**Waking.** At every look all building sounds are put to sleep, and then, at zoom 4/5 or nearer
(`BuildingsInAmbienceMinZoom`), on the surface, in a city, with no disaster under way, the engine goes over a square
round the middle of the view: from the middle less 3 × (6 − zoom) to the middle plus as much, the last row and column
left out, kept on the map. That is 6 tiles each way at 4/5 and 3 at 5/5. The own sound of every building there (the
same as Query's) is woken. A sound is a line of the table, so two buildings with the same sound are one sound here.

**The chance.** Ten times a second, for each woken sound in season, each of its files is given a draw: a number out
of 2^32 against the file's chance times `BuildingRandMultiplier` (10,000). With the usual chance of 600 that is once in
about 72 seconds. A file that is still playing is not started again. The volume is the ambience volume less 400
(`BuildingsInAmbienceAttenuation`) for each zoom step out from 5/5, and a sound that would be 300 or quieter is not
played: at zoom 4/5 nothing is heard by chance below about 70 on the Ambience slider. The table's own volumes for the
building's line and file are not used here.

**Seasons** (`0x10014464`). A season runs from its first day up to the day before its last: the school's, 1 September
to 1 June, ends on 31 May. The coal plant's runs from January to June, the holiday buildings' in October or December.
The date is the city's. A season that starts and ends in the same month with its end before its start would be that
month alone without the days between; no line of the table has one. `inSeason` in `sound/buildings.js`.

## The script player (`0x1000d418`, the pick at `0x1000da02`, the score at `0x1000d82a`, a voice at `0x1000f6e9`)

The engine gives a player five things: a volume, a row and a column (each 0 to 1000 of the grid), a density (0 to
100, not capped) and a tempo. A row or column is placed at `size × place / 1000` and kept far enough in that the window
round it fits, where it can; a window as tall as the grid stays at its middle.

- **Starting** (the engine's call `0x64` sets the volume and starts): if it is not playing, the tempo goes back to the
  script's, the beat count to the last beat but one of a bar (the last, for bars of two beats or fewer), the clock
  starts, and the window goes to the top left. Starting puts the row and column back to 0 after the engine has just
  set them, so the first second after a start is from the top left; the next look sets them again. That is the
  game's order, kept.
- **The beat**: the beat `n` falls `(n - first) × 60,000 / tempo` milliseconds after the clock started. On the last
  beat but one of each bar (and five before that, which no script reaches), if the density is above 0, fewer sounds
  than the most are going (the most is `most × density / 100`) and no fade is under way, the player picks a cell, a
  second time if it found none and fewer than the fewest are going; and then the same again (so up to two new sounds
  a bar). The fewest is `fewest × density / 100` plus `(column + 1) × more-by-column / (columns - 1)` plus the same for
  rows, never more than the cells of the window that could play at once (a cell of group 0 each, a group once).
- **The pick**: from a place drawn at random within the window (the high byte of the game's random number for the
  row, the low for the column), it scores every cell of the window row by row to the bottom and then from the top,
  each row from the drawn column round to the one before it, and takes the first with the best score. A cell scores
  0 when it is empty, sounding, a cell of its group is sounding, a cell it may not play with is sounding, or its
  chance is 0; 100 when its chance is 20; otherwise 1 when a draw of 0 to 32,767 is under the chance's figure in the
  game's table (`0x10026918`: 0, 600, 1500, 3000, 7500, 12000, 15000, 18000, 21000, 25500, 32767, 36000, 45000,
  58000, 67500, 90000, 120000, 210000, 300000, 40000000, 40000000) divided by the window's cells.
- **A sound**: a cell picked is read in the same beat and starts on the next first beat of a bar. Its volume is
  `cell volume × player volume / 1024 × script volume / 1024`; its pitch a whole number of semitones drawn between
  the cell's lowest and highest when either is set; its place, for a cell that asks, a coin of four: in front,
  behind, left or right. A sound that does not loop is free again on the first beat after it ends. One that loops
  plays until the player stops: the game would stop it only through the way of choosing that no script turns on.
  So the farm's steady loop, the airport's jets and zoom 3/5's loop start and play on, and so does one cell that
  surely was not meant to: the lamb at zoom 4/5 on the farm loops for good once picked (kept).
- **The tempo** (`0x70`): a new one while playing starts the clock again from the beat of the bar it is at.
- **A fade** (`0x28`): only while playing, not fading, above the target: twenty steps of a twentieth of the way,
  one every tenth of the time given, so the engine's 2,000 milliseconds take about four seconds; at the target it
  stops. (A step is at least 1 in the port: the game's would be 0 within 20 of the target and the fade would never
  end.)
- **Stopping** (`0x20`, `0x84`): every sound at once.

## The mix (`0x1000a995`)

It runs on the surface, in a city, at zoom 3/5 and nearer; anywhere else every script of the mix stops at once. It
counts the tiles in view by kind, each tile with how busy it is, and for each line of the mix (built at
`0x100082b1`):

| Kind | Weight | Shares | Threshold | Row from busyness | Script | In a disaster |
|---|---|---|---|---|---|---|
| 0 other | 100 | yes | 101 | | none | |
| 1 nature | 34 | yes | 25 | -500 | the nature script | silent |
| 2 homes | 200 | yes | 25 | 100 | `residential` | silent |
| 3 commerce | 300 | yes | 25 | 100 | `commercial` | plays |
| 4 industry | 300 | yes | 25 | 100 | `industrial` | plays |
| 5 construction | 800 | no | 0 | 100 | `construction` | silent |
| 6 water | 34 | yes | 25 | | `water` | plays |
| 7 building | 100 | yes | 101 | | none | |
| 8 farm | 200 | yes | 25 | | `Agricult` | silent |
| 9 abandoned | 200 | yes | 50 | | `Abandoned` | plays |
| 10 airport | 300 | yes | 25 | 100 | `Airports` | plays |
| 11 seaport | 300 | yes | 25 | 100 | `Seaport` | plays |
| 12, 13 | 100 | yes | 50, 101 | | none | |
| 14 landfill | 250 | no | 30 | | `Garbage` | plays |

1. Each kind's weighted share is `weight × its tiles / all tiles` (0 for none), and its busyness the average of its
   tiles'.
2. The lines that share and are at or over their threshold are kept; the shares of all the others (including the two
   that do not share) are handed to the kept ones in proportion to theirs, and the lines that share but are under
   their threshold get 0. The thresholds are on the weighted share, not on a part of the view: homes need an eighth
   of the view (200 × 1/8 = 25), nature three quarters (34 × 3/4).
3. The shares of the lines that share are made to add up to 100, and each is rounded up to the next quarter when
   within ten of it (47 to 50; 40 stays 40), at most 100. If nothing shares, the mix leaves every script as it is.
4. At zoom 3/5 every script of the mix stops at once (the count still feeds zoom 4/5's loop and zoom 3/5's city).
5. At 4/5 and 5/5, for each line with a script: with no share, no ambience volume, or silenced by a disaster, it
   fades out. Otherwise its density is set to its share; if the line has a row factor, the row to
   `busyness × factor / 10` (kept within a thousand either way, a negative one counted down from 1000, so nature's
   row goes from 1000 over bare land to 0 once a fifth of its tiles are trees); it starts at the ambience volume;
   its column goes to the first at 4/5 and the last at 5/5; and its volume to
   `((1024 - 700) × share / 100 + 700) × ambience / 1024` (700 is the table's `AmbienceMinimumFadedVolume`).

Construction and the landfill do not share: each plays at its plain weighted share as its density (up to 800 and 250,
which lets a building site play many sounds at once), heard over whatever else is in view. So a view of mostly houses
with a few shops sounds like a suburb, and a construction site is heard over everything.

**The nature script** (`0x1000a9a8`): the arctic wind when the city's landscape set's scheme number is 3 (the snow),
otherwise by the tree set's: 0 nature, 1 the desert's, 2 the jungle's. When it changes, the old one stops. A farm is
nature in a city whose building set's number is 1. The city scheme answers these three questions (`0x1001230f`,
`0x100122d5`, `0x100122f2`); which question reads which list of `SC3CityScheme.ini` is an estimate from the numbers
each list has (the landscapes' list has the snow's 3, the trees' 0, 1 and 2, the buildings' a 1). Of the 38 cities
one is arctic (Mount Herrang), one desert, three jungle; five have farms as nature.

## The other scripts (the look, `0x10009890`)

- **Wind**, on the surface in a city with the ambience on: at 1/5 its first column, at 2/5 its middle; nearer, it
  fades out.
- **Zoom 3/5**, the same conditions: `zm3` plays at the ambience volume. `zm3city` plays at
  `ambience × zoom-loop volume / 1024` (the zoom 4/5 loop's volume for how built-up the view is, so silent up to 10)
  with its column at the middle past 50,000 people and the last past 150,000; when the view is not built up it stops
  at once. At other zooms both fade out.
- **Crime and no power**, at 4/5 and 5/5 on the surface: over the tiles in view the average crime (`Σ crime × 100 /
  (tiles × 255)`) and the part of the tiles holding a building without power. Crime's tempo is `crime × 65 / 40`
  beats a minute (so the script's own 40 at a quarter of the most crime); with no crime it stops at once. No power's
  density is twice its part, at most 100. Columns: the first at 4/5, the last at 5/5.
- **Traffic**, from 3/5 on the surface: the street simulation sends a figure (event 1026, `STRTSIM.DLL` `0x1001f556`):
  the traffic of the view added up, `× 0.008`, rounded, at most 200, as a part of 200 (the port's stand-in for it is
  under Estimates). The engine's figure is five times it (`TrafficDensityMultiplier`) once it is at least 1
  (`TrafficDensityMin`), at most 75, and it is the tempo and the row (`× 1000 / 75`) both; the column is the first at
  3/5, the middle at 4/5, the last at 5/5.
- **Pipes and subway**, each in its own view under the ground: while any of it is in view the script plays at the
  ambience volume, otherwise it fades out. The engine sets the column to ten times the part of the view, but each
  grid has one column, so that moves nothing; the density stays 100.

Three scripts on the disk are never asked for by the code: a traffic jam, a riot and a panic. The port plays none of
them either.

## How the page plays it

Each background sound goes on the ambience volume. The game scales each one by the ambience volume as it starts it;
the page folds the ambience volume into each sound's gain as the game's mixer does with its group's volume
(`SOUND-NOTES.md`, "Loudness"), so the engine hands the page each volume divided by the ambience volume
(`onAmbience` in `sound/engine.js`) and the page multiplies it back in before the decibel curve, which comes to the
same loudness.

A voice of a script is an `AudioBufferSourceNode` at the cell's pitch (its `playbackRate`), through a gain and, when
put to a side, a `StereoPannerNode`, on the ambience volume. The page keeps up to 192 decoded files, as the scripts
play from a few dozen.

## Estimates, and what to settle by ear

- **What counts as in view** (above).
- **How far left or right a sound put to the side is heard**: the game puts it a step to the side of the listener and
  lets DirectSound pan it; the page pans it 0.8 of the way.
- **The traffic figure.** The game sends half the number of cars its street simulation wants in view
  (`docs/systems/STREET-CARS-NOTES.md`: 0.008 of the shown traffic of the roads and highways in the view's box, at
  most 200, a fifth in an emergency), so the traffic script is at its top from 30 cars wanted. Added up over the
  tiles in view as the game does, the port's traffic (0 to 255 a tile) puts three views in four at the top of the
  scale, and a bigger window more, so the traffic script takes over in any area of moderate traffic. The port takes
  the average traffic of a tile in view instead (`trafficFigure` in `sound/ambience.js`), so the window's size does
  not matter, and scales it so that the figure reaches the top (15, tempo 75) at an average of 26, which about the
  busiest tenth of 24 by 24 views of the game's cities pass; the middle view (10) gives 6, tempo 30. The middle of
  Berlin, the busiest view in the checks, gives 13 (tempo 65). The scale is for listening. The reduction to a fifth
  the street simulation makes in one of its modes is not read and not made.
- **No power**: the game also counts a building in a state it numbers 3, which the port has no match for.
- **Which corner** zoom 3/5's every-second-tile count starts from, and **which list of the city scheme** each of the
  nature script's questions reads (above).
- **Levels**: the volume curve and the Ambience slider's starting 40 against music and effects (`SOUND-NOTES.md`,
  "Loudness"). At 40, zoom 4/5's buildings heard by chance are silent (they need about 70).

## Not built

- The riot's, the panic's and the traffic jam's scripts: the code never asks for them.
- The seaport's lapping water: its file is not on the game's disc under the name the script gives, so the game plays
  nothing there either.

## Checked

`checks/checksound.mjs`:

- **Part 6, the steady loops.** The rules by hand (the zoom loop at 10, 11, 50 and 100; how built-up; a fire's
  loudness close by, off the screen, zoomed out, at half the ambience volume, under the ground). Every tile of the 38
  cities counted by kind: every kind turns up but "other" (1.4 million tiles of nature, 90,528 of homes, 189,436 of
  commerce, 56,105 of industry, 3,711 of landfill, and so on); a landfill square piled with 16,000 of garbage or more
  is the landfill, one with less is not. The engine, with a list in place of loudspeakers, looking at the most
  built-up 24 by 24 square of any city (in Berlin): zoom 4/5's loop starts at 70 and is at full 1.5 seconds later; at
  half the ambience volume the game's volume halves and the page's stays; at 5/5 and over nature it fades out and
  stops. The dripping in both underground views, a quarter as loud at half the ambience volume, gone on the surface.
  A fire's loop at 634 on the screen and 512 off it, silent under the ground, gone after the fire. Closing the city
  stops everything at once.
- **Part 7, buildings by chance.** The squares (at 4/5, at 5/5 by the map's edge, none at 3/5) and the volumes by
  zoom. A school (in Berlin) beside the middle of the view at 5/5: over 4,000 seconds of October it is heard about as
  often as its chance gives (57 times against 55.9), never in July, at 624 at zoom 4/5, never at 3/5 or when it would
  be 300 or quieter, never over itself, and not while anything burns.
- **Part 8, the ambience mix.** The 22 scripts are read (932 cells) and every file a cell names is in the folder but
  the lapping water; the homes', water's (version 6) and farm's scripts read as written. The player by hand on the
  farm's script at 4/5: the farm loop is the first sound, on the first beat of the second bar, and plays on without
  starting again; 46 sounds in two minutes, every one on a bar's first beat, never more than 4 at once, all from the
  first column, each at the volume, pitch and place the rules give (some to each side, 32 pitched); at 5/5 and half
  density, the last column and 2 at most; at half volume the loop at 363; a fade of 2,000 ms ends after 4 s and stops
  the loop. The mix by hand: homes and nature, homes and commerce and nature (40 and 59), the rounding up to a
  quarter, construction's plain share, nothing shared; the volumes, rows, crime's tempo, no power's density, the
  traffic's. Every city's nature script. The engine in the most built-up view of any city (Berlin: commerce 75,
  industry 25): each script of the mix at its share's density and volume from the first column at 4/5, the last at
  5/5; at 3/5 the mix silent, zoom 3/5's two scripts playing, every second tile counted, the city script's column for
  Berlin's population; wind at 2/5 and 1/5 and zoom 3/5's scripts faded; at 4/5 crime at its tempo and traffic at its;
  the power cut, the no-power script at its density, and gone with the power back; a fire silencing the homes and not
  the shops; under the ground the mix stopped, the pipes' script, then the subway's; no ambience volume, every script
  faded; closing the city, every sound stopped.

`tests/sound.mjs`: the Ambience slider can be moved; over the built-up middle of Farmsville at zoom 4/5 the loop
plays at its volume, and at 5/5 it has faded out; beside the fire station at 5/5 its bell is woken; under the ground
the dripping plays and no building is woken, and it stops back on the surface; with the Ambience slider at nothing
the background is silent, and back up it plays again; a fire's loop plays while it burns and stops after. The 22
scripts are read; over the middle of Farmsville at 4/5 the mix plays the scripts of what is in view from their first
column and their sounds reach the audio; at 5/5 from their last column; under the ground the mix stops; with the
Ambience slider at nothing every script fades out.
