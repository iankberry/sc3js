# Holiday records and how the game names its pictures

How the game finds an occupant's record and a picture when more than one file holds the same number, what its holiday
records are, and how the holidays and the country act in its code. Each part says whether it comes from the game's
files or code or is a reading of them.

## Two things in the game's files

1. **`Occupant/HOLIDAYF.IXF` holds a second record for three ordinary lot fillers, under their own numbers.**

   | number | ordinary record (`OccupantAttribs.IXF`) | record in `HOLIDAYF.IXF` | its pictures |
   |---|---|---|---|
   | `0xbd8` | Garden | Gingerbread House | table `0x2d15` of `Holiday.DAT` |
   | `0xfc2` | Prehistoric Llama Shrine | Holiday Filler 1 | table `0x61a9` |
   | `0xfbb` | Tarmac o' Plenty | Holiday Filler 2 | table `0x61aa` |

   A reader that keeps every occupant record in one table by number gets whichever file it read last, and a
   browser's folder picker hands the files over in an order of its own. Read the wrong way round, Farmsville's two
   Prehistoric Llama Shrines at (18,146) and (18,147) are drawn with the **Winter Wonderland** park's picture, 180
   pixels wide on a one-tile lot, lying across the road and rail beside them; Farmsville alone has 5 shrines, 40
   Gardens and 5 Tarmacs o' Plenty.

2. **A picture's number is not unique; the game names it by the type of its file and the number together.** 416
   picture numbers in the main folder are used by more than one file:

   | file type | file |
   |---|---|
   | `0x54aacf44` | `Holiday.DAT` |
   | `0x54da2e59` | `HolidayF.DAT` |
   | `0x552d8025` | `Landmarks_2` |
   | `0x6591ad33` | `Landmarks_German` |
   | `0x5544f8bd` | `Roads_2` |
   | `0x654fcb99` | `CityObjects_2` |
   | `6` | the vehicles |

   A table of pictures (`BIN`) gives both numbers for each picture: the file type at byte 2 of its 15-byte entry and
   the number at byte 6. An occupant's property `0x67` gives both for its table: `[kind, file type, number]`. By
   number alone "Holiday Filler 1", which asks for pictures `0x2510....` of the holiday filler file, would get the
   Winter Wonderland's from `Holiday.DAT`. Winter Wonderland, Haunted House, Carolers, Parade Anim, Samhain, the
   Anglican Cathedral, St. Stephen's Cathedral, Berlin wall pieces, the destroyed bridges and the Airforce Bomber
   each need the file type to find their own pictures.

## How the port stores them

- `Assets.addFile` (`assets/assets.js`) stores every record, table, picture and anchor under `file type:number`.
  `parseBIN` (`formats/tables.js`) gives each entry `type`, `num` and `sprite` (the two together, which is what
  `Assets.sprite()` takes). `Assets.spriteTable()` takes one value of property `0x67` rather than a bare number.
- `HOLIDAYF.IXF` is read into `Assets.seasonal`, apart from the ordinary records, and found before them, as in the
  game (below).
- `Assets.clashes` lists anything that is still stored twice under the same name. There is none.
- The effects that are asked for by number name their file too: the bolt is in file type 0, smoke `0xfc` in type
  `0x10`, the plume files in `0x10000000 | id` (`motion/rules.js`).

## Checked

`node checks/checkfiles.mjs` reads the game's files forwards and backwards and requires:

- nothing stored twice, and every store (main, holiday, each building and flora set) the same in both orders: 129,079
  records;
- every occupant finds its table and every picture the table lists: 1,527 occupants, 66,892 pictures;
- `seasonal` holds exactly the three fillers;
- in all 59 cities the three fillers keep their ordinary names and every building is drawn from the same record in
  both orders: 284,321 buildings, 13,293 of them the three fillers. The record is the holiday one (below), under the
  ordinary name, unless a building set the city uses has its own.

Farmsville drawn after two days of play is the same picture, byte for byte, in both orders.

`node tests/file-order.mjs` does the same in a browser: it opens the page with the list of files as it is and
turned round, and requires the same picture of the two shrines at two zooms (read by number alone they come out named
"Holiday Filler 1" and drawn 384 pixels wide).

## The holidays in the game's code

Read in `SIMCITY.DLL`, `SIMINIT.DLL`, `SIMSPR.DLL`, `STRTSIM.DLL`, `SIMADV.DLL`, `SIMDSTR.DLL` and `GZServiceD.dll`.

### The holiday switch is always on (code)

The city keeps one byte for the holidays (city `+0x1f3`). `cISC3City::AreHolidayFeaturesEnabled` (slot `0x40`,
`0x100072d1`) reads it, and `EnableHolidayFeatures` (slot `0x50`, `0x100074bf`) sets it. The city's constructor sets
it to 1 (`0x1000292e`). Every call through slot `0x50` in the 30 modules and `SC3U.exe` was looked at: none is on the
city. The city's load and save do not touch the byte. So the holidays are on in every city, and nothing in the game
turns them off. The port takes them as on.

What reads the switch:

- the readers of the moving parts' lists (`SIMSPR.DLL` `0x10003c9e`) and of the street sim's seasons (`STRTSIM.DLL`
  `0x1000972e`): a list whose name ends `:holidays` is taken only while the switch is on;
- the Haunted House's test (`SIMADV.DLL` `0x1000a324`) and the Skating Rink's;
- the parade's scheduler (`SIMADV.DLL` `0x100131e9` calls it at `0x10014b44` only while the switch is on).

### The three fillers use their holiday records all year (code)

`HolidayF.ixf` is a database segment of its own (`Default.ini [DBSegments]`, group `0xe4f34c1f`), on the row after
`OccupantAttribs.IXF`. The rows are registered in the file's order, each in front of the ones before (`SIMINIT.DLL`
`0x1000ec96`), and the resource manager answers a key from the first segment in front that holds it (`GZResourceD`
`0x1001245c`, read by sc3kre: `BUILDING_PICK.md`). The three records in `HolidayF.ixf` have the very same keys as the
ordinary ones (type `0x207edc0e`, group `0x57e`, numbers `0xbd8`, `0xfc2`, `0xfbb`), so the game asks for a Garden
and gets the Gingerbread House record. The occupant cache (`SIMINIT.DLL` `0x1000c428`, `[OccAttribCache]` entries 1
to 6) asks the resource manager the same way, and replaces a record it has with the one it is given for the same key.

So in the game:

- **The pictures** are the holiday tables' (`Holiday.DAT` tables `0x2d15`, `0x61a9` and `0x61aa`), whose part changes
  by the date. The Garden: as it is until 30 November, the Gingerbread House in December. The Prehistoric Llama
  Shrine and Tarmac o' Plenty, in the United States: Easter in April, the Fourth of July from 16 June to 4 July,
  pumpkins in October, snowmen and trees in December, and as they are otherwise. Each country has its own lists
  (`us`, `tw`, `gb`, `se`, `es`, `de`, `it`, `br`, `nl`, `fr`, `kr`, and `def` for the rest).
- **The names** are the ordinary ones: both records' property `0x6d` names the same text (Garden, Prehistoric Llama
  Shrine, Tarmac o' Plenty).
- **The rest of the record** is the holiday one. The Llama Shrine and Tarmac o' Plenty lose their property `0x6b` and
  change `0xc9` (8 and 4 to 1) and `0xca` (3328 to 256 and 0); Tarmac o' Plenty's `0x6e` is 100, not 130. So Tarmac
  o' Plenty has no filler bit (bit 8 of `0xca`) in the game: it takes a building's stand-ins rather than a filler's
  when it is built, abandoned or burnt, and the zone developer never asks after garbage on it. All three carry `0x73`
  = 1442.
- A building set the city uses comes first even so: its segment is registered last of all (`SetCityScheme`).

The port does the same: `Assets.find()` (`assets/assets.js`) looks in the holiday records (`seasonal`) before the
main store, so the order the files come in changes nothing. A part may reach outside its building's picture (these
parts are the whole decorated filler, taller than the lawn under it, and the Wind Mill's sails, a few shop signs and
others reach out too); the picture with the parts set in grows to hold them (`Assets.joined`), and the scene takes a
building as in view by that picture. The city's picture is made again on a day the holidays' parts change
(`app/clock.js`, `seasonOf` in `render/moving-parts.js`).

What the holiday records change in the cities, seen in the checks:

- **Power.** The two fillers' power byte, `0xc9`, is 8 and 4 in the ordinary records and 1 in the holiday ones. With
  the holiday records Moscow asks for about 32,170 of the 32,897 it bought from a neighbour, Criminalville 33,894 of
  34,250, and Madrid's grid 190,055 of its budget's 190,463; with the ordinary figures all three come out short
  (`checkgrids` makes a short grid by giving the fillers their ordinary figures).
- **A starter town's first year** (`checkvalue` 5): its land value stands at 68 (62 with the ordinary records), and
  it grows on onto cheaper land at the edge.
- No garbage truck starts on a parade's street, as no car does (`motion/trucks.js`).

### The country (code)

The game keeps its country as a number, the registry's `Country` (`cISC3AppPreferences::GetCountry`, slot `0x7c`).
Where a file names a country by its code, `GZServiceD.dll` gives the code for the number (`0x1000c196`, a table of
56; number 21 has none): 6 Brazil, 17 France, 19 Germany, 30 Italy, 31 Japan, 32 Korea, 34 the Netherlands, 45 Spain,
46 Sweden, 49 Taiwan, 53 Great Britain, 54 the United States, among others. sc3kre took these numbers for telephone
codes (`CIVIC_REWARD.md`); they are not.

The port takes the country by the language of the game's words (`assets/country.js`): English the United States,
English (UK) Great Britain, French France, German Germany, Dutch the Netherlands, Swedish Sweden, Italian Italy. That
is an estimate: the installer that writes the registry was not read.

- **Moving parts.** The game takes, in the table's order, the list named for its country and the `def` list if no
  list before it was taken (`SIMSPR.DLL` `0x10003c9e`; the street sim's reader `0x1000972e` is the same). The port
  takes them as the game does (`render/moving-parts.js`, `scriptLists`), and so does the street layer's general
  people (`motion/people.js`: Halloween's costumes in October, Santa in December).
- **The Haunted House** is never offered in Italy, Japan, Korea, the Netherlands or Taiwan (`SIMADV.DLL` `0x1000a6bd`
  asks the country before the month), in the port too.
- **The parade's name** (`%PARADENAME%`, `SIMDSTR.DLL` `0x1002b79c`) is a switch over the number: Brazil, France,
  Germany, Japan (New Years), Korea, Spain, Sweden (May Day), Taiwan and the United States. Great Britain and the
  Netherlands have a line of `[ParadeEventParadeConfigs]` but no case, so their parade has no name, in the port too.
- **The parade's scheduler** runs only where the country is not Italy or Japan (`SIMADV.DLL` `0x100131e9`); neither
  has a line of the settings, so the port's parade stays away there too.

### Sound 228

`AUDIO.INI [Disaster]` line 228, "DisasterParade" (`Sfx\Disasters\THNKGVNG.xa`, on the disc): no module asks for it.
The parade plays its own line's sound (247 to 249), and a scan of every module for the number as a constant found it
only as an adviser's topic in `SIMADV.DLL`. Nothing to build.

## Open

- A handful of scenario buildings (occupant `0x526a` in Seoul World Cup, for one) have no record in any file.
