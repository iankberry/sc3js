# Movement and signs in the city view

What moves over the still picture of a city: cars, people, smoke from the stacks, and the game's flashing bolts over
land with no power. The cars, buses, trains, boats and people, and where each goes, are in
[`STREET-CARS-NOTES.md`](STREET-CARS-NOTES.md), [`STREET-LIFE-NOTES.md`](STREET-LIFE-NOTES.md) and
[`STREETSIM-NOTES.md`](STREETSIM-NOTES.md) (the game's lanes, pavements, speeds and scripts); buildings' own moving
parts in [`MOVING-PARTS-NOTES.md`](MOVING-PARTS-NOTES.md); the emergency services, crews, riots, planes and ships in
their own notes. This note has what they share, the smoke and the bolts. The pictures are described in
[`../formats/SPRITES-NOTES.md`](../formats/SPRITES-NOTES.md), "Effect, vehicle and people sprites".

## What the port does

- **All of it runs in real time**, whatever the clock's speed and while it is paused: that is what the game does
  (cars drive while the clock is paused, longplay part 5 at 2:27 to 2:29; smoke and bolts likewise).
- **Cars** from zoom 3/5 in and **people** from zoom 4/5 in, as in the game; nothing moves in the underground view.
- **Which vehicles and people** is the game's choice for each building: a building names its people and vehicle
  producers in properties `0x6b` and `0x6c` (homes 2 or 3, shops 4 or 5, a police station 12, a school 10 or 11; 0 is
  none), and `Apps/Res/SSimData` holds the producers and the types (`STREETSIM-NOTES.md`, "Who is sent out").
- **Smoke**: every stack the game marks on a building smokes while the building is occupied and has power (a power
  plant makes its own): the factories' grey puffs, the dark plumes of the coal, oil and gas plants, the nuclear
  plant's steam, the geyser in Geyser Park.
- **The no-power bolt**: zoned or built land that wants power and has none has the game's lightning bolts standing on
  it, about one to every six tiles, each going through yellow, tan and blue-grey in its own time. They go when power
  arrives.
- **Movement** in the viewer's top bar, or `M`, turns it all off; the picture is then exactly the still one. Opening
  the page with `?still` starts with it off, which most browser tests use.

## Smoke

**Where, from the game's files.** A building that smokes carries `Sprite[zoom,turn,id,x,y,z]` texts after its picture
table ([`../formats/SPRITES-NOTES.md`](../formats/SPRITES-NOTES.md)): effect `id` for one zoom and one of its four
drawings, `x` and `y` in 1/256 of a tile from the building's first corner, `z` in 1/256 of a height step. For the
drawing turned `r` quarter-turns the stack lands at `(x, y)`, `(w - y, x)`, `(w - x, w - y)` or `(y, w - x)` tiles
from the footprint's far corner in the view (`w` the building's side): checked on the coal power plant, whose four
marks land on its four stack tops in all four drawings.

**Which buildings**: twelve. Small Storage Facility (132), Smog-o-matic (133), Double Stogie Enterprise (160),
Factory Barn (161), Petrol Plant (5004), Armpit Central (5024) and Muck Factory (5040, eight stacks) use effect `fc`,
the ordinary smoke. The nuclear plant (203) uses `484e`, the gas and oil plants (201, 202) `484f`, the coal plant
(207) `4850` and Geyser Park (8009) `4854`.

**Its pace, from the longplay** (all of part 5 at 60 frames a second, 204 sightings of a plume; the places and
counts are in `docs/video/longplay-01/part-05.md`, "Part 5, smoke frame by frame"):

- A picture stays **a quarter of a second**: 0.252 s in the middle, 0.233 to 0.275 s for nine in ten.
- Each stack keeps a time of its own, and so do the stacks of one power plant. The same at every clock speed and
  while paused.
- Smoke does not rise or drift; the plume changes shape in place.
- A factory's smoke comes in bursts: the eight starting pictures, the repeating eight **once most often** (none to
  eight times seen), the seven stopping pictures. Then it rests, **3 seconds or so** (0.8 to 8.7 seen).
- Some plumes go round without a rest (one watched for 65 seconds): the power plants' plumes, whose files hold a
  repeating set and nothing else.

**From the game's files on its pace**: `SC3Tune.ini [BuildingAnimationTunables] MaxAnimationsBase = 10`, which reads
like a cap on how many buildings animate at once. The smoke tables carry scripts of their own (`DA`, `W`, `R`), parsed
and not yet used: the ordinary smoke waits 200 between pictures, the plumes 100 after a wait of one to two seconds
(`MOVING-PARTS-NOTES.md`, "A lead for smoke").

**What the port does** (`motion/pictures.js`, `smokePlan`; `motion/rules.js`, `SMOKE_*`): each stack shows a
picture for its own time, between 0.238 and 0.267 s; factory smoke runs, for each burst, no round of the repeating set
15 times in 100, one 45, two 20, three 8, four 5, five 4, six 3, then rests 1 to 5.5 seconds, doubled one time in
ten; a stack's pattern repeats after eight bursts, about a minute and a quarter. Plant plumes go round at the same
pace without a rest. The mask of a smoke picture runs 0 to 31 and is scaled when drawn.

## The bolts

- **The picture** is `EffectSprites.dat` `fffe1600` to `fffe1604` ("Blackout graphics" in `EffectSprites.sii`),
  three bolts side by side, the foot of the bolt on the reference point.
- **On the longplay** (part 5 at 3:53 to 3:56, paused, zoom 4/5): they stand on the ground of an empty zone with no
  power, 54 pixels tall, the picture for that zoom. They sit on a slanted lattice, **one to every six tiles**: the
  steps between neighbours are (-2, +2), (+2, +1) and (0, +3) tiles, which is what `(x + 4y) mod 6 = 0` gives
  (`BOLT_EVERY`, `BOLT_SKEW`). Each goes through the three colours in its own time, mostly yellow, about a second a
  colour, and keeps doing so while the clock is paused.
- **The port** (`motion/streets.js`, `motion/paint.js`): a bolt on every lattice tile of land that wants power and has
  none, zoned or built on (not on roads or other pieces); a dark building with no bolt on it or within two tiles of it
  gets one in its middle. Fillers and power plants want none. Each bolt shows yellow 1.2 s, tan 0.6 s, blue-grey 0.6 s
  (`BOLT_TIMES`), from its own point in the round.

## The pace of cars and people

Measured on the longplay (part 5 at 60 frames a second: seven still stretches at five places, about 700 cars and 780
people followed from frame to frame with `tools/video_speed.py`; `docs/video/longplay-01/part-05.md`, "Part 5, cars
and people frame by frame"):

- A car drives **0.555 of a tile a second**, a tile in 1.8 seconds. **Every car drives at that one speed**, small cars
  and buses alike; the only other speeds seen are cars slowing. The same at the fastest clock speed, at three lights
  and paused; the same at zoom 3/5 and 4/5; the same over the ground along a diagonal road as along a straight one.
- People walk **0.105 of a tile a second** in the middle, ten seconds to a tile, each at a pace of their own: nine in
  ten between 0.075 and 0.145. One small figure in twenty goes at twice a walk.
- A measuring note: at zoom 4/5 the faint lattice on the grass has lines 16 pixels apart, which are half a tile; the
  road, as thick straight down the screen as half a tile is wide, is 32 pixels there, so the tiles are 64. Taking the
  lattice for whole tiles reads the zoom as 3/5 and doubles every pace.

The game's own tables agree: 64,000 on every road lane, 0.5556 of a tile a second, and each person's script its own
speed and spread ([`STREETSIM-NOTES.md`](STREETSIM-NOTES.md)); the port drives and walks by them.

## What hides what

A mover is hidden where the picture shows something standing in front of the ground it is on: a building, a tree or
a highway whose two front edges are both nearer the viewer than that point, or land more than two rows nearer; and
all of it is hidden when its own patch of ground is behind a hill, unless it is up in the air (a swarm, a crop
duster, a plane), where a hill in front hides only the part it covers. Roads, rail, bridges and power lines hide
nothing, so a car on a truss bridge is drawn over the near girders. To know what each pixel shows, `Scene.render`
fills `surf.own` when given one: 0 for flat ground pieces, a negative number for bare land by row, otherwise the place
of a building or tree in the list it returns; items carry their front edges (`fu`, `fv`) and their building
(`ref`).

## How it is put together

- `src/motion/motion.js`: `Motion` keeps the cars, people, stacks and bolts. `survey()` reads the city (called
  again after a change, at most every two seconds while the clock runs), `tick(seconds)` moves everything on,
  `movers(scene, x0, y0, x1, y1)` lists what to draw for one view, and `paintMovers()` (`motion/paint.js`) draws that
  list over a finished picture. Nothing in `motion/` touches the browser.
- The page keeps the still picture; thirty times a second the window's part of it is copied, the movers are painted
  on the copy and the copy is shown. With Movement off the still picture is shown as it is.

## Found in the game's files

- **There is no sign for no water.** Every `.DAT` under `Sprites` was gone through for small families of signs; the
  only one is the bolt. The game's text never mentions one, and the longplay shows a built block without water with
  nothing over it (part 5 at 13:47). The game shows water in the underground view and its water map.
- `fffd2430` and its neighbours in `EffectSprites.dat` are round glows, not bolts.

## Estimates

- That a smoke stack's time is spread evenly over its range (the video suggests steps of 10 ms); the chances for each
  length of burst, which follow the counts with a little added to the long ones the video under-counts; that a rest
  is spread evenly; that a pattern repeats after eight bursts. Why a burst is as long as it is was not found.
  `MaxAnimationsBase` hints that the game hands a limited number of turns round the buildings in view, which would
  make smoke sparser in a big industrial quarter than here.
- That a building smokes when occupied and with power.
- The bolts' timing (above), and the bolts over buildings: the video shows them over an empty zone only. Whether the
  game puts them over built land on the same lattice, and whether buildings in front hide them, is not known.

## Open

- The coal plant's plume is drawn dark, as its file has it. The plumes on the video at 13:47 are pale, so those stacks
  are probably a factory's; a coal plant has not been seen close on the video.

## Checked

`checks/checkmotion.mjs` (about a minute) and `tests/motion.mjs` (browser, high-density screen, part-pixel
pointer positions):

- the artwork of every vehicle, person, bolt and smoke picture
  ([`../formats/SPRITES-NOTES.md`](../formats/SPRITES-NOTES.md));
- every stack falls on its own building in all four views; nothing is listed for drawing further out than the game
  draws it;
- smoke keeps the pace measured on the longplay: every picture stays the stack's own time, the pictures come in
  order (start, whole rounds, stop), bursts and rests are of the lengths above, and the average is a quarter of a
  second;
- hiding: a bolt behind the coal plant does not show through it, one in front is drawn whole, one on a building is
  drawn over it;
- a new town: bolts on the lattice over dark zoned tiles; a dark factory on its own has one; a plant and a line take
  them all away and the factory and the plant smoke;
- in the browser: Farmsville opens paused with the picture changing in a small part of it, drawn at least fifteen
  times a second; dragging never shows the backdrop; `M` stops it and the picture is then a redraw from nothing,
  pixel for pixel; the underground view is still; a zone drawn with the zone tool gets its bolts, one is watched
  through yellow, tan and blue-grey; a power plant takes them away and smokes.
