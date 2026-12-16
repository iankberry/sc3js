# The game's sound files and its sound engine

Where SimCity 3000 Unlimited keeps its sound, how the files are laid out, and how the rest of the game talks to the
one DLL that plays it. The rules the engine plays by, and what the port plays, are in `SOUND-NOTES.md` (music, tools,
what a tile answers with, vehicles, disasters) and `AMBIENCE-NOTES.md` (the city's background); the clicks of the
windows are in `WINDOW-SOUNDS-NOTES.md`.

Each part says where its facts come from: **the game's files** (read directly), **the game's code** (read from the
disassembly of a DLL, with addresses, image base 0x10000000), or **an estimate**. The manual says only that music,
effects and ambient sound each have their own setting and that ambient sound is heard when zoomed in close
(`docs/reviews/manual-index.md`, Preferences).

The game's sound files stay where the rest of the game's data is: in the `game` folder the page is given. Nothing of
them is in this repository.

## Where the sound is (the game's files)

All of it is in `game/Apps/Res/Sound/`: 844 sound files (177 MB), one text table `AUDIO.INI` that gives every sound a
number, and 25 small text scripts (`.FSC`) that describe background ambience.

| Folder | Files | What |
|---|---|---|
| `MUSIC/` | 19 XA (125 MB, 107 minutes), 1 WAV | the songs, and `3KLOOP.WAV`, a 23 second loop for the menus and loading |
| `Sfx/interface/` | 48 XA | tools, buttons, zoom, errors, Query's general sounds |
| `Sfx/buildings/` | 127 XA | one for each civic building, plant, park and landmark |
| `Sfx/VEHICLES/` | 19 XA | sirens, eight car horns, train, ship, helicopter, jet, propeller plane |
| `Sfx/disasters/` | 57 XA, 12 WAV | explosions, screams, loops for fire, riot, tornado, earthquake, UFO and the rest |
| `Sfx/petitioners/` | 14 XA | boos, cheers and polite noises for the people who petition the mayor |
| `Sfx/MBE/` | 50 XA | extra one-shot sounds added with Unlimited |
| `Sfx/localized/`, `Sfx/AUTOPLAY/` | 3 XA, 4 WAV | a European ambulance and two more; sounds for the installer's menu |
| `Sfx/ZONES/` | 477 XA, 7 WAV, 25 FSC | the ambience: a folder for each kind of surroundings, each with a script and the short sounds it uses; three steady loops (`AMBZOOM4.WAV`, `AMBLP5.WAV`, `SUBLOOP.WAV`) |
| `Shared/SYS/` | 6 WAV | button clicks for the shared window code |
| `AUDIO.INI` | 35 KB of text | the table of everything |

844 sound files in all: 814 XA, 30 WAV. Decoded they come to about 617 MB of samples (233 minutes), which is why the
port reads and decodes each file the first time it is wanted and not all at once.

## XA (the game's files; the decoder checked against ffmpeg)

Almost every sound is a Maxis `.XA` file: 22,050 Hz, 16 bit, a simple 4-bit ADPCM. A browser can decode them itself;
nothing needs converting beforehand. `formats/xa.js` reads the header and decodes a file whole or a piece at a time.

A 24-byte header, then the samples.

    "XA"            2 bytes
    2 bytes         differ between files (0, 'I', 'J' or 'o' in the first); not needed
    u32             size of the decoded sound in bytes
    u16             1
    u16             channels (1 or 2)
    u32             samples a second (22,050 in all but one file)
    u32             bytes a second
    u16             bytes for one sample of every channel
    u16             bits (16)

The samples come in blocks of 15 bytes for each channel, 28 samples a block. A block opens with one byte for each
channel: its high four bits choose a pair of numbers from (0, 0), (240, 0), (460, -208), (392, -220), and its low
four bits plus 8 are a shift. Fourteen bytes follow for each channel (with two channels the bytes alternate, left
then right), two samples a byte, the high four bits first. For each four bits: put them at the top of a signed
32-bit number, shift it right by the block's shift, add the previous sample times the first number of the pair and
the one before it times the second, add 128, shift right by 8 and keep the result within 16 bits. The header's size
says how many samples of the last block count. The decoder carries its state from one block to the next, so a song
decoded in pieces is the song decoded whole.

What every file shows:

- Of the 814 `.xa` files 813 are ADPCM. `Sfx/interface/CheatError.xa` is plain 8-bit sound at 11,025 Hz with the
  same ending to its name; nothing in the table asks for it and the decoder refuses it.
- 30 files are in stereo, all of them songs. The two channels' blocks take turns.
- 13 songs end 15 bytes short of their last block. The decoder fills the missing part with silence, so that the
  song is as long as its header says.
- No file ever has to cut a sample to fit 16 bits.
- The block count fits the header's size in all 814 files.
- ffmpeg (`adpcm_ea_maxis_xa`) gives whole blocks and does not stop at the length in the header. Held to the
  header's length, 791 files are the same as ffmpeg's sample for sample; for two files ffmpeg gives two samples
  fewer. ffmpeg refuses the 20 wind sounds in `ZONES/WIND/` because their third header byte is an 'o'; they are laid
  out like the rest and decode to ordinary sound with the same steps (no clipping, a smooth low rumble), so the
  decoder looks only at the first two bytes. `checksound` keeps the checksums of nine files, a mono and a stereo
  song among them.
- All 233 minutes decode in about 4.5 seconds in Node.

The WAV files are ordinary uncompressed WAV (22,050 Hz, 16 bit, one 8 bit), which a browser decodes by itself.

## AUDIO.INI (the game's files)

Plain text in sections. Every sound has a number and a name; the number is what the rest of the game uses.
`formats/audio-table.js` reads it.

| Section | Numbers | What a line holds |
|---|---|---|
| `Options` | | the settings quoted through these notes (delays, zoom limits, how much quieter a zoom step is) |
| `1ShotSfx` | 1 to 254 | a sound played once: priority, volume, file |
| `Fading` | 17 to 238 | a sound that is held and faded: an opening sound and a loop (tree planting, raising and lowering land, laying water; the zoom loops; the underground loop; a loop for each disaster) |
| `Disaster` | 60 to 255 | a disaster: which fading sound it holds, and whether it is heard by how bad it is, only on the surface, or everywhere |
| `Actor` | 113 to 153 | a vehicle: its passing sound, up to two special sounds (the horn), whether it honks or flies, and which part of the world it belongs to |
| `Sparse` | 0x100 to 0x19d | a building: priority, volume, a date range or none, and one or more files, each with a volume and a number that sets how often it plays by chance |
| `Music` | | the songs: name, file, on or off, and the list of the 17 that play in a city |

Volumes run from 0 to 1024 everywhere. The file also has a list headed `Events`; its numbers are from an older build
and do not match the shipped code (below).

What it holds: 172 one-shot sounds, 20 held sounds, 18 disaster sounds, 19 actor sounds, 147 building sounds and 18
songs, of which 17 are in the song list. It names 339 files; 13 are not on the disk (older lines, among them the two
zoom loops the code never starts). Where a number has a line for each of two languages the first is taken. One
line's path has a tab in it (`Sfx\Buildings<tab>\Defense.xa`), which the reader takes out. A building's line can
carry a season: the school's is 1 September to 1 June, the coal plant's 1 January to 30 June (how the game reads a
season: `AMBIENCE-NOTES.md`, "Seasons").

**The buildings' sound numbers.** A building's record (`OccupantAttribs*.IXF`) carries its sound number as the third
number of property 0x6f: 0x100 for a fire station, 0x121 for a school, 0x12d for the zoo. Of the 1,530 building
records in the game's tables, 350 name a sound, using 112 of the 147 lines. Every civic building, power plant, park
and landmark has one. Landmarks without a sound of their own share one (0x110), airport pieces share one, seaport
pieces share one, farms share one (the barn and the chicken coop have their own), buildings under construction and
abandoned ones have one each. Ordinary homes, shops and factories, roads, rails, pipes and trees have none. The
European and the Asian sets of buildings give some buildings another sound than the base set: their fire station has
a siren (`0x181`, `Firestg.xa`) where the base one has a bell (`0x100`, `FireStn.xa`); each set's choice is read by
`GetSoundIdForCurrentBuildingSet` (SIMMISC 0x10005705, sc3kre `BUILDING_PICK.md`). In the game's 38 cities 60,961 of
284,321 buildings have a sound of their own.

## FSC ambience scripts (the game's files; the loader at 0x1000ea5e)

Tab-separated text, 25 files; the engine loads 22 of them (a traffic jam's, a riot's and a panic's are never asked
for). `formats/fsc.js` reads them.

A script is a pool of short sounds laid out in a grid: the rows are the same surroundings from quiet to busy (a
quiet suburb at one end, a busy one at the other), the columns the zoom. How the engine plays one is in
`AMBIENCE-NOTES.md`, "The script player".

The file: `version 7` (or 6), a line for the grid, then a line for each cell, row by row. The grid's numbers in the
file's order: volume, priority (always 0; it turns on a way of choosing that no script uses), the fewest and most
sounds at once, rows, columns, tempo (beats a minute), beats a bar, how many columns and rows either side of the
player's place it may pick from, two numbers the player never reads (garbage in version 6 files), and how many more
sounds play the further right and further down the player is.

A cell: volume, a switch for a shaken volume (used only by a fade in, which no cell has), left-right and front-back
(always 512, the middle), a switch for a place picked by a coin, fade in, fade out, delay and its switch (always 0),
beats to count while looping and whether it loops, a quantise number (always 0), the chance (0 to 20, a higher one
put down to 20 and written back), the lowest and highest pitch in semitones, a "fast" switch (always 0), a group, a
stereo switch (version 7 only), the file, and the cells it may not play with, each `(column,row)`. `NONE` is an
empty cell.

Each script's folder is in the code beside its name (`sfx\zones\residential\` and so on); a cell's file is in its
script's folder. One cell names a file that is not there: the seaport's lapping water (`laploop.xa`) is on the disk
as `LAPLOOP.WAV`, the game has no way to find it under the other name, and so neither the game nor the port plays it.

## How the game talks to the sound engine (the game's code)

The whole sound engine is one file, `Apps/AUDIO.DLL`. Every part of the game gets the one sound object and calls the
same method with an event number and four numbers (the call is `[object + 0x14]`; the dispatcher is at 0x10008d77).
The engine asks the city what is on each tile through a small bridge object. So the rules sit in one place.

| Event | Meaning |
|---|---|
| 1 | play sound number N once (or, for a held sound, open it and bring its loop up) |
| 1001 | sound on or off as a whole (sent by the game's `-sound:off` start-up switch; sc3kre `LAUNCH_CONTROL.md`) |
| 2 to 6 | start, move, stop or mark a held sound (a vehicle with its place, a disaster, a fading tool sound) |
| 11 to 50 | a window opened or closed: the engine plays its own close sound (56) or small click (146); the list is in `WINDOW-SOUNDS-NOTES.md` |
| 200 | a building blows up at x, y: the sound is chosen by the building (`SOUND-NOTES.md`, "Things blowing up") |
| 202 | something was placed at tile x, y |
| 203 | tile x, y was queried |
| 207 | a scream (a man's or a woman's, by chance) |
| 209, 213, 218 | the warning siren (48); a disaster's start (slot 102, which the table leaves empty: silent); an earthquake's omens (`EARTHQUAKE-NOTES.md`, "The omens") |
| 1002, 1003, 1004 | set the music, effects and ambience volumes |
| 1010 to 1018 | the music options window: switch a song on or off, hear one, next song |
| 1026, 1027 | how dense traffic is, and the population |
| 1037, 1042, 1043 | in the menus, loading, in a city |
| 1038, 1039 | a city was made (here is the bridge to ask about it), a city was closed |
| 1046 to 1054 | stop, pause and resume the music |
| 3000 to 3002 | where the view is, how it is turned, and the zoom |

The engine keeps the zoom (1 furthest to 5 nearest, the port's 1/5 to 5/5), the view (surface, subway view, pipe
view), the tile the view is centred on, the population and the three volumes. Ten times a second it lets every
sound object do its work (when more than 100 ms have passed, 0x100052a9), and about once a second (every eleventh of
those ticks) it looks at the city again and resets the ambience. When the view moves, zooms or turns, the look is
taken again at once if at least four ticks have passed since the last one, and otherwise as soon as they have (the
test at 0x10009928; sc3kre's `AUDIO_CLUSTER1.md` saw only this second gate and called the cadence one tick in four).

The three volumes are kept as music (event 1002), effects (1003) and ambience (1004). Setting the music volume to
nothing stops the song (0x1000918a); a new effects volume goes to the sound device for every effect at once; a new
ambience volume runs the ambience look straight away. sc3kre's `AUDIO_CLUSTER1.md` has the music and effects fields
the other way round; the handler above settles it.

For anything about the city it asks the bridge (made by `SC3U.exe`, its methods at 0x100111ec to 0x10012320): what
kind of land is on a tile, what a query of the tile should sound like, the building's own sound number, crime,
whether there is a building without power, whether there is pipe or subway under it, the terrain set, the date, and
how many disasters are under way.

**Who calls.** The calls were found by scanning every DLL for the engine's method with a fixed number. The network
tools (SIMNTWRK), the terrain tools (SIMDIRT), the tree tool (SIMGEOM), the zone tool (SIMRCI), the city view
(SIMSPR), the dispatch tools (SIMSERV), the windows (SIMUI, about a hundred places), the disasters (SIMDSTR), the
street simulation (STRTSIM) and `SC3U.exe` each send their own; which sound each sends is in `SOUND-NOTES.md`.

## What sc3kre adds

The reverse-engineering project [nanofives/sc3kre](https://github.com/nanofives/sc3kre) studies the same build of the
game, so its addresses are these. Its notes in [`re/analysis/`](https://github.com/nanofives/sc3kre/tree/8004598/re/analysis)
that touch sound, each claim used here checked in the disassembly (the siren roll, the constructor that leaves the
siren state unset, the volume handler, the explosion's choice, the ambience look's two gates). Its findings are used
with credit; none of its code is in this repository.

| Note | What it gives |
|---|---|
| `SIRENS.md` | The siren roll in STRTSIM, the events a vehicle sends, the engine's one-state-per-kind latch and why the shipped game plays every fire engine's siren or none (`SOUND-NOTES.md`, "Vehicles") |
| `AUDIO_CLUSTER1.md` | Names for 25 of AUDIO.DLL's largest functions, the `[Options]` keys and where each is kept, the six table-line parsers, the ambience player's pieces (the script loader 0x1000ea5e, a random cell picker 0x1000dca1, the search for the best cell round the selection point 0x1000da02). Two slips, settled above: which volume is which, and event 200, which it lists as a building sound, is the explosion |
| `PREFS_UI.md`, `UI_STYLE.md`, `OPTIONS_DIALOG.md` | The game's Preferences window: three sliders, music, ambience, effects, each 0 to 1024 and full by default; Esc puts the sound settings back as they were (`docs/ui/PREFERENCES-NOTES.md`) |
| `S15_UI.md`, `RESOURCE_KEYS.md` | The music window (SC3U 0x0042affa) with its list of songs, a tick for music, play and stop for the chosen song (events 1010 to 1018) |
| `LAUNCH_CONTROL.md` | `-sound:off` and `-music:off` at start-up, sent as event 1001. The port has its own way to start silent (`?still`) |
| `BUILDING_PICK.md` | Each building set (base, European, Asian) carries a sound choice (above) |
| `SCENARIO.md` | Scenario scripts have a "play sound" command |
| `SUBSYSTEMS.md`, `LAUNCH_CONTROL.md` | SC3U.exe has code for a radio (a `res\sound\radio\` folder, `-radio`, `-station`, a second player in `UV.DLL`). The GOG game has no such folder, so there is nothing to play |

## How it was read

- The files: an inventory of every sound file with its size, codec and length.
- The code: `AUDIO.DLL` disassembled whole and read around the strings it loads from `AUDIO.INI`; the other DLLs
  scanned for calls to the engine's one method with a fixed event or sound number.
- Buildings: property 0x6f tabulated over every record of the three occupant tables.
- The longplay: its sound taken out of the 26 parts at 8,000 samples a second and each song matched against each part
  (`SOUND-NOTES.md`, "Music").
