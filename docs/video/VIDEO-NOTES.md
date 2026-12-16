# The beginner's guide video

Source: "SimCity 3000 Beginner's Guide" (https://www.youtube.com/watch?v=fA7tJgJbIzs), 19 min 54 s, a new city
("YouTubeville", Easy, 1900) played from an empty map to 3,000 people. The game runs at 800 x 600 and the video
stretches it to 1920 x 1080 (2.4 across, 1.8 down). Colours can be trusted to a few units: the backdrop measures
(80, 88, 107) in every frame; the port draws (82, 89, 107), measured from screenshots of the game (`BACKDROP` in
`src/render/look.js`).

Scope: the city view and the simulation only. The game's frame, buttons, menus and windows are left out except where
they show a number the simulation produces.

Zooms below are the game's five steps, 1/5 (8-pixel tiles) to 5/5 (128-pixel tiles). The video uses 2/5, 3/5 and 4/5.

## 1. Graphics: what the game draws

The comparison pictures show the game's artwork, so they are not in the repository (`video-edge-compare.png`,
`video-ground-compare.png`, `video-zones.png` and `video-power.png` were kept outside it).

1. **Map edge.** The game draws a tall cut face on the two front edges, from the surface down to height 0 (about
   92 height units on the video's map, 184 pixels at zoom 2/5). The colours hang from the top of the earth: brown
   strata for the first 43 units, then a flat grey-green; the last 16 units above height 0 (bedrock) are slightly
   duller. Under the river the bands start at the river bed. The colours are the game's PALEDGEL (left face) and
   PALEDGED (right face) tables read at about 1.1 rows per height unit, and lighter by about 6 per zoom step out.
2. **Ground brightness.** The video's grass is row 254 of the game's PALLAND table (ground one unit above the
   water), in a different column at each zoom: (89, 110, 71) at 4/5, (96, 114, 80) at 3/5, (104, 121, 87) at 2/5,
   which are columns 4-5, 7-8 and 11 of 32. Zones, water and the cut face lighten by the same step when zooming out
   (about 11% toward light grey from 4/5 to 3/5 and about 20% more from 3/5 to 2/5).
3. **Grid.** The game's grid is soft: lines darken the ground to about 88% at 3/5 and 4/5 and to about 95% at 2/5.
4. **Coast.** In the video the water looks stepped. A sharper screenshot shows the rule: the game fills whole
   half-tiles (triangles), so the coast runs along tile edges and tile diagonals, with a sandy band on the dry side
   that is brightest at the water.
5. **Zone colours.** Empty zones are flat colour with the grid on top, no speckle. Measured at 4/5: light
   residential (72, 127, 65), light commercial (89, 95, 146). At 3/5: light residential (82, 132, 73), light
   commercial (99, 104, 147), industrial (163, 145, 72), landfill (117, 91, 68). The video only lays light zones;
   the denser ones are measured in Longplay #1, part 5.
6. **Water.** (43, 68, 127) at 3/5 and (62, 82, 128) at 2/5: lighter further out.
7. **Trees.** The video's map has conifers and round olive trees. (A city's trees come from its file: Riverfront's
   are palms.)
8. **Tool feedback.** The game tints the tiles a tool will change teal (16, 122, 153) and shows the price in a small
   white box with a black border under the pointer ("$10", "$300"). Power-line drags may turn a corner and run
   diagonally; a road or power line that reaches the map edge gets a green arrow and an offer to connect to the
   neighbour for $2,500.

Also seen: road and power-line artwork, poles every fourth tile, the sandy shore, zone colours as solid fills, and
the prices ($10 road, $5 pipe and power line, $10 light zone, $300 pumping station, $500 police station and school).

## How the port draws it

The figures are in `src/render/look.js`; the drawing is in `src/render/scene.js`, `scene-draw.js` and
`surface.js`.

- Cut faces go down to height 0 with the measured band spacing (`EDGE_ROWS`, 1.125 table rows per height unit),
  lighter at each zoom out (`EDGE_LIFT`) and duller in the last 16 units (`BEDROCK`). The left face is drawn from
  PALEDGEL and the right from PALEDGED.
- Level ground uses a darker column of the land table at closer zooms (`FLAT_LIGHT` = 14, 11, 8, 4.5, 3.5 for zooms
  1/5 to 5/5; the middle three are measured, the ends continue the trend).
- Grid lines darken the ground to 83%, 93% at 2/5, and are not drawn at 1/5.
- Water fills whole triangles: a triangle is water when one of its corners is under the water level or all three
  are level with it. That agrees with the build rule of the saved cities (a tile with one or two corners at the
  water's edge is dry). Water is lighter at 1/5 and 2/5 (`WATER_FAR`).
- The water's surface meets the land at every corner: where a wet triangle has a corner above the water, the water
  is drawn up to the land's height at that corner, so it joins the dry triangle beside it along their shared edge.
  Drawn flat at the water's level instead, the bank inside the wet triangle sticks out past the water as a spike,
  slivers of the bed show around any corner just above the water, and Craterville's lake drops away at its shore
  (its dry corners carry the sea's level in the water map, 120 below the lake). About one wet triangle in ten in the
  bundled cities has such a corner, mostly 1 to 3 above. `node checks/checkshore.mjs` draws open water in every
  city and looks for anything that is not water.
- Zone colours: light residential, light commercial, light industrial and landfill are the measured ones, shifted
  per zoom (`ZONE_SHIFT`); the denser shades are in `ZONE_RGB`'s comment.
- The tool tint is the game's teal (`src/app/tool-marks.js`) and the price is a white tag with a black border.

## 2. Animation: what moves

- **People** walk the pavements. A few are already on the roads around the park at 3:45, before the clock is
  started.
- **Cars and buses** drive the roads once houses exist, more of them as the population grows.
- **Smoke** rises from industry and from the power plant, whose stack has a flame at the top.
- **Construction**: a zoned tile that is about to develop turns to brown dirt with a timber frame for a few days,
  then the finished building appears. Lots develop a few at a time.
- **Power lines over water** stand on concrete feet with red warning lights on the wires.
- The **date** advances a day at a time; the news ticker scrolls all the time, paused or not.
- The artwork for all of this is in the game's folder: `Apps/Res/Sprites/00000006_Vehicles.DAT`,
  `00000007_People.DAT`, `00000010_Smoke.DAT`, `00000015_Boats.DAT` and `EffectSprites.dat`.

## 3. Simulation: how the city behaves

**Start.** Easy gives $50,000, Medium $20,000, Hard a $10,000 loan. Start years 1900, 1950 or 2000. Sizes
Miniature, Small, Medium, Large. The game starts paused on 1/1/1900 and the ticker shows in red what is missing:
"City Needs Power", "City Needs Zones", "City Needs Roads".

**Speed.** Pause plus speeds named from Turtle to African Swallow. A day takes about 5 to 7 seconds at the slowest
and about a tenth of a second at the fastest.

**Growth in the video** (roads, light zones, a coal plant, pumps and pipes all laid before the clock starts):

| Date | Population | Funds | Note |
|---|---|---|---|
| 1/2/1900 | 0 | $30,178 | clock started; $19,822 spent on the first build |
| 2/5/1900 | 0 | | first construction lots appear, about a month in |
| 3/13/1900 | 95 | | |
| 4/7/1900 | 389 | | |
| 5/1/1900 | 507 | | |
| 6/1/1900 | 549 | | first plateau: the first zones are full |
| 10/25/1900 | 480 | | slips back without more zones |
| 12/1/1900 | 456 | | |
| 2/21/1901 | 666 | | more zones laid |
| 4/13/1901 | 738 | | |
| 6/13/1901 | 1,421 | | |
| 9/1901 | 1,519 | | |
| 11/11/1901 | 1,336 | | |
| 1/19/1902 | 1,811 | | |
| 4/4/1902 | 2,140 | | |
| 7/4/1902 | 2,768 | | |
| 8/24/1902 | 3,005 | $23,690 | advisor: "Schools Needed"; school placed for $500 |

So: nothing happens for about a month, then a zoned block fills in two to three months, population then sits at a
ceiling set by the zoned area and drifts down 10 to 20% until something changes. Each round of new zones gives a
new jump. (From knowing the game rather than from this video: a zone only develops within a few tiles of a road and
with power, and needs water to grow past the smallest buildings.)

**Money.** The budget settles once a year, not monthly. The budget window shows year-to-date and estimated
figures: in July 1900 income to date $49, estimated income for the year $133, estimated cash flow $97, and
end-of-year funds = current funds + estimated cash flow. Roads cost $36 a year for the first network and $60 by
1902. A police station ($500 to place) adds an estimated $270 for the rest of the year it is built in, which is
$30 a month for nine months and matches `Police OptimalMonthlyUpkeep=30` in SC3Tune.ini. Estimated income in
April 1902, at about 2,100 people, is $455 a year. Over the video's 2 years 8 months the city nets about -$6,500,
almost all of it building.

**Utilities.** A pumping station supplies 1,500 cubic metres a month. The underground view shows soil (112, 85, 71),
zones as (137, 97, 80), roads as (97, 91, 88) and pipes pinkish (148, 92, 75).

**Advisors and demand.** The R, C and I demand bars sit right of the ticker. Advisors raise a need when a threshold
is crossed (schools at about 3,000 people).

## The date in a saved city

- **Today's date is in the simulator's own record** (entry 617E198D, number 4001): the day of the year and the
  year, from which the game sets its clock. The port reads it in `src/city/city.js`; `dateOf` and `dayOf` in
  `src/city/calendar.js` convert Julian day numbers. See `docs/systems/INVENTION-NOTES.md`, "The starter
  towns".
- **Three lists follow the funds object**: `u32 count`, then records that begin with a Julian day number
  (2415021 = 1 Jan 1900). The first is version 1 with 32-byte records, the next two have 24-byte records (a
  version-2 one has one extra number in front). Their first record is today's date in most bundled cities and
  scenarios but an earlier day in 16 of the 28, never a later one. Longer lists (Seoul has 2 and 3 records) look
  like scheduled events. The ten starter towns do not have these objects.

## What the game's own files say about growth

All from `Apps/Sys/SYS.PAK` (`tools/unpack_syspak.py`).
- **What grows in which zone**: `sc3zonelayer.ini` > `[ZoneDeveloperDescriptions]`, keyed by the same zone codes the
  save uses. Each entry is `building family, density stage, land value from..to`. Light residential (1) grows
  families 3100 (land value 1-75), 3300 (76-150), 3500 (151-255). Dense residential (3) adds 3700/3900/4100 at
  stage 2 and 4300/4500/4700 at stage 3. Commercial uses 5100-6700 the same way. Industry is split into groups D
  (8100, 8300, 8500), C (8700, 8900, 9100) and A (9300), read as dirty, clean and agriculture. The families are the
  same numbers the price list uses (occupant property 0x65).
- **How far from transport**: `sc3tune.ini` gives `MaxDistFromTransport` = 3 tiles for residential, 2 for
  commercial, 4 for industrial, and `ConstructionTimeFactor` = 75 for all three.
- **Lot sizes**: `sc3tune.ini` > `[ZoneDeveloperRules]` has four numbers per developer (for example `1,3,2,33`):
  smallest side, largest side, demand wanted and chance of a building (`docs/systems/ZONE-DEVELOPER-NOTES.md`).
- **Construction artwork**: `sc3buildinglayer.ini` > `[DefaultBuildingData]` names the occupant drawn while a lot is
  being built, by lot size: 1x1 = 0x207edc0e:1406:136, 2x2 = 166, 3x3 = 195, 4x4 = 9000. The same table has the
  abandoned, destroyed and fire-damaged versions.
- **Upkeep per month** (`sc3tune.ini`): fire station 30, police station 30, jail 75, school 30, library 50, museum 75,
  college 125, hospital 50, bus stop 5, rail and subway stations 10.
- **Power**: `sc3powerlayer.ini` > `[PowerPlantCapacities]` by family: 12111 coal 6,000, 12112 oil 7,000, 12113 gas
  3,000, 12114 microwave 14,000, 12115 nuclear 16,000, 12116 fusion 50,000, 12117 solar 5,000, 12118 wind 200,
  12853 (waste to energy) 5,000.
- **Water**: `sc3waterlayer.ini`: a pump supplies 1,500 (as the video shows), a tower 600, a desalination plant 5,000,
  and `WaterFromPipe` = 7, the reach of a pipe in tiles.
- **Tax**: `sc3budgetlayer.ini` turns land value into tax with `LVToResTaxTransmogrifier` 35, Com 45, Ind 50, and
  `TaxationDemandEffect` describes how tax rates push demand down.

## Open questions

- The ground column at 1/5 and 5/5 (not shown in the video); the port continues the measured trend.
- Whether the left face of the cut is always the brighter one or whether it follows the map's rotation (the video
  never rotates). The port keeps the left face bright in every rotation.
- Steep shores: the coast steps along tile edges and diagonals on a steep bank as it does on a gentle one, and the
  water rises to the top of the first dry edge. There is no picture of a steep shore in the game to compare with.
- Small sandbars: a corner one or two above the water with its neighbours level with it is drawn as a triangle or
  two of sand (Farmsville's lake has three). The rule that makes them land is the one the coast is drawn by; whether
  the game shows them is not known.
