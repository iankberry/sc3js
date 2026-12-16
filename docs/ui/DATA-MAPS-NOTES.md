# View Data: the data maps, Use As Map and View City Layers

One of the windows of [`INTERFACE-NOTES.md`](INTERFACE-NOTES.md): the ten data maps in the Data Map window with their keys, the
stations' coverage and the three pollutions; Use As Map (the small map shows the chosen data map); the View
City Layers window (what stands above the ground, the underground view, and City Layer Views: a data map's
colours on the city itself). The strip's last two buttons turn the window to the five charts and sixteen
graphs, drawn from the city's history (`HISTORY-NOTES.md`).

Code: `src/app/data-maps.js` (the cells of each map, shared by the window, the small map and the city
view), `src/game/data/data-map-layout.js` (pure measures, palettes, map geometry), `src/game/data/data-map-window.js`,
`src/game/frame/city-layers-window.js`; the city view's part in `render/scene.js` (`showsNet`, `showsBuilding`,
`showsFlora`, `dataWash`) and `app/view.js` (`layerWash`). Check `checks/checkdatamaps.mjs`, test
`tests/game-datamaps.mjs`.

## Read in the game

**Opening.** Toolbar button 0x10008004 (Adjust & Review) sends 0x411164f1, which SIMUI 0x10011fe4 answers by
making the window. Hotkey command 22 sends the same (SIMSPR 0x10049c04); English.ixf binds it to Ctrl + M.
View City Layers is the small map's top button (frame picture 0x22f96e35).

**How a map is drawn.** SIMUI 0x10044257 and the panels after it lay layers over a base; each layer is asked
for a colour cell by cell (SIMUTIL 0x1001cd0f) and answers with an index into one of the panel's palettes, or
nothing. The rules, as read in each layer's GetCellColour:

| Map | Code | Index | Nothing at |
|---|---|---|---|
| Aura | SIMMISC 0x10004f40 | 32 × (127 − aura) / 256 | outside the layer's mask |
| Crime | SIMSERV 0x10009abf | 32 × crime / 256 | 0 |
| Flammability | SIMSERV 0x1000d739 | 32 × v / 256 | 0 |
| Land value | SIMRCI 0x100200eb | trunc(32 × (255 − v) / 256) | outside the mask |
| Density | SIMRCI 0x10030b90 | v held at 160; trunc(32 × (160 − v) × 0.00625) | v = 0 |
| Pollution | SIMECO 0x1000e3a3 | 31 × v / most; most 27,000 air, 32,000 water, 16,000 garbage (0x1002025c on) | 0 |
| Traffic | SimTransit 0x1000c831 | trunc(32 × v / 231) (the constant 0.004329) | not network kind 0x15 or 2 |

Palettes by hash (built at SIMUI 0x10046c07), each a row of one Maps picture, 0x21 (32 x 32): aura 0xc30e2111 row 0 (32), the reds 0xa30e2116 row 1 (32: crime, flammability,
traffic, pollution), the blues 0x630e211a row 2 (32: density, land value), the land 0x830fa4d9 row 4 (12), power
0xe30e2122 row 5 (2: powered yellow (214, 186, 49), unpowered a dark blue (33, 32, 66)), water 0xa30e2125 row 6 (2:
watered a deep blue (8, 0, 198), dry grey (198, 199, 198)), zones 0x830e2128 row 7 (3: residential green, commercial
blue, industrial gold) and 0xa30e212c row 8 (4: government orange, seaport sea green, airport sky blue, landfill
brown). The land's row is the city's landscape's: SIMUI 0x10046cf0 asks for the light one of the two rows its line
of `sc3cityscheme.ini`'s [LandScapes] names (field 7: 4 for the game's own land, 20, 18, 22 or 24 for the other
four). Panel layer ids: base 0x2711,
aura 0x271c, zones 0x271b, crime 0x271d with police coverage 0x271e, flammability 0x272c with fire coverage
0x272d, density 0x2724, land value 0x2726, power 0x2722, water 0x2720, traffic 0x2715.

**The zones map** (SIMRCI 0x10036169): a tile's zone 1 to 22 picks a colour from the table at 0x10058104 (zones
1 to 4 residential, 5 to 8 commercial, 9 to 12 industrial, 14 airport, 15 seaport, 17 landfill, 22 government
(military)); zones 13, 16 and 18 to 21 are drawn as nothing, and so are unzoned tiles, buildings on them too.
The panel (SIMUI 0x10048473) has two keys: the three words 0x139–0x13b at the top right, in place of the
other maps' option box, and the four 0x13c, 0x2d5, 0x2d6, 0x2d7 at the foot.

**Words** (SC3StringsWindow): titles 0x111–0x11c (the table writes " Data Map" itself), keys top then bottom as
in `DATA_MAP_TEXT`, "Use As Map" 0x2d4, "Show:" 0x2d8 and 0x2a2–0x2a4, coverage 0x2a1 / 0x2a5, compass letters
0x11d–0x120. View City Layers 0x269–0x27d and 0x280.

**View City Layers** (SIMUI 0x10041100 on): the rectangle 32,32 to 328,368; the three headings 0x2904 Above
Ground, 0x2905 Underground, 0x2906 City Layer Views are buttons of which exactly one is down (0x10040dba asks
which); the six tick boxes 0x3e8–0x3ed, radio buttons 0x7d0/0x7d1 (subways, water pipes) and 0xbb8–0xbbf (the
eight layers); Default View 0x2af8, Apply 0x2af9, the tick 0x2afa, the grid button 0x2afb.

**Sounds** (`../sound/WINDOW-SOUNDS-NOTES.md`): a map's button 146 (event 49), the X 56 (event 48) (SIMUI 0x10044cc7);
in View Data's panel a radio group's change 13, Use As Map 12 (0x10047ca0); in View City Layers a heading 12, a tick
box or radio 13, Apply and Default View 146 (event 53), the grid button 12, the tick 56 (event 52) and the X 56
(0x10040f37, its sound routine 0x10041083).

## Measured on film

Data Map window: Longplay #1 part 11 (window at (40, 34) of 1920 × 1080) and part 4. 424 × 440; the strip
4 to 37; map buttons at x 8, y 38 + 28i in the order aura, crime, density, power, flammability, land value,
pollution, traffic, water, zones (Maps pictures 0x1, 0x4, 0x10, 0x11, 0x7, 0xc, 0xf, 0x15, 0x17, 0x19, four
states of 26 × 26); Charts 0x3 at (8, 374), Graphs 0xb at (8, 402); compass 0xd at (63, 60); the map a square
on its point filling 380 × 380 at (39, 45), two rings outside it, dark (134, 134, 200) on its left sides and
light (240, 242, 255) on its right; the option box (287, 48) 128 × 43 and the key box (287, 358) 128 × 76, etched;
the coverage switch a drawn circle with a dot, its words MAIN9 at (324, 57); the key's colours 32 × 66 at
(292, 363), its words MAIN9 (121, 125, 181) at (332, 363) and (332, 420); Use As Map's plate with its notch, the
knob gonzo picture 2 at (62, 345), the words MAIN9 (33, 51, 137) at (71, 382). The red key is a straight run of
32 from (197, 197, 197) to (172, 12, 0); the blues' and the aura's keys are Maps pictures 0xa and 0x9.

View City Layers: Longplay #1 part 25 (window at (32, 32)). 296 × 336, no strip; heading plates (4, 39), (150, 39),
(4, 185), 141 × 34; heading boxes 127 × 17, white when down and a pixel lower, their words MAIN9 ("Underground:" is
76 wide) centred across with the capitals 4 below the top line of the box standing up, not moved when it goes down;
the shadow 6 wide below and right, from 2 left of and 2 above the box; tick boxes at x 12, y 75 + 18k, words SYSTEM9
("Transportation" is 67 wide); layer radio buttons at x 157, y 76 + 16k; underground ones at x 12, y 222 + 16k; the
controls of the two headings that are not down are grey; Apply and Default View TITLE9 pills at (10, 260) and (10,
292), 106 wide; grid button frame picture 0x45cbc2f3 at (249, 260); tick at (246, 295).

City Layer Views on film (Longplay #3 part 30, 2:28 on): only zoned tiles are coloured (the airport's zone too),
unzoned land stays green; the zones' buildings are gone; civic buildings, roads and water stay; the colours
are flat a tile with the grid; they are exactly DATA2PAL's eleven bands, grey (197, 197, 197) on lots with the
least. The city view therefore takes `Apps/Res/Dirt/PALETTE/DATA1PAL.BMP` (blues), `DATA2PAL.BMP` (reds) and
`DATA3PAL.BMP` (aura's).

## Screenshots of the game

Eight screenshots of the game's View Data window (Graphs, Charts of garbage, electricity, health and education,
and the Zones, Water Supply and Traffic data maps). They are frames of a video with the display's colour profile:
turned to sRGB, the window is 1.22 times the page's size and blurred, so colours were read in flat areas and places
within a pixel or two. What they settle:

- The power, water and zones colours: the palette picture's rows above.
- The land under the map: the light row of the landscape (row 24, green, in that city), not the Neighbors
  map's row lightened.
- The zones key in two boxes: Residential, Commercial, Industrial at (287, 53), 128 x 60, its colours 32 x 50,
  the box's corner cut at its foot on the left; the four others in the usual key box. Each key's words go first at
  the top of the colours and last at their foot, the rest evenly between. The key boxes' corners are cut by 17
  beside the colours (the etched edge follows the cut).
- Unzoned buildings are not coloured on the zones map.
- Conflicts left as they are: the manual says "Blue is powered. White is not powered" (p. 42); the code's palette
  is yellow and a dark blue, and the code wins. Every zoned tile of the zones screenshot is orange (the
  government colour), which no rule read explains for a city with homes; perhaps another version of the game.
  The screenshots' words sit 2 to 3 pixels higher than the page's; the page's were measured on film and stay.

## Estimates (not the game's, until read)

- Which tiles the masked layers (aura, land value) colour: zoned or built lots.
- Power and water: a zone or building, or a power line, needing service (the colours are the game's, above). On
  the city DATA1PAL's row 14 and the grey.
- The traffic layer on the city hides the roads and railways and colours their tiles (bridges too); the zones'
  buildings stay.
- Flora is not drawn on a coloured tile. The colour on the city is made again each month and on each edit.
- The pollution option's box and its three radio buttons (no film of it).
- The window opens on aura, coverage shown; Use As Map stays on after the window is put away; the grid button
  works at once, without Apply.
- The coverage circles' radius: the station's reach in tiles on a map where a tile's side is 380 / (N √2).
