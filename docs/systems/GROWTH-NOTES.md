# Growth: what a zone needs, building families and fillers

The rules by which zoned land is built on, abandoned and rebuilt are the game's zone developers,
[`ZONE-DEVELOPER-NOTES.md`](ZONE-DEVELOPER-NOTES.md). This note keeps what that one rests on and does not repeat: how
far power and roads reach a zone, the building families and fillers a lot is made of, and what the recordings show
of land being built on. The population on the bar is in [`POPULATION-NOTES.md`](POPULATION-NOTES.md), demand in
[`DEMAND-VALVES-NOTES.md`](DEMAND-VALVES-NOTES.md), water as what lets a zone build dense in
[`WATER-NOTES.md`](WATER-NOTES.md).

## What a zone needs

- **Power within 5 tiles** (`POWER_REACH` in `src/sim/rules.js`, used in `sim/survey.js`). A powered plant,
  building, power line or zoned tile powers every tile within 5 (a square, so a diagonal step counts as one) and
  passes it on. Measured on the bundled cities: with power reaching 5 tiles, 99.94% of the 231,412 occupied homes,
  shops and factories have it; at 4 tiles 2.1% would be dark, at 3 tiles 15%. **Zoned land carries power too**: the
  ten starter towns have no lines to most of their zones, and with zones carrying it all 13,138 of their zoned tiles
  are powered (without, 3,952 of Suburbia's 4,053 would be dark). The grids power is shared in are in
  [`POWER-GRID-NOTES.md`](POWER-GRID-NOTES.md).
- **A road within `MaxDistFromTransport` + 1 tiles** (`SC3Tune.ini`: homes 3, shops 2, industry 4; `ROAD_EXTRA` in
  `sim/rules.js`, `developerReach` in `sim/growth/developer.js`; one more with the shuttle service ordinance). Counting
  a diagonal step as one, 99.2% of homes in the bundled cities are within 4 tiles of a road, 97.5% of shops within 3
  and 97.6% of industry within 5; at the file's own numbers the shares are 94%, 85% and 95%, so the game seems to
  count the tiles between. Only roads count here; rail and highways may explain the rest.
- What holds the city back is named in the game's words among its needs: "City Needs Zones", "City Needs Power",
  "City Needs More Power" (a grid short of output starts no new lots), "City Needs Roads", and for water "City Needs
  Water" and "City Needs More Water".
- Land without power grows nothing and stands under the game's flashing bolts until a line reaches it; fifty tiles
  of industry zoned 25 tiles from the city on the longplay had factories two months after the line came
  ([`MOVEMENT-NOTES.md`](MOVEMENT-NOTES.md) for the bolts).

## Building families (`Apps/Res/BUILDFAM.IXF`)

31 short texts, one per family: `LandUse: <kind>`, then a line `Key: type,class,occupant,weight` for each member
(`parseFamilies` in `src/formats/settings.js`, kept as `assets.families`). A family holds both the buildings and
the fillers of one kind of zone at one level of land value. Family 11, light residential at low land value: eight
homes (Squat St., Zeke's Home, White Cottage ...) and four fillers (Open Lawn, Rusted cars on lawn, Playground, Dead
Garden). Family 25, "Down on the Farm": Plowed Field and Wheat Field, and Barn, Farm House, Greenhouse, Silo,
Chicken Coop, Tool Shed, Windmill. Most weights are 1; a few members are listed heavier (Green Lawn 10 in family
31). Which developer builds from which family is in `SC3ZoneLayer.ini [ZoneDeveloperRules]`
([`ZONE-DEVELOPER-NOTES.md`](ZONE-DEVELOPER-NOTES.md), "The game's files").

Some developers have families but no figures in `SC3Tune.ini`: estates with walled yards (family 10), housing
projects (16, 28 to 30), and the builders of airports and piers. The residential kinds they share come from the
developers that have figures. The row houses (family 1) and the farm are built
([`ZONE-DEVELOPER-NOTES.md`](ZONE-DEVELOPER-NOTES.md)); the ports in [`PORTS-NOTES.md`](PORTS-NOTES.md).

## Fillers

- **What marks one**: bit 8 of occupant property `0xca`, set on every lawn, yard, field and parking lot the families
  list and on none of their buildings (`Assets.isFiller(id)`). A filler carries the same kind number as the buildings
  of its zone. Under construction a filler is drawn as bare earth and abandoned as its own stand-in
  ([`../formats/SPRITES-NOTES.md`](../formats/SPRITES-NOTES.md), "Stand-ins by state").
- **Fillers are most of a city.** Of the 254,766 homes, shops, factories and fillers in the bundled cities, 153,671
  (60%) are fillers. By tiles, buildings cover 40% of light residential land, 68% of medium, 75% of dense; 64%, 65%
  and 82% of commercial; 45%, 67% and 83% of industrial; 20% of farms. Of the 2,217 farm pieces, 9% are buildings.
- **A filler counts for people.** The residents `SC3ValveLayer.ini` gives each kind (23 for a light home), times the
  tiles a piece covers, summed over occupied homes **and their fillers**, is within 1.5% of the population a file
  stores in 20 of 25 cities and scenarios and within 4% in 23 (Madrid and its scenario copy are 8% over). Counting
  each piece once is 11% to 57% short; leaving the fillers out is 26% to 54% short even by the tile. So a lawn in a
  light zone houses 23 people and a 2 x 2 apartment block 292. Jobs are counted the same way.
- **The chance a tile gets a building**, the fourth figure of a developer rule, shows in zoned patches too small to
  hold more than a tile or two. Light residential (33): of 356 one-tile patches 94 hold a home (26%); of 155 two-tile
  patches 69 hold none, 71 one and 15 two, where independent rolls at 33% give 70, 68 and 17. Light commercial (50):
  57 of 134 one-tile patches hold a shop (43%), and two-tile patches split 14, 24, 13 against 13, 25, 13 expected.
  Light industry (33): 67 of 215 (31%). Groups of light residential tiles under construction in the saved cities are
  seldom wider than 3, the developer's largest side; the farm developer's 8 and 18 fit Farmsville, whose fields are
  18 x 8 and 9 or 10 wide.

## What the recordings show

From part 5 of the first longplay, a city of 60,000 to 98,000 (`docs/video/longplay-01/part-05.md` has the times):

- Two blocks of medium residential, 4 x 4 tiles each, zoned on 22 to 28 August 1944, went under construction at the
  next jump of the clock, about 1 September: twelve tiles of one and thirteen of the other at once, the rest of the
  first about six days later. In the first block four of the twelve tiles held a frame or a home and eight were bare
  earth: a third.
- One pair of trailers was finished in that first jump; other homes took one, two and more weeks, and some frames
  were still up after fifteen days. The first patch of earth became a garden on about day 9, and five were still
  earth on day 15. All of it was done by 23 October.
- There was no water under these blocks, and nothing bigger than a one-tile home grew. Pipes were laid on 4 to 16
  October; on about 10 December the whole first block and most of the second were cleared in one jump and started
  again: 2 x 2 building sites over half the block, bare earth over the rest. The earth was lawn eighteen days later;
  the first apartment block stood after 24 days and the second by day 42.
- Two more blocks zoned on 16 September waited seven weeks, then started on 7 and 19 November, about half a block
  each. The residential demand bar stood about half up while the first blocks were taken and had fallen nearly flat
  by November.
- A 4 x 6 block of medium residential zoned about 20 January 1937 had its first lot, 3 x 2 with frames on two of six
  tiles, three or four days later; its earth tiles were lawns four weeks on. Dense industry beside a new seaport had
  its first lot within two weeks; one-tile factories finished in two to five weeks and a 3 x 3 works in about two
  months. A light commercial zone of 40 tiles and a dense industrial one of 50 each filled in five to six months. A
  commercial building under scaffolding on 30 August 1945 was still unfinished on 4 November.
- Over 22 months the population went from 90,237 to 98,782, with months of -3% to +4%, and it changes only on the
  first of a month.

From the beginner's guide (`docs/video/VIDEO-NOTES.md`), a new town: 95 people on 1 March, 389 on 1 April, 507 on 1
May, and in its best two months, with fresh zones, 683 more people: 30 light residential tiles, half a tile a day.
`checks/checksim.mjs` holds the port's new town against these ([`ZONE-DEVELOPER-NOTES.md`](ZONE-DEVELOPER-NOTES.md),
"How it was checked").
