# Sound

The rules the game's sound engine plays by, and what the port plays and where: the music, the sounds of the tools,
the view and the clock, what a tile answers with on Query and on placing, the vehicles, and the disasters. The city's
background (steady loops, buildings heard by chance, the ambience scripts) is in `AMBIENCE-NOTES.md`; the files, the
table and the engine's events in `SOUND-FORMATS-NOTES.md`; the clicks of the windows in `WINDOW-SOUNDS-NOTES.md`.

Each part says where its facts come from: **the game's files**, **the game's code** (`Apps/AUDIO.DLL`, image base
`0x10000000`, read from its disassembly, and the DLLs that call it), **the longplay** (measured from the recording's
own sound), or **an estimate**.

## The short version

- **Music**: 17 songs, picked at random from those that have not been among the last 11 played, 45 seconds of quiet
  between songs. A disaster stops the music; it starts again with a new song three seconds after the disaster is
  over. The longplay agrees on every point that could be checked.
- **Tools, the view and the clock**: fixed numbered sounds, fired by the tool itself (road, rail, pipe, zone,
  bulldoze, place a building, zoom, rotate, speeds, errors). Raise, Lower, Place Water and Plant Trees hold a loop
  while they work.
- **A building's own sound** (fire station, school, zoo, each power plant, every landmark) is named by the building's
  record. It plays when the building is queried, when it is placed, and now and then by chance while the building is
  near the middle of the view at the two nearest zooms (`AMBIENCE-NOTES.md`). Anything else answers a Query with the
  general sound of what is there.
- **Background ambience** is mixed from what is in view at the three nearest zooms, with wind at the two furthest and
  the dripping underground (`AMBIENCE-NOTES.md`).
- **Vehicles** carry a sound while they are on screen at the two nearest zooms, placed left or right by where they
  are: sirens for fire engines, police cars and ambulances whose siren is on, horns for cars held up, the train,
  ships and aircraft.
- **Disasters** hold a loop while they last, by how bad they are where the view is; a building wrecked blows up with
  an explosion chosen by what it was.

## How it is put together

| Part | Where | What it does |
|---|---|---|
| XA decoder | `formats/xa.js` | Reads a Maxis `.XA` file's header and decodes it, whole or a piece at a time. |
| The table | `formats/audio-table.js` | Reads `AUDIO.INI` into its seven sections, every sound by its number. |
| The numbers | `sound/one-shots.js` | The numbered sounds the pages play, and which one each tool makes. |
| Music | `sound/music.js` | Which song comes next, the quiet between songs, the stop for a disaster. |
| Tiles | `sound/buildings.js` | What a tile answers with on Query and on placing, in the three views; seasons. |
| Held tool sounds | `sound/tool-sounds.js` | The events each step of Raise, Lower, Place Water and Plant Trees sends. |
| The background | `sound/ambience.js`, `sound/engine-scripts.js`, `sound/script-player.js`, `formats/fsc.js` | `AMBIENCE-NOTES.md`; also a disaster's loudness. |
| Vehicles | `sound/vehicles.js` | The engine's actors and the street's rolls and horns. |
| Blasts | `sound/blasts.js` | Which explosion a wrecked tile makes. |
| The engine | `sound/engine.js` | The one door: an event number and two numbers in, sounds out, and a log of them. |
| The audio | `app/audio.js` | Web Audio: three volumes and a mute, songs in pieces, voices, the horn's echo. Shared by both pages. |
| The Sound windows | `ui/audio.js`, `game/settings/preferences-window.js` | The viewer's Sound panel, and the game page's Preferences window (`docs/ui/PREFERENCES-NOTES.md`): the same settings, kept in one place. |

**The one door.** As in the game, the tools, the view and the windows call one function, "event, numbers", with the
game's own event numbers, and the rules stay in the engine. The engine makes no sound itself. It is handed an output
(play a file once, loop a file, start and stop a song, set a volume) and the page gives it one that plays through Web
Audio; the checks give it a list to write on. Whatever the engine starts it also writes in its own log, which is what
the browser test reads in place of ears.

**Files.** Sound files are read from the chosen `game` folder the first time they are wanted, decoded in JavaScript
(XA) or by the browser (WAV), and kept. `serve.py` lists the game's sound files for the page at
`/sound-files.json`. A copy of the game's files kept in the browser has the sound too, about 180 MB; where a kept copy
has none, the Sound window says to choose the folder again.

**Songs in pieces.** A whole song decoded at once is some 50 MB. A song is decoded ten seconds at a time and the
pieces are queued end to end, 40 seconds ahead of the playing. The audio runs at the files' own 22,050 samples a
second, so the pieces join to the sample. A browser that refuses that rate runs at its own, and then each piece is
fitted to it by itself (an estimate that this is not heard).

**The first click.** A browser lets a page make sound only once it has been clicked. The click that chooses the game
folder is enough. Where the page opens a city by itself (served by `serve.py`), the first song starts at the first
click. The browser tests open the page with `?still`, which leaves the sound off; `?still&sound` turns it on.

## Loudness and the three volumes

**How loud a volume is** (the game's code). The mixer (`GZSOUNDD.DLL` 0x10005bdc) clamps a sound's volume to 0..1024,
scales it by its group's volume (the slider), eff = slider × volume / 1024, and gives DirectSound eff × 4000 / 1024 −
4000 hundredths of a decibel, or silence (−10000) at 0: from −40 dB at the bottom to 0 dB at full, so half of full is
20 dB down. `gainOf` in `app/audio.js` does the same, and the slider is folded into each sound's own gain (moving a
slider sets every sound playing on it again) instead of being a gain on the whole bus. So a quiet sound under a loud
one keeps its place: the tornado's loop sits about 12 dB under zoom 4/5's city hum.

**The three volumes**: music, effects and ambience, as in the game, plus a mute for everything. The game's
Preferences window starts all three at full (sc3kre `PREFS_UI.md`). The port starts them lower, a choice of the
port's so that the background sits a little under the music: music 60, effects 60, ambience 40 (of 100;
`SOUND_AS_IT_COMES` in `app/audio.js`). Settings kept from an earlier starting point of 80 for ambience are moved to
40 once. A browser keeps the settings only once one of them has been changed there, so a new starting point reaches
everybody who has not set their own.

**The Sound window** (the viewer's Sound button, beside Neighbours; on the game page, the game's own Preferences
window sets the same volumes): sliders for music, effects and ambience, a mute for everything, the name of the song that is playing and a
button for the next one. The settings are kept in the browser from one visit to the next.

## Music (the game's code and files; the longplay)

- In the menus and while loading, the 23 second loop `3KLOOP.WAV` repeats. In a city the music player takes over.
  The port plays the loop while the game's files are read, and a song starts as a city opens.
- 17 songs are in the list. Two more files are on the disk and never play in a city: the SimCity 2000 theme
  (switched on, but not in the list) and an eighteenth song whose line is commented out.
- **Choosing the next song** (0x10010556): with n songs switched on, the next is drawn by chance from those not among
  the last floor(2n / 3) played: 11 for all 17, so each pick is among six songs and no song returns until at least 11
  others have been heard. Every song remembers when it was last played, counted in songs; where no song is that old,
  the pick is from the ones played longest ago. The memory lasts as long as the program runs; leaving the game clears
  it. Switching songs off (the game's music options, events 1010 to 1018; the game page's Preferences) shortens the
  count with them.
- **Between songs** the player waits 45 seconds (`MusicPlayerSongDelayMsec`). A song plays to its end. The table's
  "song duration" of five minutes belongs to a second kind of music the game never uses: an interactive score built
  from the same ambience scripts, meant to follow the city's mood. Every song is of the plain kind.
- **A disaster stops the music** (0x10009fcc: the bridge asks the disaster manager in SIMDSTR.DLL for its count, the
  method at 0x10007ae2). When the count is back to nothing and three seconds have passed (`MusicStartDelayAfterStop`),
  a new song is chosen. The same check silences the calm ambience and the buildings' chance sounds while a disaster
  lasts.
- The music volume is one of the three settings; setting it to nothing stops the song.
- **Pausing**: the port's pause leaves the music playing. Whether the game's pause quietens anything was not read;
  the longplay suggests music plays on through a pause.

**What the longplay shows.** The sound of all 26 parts was matched against the 20 music files (each one slid along
each part; where it fits, the stretch of the song that is heard is known to within a few seconds).

- Three times a song is heard to its end with the next one clearly heard from its start: the quiet between them is
  44.7, 44.8 and 44.8 seconds (part 12 at 11:53, part 23 at 10:24, part 24 at 1:38).
- A song breaks off as a disaster begins: the tornado in part 7 at 0:14, the whirlpool in part 10 at 0:12, the
  riots in part 18 at about 8:05, the grey pause in part 25 at about 10:28. A different song starts from its
  beginning when it is over.
- Leaving the game and loading the city again starts a new song as the city opens (part 7 at 0:48).
- The same song comes back sooner than 11 songs later only across a restart of the game or with disasters in
  between, which is what the rule allows: each disaster costs a song.
- 15 of the 17 songs are found at least once, the jazz pieces clearly and the busier electronic ones faintly, so
  the two not found prove nothing. The two files that are not in the list are never found.

## Tools, the view and the clock (the game's files for the numbers, the game's code for who calls)

| Sound | Number | Fired by in the game | In the port |
|---|---|---|---|
| zoom in, zoom out, rotate | 1, 2, 4 | the city view (SIMSPR); no zoom sound at the nearest or furthest zoom (the engine drops event 1 with the zoom-in sound at the nearest zoom and the zoom-out sound at the furthest, 0x10008dea) | the same |
| lay road, power line, pipe, rail, subway | 14, 16, 50, 51, 53 | the network tools (SIMNTWRK) | the same; the highway uses the road's |
| tunnel, bridge | 52, 152 | the network tools, which pass the number in a variable (SIMNTWRK 0x10009051) | a tunnel bored, a bridge laid (not for a power line, which crosses on pylons) |
| a neighbour connection | 36 | SIMNTWRK (the road's) | by kind of line: road and highway 36, rail 37, pipe 45, power 46, subway 145 (the table's) |
| level terrain, raise, lower, lay water | 15, 18, 19, 20 | the terrain tools (SIMDIRT); raise, lower and water are held sounds (below) | the same |
| plant trees | 17 | SIMGEOM; a held sound (below) | the same |
| remove water | 21 | in the table; the caller not found | |
| zone, dezone | 38, 44 | the zone tool keeps its number in itself (SIMRCI 0x1000b925) | the same |
| bulldoze | 5 | in the table; the caller not found | the bulldozer |
| place a building | 22, after the building's own sound | the engine, on event 202 (0x1000af17) | below |
| play, pause, the four speeds | 23, 24, 25 to 28 | in the table; the callers not found | pause 24, the speeds, play 23 when P starts the clock again; a speed already set makes no sound |
| cannot build here, not enough money | 30, 31, 32 | the terrain tools and the advisers; the rest not found | the error 30, or 32 where the reason is money |
| send police, send fire crew | 34, 35 | the dispatch tools (SIMSERV) | the same; the crop duster 246 (SIMDSTR 0x1000c5dc) |
| button click, checkbox, small click, close window | 12, 13, 146, 56 | the windows (SIMUI, about a hundred places), and the engine itself on window events | `WINDOW-SOUNDS-NOTES.md` |
| news ticker click, camera | 47, 245 | SC3U.exe | the camera as a snapshot is kept (SC3U 0x00431cc5, `game/snapshots/snapshot-layout.js`); no ticker click |
| thunder | 170 | the city view (SIMSPR 0x1002bf43) | with each bolt of lightning (`motion/sky.js`) |

## The held tool sounds (the game's code)

Raise Terrain, Lower Terrain and Place Water (`SIMDIRT.DLL`) and Plant Trees (`SIMGEOM.DLL`) work at every move of the
mouse with the button held (their slot `0x4c`) and once more as the button comes up (`0x48`); the button going down
does nothing (`docs/systems/TERRAIN-TOOLS-NOTES.md`). Each step sends the sound engine events through
`vt+0x14(event, sound, 0, level, 0)`:

| Tool | A move that works | A move refused | The button up, works | Up, refused / no money |
|---|---|---|---|---|
| Raise 18 (`0x10001cec`, `0x10001a5d`), Lower 19 (`0x1000248f`, `0x10002200`) | event 1, event 6 at 0x400, event 5 at 0x400 | event 5 at 0 | event 1, event 5 at 0 | 30 / 32, then event 5 at 0 |
| Place Water 20 (`0x10003220`, the same routine for both) | event 1 | nothing | event 1 | nothing |
| Plant Trees 17 (`0x1000b598`, `0x1000b47d`) | event 1 | nothing | event 1 if trees were planted | 30 / 32 |

Raise and Lower send the fade-out after a refusal only once the tool has worked (a flag at `+0x128`, set by the first
move that works and cleared only when the tool is made); sent to a silent sound it does nothing, so the page sends it
always.

The four sounds are lines of `AUDIO.INI`'s `[Fading]` section, an opening and a loop (`raizter.xa`/`lwrter.xa` then
`terloop.xa`, `laywter1.xa` then `laywter2.xa`, `laytree1.xa` then `laytree2.xa`). AUDIO.DLL's fading sound (vtable
`0x10021230`, made by the line reader `0x10003a1e` through `0x100147ec`) keeps where its loop is going and where it
is, each from 0 to its full volume; its full volume is the effects volume (the engine's `+0x28`), or the ambience
volume (`+0x2c`) for a line marked UseAmbienceVol (`0x10014d45`). The line's own volume is not used. The dispatcher
(`0x10008d77`) sends:

- **event 1** to slot `0x24` (`0x10014ba6`): if the loop is going nowhere, the opening plays once at full volume and
  the loop starts from 400/1024 of full; either way the loop is then going to full.
- **event 5** to slot `0x38` (`0x10014bfd`): where the loop is going, as a part of full (`level × full / 1024`).
- **event 6** to slot `0x3c` (`0x10014c1b`): where the loop is, the same way, at once.

Every sound object is ticked when more than 100 ms have passed (`0x100052a9`): a line marked autofade (`+0x74`; trees
and water, not raise and lower) first sinks where its loop is going by 70, then the loop moves 70 toward it, starts
when it is above silence and stops at silence (`0x10014c6c`, the same step as the background's loops). So a click of
Raise is its opening with the loop from 400 down to silence in six ticks; a drag holds the loop at full while the
ground moves and lets it die in fifteen ticks after the button comes up; a click of Place Water is its opening with
the loop rising to 680 and falling away, gone in a second and a half; a drag of Plant Trees keeps its loop up while
the steps come.

On the pages: `sound/tool-sounds.js` gives each step's events (`toolSoundEvents`) and `game/frame/tools.js` sends them
at each step and where the button comes up; the viewer works these tools once a click and sends the button-up events.
The engine (`heldPlay`, `heldLevel`) keeps the loops with the background's held loops, on the effects bus.

## What a tile answers with (the game's code)

The engine asks the city about a tile through its bridge and decides. Which buildings carry a sound of their own is
in `SOUND-FORMATS-NOTES.md`, "AUDIO.INI".

### Query (event 203, `0x1000904a`)

The building's own sound is asked for first (bridge `[0x94]`). On the surface it plays if there is one, otherwise the
general sound. In the pipes view and the subway view the own sound counts only if the building shows in that view
(a pump or a tower in the pipes', a station in the subway's); otherwise the general sound of that view. In the game
page the Query window then opens with the close sound (`WINDOW-SOUNDS-NOTES.md`).

The general sound (`0x1000aff8`), the first of these that fits:

| What is on the tile | Sound |
|---|---|
| Nothing, on water | the wave (140) |
| Nothing, on land | none |
| Pipes view: a pipe | the pipe tool's (50), otherwise none |
| Subway view: a tube | the subway tool's (53), otherwise none |
| A ruin (building state 8 or 16) | none |
| An abandoned building | 143 |
| A tile of the landfill's zone with 16,000 of garbage or more | the trees' general sound (151) |
| Trees | 151, or 252 or 253 for two of the tree sets |
| A road or a highway | the road tool's (14) |
| A railway | the rail tool's (51) |
| A power line | the hum (144) |
| The seventh kind of network | the tunnel's (52) |
| Otherwise, by the kind of land | homes 136, commerce 137, industry 138, a building site 139, water 140, a landmark 141, a farm 142, abandoned 143, airport 173, seaport 174, landfill 172 |

The landfill's row: the bridge's slot `0x50` (`0x10011687`, the bridge's vtable at `0x10020d98`) is true for a tile
of the landfill's zone (17) where the pollution layer (`+0x30`, interface `0x80a814ac`) says garbage has piled up:
`IsGarbageAccumulated` (`SIMECO.DLL` `0x10008eab`), the square's garbage (the word's low 15 bits, `0x10008e3a`) at
least 16000 (`0x1002026c`). Query then answers with the trees' general sound (151), whatever the city's set of trees,
before it asks about trees or lines; a building with a sound of its own (the landfill's heaps have 0x138) answers
with that first. The same test makes such a tile the landfill in the view's count (`AMBIENCE-NOTES.md`).

### Placing (event 202, `0x1000af17`)

On the surface, a building with a sound of its own plays it and then the thud (22). One without plays the general
placing sound (`0x1000b212`): trees 17, road 14, rail 51, power line 144, tunnel 52, homes 136, commerce 137,
industry 138, a building site 139, and the building sounds of the airport (`0x103`), the seaport (`0x123`), the
landfill (`0x138`), a landmark (`0x110`), a farm (`0x170`) and water (`0x169`). In the subway view a station plays its
own sound alone, without the thud, and anything else the subway tool's. In the pipes view a pump or a tower plays its
own, or the pipe tool's. Who sends event 202 in the game was not found; the port sends it when a building is placed.

### The kind of land (`0x10012011`)

On zoned land a building being built is a building site and an abandoned one abandoned; otherwise the kind follows
the zone code by a table at `0x10026b2c` (homes, commerce and industry by their three densities; 14 the airport, 15
the seaport, 17 the landfill). A building on unzoned land counts as the zone its family belongs to in the game's
tree of kinds (`CitySim.ini`, `AgentTypeHierarchy`: 3000 homes, 5000 commerce, 8000 and 11000 industry, 12310
airport, 12330 seaport, 12850 landfill). A tile with nothing on it is water or nothing.

## Vehicles (the game's code and files)

The engine's side was read from `AUDIO.DLL`: the actor class with its handlers at `0x100134fb` to `0x10013b5a` and its
tick at `0x10013730`. The street's side from `STRTSIM.DLL`: the record loader `0x1001d8ea`, the vehicle set up at
`0x1001acf0`, put on the street at `0x100172fe`, its sound tick at `0x10018750`, its path at `0x1001b340`, its wait at
`0x1001d4f0` and its going at `0x1001c9e0`. The siren rule is sc3kre's `SIRENS.md`, checked against the code here.

### What you hear

- **Sirens**: a fire engine, police car or ambulance whose siren is on, while it is in the window at zoom 4/5 or 5/5
  on the surface. One of each kind at a time: the first one heard is followed until it is no longer heard. The siren
  swells in over a second or so and dies away the same when its vehicle leaves the window; zooming out to 3/5 and the
  vehicle leaving the street stop it at once. It is heard to the left or right by where the vehicle is.
- **About one emergency vehicle in five** has its siren on at any time, and it changes along the way: each rolls as
  it sets out and again now and then as it drives.
- **Horns**: a car held up behind another may honk, now and then; the horn is one of the game's eight, any of them.
  One horn in two sounds down a stone corridor (below).
- **Trains, ships and aircraft**: each carries its loop the same way as a siren, with no roll. A plane on the runway
  is not heard and one in the air is. The subway train is silent, as in the game.
- **The loudness** is the ambience volume at 5/5 and 300 less at 4/5, on the Ambience slider. With the slider at its
  starting 40 a siren is 410 of 1,024 at 5/5 and 110 at 4/5, and a horn sounds only at 5/5.

### What a vehicle carries (`VATTRIB.IXF`, the loader at `0x1001d8ea`)

`AUDIO.INI` gives each kind of vehicle a passing sound: fire engine, police car and ambulance their sirens (the
ambulance has a second, European one), eleven kinds of car a horn out of eight, the train, the ship, helicopter, jet
and propeller plane their own loops. A vehicle's record names three sound numbers (bytes 5, 9 and 13, kept at
`+0x30`, `+0x34` and `+0x38` of the vehicle's record in memory):

| | First: carried everywhere | Second: the horn | Third: the siren |
|---|---|---|---|
| Cars, buses, trucks | 0 | 115 to 125 | 0 |
| Police car (28) | 0 | 114 | 114 |
| Ambulance (41) | 0 | 114 | 130 |
| Fire engine (43) | 0 | 113 | 113 |
| The train's locomotive (59) | 150 | 0 | 0 |
| Ships (70, 71) | 153 | 0 | 0 |
| Aircraft (75 to 79) | 131, 132, 133 | 0 | 0 |
| A subway train (89) | 169 | 0 | 0 |

Sound 169 is the subway train's, and its line in `AUDIO.INI` is a comment, so it is never heard; neither is the
`SBWY.XA` or `TAXILP.XA` on the disk. The emergency vehicles' second numbers name sirens, not horns: those lines have
no horn, so they never honk.

### The street's side (`STRTSIM.DLL`)

- **Set up** (`0x1001acf0`): event 1 (start) for the first and the third number.
- **Put on the street** (`0x100172fe`): for the *first* number only, event 1, then event 5 with a siren roll
  (`0x100198c0`, checked at `0x100198cc`: below 80 of 100 no siren, otherwise 1 or 2 by a coin). For an emergency
  vehicle the first number is 0, so this roll never reaches a siren in the game's tables; and for the vehicles that
  have a first number it does nothing that is heard (a train's or a ship's kind does not ask about a siren).
- **Along its path** (`0x1001b340`): at every fourth piece of its path, a coin; on heads, a new roll as above, sent as
  event 5 for the *third* number, the siren.
- **Every tenth vehicle tick** (`0x10018750`): event 3 (where it is: its x and z on the map) for the first and the
  third number; before it, for the first number and only when the vehicle asks for it, event 6 with its height, which
  is how an aircraft tells the engine how high it flies.
- **Waiting** (`0x1001d4f0`, a step of the vehicle's script that waits while the way ahead is taken): a counter runs
  while it waits; each time it passes 5,000,000 a draw of three is made and on 0 the horn is asked for (event 6 for
  the second number), and the counter starts again. At 40,000,000 the wait gives up
  (`docs/systems/STREET-LIFE-NOTES.md`).
- **Leaving the street** (`0x1001c9e0`): event 2 (let go) for the first number and event 4 (stop) for the third.

So the intended rule is: about one emergency vehicle in five sounds its siren, for a while.

### The engine's side (`AUDIO.DLL`, an actor for each number)

An actor (built at `0x10012d97` from the table's `[Actor]` line) has a kind (0 honks, 1 flies, 2 neither), a loop
(its first file), a horn (its third), the vehicle it follows, a siren state, and a volume it is going to and one it
is at.

- **Where a vehicle is** (event 3, `0x100134fb`): nothing without the ambience volume or a loop. Further out than
  4/5, the actor is stopped at once if it follows this vehicle. An actor that honks (the sirens) listens only while
  the siren is on. It takes no notice of another vehicle while it follows one. Otherwise the place is kept and the
  volume worked out (`0x1001349f`): on the surface, at 4/5 or nearer, the vehicle's point on the screen inside the
  view, and for one that flies, 100 or more above the ground: the ambience volume less `(5 − zoom) ×
  VehicleAttenuation` (300). If there is a volume, the actor follows this vehicle and goes to it; if not, it lets the
  vehicle go and goes to 0. The sound is placed in DirectSound's 3D by the point's offset from the middle of the
  screen, a tenth of it, turned for the view's rotation.
- **The tick** (`0x10013730`, ten a second): the volume to go to is worked out again from the kept place (so moving
  the view counts at once); from silence the loop starts at the smaller of that and 300, and the volume moves 50 a
  tick towards it. At 0 the actor lets its vehicle go and stops the loop.
- **Let go** (event 2, `0x10013873`): if it follows that vehicle, it lets it go and goes to 0, dying away.
- **The siren state** (event 5, `0x100138a8`): kept only if it is about the vehicle the actor follows; a state of 0
  lets it go.
- **Stop** (event 4, `0x10013b5a`): if it follows that vehicle, silent at once.
- **The horn** (event 6, `0x10013977`): for an actor that honks, one time in `VehicleHonkDivisor` (3); only when the
  actor has a horn and its horn is not sounding; at `ambience − (5 − zoom) × HonkAttenuation` (300), and not at all at
  300 or under. The file is one of the eight horns, drawn at random (`0x100138de`), not the actor's own; it is played
  at the listener, not placed, once, and one time in two with the game's sound effect at `VehicleEffectsLevel` (60).
  For an actor that flies, event 6 instead keeps the height it is given.
- `VehicleMinZoom`, `HonkMinZoom`, `VehicleMinDistance`, `VehicleMaxDistance` and the effects preset are in the table;
  the handlers above use the fixed 4 for the zoom, and the distances go to DirectSound.
- **The horn's sound effect.** The table's options are read at `0x10006776`: `VehicleEffectsLevel` to `+0x68`,
  `VehicleEffectsPreset` to `+0x6c` (handed to the sound system as it starts) and `VehicleEffectsTallBuildingCrit` to
  `+0x70`. The horn (`0x10013977`), once it has played, takes a random number and on its lowest bit sets the sound's
  slot 200 to the level. The sound system (`GZSOUNDD.DLL`) is DirectSound with EAX 1 (its listener and buffer
  property sets at `0x100105d0`, `0x100105f0`): the level becomes the buffer's reverb mix, `level / 127`
  (`0x10007d53`, the factor at `0x1000ca28`), and the preset picks the listener's environment from a list of EAX 1's
  presets (`0x10010600`, 16 bytes each, the first empty; the preset number mod 27). Preset 14 is the stone corridor:
  environment 13, volume 0.444, decay 2.697 s, damping 0.638. So one horn in two sounds down a stone corridor, mixed
  at 60/127.
- **Aircraft height.** The street sends the vehicle's own height (STRTSIM `0x10018750`, event 6 with the y of its
  place; event 3 with its x and z) and the engine takes off the ground's height there (`0x100134fb`); 0x100 is a tile
  in those units (sc3kre `BIGGER_CITIES.md`).

**The shipped game's slips** (sc3kre `SIRENS.md` section 4, measured in the running game; the cause checked here).
The engine keeps one siren state for each kind of vehicle, not for each vehicle, and only the vehicle it is already
following can change it. The constructor the table's vehicles are built with (0x10012d97) never sets that state, so
it starts as whatever was in memory. In most runs of the game that is not zero, and then every fire engine on
screen plays its siren, looped, one after another, whether it rolled one or not; in the other runs it is zero and
no siren is ever heard. Once the followed engine rolls "no siren" the kind is silent for the rest of the game's run.
sc3kre also saw only fire engines carry a siren number in practice. (A second, plain constructor at 0x10012c56 does
clear the field; it is not the one the table uses.) The same is true of an aircraft: its height above the ground
(`+0xa4`) is worked out only when event 6 has given a height since event 1 cleared it, and otherwise whatever the
memory held decides.

**The port follows the rule the code means, not what the shipped game does**: it keeps a siren state for each
vehicle, so sirens come and go as sc3kre's fix makes them in the real game, and an aircraft's height as the code means
it.

### How the port does it

`src/sound/vehicles.js` is the engine's side and the street's rolls and horns; the engine ticks it with everything
else. The page (`app/audio.js`) lists the vehicles in the street that carry any sound, each with its three numbers
(`assets/movers.js` reads them), how many ways (the street's pieces of path) it has taken and how long it has been
held up (`motion/cars.js` counts both), and whether its point on the screen is in the window and how far to the
side. A vehicle that the list no longer has has left the street. A vehicle new to the list sets out. The fire engines
on the streets are those of `docs/systems/FIRE-ENGINES-NOTES.md`. The planes, ships, boats and helicopters of
`motion/craft.js` carry their records' sound numbers (an aircraft's loop 131 to 133, the ship's 153) and the page
hands them to the engine with the street's vehicles, each with its point on the screen. The horn's echo is made by
the page with a convolver (`echoInto` in `app/audio.js`): noise dying away over the decay time, its high part faster
by the damping, at the volume times the mix, beside the horn as it is.

## Disasters

**A disaster's loop** (the game's files and code). Each disaster holds a fading loop for as long as it lasts (fire:
`firelp1.WAV`; riot, tornado, earthquake, UFO, toxic cloud, whirlpool, locusts, space junk each their own), started
and stopped by SIMDSTR.DLL with events 2 to 6. The table's `[Disaster]` lines say how each is heard, and the engine's
loudness (`0x10013f02`, `disasterVolume` in `sound/ambience.js`), with A the ambience volume and S how bad, 0 to 100:

- **0, by how bad it is** (fire, tornado, riot, whirlpool): `S × A × 2 / 500 + A × 3 / 5`, less 100 for each zoom step
  out beyond 4/5, less 250 when none of it is on the screen, never under A / 2, nothing under the ground. So a fire
  close by at full ambience is 634 at its smallest and 1,023 at its worst, and one off the screen 512.
- **1, the ambience volume, on the surface only** (space junk).
- **2, the ambience volume in every view** (the earthquake).

The held sound follows the ambience volume as well, like the background's loops, and swells and fades by the same
step (`AMBIENCE-NOTES.md`, "A held loop's fade").

**The fire's loop** (`SIMDSTR.DLL` and `0x10013f02`). The disaster code counts the fires (`0x10005488` adds one,
`0x10005323` takes one away). At the first it tells the engine the disaster has begun (sound 62, `DisasterFire`), and
with every change how bad it is: the count times 100 over 20, at most 100 (`fireSeverity`). Both numbers come from
`SC3DisasterLayer.ini`, `[FireDisaster]`, `0x621cda33=20,62`. It also counts the fires on the screen and says when
that goes from none to some and back (`0x10006a17`). When the count is back to nothing it tells the engine the
disaster is over, and the loop fades away. The engine's disaster holds the table's fading sound 98
(`DisasterFadingLoopFire`). The port works the loudness out at every look, so a zoom changes it within a second too
(an estimate: the game works it out again when the fires change, when the screen moves onto or off them and when the
ambience volume is set).

**The other disasters' loops and one-shots** are played where each disaster's code asks for them, and are described
with the disaster: explosions, screams, the warning siren (event 209, sound 48), the omens before an earthquake (a
tremor, a dog, a cat, a creak; `docs/systems/EARTHQUAKE-NOTES.md`, "The omens"), the car alarms after an earthquake,
one for each of the three near zooms (147 to 149, `0x1001405a`), the tornado's, the whirlpool's and the earthquake's
loops (`docs/systems/TORNADO-WHIRLPOOL-NOTES.md`), the whirlpool's sounds (239, 240, 251), the UFO's (74 its loop, 75,
77 to 80 and 95 from the sprite code, sc3kre `SIMSPR_CLUSTER1.md`), space junk's (237 its loop, 243, 244, 250), the
parades' music (247 to 249, 255). The disaster code sends its sounds through the same door (sc3kre
`SIMDSTR_CLUSTER1.md`: the earthquake's omen, 218 with 61, from the disaster's own state machine at SIMDSTR
0x100029fe).

**Silent by the game's own table.** A disaster's start (SIMDSTR.DLL sends event 213 for the earthquake, a fire and the
tornado) plays sound 102 (`0x10008fc2`), which the table has no line for, so the game is silent there, and so is the
port. Line 228 "DisasterParade" (`THNKGVNG.xa`) is asked for by no module (`docs/systems/HOLIDAY-NOTES.md`,
"Sound 228").

While any disaster is under way the music is off and the calm ambience is silent (above, and `AMBIENCE-NOTES.md`).

### Things blowing up

When a disaster wrecks what stands on a tile it sends the engine event 200 with the tile (the tornado at
`SIMDSTR.DLL` 0x10013c67, just before it destroys the occupant with reason 8; 0x10011e52 and 0x1001b247 for space junk
and the UFO). The engine (`AUDIO.DLL` 0x1000b48b) picks an explosion:

- By the tile's own sound number (the bridge's 0x94; the plants' records carry these, checked in the game's
  tables): coal (0x118), gas (0x11a), oil (0x11e) and 0x11b, which no building carries, get one of the two big
  blasts, 134 or 135, at random; fusion (0x119), microwave (0x11c) and nuclear (0x11d) get the nuclear blast, 76.
- Anything else by the bridge's 0x88, the occupant's height (occupant 0xe8, its storeys times 256): over 513 a
  medium blast, over 2,500 a big one, otherwise a small one; drawn from the table at 0x1002050c, 12 a size: 103
  to 108, 109 to 112, 134 and 135. A road or other piece, with no storeys, gets a small one.
- At the ambience volume (`[mgr+0x2c]`), 300 less when the tile is off the screen (0x100097b2); nothing in the
  views under the ground (`+0x9cc`).
- Four voices. The small and medium blasts are placed in 3D at (100, 0, 100), (100, 0, −100), (−100, 0, −100),
  (−100, 0, 100) in turn, so two to the right and two to the left; the big ones and the plants' play flat in the
  middle.

`sound/blasts.js` has the rule, the engine's `blowUp` plays it (event 200, `SOUND_EVENT.blewUp`), and the page sends
it for every tile a tornado wrecks (`tornadoTick`'s `blasts`) and where each piece of space junk lands on land
(`app/disasters.js`). A power plant that breaks down (`docs/systems/RADIATION-NOTES.md`) is sent for tile 0, 0, as the
game sends it (SIMUTIL 0x10006ce8, 0x100092df; `ui/clock.js`), so a small explosion, 300 quieter, is heard, as in the
game.

## Estimates, and what to settle by ear

- **Levels.** The volume curve is the game's; the sliders' starting points (music 60, effects 60, ambience 40) are the
  port's and are for listening, against the longplay: the levels of music against effects, whether the songs join
  without a click, and whether the sounds come when the longplay's do.
- **The highway** uses the road tool's sound. The table has no sound named for it, and the engine's general sound
  treats road and highway alike.
- **The tunnel on Query.** The engine asks about seven kinds of network and the last answers with the tunnel's
  sound; that the seventh kind is the tunnel is taken from the sound.
- **The tree sets.** The engine asks the city for a number that is 1 or 2 and plays another tree sound for each. It
  is taken to be the last number of the city's `[FloraSets]` line in `SC3CityScheme.ini`, the only list of the scheme
  with just those values.
- **Abandoned buildings and building sites** are asked for the sound of the stand-in the game draws for them.
- **A file's own volume** in a building's line is taken as parts in a hundred of the line's; every line has 100.
- **Who sends event 202**, and the callers of bulldoze, the speed buttons, remove water and most error sounds, were
  not found in the game's code; the port plays them by the table's numbers where its own tools act.
- **Vehicles:**
  - **Rolling as it sets out.** The game's roll at setting out goes to the first number, which emergency vehicles do
    not have; only the rolls along the way reach their sirens, so in the game a vehicle's siren starts off and may
    come on after four pieces of path. The port's vehicle rolls as it sets out too, as the intended rule has it.
  - **A piece of path** is taken as one of the port's ways (a lane across a tile).
  - **The horn's wait**: the counter's unit is taken as millionths of a second (5 seconds of waiting); a car is held
    up when the car ahead stops it. Only a car in the window asks for its horn: the game's street is the part of the
    city on the screen, while the port's cars drive all over the city.
  - **Placing**: the page pans a vehicle by its place across the window, 0.8 of the way to a side at the edge, as for
    the ambience scripts; the game's 3D placing, its rotation and its distances are not copied. The horn's echo is
    made by the page; that its high part dies faster by the damping is an estimate of what the card's EAX did.
  - **The place** is sent every tick (ten a second) instead of every tenth vehicle tick.
  - **An aircraft's height**: a step of land is taken as 0x100, as the helicopter's flight height 0x1400 is read as 20
    steps (`motion/rules.js`).
  - **Levels**: at the Ambience slider's 40 a siren at 4/5 is quiet (110) and a horn is not heard (110 is under 300).
    That is the game's arithmetic on the port's starting ambience.
- **Blasts**: how far to the side a voice at x = ±100 sounds (the page pans it 0.6 of the way); that the four voices
  are taken strictly in turn (the code finds a free one through 0x1000b448, not read); that a building already in
  ruins, which the tornado passes over, makes no blast (the game sends one for any occupant on the tile).
- **The fire's loudness** worked out at every look (above).

## Not built

- **The viewer's Sound panel** has no switch for each song; the game page's Preferences window has them.
- **Scenario sounds**: scenario scripts have a "play sound" command (sc3kre `SCENARIO.md`), not wired.
- **The news ticker's click (47)**: the port's ticker makes no sound on a click (`docs/ui/ADVISER-TICKER-NOTES.md`).
- **The radio** of `SC3U.exe`: the GOG game has no radio folder, so there is nothing to play.
- **The interactive score** the table describes: the game never uses it either.

## Checked

`checks/checksound.mjs` (about 13 seconds), parts 1 to 5 and 9 here; parts 6 to 8 are in `AMBIENCE-NOTES.md`:

1. **The decoder.** Every XA file decodes to the length its header gives, none cut to fit; nine give ffmpeg's samples;
   a song decoded in pieces is the song decoded whole.
2. **The table.** The table's sections have the sizes above; every file it names is in the folder or is one of the 13
   known gaps; every sound a building's record names has a line and a file; 17 songs are in the list.
3. **The music's rule.** Of 10,000 songs chosen none comes back within 11 and each choice is among six; with five
   songs off none comes back within 8. On a clock: a song as the city opens, 45 seconds between songs, a disaster
   stops the song, a new one three seconds after it, and "next song" changes it at once.
4. **Buildings.** Every tile of each of the game's 38 cities is queried in the three views: 1,390,196 answers with
   113 different sounds, each in the table and in the folder. A fire station, a school and a zoo answer with theirs;
   a road, water and trees with the general ones; a landfill square piled with 16,000 of garbage or more answers as
   the landfill, and a road on such a square with the trees' sound; a fire station placed gives its bell and the
   thud; the school is silent in July.
5. **The engine**, with a list in place of loudspeakers: the loading loop, every tool's sound, no zoom sound at the
   limits, placing and Query through the one door, a fire and the music, an earthquake's omens (the animal by the
   game's comparison, the second stopping the song at 3/5 and silent at 2/5, the third the tremor), the volumes.
   **5b, the held tool sounds**: each step's events, a click's and a drag's loop, the opening once, the fades.
9. **Vehicles.** The 67 vehicle records carry 20 sound numbers, every one in the table but the subway train's 169;
   every file of the `[Actor]` lines and the eight horns is in the folder; the emergency vehicles' numbers are as in
   the table above. The roll by hand: 79.9 in 100 off over 100,000 rolls, the two states alike. The volume by zoom,
   view, window and height; the step from silence (350, 400, ... 1,024 in 15 ticks). The engine with vehicles made by
   hand: a fire engine with its siren on is heard from 350 by 50 a tick to 1,024 at 5/5 and 724 at 4/5, placed and
   following its vehicle across the window; out of the window it dies away by 50 a tick and stops; back in, it swells
   again; at 3/5 and when its vehicle goes it stops at once; under the ground it is not heard; a fire engine with its
   siren off is never heard; a second one is not heard while the first is followed, and is taken when the first's
   siren goes off; 493 rolls over 4,000 ways (500 expected); a train is heard with no roll and dies away when it
   goes; the subway train is silent; a hundred cars held up for a minute give 133 honks (133 expected), from all
   eight horns; with the slider at 40 none at 4/5 and some at 5/5; closing the city stops everything. The street:
   Farmsville with fires lit, the motion run a minute: 14 emergency vehicles roll 50 times, 10 on, and the sirens, the
   ambulance's and the police car's, and the train are heard.

`checks/checkstorms.mjs` part 8 checks the blasts (the choice for each kind of plant and each size, off the
screen, under the ground) and part 3 a blast for each of 2,756 things wrecked across every city.

`tests/sound.mjs` (about 9 seconds) opens the page with its sound on and reads the engine's log: the loading loop
and the first song, the Sound window's sliders, mute and "Next song", a song run to its end and the 45 seconds after
it, each tool's sound in Farmsville, the error sound, a fire station placed and queried, Query on a road, trees, bare
ground and water and under the ground, the zoom at its limit, the clock's sounds, and a fire stopping the music; the
background (`AMBIENCE-NOTES.md`); the cars in the street reach the engine; a fire engine put in the street in the
middle of the window at 5/5 (a new one until one rolls its siren on) is heard, swells to the ambience volume, is 300
quieter at 4/5 and stops at once at 3/5; the engine forgets it when it goes.
