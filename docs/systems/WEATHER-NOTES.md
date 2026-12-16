# The weather, its clouds and rain

What the game does with weather, read from `SIMMISC.DLL` (the layer), `SIMCITY.DLL` (who holds it and when it has
its turn) and `SIMSPR.DLL` (the city view's clouds, rain, lightning and birds). Built: the layer's rule in the
simulation (`src/sim/environment/weather.js`, check `checkweather`) and the view's sky (`src/motion/sky.js`, check
`checksky`, browser test `tests/sky.mjs`).

The short of it: the weather changes only as the season changes, and only when the month before took 16 real
seconds or more. Winter brings weather and so does spring; summer and autumn clear it. When weather comes, one
time in three the view puts up its clouds, with rain under one of them. One time in three of those, the rain has
lightning and thunder, and one strike in fifty can set a building on fire. "The Birds" sends flocks across the
sky, by the pairing flying south in autumn and winter. The game shows no temperature and no forecast anywhere.

## The layer (`SIMMISC.DLL`)

| What | Where |
| --- | --- |
| The class; the city keeps it at +0xf8 | vtable 0x10041000; `SIMCITY.DLL` 0x100063e9 asks for interface 0xd2ed2a04; the city's slot 0x1a4 returns it |
| Constructor: place 130, 37; season -1; temperatures 0; a stopwatch in seconds; a random number generator seeded from `timeGetTime` / 2 | 0x1001b1a4 |
| The turn | 0x1001b4bb |
| On the scheduler's monthly list (list number 4, as the budget's month 0x10007d88 and the water's `SIMUTIL.DLL` 0x1000e8c4) | slot 0x38, 0x1001b3a6; the task's slot 3, 0x1001bafb |
| A turn as the city begins (every layer's slot 0x2c, `SIMCITY.DLL` 0x10006d95) | slot 0x2c, 0x1001b39e |
| Month (turned six months south of the equator) | slot 0x58, 0x1001b6f4 |
| Season = (month - 1) / 3 | slot 0x54, 0x1001b6e7 |
| South of the equator = second figure below nothing | 0x1001b6db; slot 0x50 returns it |
| The place, get and set (the setter works the hemisphere out again) | slots 0x48, 0x4c (0x1001b274, 0x1001b28b) |
| The state, get and send | slots 0x5c, 0x60 (0x1001b71b, 0x1001b733) |
| The temperatures by season | slot 0x80, 0x1001b7ce |
| The three temperatures in Celsius, or Fahrenheit (x 1.8 + 32) | slots 0x74, 0x78, 0x7c |
| Kelvin to and from (+/- 273.15), and two more conversions | slots 0x64 to 0x70 |
| Save and load | slots 0x20, 0x28: they do nothing |

**The turn**, each month and once as the city begins:

1. The stopwatch (`QueryPerformanceCounter`, whole seconds, 0x1002f9e4) gives the seconds since the last turn and
   starts again. A stopwatch not yet started gives 0.
2. Today's year and month are read. The season is worked out. If it is the season of the last turn, the turn ends.
3. If the last turn was less than 16 seconds ago (`cmp [esi+0x78], 0x10` at 0x1001b525), the state is set to 0,
   and sent only if it was not 0 already.
4. Otherwise the state is set by the season and always sent: 2 in winter (season 0), 1 in spring (season 1), 0 in
   summer and autumn (0x1001b65f to 0x1001b685).
5. Three temperatures are drawn for the season (step 5 below). Nothing reads them.

**The message.** The state goes to every part of the game as message 0xf2ed2a04 (0x1001b733) with a second figure.
The second figure is whatever the layer last had, and nothing sets it but this send itself, so it is always 0.

**The place** is 130, 37 from the constructor and from 0x1001ba5c. Nothing found calls the setter (slot 0x4c), and
the layer saves nothing, so every city is north of the equator. The rule for the south is kept in `weather.js`.

**The 16 seconds** are real time. At the game's speeds a month takes about 4 minutes at the slowest and 20 seconds
at the fastest (`app/clock.js`), so in play every change of season brings its weather. A run faster than that, like
the checks or a page catching up, gets none. The game seems to have meant this as a guard against flashing weather
when the simulation runs flat out.

**The temperatures** (0x1001b7ce, then 0x1001b581 to 0x1001b6ce). For each season, a table gives a base and the
bounds of three ranges. Each temperature is drawn between its bounds with a bell-shaped draw (0x1002fe45: a normal
draw plus 6, kept between 0 and 11.99, over 12). Two clamps follow that look meant for the extremes of a climate.
The second one is written the wrong way round: any base under 57 becomes 55 plus or minus 2, so every season gets
the same base of about 55. The three are then put in order (each at least 1.007 times the last, in Kelvin). No
module asks the layer for them: the class's slots past 0x88 are `_purecall`, and the only holders of the city's
slot 0x1a4 are the city view (for the state) and modules that use another object at that slot. They are not built.

## The city view (`SIMSPR.DLL`)

The sky's manager is one object (vtables 0x100659b4, 0x100659a0, 0x10065990; constructor 0x1002a5df). It keeps two
groups, each on only when all four bits of its byte are set (0xf):

- **Group A, the clouds** (byte +0x18; turned on and off by 0x1002aba5).
- **Group B, the rain** (byte +0x48; turned on and off by 0x1002b28e).

| Bit | Set by | Groups |
| --- | --- | --- |
| 1 | the manager's slot 0x14 (0x1002ab89: on or off) | both |
| 2 | the weather: see below | both |
| 4 | the zoom: on when the view's zoom figure is 1 or less (0x1002b412) | both |
| 8 | always, as the view starts (0x1002ab5c) | both |

Nothing found in the game calls slot 0x14, so who switches bit 1 on was not read. The clouds are on film, so it is
on in play.

**The weather's bit** (the handler at 0x1002b526):

- As the view starts (0x1002ab1a) it asks the layer for the state: not 0 means bit 2 on at once, with no roll.
- State 0 clears bit 2 of both groups, and the lightning flag.
- Any other state sets bit 2 of both groups one time in three (`rand(3) == 0`, 0x10050f05). The other two times
  nothing changes: clouds already up stay up, and none come. When it is set, the lightning flag (+0x64) is set one
  time in three, with its first strike due 5 to 60 seconds on (0x1002c0ed).

1 and 2 are treated alike. Spring after a winter that brought clouds keeps them two times in three.

**Turning the groups on and off** (0x1002aba5, 0x1002b28e). The clouds are made the first time group A comes on and
kept after: off, they are only taken out of the picture, and on again the same ones come back. Group B coming on
starts the rain under the first cloud with its time already run, so the next step moves it under a cloud of its own;
going off it stops the rain.

**The clouds** (0x1002ace5, made when group A first comes on). Their number is
`min(25, (10 - (3 - density)) * width * height >> 30)` (0x1002ac9c), with the map's size in world units (256 a
tile) and a density of 0 to 3. The view sets the density to 0 as it starts (slot 0x1c from 0x1002a738), so a map 128
tiles across has 7 clouds, 192 has 15 and 256 has 25 (the cap). Each cloud has a random kind of 8 (0x10029d34),
drifts with a wind of (-1, 0, 0) (one way across the map, set at the start), at a speed drawn between 0.9 and 1.1
times 0.04 (0x1002adce), and casts a shadow on the ground (byte +0x19, on). The update is 0x1002b5e5.

- **Where.** A new cloud comes anywhere at least a tile (256 units) in from the edges (0x1002c833). Its height is the
  highest ground of the map (the terrain's `GetHighestTerrainAltitude`, slot 0xe0, at 0x1002ad17) plus 0xa000 units,
  160 steps of land at 256 units a step, plus or minus up to 1,280 units (5 steps). The film agrees: in longplay 1,
  part 4, 11:28, at the second zoom, the shadows lie about 155 steps (313 of the game's pixels) under their clouds.
- **Moving.** A cloud moves in jumps (0x1002b602): it stands for 128,000 / its speed microseconds (about 3.2
  seconds), then moves on by the time since its last jump times its speed, half a tile or so.
- **Off the map** (0x1002c079 false, 0x1002b8f2): with more clouds than the map should have it is taken away (and
  the rain with it); otherwise it comes back on the edge the wind blows from (0x1002c7cb: the wind's direction, 0 to
  7, from its angle; the game's wind is direction 4, so the far x edge, anywhere a tile in from its ends). So the
  number stays the same.

**The rain** (group B; the update from 0x1002bc9e). While group B is on, it rains under one cloud at a time:

- It starts under a random cloud and stays until a timer runs out. The timer is set 30 to 60 seconds, plus 30, on
  (0x1002c0c4). The rain then moves to another random cloud.
- After 30 seconds under one cloud, at every step there is a chance of 21 in 10,000 that it moves to another cloud
  (0x1002bd23), if there are two or more.
- The rain picture has 10 frames, a frame a second (+0xd0 = 1,000,000).
- It hangs from a point 10,240 units (40 steps) over its cloud's foot, kept on the map (0x1002c558). Its picture
  hangs from its top, 192 pixels at the second zoom (96 steps), so it ends in the air well above the ground, as the
  game draws it.
- The manager's slot 0x20 sets a byte that allows the rain. It starts at 1 (+0x4c).

**Lightning and thunder** (from 0x1002bed8). With the lightning flag set and rain falling, when its time comes:

- A bolt (the object at +0x64, made at 0x1002a787; 0x1002a468) comes at the rain's point moved 10 to 768 units along
  x, and along z towards the viewer: the same way unless the view's turn is 2 (0x1002c433). Its picture is
  EffectSprites 0xfffe1580 + zoom (0x1002a518), only at zooms 0 and 1: a soft mask of light, 15 nothing and up to 30
  the brightest, a bolt from a glow.
- Thunder plays: one-shot sound 170 (0xaa; `SOUND-NOTES.md` names it "thunder, the city view").
- The flash lasts 0.15 s (+0xcc up to 150,000, then 0x1002a3c9). The next strike is due 5 to 60 seconds after the
  flash ends.
- **One strike in fifty may start a fire** (0x1002bf46). A switch of the game's (byte +2 of what slot 0x60 then 0x30
  of the game's object give; taken here for the City Options' disasters switch, an estimate) must be on, the tile in
  the map, and what stands there (occupant from slot 0x7c of 0x10072ba0) must carry flag 0x400 (taken here for a
  building, not trees). Then the disaster layer (0x621cda33) is asked to start a fire, by message 0x634fd3bc, as the
  scenarios' fire command asks it. The game passes the strike's x as both the x and the y (`push esi; push esi` at
  0x1002bffd), so lightning can only set fire to a tile on the map's diagonal. This is a slip in the game.

**"The Birds"** (cheat 0x0367f938, message 0x230e27ac at 0x1002b5a2). The cheat switches the byte +0x74. While it is
on, a flock is sent when its timer runs out (+0x78, set by 0x1002c10f: 100 to 200 seconds, longer on a map of more
than 4,096 tiles by a sixteenth of the tiles past that, over 4,096; the end of that sum is an estimate). Message
0x624a8221 also sets the timer. The flock's heading comes from the weather layer's season and hemisphere
(0x1002c022): in winter and autumn (seasons 0 and 3) north of the equator, or spring and summer south of it, it is
heading 4; otherwise heading 0. The flock is made at 0x1002c199:

- Heading 4: it sets out 4 units in from the low x edge or the low z edge (one or the other, even odds), anywhere from
  a quarter of the way along it to the end, and flies towards the high edges (each of x and z 0.4 to 0.6, scaled to
  its speed). Heading 0: from the high edges towards the low.
- Its speed is 0.12 to 0.2 units a millisecond (half a tile to three quarters a second); its height 8,000 units
  (31 steps) over the ground where it sets out, or the highest ground of the map if that is higher.
- It is an object of 0x144 bytes (0x10027f8d) of kind 3, 4 or 5 (`rand(3) + 3`): pictures EffectSprites 0xfffe1300 +
  kind x 5 + zoom, a strip of four drawings at every zoom, a drawing every 0.1 seconds (+0x134 = 100,000). Kinds 0 to
  2 of that set are other pictures. It flies on until it leaves the map (an estimate: that object's own update was
  not read).

**Time** in the view's update is a count that its frame adds to (+0x14). The figures above take it as
microseconds, which gives a 0.15 s flash and a 1 s rain frame. This is an estimate: the frame's caller was not
read.

## Pictures (`Res/Sprites/EffectSprites.dat`)

Picture id = base + kind x 5 + zoom (0x10027f00), zoom 0 to 4.

| Base | What | Kinds | Zooms |
| --- | --- | --- | --- |
| 0xfffc1000 | the clouds (grey-white, lit from the top) | 8 | 0, 1 |
| 0xfffc1100 | the clouds' soft masks (0 to 31), the same size (0x10029de9) | 8 | 0, 1 |
| 0xfffc1200 | their shadows: the same shapes flattened to half as tall, a soft mask of light (12 to 15) | 8 | 0, 1 |
| 0xfffc1800 | the rain: 10 frames side by side (58 x 192 each at zoom 1) | 1 | 0, 1 |
| 0xfffc1900 | the rain's soft mask | 1 | 0, 1 |
| 0xfffc1400, 0xfffc1500, 0xfffc1600 | the toxic cloud, its mask and its shadow (not the weather's; `motion/rules.js` TOXIC_CLOUD) | 1 | 0 to 4 |
| 0xfffe1580 | the bolt of lightning, a soft mask of light (15 to 30) | 1 | 0, 1 |
| 0xfffe130f, 0xfffe1314, 0xfffe1319 | flocks of birds, kinds 3 to 5, four drawings each, no mask | 3 | 0 to 4 |

The clouds, their shadows and the rain have pictures only for zooms 0 and 1. This fits bit 4 (zoom figure 1 or
less) and the film, which shows clouds only zoomed far out (Longplay #1 part 4, 11:30; part 24 from 1:58).

## In the port

- `sim/environment/weather.js`: the layer's rule, its state and season, the place, a clock of real time that the checks
  can replace (`opts.clock`). The month's step returns `weather` when the state is sent; `weather.sent` counts the
  sends, so that the view rolls its dice on each.
- Not kept in the city file, as in the game: a city opens with no weather.
- The temperatures are left out, since nothing reads them.
- `motion/sky.js` (methods of the view's `Motion`; constants in `motion/rules.js`): the two groups' bits (the zoom's
  from `lookAt`, hidden under the ground too), the 1-in-3 rolls on each send, the clouds and their shadows, the rain,
  the bolt with its thunder, and the flocks. The sky has random numbers of its own, so the streets' are unchanged.
  Clouds, rain, the bolt and the birds are drawn over everything; the shadows on the ground as other things on it.
- The page (`app/disasters.js` skyHeard) plays the thunder (sound 170) and sets fire to a struck building with the
  disasters switch on. The game's slip is kept: the strike's x is the tile's x and y, so only the map's diagonal
  can catch.

## Estimates

- The monthly list. The task's list number (4) is the one the budget's and the water's monthly turns give, and those
  two are known to be monthly. The scheduler's own table was not read.
- The time units of the view (microseconds). The film's clouds and their slow drift fit it.
- Nothing sets the place or bit 1, by a search of every module's calls.
- The game's frame rate, for the rain's 21-in-10,000 chance a frame: here a thirtieth of a second.
- Which of the port's turns is the game's turn 2 (the bolt's side), the switch the strike asks (taken for the
  disasters switch), and flag 0x400 (taken for a building).
- Whether the clouds move while their group is off: here they do.
- The end of the flocks' timer sum, and that a flock flies on until it leaves the map.
- The shadows (0xfffc1200): no code was found that names them; the cloud object loads the picture and its mask
  (0x1100). They are the only flattened shapes of the clouds, and the film shows such flat shadows.
