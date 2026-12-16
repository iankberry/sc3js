# The Query window: what it says

The game's Query tool tells about whatever is clicked. This note is about what the window says: its words, which
rows each kind of thing has and in what order, and where each figure comes from. How the window looks on the game
page is in [`GAME-PAGE-NOTES.md`](GAME-PAGE-NOTES.md) ("The Query window"); its scroll bar in
[`QUERY-ROWS-NOTES.md`](QUERY-ROWS-NOTES.md); the reason for abandonment and Make Historical in
[`QUERY-ROWS-NOTES.md`](QUERY-ROWS-NOTES.md); the rows of their own that rewards, deals, landmarks, ports and the
castle have, Date Built, Salt Water and Connected To in [`QUERY-ROWS-NOTES.md`](QUERY-ROWS-NOTES.md); a
name typed over in [`QUERY-ROWS-NOTES.md`](QUERY-ROWS-NOTES.md). The age and lifespan of plants and pumps are in
[`../systems/AGEING-NOTES.md`](../systems/AGEING-NOTES.md).

Each section says where it comes from: **the game's files**, **the video**, or **an estimate**. The short version:
every word in the window is the game's own text, read from its files when the page opens. Which rows each kind of
thing has, and in what order, is read off 160 Query windows in Longplay #1. The figures are the simulation's, and
the game's settings where a figure is fixed (desks in a school, cells in a jail). No row is left without a figure.

## The tool

- **In the viewer** the Query tool is in the toolbar next to Look (key `0`). The pointer becomes a question mark;
  the building or the trees it is over are tinted teal, the whole picture and see-through, as in the game, and
  named beside the pointer. A click opens the window. On the game page the tool is the bar's round question mark.
- **The window** has the game's title, the building's picture and name, a status line such as "(Under
  Construction)", "(Abandoned)" or "(Aging)" where it applies, and the rows. It stays open and follows the clock
  (leave it on a pump and watch the usage move). Its button or `Esc` closes it.
- **Nothing in the city marks what the window is about.** The game draws a queried building plain while its window
  is open, with no line round it and no tint, even with the pointer still on it (Longplay #3 part 14, 5:44, the
  Lansburgh Building; Longplay #1 part 6, 2:27, a Hospital). The port draws none either.
- **It answers for everything**: buildings (by clicking any part of the picture, so a tower's upper floors count as
  the tower), trees (by their own names: "Pine Tree", "Three Deciduous Trees"), roads, rail and power lines, bare
  or zoned ground, water, and in the underground view pipes, the subway and the water buildings.

## From the game's files

- **The window's words.** `Apps/Res/Text/<language>/SC3StringsQuery.IXF`, type `82e0074c`, 428 texts in the English
  one. Each entry's group number is the text's number and its body is a length (32 bits) and the text. The code
  names texts by number only, so none of the game's text is in the repository. The ones used:

  | Number | Text | Number | Text |
  |---|---|---|---|
  | 01 | the title | 02, 03 | elevation, and "%s Meters" |
  | 04 to 07 | powered, yes, no, watered | 08 to 0d, 1c0 | land value and its six words |
  | 0e to 1a, 195 | zone type and the zones' names | 1b to 21 | crime and its words |
  | 22 to 28 | flammability and its six words | 29 to 2f | pollution generated and its six words |
  | 31 | clean-up cost | 37 | passengers a day |
  | 3c to 41 | traffic | 43 to 48, 49 to 4e | rail usage, the railway's and the subway's |
  | 56, 57, 58 | current power capacity, its unit, usage | 5e, 5f | current water capacity, its unit |
  | 60 to 65 | effect of water pollution | 73 to 75 | connected to pipe network |
  | 76, 77 | current disposal capacity, its unit | 86, 87 | funding cost, "%s/Month" |
  | 88 to 91 | police rows | 93 to 9b | jail rows |
  | 9c to a5 | fire rows | a7 to b2 | hospital rows |
  | b3 to bf | school rows | c1, c2, c3 | the names of bare ground, fresh water, salt water |
  | c4, c5, c7 | under construction, abandoned, destroyed | c8 to ce | college rows |
  | d4 to d8 | library rows | de to e4 | museum rows |
  | ea to f5 | park, zoo, ballpark and marina rows | 10c to 10f | landfill rows |
  | 17f | depth | 180 | maximum water capacity |
  | 181 to 186 | service quality, and on strike | 187 to 18d | air pollution and its six words |
  | 18e to 194 | water pollution and its six words | 196, 197 | aging, defunct |
  | 198, 1b7 | maximum power capacity, its unit | 1ab | maximum disposal capacity |
  | 1ad | team name | 1ae to 1b2 | recycling rows |
  | 1b5, 1b6 | age (max), "%s yrs. (%s yrs.)" | 1b8 | no access to city |

- **Names.** A building's name is property `0x64` of its entry in the building table. Road, rail, power line and
  pipe pieces have names too ("Road", "Avenue", "Highway Onramp", "Railroad", "Power Line", "Water Pipe",
  "Subway", the bridges by name), and a kind number in property `0x65`: 16000 to 16016 roads and their bridges,
  17202 to 17209 highways, 17000 to 17004 rail, 12103, 12104, 17100, 17105, 17106 and 17209 power lines, 17300
  pipes, 17400 to 17420 subways. At least one landmark in Seoul has no name in the table.
- **Trees are in the building table too**, under type `80f48961`: seven sizes each of palm, deciduous and pine,
  every one with a name of its own ("Tiny Palm Tree" to "Five Palm Trees", "Small Deciduous Tree" to "Four
  Deciduous Trees", "Small Pine Tree" to "Five Big Pine Trees"), kind number 300 and a flammability (palms 50 to
  110, pines 110 to 170, deciduous trees 140 to 200). A tile's tree byte picks the entry (`floraId` in
  `city/city.js`); which name each tree set gives is in [`../systems/TREES-NOTES.md`](../systems/TREES-NOTES.md).
- **Flammability** is property `0x6e` of a building: 20 for an airport's grass, 90 for most city buildings, 170
  for a coal plant, 210 for a gas plant. How the game moves it for water and ordinances is in
  [`../systems/FIRE-NOTES.md`](../systems/FIRE-NOTES.md).
- **Fixed figures** in `SC3Tune.ini`: a school has 3,000 desks and 100 teachers, a college 7,500 places and 150
  professors, a hospital 1,500 beds and 100 doctors, a jail 300 cells, a treatment plant cleans 60,000, an
  incinerator burns 1,500 and a Waste to Energy plant 1,750.
- **Pollution** in `SC3Pollution.ini` `[AgentIDModifiers]`: for each kind of building an amount and a reach for the
  air and, second, the same pair for water (then its garbage,
  [`../systems/GARBAGE-NOTES.md`](../systems/GARBAGE-NOTES.md)). "Pollution Generated" uses the air's amount.
- **A building's saved record** carries its date, its own figures and its texts:
  [`../systems/AGEING-NOTES.md`](../systems/AGEING-NOTES.md), "A building's record in a saved city".

## From the video

Longplay #1 opens the Query window 168 times in its 26 parts; `tools/video_query.py` finds them. About 160 were
readable. The rows for each kind of thing, top to bottom:

| Asked about | Rows |
|---|---|
| A home, shop or factory | picture, name, then Elevation, Land Value, Zone Type, Powered, Watered, Crime, Flammability, Air Pollution, Water Pollution. "(Under Construction)" or "(Abandoned)" under the name. A Replace button and a "Make Historical" tick box. An abandoned one has a "Reason for Abandonment" line as well. |
| Bare ground ("Dirt") | the same nine rows, no picture |
| Water ("Fresh Water") | Depth, Air Pollution, Water Pollution |
| A road | the piece's own name ("Road Needing Repair" once), Elevation, Traffic |
| Power plant | Age (Max), Elevation, Pollution Generated, Maximum Power Capacity, Current Power Capacity, Usage. No Powered row. |
| Pumping station | Age (Max), Elevation, Powered, Maximum Water Capacity, Current Water Capacity, Usage, Effect of Water Pollution |
| Water treatment plant | Age (Max), Elevation, Powered, Maximum Water Capacity, Current Water Capacity, Usage, Connected to Pipe Network |
| Incinerator | Age (Max), Elevation, Powered, Pollution Generated, Maximum Disposal Capacity, Current Disposal Capacity, Usage |
| Waste to Energy | Age (Max), Elevation, Pollution Generated, the three disposal rows, then the three power rows |
| Recycling center | Age (Max), Elevation, Powered, Citywide Recycling Capacity, Milk Containers Processed |
| Landfill | Elevation, Capacity Citywide, Usage ("% Full") |
| School | Elevation, Powered, Watered, Desks, Students, Teachers and Grade, each "(Systemwide)", and more below the fold |
| Hospital | Elevation, Powered, Watered, Funding Cost, Doctors, Patients, Beds (Systemwide), more below |
| College | Elevation, Powered, Watered, Capacity, Students in Attendance, Number of Professors, Grade |
| Library | Elevation, Powered, Watered, Books Systemwide, Books in Circulation, Grade, Funding Cost |
| Museum | Elevation, Powered, Watered, Attendance, Grade, Dinosaur Bones, Funding Cost |
| Jail | Elevation, Powered, Watered, Inmates, Cells, Conditions, Funding Cost |
| Subway station | Elevation, Powered, Watered, Service Quality, Passengers Per Day, Funding Cost |
| A destroyed building | name, "(Destroyed)", Clean-up Cost |

Other things the windows show:

- **"Systemwide" rows are the whole city's**: the desks come to 3,000 for each school the city has and the
  teachers to 100, whichever school is asked.
- **An incinerator's capacity reads 4,500 Tons/Month and a Waste to Energy plant's 5,250**: 30 days of the
  settings' 1,500 and 1,750 tenths of a ton ([`../systems/GARBAGE-NOTES.md`](../systems/GARBAGE-NOTES.md)).
- **"Hazardous" is written in red.** Coal and oil plants and the incinerator read Hazardous, a Waste to Energy
  plant Very High, a microwave plant None.
- **Elevation reads 26, 52 or 78 Meters** and nothing else in the whole play-through; a lake's depth reads 26.
- **The tool tints what it is over teal**: the whole picture of the building, walls, roof and the lawn that is part
  of it, see-through so the building still shows, and not the tiles under it. A building in front still hides it
  (part 5, 4:45 a large hall and 10:15 the pump). Over bare ground the game tints the tile (Longplay #3 part 6,
  13:45). What it does over a road or water was not seen.
- Part 5's five windows are in `docs/video/longplay-01/part-05.md`.

Never asked about in the play-through, so their rows here are the ones the game's texts have for them and the order
is a guess: trees (named from the table, with their picture and the ground's nine rows, flammability from the
tree's own number), water towers and desalinization plants (the pump's rows), rail (Elevation, Rail Usage), power
lines (Elevation, Powered) and pipes (Elevation, Watered). Police and fire stations are in
[`../systems/SERVICES-NOTES.md`](../systems/SERVICES-NOTES.md), parks in
[`../systems/PARKS-NOTES.md`](../systems/PARKS-NOTES.md), the buildings with rows of their own in
[`QUERY-ROWS-NOTES.md`](QUERY-ROWS-NOTES.md). Anything else gets Elevation, Powered and Watered.

The text file has words the play-through never showed, among them "Covered in Garbage", "(Decommissioned)" and
salt water. Its joke rows (donuts for the police, spots on the fire station's dalmatian, apples for the teacher,
dinosaur bones, milk containers) are in it with the rest.

## Where each figure comes from

- **Traffic, Rail Usage and Passengers Per Day**: the game's own rule,
  [`../systems/TRAFFIC-NOTES.md`](../systems/TRAFFIC-NOTES.md), "The Query window by the game's rule".
- **A plant's Usage** is its share of what its grid uses (`sim/utilities/grids.js`,
  [`../systems/POWER-GRID-NOTES.md`](../systems/POWER-GRID-NOTES.md)), shown up to what it makes. **A pump's, tower's
  or desalinization plant's Usage** is its share of what the pipes joined to it used
  ([`../systems/WATER-SHARING-NOTES.md`](../systems/WATER-SHARING-NOTES.md)).
- **Effect of Water Pollution** is the game's rule (`SIMUTIL.DLL` 0x10010830): "None" up to a pollution of 1, then
  a word for each quarter of the pollution at which a pump gives nothing
  ([`../systems/WATER-POLLUTION-NOTES.md`](../systems/WATER-POLLUTION-NOTES.md)).
- **Salt or fresh water**: the salt bit of the pollution layer's word for the square (`SIMUI.DLL` 0x10010ec8 asks
  the layer's slot 20, `SIMECO.DLL` 0x10008d90: bit 30).
- **Crime, the services' rows, the jail's and the library's and museum's**:
  [`../systems/SERVICES-NOTES.md`](../systems/SERVICES-NOTES.md); schools, colleges and hospitals:
  [`../systems/RESIDENT-NOTES.md`](../systems/RESIDENT-NOTES.md); the garbage buildings' rows:
  [`../systems/GARBAGE-NOTES.md`](../systems/GARBAGE-NOTES.md); Flammability, "(Destroyed)" and Clean-up Cost:
  [`../systems/FIRE-NOTES.md`](../systems/FIRE-NOTES.md); Age (Max), "(Aging)" and "(Defunct)":
  [`../systems/AGEING-NOTES.md`](../systems/AGEING-NOTES.md).

## Estimates

- **Elevation: 13 metres to a step of height above the sea** (`METRES_A_STEP` in `query/query.js`). Every terrain
  that comes with the game has its flat land 2, 4 and 6 steps above its sea, and the video reads 26, 52 and 78.
  Depth is the same 13 metres a step, from the water's surface down, never less than one step. A bridge reads as
  the water under it.
- **Where one word gives way to the next** (`STEPS` in `query/query.js`; the traffic's are the game's):
  - Land value (the simulation's figure): Very Low to 35, Low to 75, Medium to 150, High to 180, Very High to 225,
    Astronomical above; the bounds are the ones the game's zone developers use between cheap and dear land.
  - Pollution, generated or in the air or water: None at 0, Low below 1,000, Medium below 2,000, High below 2,500,
    Very High below 3,500, Hazardous from there. That puts a Waste to Energy plant (2,500) at Very High and an oil
    plant (3,500) and a coal plant (5,000) at Hazardous, as the video has them.
  - Flammability: None at 0, Low below 100, Medium below 140, High below 170, Very High below 190, Extreme from
    there. On the video buildings of 50 to 90 read Low and 110 to 130 Medium. One of 90 read Medium once, which
    fits a building without water: the game adds a quarter for that (90 becomes 112).
  - Crime: None at 0, then the levels the Public Safety adviser calls medium and high (20 and 40 in
    `Advisor-PublicSafety.ini`), then 80 and 160, each twice the one before.
- **Bare ground's land value** is what its zone's kind would find there, a home's on unzoned land; its
  flammability reads None.

## How it is put together

- `src/query/query.js`, no browser needed: `queryAt(sim, x, y, { underground })` gives back what the thing is,
  its tiles, title, name, status line, picture and rows, each row with its text number, label, value and tone (the
  game's red for a bad figure). `query/own-rows.js` lays out the rows of their own
  ([`QUERY-ROWS-NOTES.md`](QUERY-ROWS-NOTES.md)).
- `src/assets/assets.js` reads the Query texts (`assets.queryText`); `city/city.js` reads each building's year
  and day, figures and texts from a saved city.
- `src/sim/sim.js` has `span`, `age` and `vigour` for a building and what each plant and pump gives today
  (`sim.output`); `airAt` and `foulAt` add up the sources near a tile.
- The viewer's window and tool are `src/ui/query-window.js` and `ui/tools.js`; the game page's are
  `src/game/frame/query-window.js` and `game/frame/query-layout.js`. The teal mark is `tintPictures` in `app/draw.js`
  (the picture drawn again tinted, then whatever stands in front of it).

## Checked

- `node checks/checkquery.mjs`: asks about every building, every third tile and every pipe in all 59 cities.
  Every answer has the game's text on every label and a value on every row; heights are whole steps; the rows for
  homes, plants, pumps, treatment plants, incinerators, schools, ground and water are the video's, in order; a tile
  of trees has its name, its picture and the ground's rows; zoned land has the row that says why it is empty. The
  ageing part is in [`../systems/AGEING-NOTES.md`](../systems/AGEING-NOTES.md).
- `node tests/query.mjs` in a browser at Retina scale: key 0, a pump's window, a click half way up the city's
  tallest building, water, ground, a road, a pipe underground, the window following a bulldozed building, Esc. The
  teal mark is checked pixel by pixel: every pixel that changes belongs to the picture under the pointer where
  nothing stands in front of it. A click on a treetop asks about that tree. `tests/game-query.mjs` and
  `checks/checkgamequery.mjs` do the game page's window.

## Open questions

- Whether the game shows trees, power lines and pipes as this does: none was asked about on the video. That trees
  can be asked about at all rests on the table giving each of them a name and a flammability, as it does buildings.
- The teal mark is drawn over the finished picture, so a hill that hides part of a building does not hide the
  mark. The game's mark over roads and water has not been looked at.
