# Manual index

An index of the game's printed manual, so that a later question ("how far does a pipe water?", "what does the
manual say a strike does?") can be answered from here, with the page to open if the wording matters. Indexed from
the whole text and from the game screenshots printed in it.

Everything below is in the project's own words. The manual itself is not in the repository and must not be
([`RELEASE-RULES.md`](RELEASE-RULES.md)): it is kept as `local/SIMCITY3UN Manual.pdf` (`local/` is git-ignored).
What the manual means for the simulation, held against the game's rules as the port has them, is in
[`MANUAL-NOTES.md`](MANUAL-NOTES.md).

## The document

"SimCity 3000 Unlimited" user manual, 226 PDF pages, 504 x 648 points, made in October 2005 from the 2000 layout.
The text is real text (not scanned), so it can be searched.

- **Page numbers here are the printed ones.** PDF page = printed page + 1 (printed page 88 is PDF page 89).
- To read a page as text: `pdftotext -layout -f 89 -l 89 "local/SIMCITY3UN Manual.pdf" -` (poppler). To look at
  a page: `pdftoppm -f 90 -l 90 -r 130 -png ...`; to get a printed screenshot at its own size:
  `pdfimages -f 90 -l 90 -png ...`.
- The manual has no prices, no list of ordinances and no hotkeys. Hotkeys are on a separate Reference Card, which
  this project does not have. Prices are in the game's own files (`PRICES-NOTES.md`).
- The manual speaks in the voice of seven advisers and rounds things off. Where it gives a number it is marked
  **[number]** below; where it states a rule without a number, **[rule]**.
- It contradicts itself in a few places, and once its text contradicts its own screenshot. Those are listed under
  "Where the manual disagrees with itself".

## Contents, by page

| Printed pages | Chapter | Use to this project |
|---|---|---|
| 6 to 8 | Hail to the Mayor, how to use the manual | none |
| 9 to 23 | Tutorial: a first town in eleven steps | high: the order things are built in, and several numbers |
| 24 to 26 | Scenario tutorials (how to load them) | none |
| 27 to 71 | The Joy of Mayoring: reference to every window and button | high for the tools and the city view, low for the menus |
| 72 to 84 | Customize Your City: replacing buildings with user-made ones | low (the Replace button in the Query window) |
| 85 to 120 | City Departments: how the simulation works, one department at a time | **the most useful 36 pages** |
| 121 to 126 | Advisor Q&A: strategy, with rules stated nowhere else | high |
| 127 to 154 | Building Architect Plus (a separate program) | none |
| 155 to 197 | Scenario Creator (a separate program) | medium: it names the simulation's variables and their ranges |
| 198 to 200 | SimCity Exchange | none |
| 201 to 211 | Glossary | low; a few definitions |
| 212 to 215 | The manual's own index | |
| 216 to 220 | Credits, warranty | none |

## Numbers at a glance

Every number the manual gives that a simulation can use, in one place.

| What | Value | Page |
|---|---|---|
| Power passes from a powered building or zone to buildings and zones within | 5 tiles | 115 |
| Power radiates from a power line, along its whole length | 5 tiles | 115 |
| A building placed further than this from powered zoned land needs a line | 5 tiles | 19 |
| A pipe waters land to each side, measured from any part of the pipe | 7 tiles | 17, 52, 110, 118 |
| Watered land does not pass water on (unlike power) | | 118 |
| Pipes for full cover should be no more than | 12 tiles apart | 118 |
| A pumping station further than this from fresh water pumps nothing | 2 tiles | 16 |
| A pumping station or desalinization plant is at full capacity only | directly next to its water | 52 |
| Time for a new pipe's water (or a new line's power) to arrive | "a few weeks", "up to a month" | 17, 20 |
| Coal plant footprint | 4 x 4 | 14 |
| Seaport zone, smallest that develops | 2 x 6 | 47, 99 |
| Airport zone, smallest that develops | 3 x 5 | 47, 99 |
| Tunnel, shortest | 6 tiles underground | 48 |
| Landfill zoned in the tutorial | 4 x 4 | 18 |
| Loans outstanding at once, at most | 10 | 91 |
| A loan | $5,000 steps up to $25,000, ten years, a payment a year, no early repayment | 91 |
| A loan's total repayment | 150% in the text; 120% in the screenshot beside it | 91 |
| Borrowing limit shown | $250,000 | 91 (screenshot) |
| Life expectancy in an average city | 59 years | 112 |
| Life expectancy at best | 90 years | 112 |
| Dispatch units of police, and of firefighters | stations + 1 (one even with no station) | 23, 108, 109 |
| Crop duster planes at once | 3 | 58, 110 |
| Earthquake magnitude (Scenario Creator) | 1 to 100 | 189 |
| A scripted disaster with premonitions on may start up to | 8 months late | 197 |
| Aura, worst to best | -127 to 127 | 196 |
| Crime, best to worst | 0 to 255 | 196 |
| Land value, worst to best | 0 to 255 | 196 |
| The mayor's rating | is the city's average aura | 187 |
| Replaceable buildings | "more than 300"; the filter shows "243 of 357" | 78, 81 |
| Building tile sizes | 1 x 1 to 5 x 5 | 81 |
| Neighbouring cities | 4 | 206 |
| City and mayor names | up to 50 characters | 28 |
| Graphs can show | 1, 10 or 100 years | 69 |
| A farm is likely where a light industrial zone has roads on fewer than | 3 edges | 124 |
| A skyscraper will not be seen in a town of | 2,000 | 123 |

### The year things can first be built

| Thing | Year | Page |
|---|---|---|
| Coal power plant, oil power plant | 1900 | 51 |
| Subway rail and stations | 1912 | 50 |
| Bus stop | 1920 | 49 |
| Incinerator | 1920 | 53 |
| Airport zone | 1930 on p. 47; 1915 on p. 99 | 47, 99 |
| Water treatment plant | 1935 | 52 |
| Highway | 1940 | 49 |
| Gas power plant | 1955 | 51 |
| Desalinization plant | 1960 | 52 |
| Nuclear power plant | 1965 | 51 |
| Recycling center | 1970 | 53 |
| Wind power plant | 1980 | 51 |
| Solar power plant | 1990 | 51 |
| Waste to Energy incinerator | 2000 | 53 |
| Microwave power plant | 2020 | 52 |
| Fusion power plant | 2050 | 52 |

Roads, rail, power lines, pipes, pumping stations, water towers, police, fire, schools, hospitals, parks and
landfills carry no year: they are there from 1900. The manual says there are nine power plants (pp. 51, 116) and
names eight; the ninth is the Waste to Energy incinerator.

## Screenshots worth reading

The printed screenshots are small greyscale pictures of the real windows, and their figures are legible.

| Page | Window | What can be read |
|---|---|---|
| 11 | The whole screen, a new city | Labels for every part of the frame. Ticker text, "New City", "Pop: 0", "$34,035", the date as "3/30/1900" (month/day/year). Furthest zoom: grass, a lake with a pale shore band, scattered trees, a river with a stepped edge. |
| 20 and 89 | Budget, Expenditures (the same picture twice) | "2047 Budget, July 2047". Rows: Ordinances, Neighbor Deals, Loans, a gap, then Education, Public Health, Fire, Roads, Police, Mass Transit, each with a slider and an adviser button. Columns "Yr. To Date Expense" and "Year End Estimate". Figures below. |
| 39 | Query, a Fusion Power Plant | Age (Max) 25 yrs. (60 yrs.); Elevation 52 Meters; Pollution Generated Low; Maximum Power Capacity 50,000 MW-h/Month; Current Power Capacity 50,000; Usage 15,250. A Replace button bottom left. |
| 62 | Neighbors Map | A diamond map with the city in the middle (Frankfurt, 485,163) and four neighbours with their populations (213,821 to 412,144), "Nat'l Pop 70,463,149", a compass. One deal: "Gives you garbage", rate $8 per 100 tons, monthly contribution $360 (so 4,500 tons a month). |
| 67 | Charts, Education | Bars of Education Quotient by resident age in five-year steps from about 5 to 65, a shaded "Workforce" band from about 20 to 65. The bars rise from 15 at age 5 to about 118 at 30 and fall to about 83 at 65. "Population Education Quotient = 90", "Workforce Education Quotient = 101". The vertical scale runs to 140. Radio buttons: Education, Health, Population, Electricity, Garbage. |
| 68 | Graphs | Sixteen series with tick boxes; "City Size 830,145"; 1, 10 or 100 years. |
| 91 | Loans | One loan: maturity 7/2057, total $30,000, owed $30,000, paid $0; "Borrowed: $25,000", "Borrowing Limit: $250,000"; new loan field at 5000. |
| 107 | Query, a Police Station | Elevation 78 Meters; Powered Yes; Watered Yes; Number of Crimes 33/Month; Number of Arrests 12/Month; Performance Rating Good; Monthly Donut Consumption 323; Funding Cost $30/Month. |
| 109 | Query, a Fire Station | Elevation 78 Meters; Powered Yes; Watered Yes; Number of Fires 34/Month; Number of Calls 45/Month; Performance Rating Excellent; Spots on Dalmatian 47; Funding Cost $30/Month. |

**The Budget screenshot's figures** (July 2047, six months into the year):

| Row | Year to date | Year end estimate | Slider |
|---|---|---|---|
| Ordinances | -12,824 | -25,838 | |
| Neighbor Deals, Loans | 0 | 0 | |
| Education | -10,470 | -20,940 | on the adviser's mark |
| Public Health | -3,300 | -6,600 | on the mark |
| Fire | -3,024 | -6,048 | at the top |
| Roads | -7,200 | -14,400 | on the mark |
| Police | -4,428 | -8,856 | at the top |
| Mass Transit | -5,400 | -10,800 | on the mark |
| Income | 173,468 | 349,754 | |
| Expense | -46,646 | -93,482 | |
| Cash flow | 126,822 | 256,272 | |
| Current funds | 2,746,770 | | |
| End of year funds | | 3,003,042 | |

Three things follow from the arithmetic. Each department's year to date is exactly half its estimate, so a month is
booked as it passes. End of year funds are current funds plus the **whole** year's cash flow (2,746,770 + 256,272),
so nothing has been paid in or out since January: the year settles at its end. And Fire, with its slider at the
top, is 6,048 = 14 stations x $30 x 12 x 1.2, so the top of a slider is 120%; Police is 8,856 = (18 stations x $30
+ 1 jail x $75) x 12 x 1.2; Public Health is 11 hospitals x $50 x 12 at 100%.

## Chapter by chapter

### Tutorial (pp. 9 to 23)

A first town on the saved city "Tutorial", which starts in 1950.

- **A city opens paused**, new or loaded. (p. 10) [rule]
- **A new city opens at the furthest zoom.** Right button held and moved scrolls; a left click centres the view on
  the pointer. (p. 11)
- **Roads**: click and drag, release to build. The outline ("Drop Shadow") is blue where it can be built and red
  where it cannot; holding Shift before letting go cancels. The tutorial lays a 10 x 10 square of roads. (p. 12)
- **Zoning**: three densities, Light, Medium, Dense; Light is the default and the last one chosen becomes the
  default. A zone can be dragged as a rectangle or clicked a tile at a time. The tutorial zones the 8 x 8 inside the
  roads Medium Residential, one side Light Commercial, one Medium Industrial. A city needs more residential land
  than anything else. (pp. 13 to 14)
- **Power**: Sims do not like to live near a plant. In 1950 only a few plants are offered. The coal plant is 4 x 4.
  Power lines are drawn like roads, from the plant to any one point of a zone. (p. 14)
- **Growth**: after "a few months" homes and workplaces appear; what is built follows the zone's density and its
  land value. The demand bars can be high even when a lot of that zone exists. (p. 15)
- **Water**: a pumping station must be near fresh water; further than **two tiles** from it, it pumps nothing. It
  needs power. Pipes join it to the zones, laid like a road, in the underground view. Land within **seven tiles**
  of any part of a pipe is watered while water runs in the pipe. Tiles turn from brown to blue "within a few
  weeks". The fourth mark on the speed control is African Swallow. (pp. 16 to 17)
- **Garbage**: deal with it before Sims complain. A landfill is a zone (the tutorial's is 4 x 4), needs no power,
  needs a road to it; zoomed in, garbage trucks can be seen going to it, and it shows its use over time. (p. 18)
- **Police and fire**: one of each beside a road. Placed more than **five tiles** from the powered zones they need
  a power line. After any new connection, let up to a month pass before checking for power or water: both take time
  to travel. One of each is enough only while the city is small. (pp. 19 to 20)
- **Money**: the price follows the pointer as a line is dragged. In the Budget window each department has a slider
  with a marker at what its adviser wants. The foot of the window says whether the year will make or lose money.
  Tax has a rate for each of residential, commercial and industrial, changed with arrows. Low residential tax
  brings Sims; low industrial tax brings factories and their pollution. (pp. 20 to 21)
- **Disaster**: starting a fire from the Emergency menu; the view jumps to it (can be turned off). While a disaster
  runs the clock goes very slowly and the speed control is locked; afterwards the old speed comes back. With one
  fire station there are two units to send, the station's and a volunteer one; each further station adds one. A
  third click moves the first unit. A unit left beside a fire long enough puts it out. (pp. 22 to 23)

### The reference guide: menus and the information bar (pp. 27 to 43)

- **Opening menu**: Start New City, Load City, Starter Town, Real City Terrain, Play Scenario, Preferences, Exit.
  (p. 28)
- **New city options**: city name, mayor name, difficulty (an easy game starts with more money), start date (it
  decides which structures are on offer at once), city size (tiles), disasters on or off, auto budget (the Budget
  window then opens at the year's end only if funds are below zero), the look of the landscape, trees and
  buildings (can be changed during play, saved with the city). (pp. 28 to 29)
- **Terrain editor**: each of the four map edges toggles between land (a neighbour's border) and coast; the map's
  centre is one of rivers, mountain, dry land or lake; sliders for mountains, water and trees, which take effect
  only on "Re-generate Terrain" (which also throws away hand edits). Raise, lower, level (to the height of the
  first tile clicked), plant trees, create surface water, demolish (trees only; not a mountain). All of it is free
  before the city starts and costs money afterwards. Lowering a tile lowers the ground around it too. (pp. 30 to 32)
- **Trees**: clicking or dragging over the same tile again and again makes the trees there bigger (redwoods or giant
  palms, by the tree set chosen). (pp. 32, 45)
- **Load City** also reads SimCity 2000 cities. (p. 33)
- **Preferences**: at which zooms traffic is drawn ("Closest 3 zooms" on a fast machine), at which zooms Sims are
  drawn (walking, or rioting), other animations (building animations and effects such as neon signs), screen
  resolution, tips, auto go to disasters, music, ambient sound (heard when zoomed in close), effects. Saved with
  each city. (pp. 35 to 36, 70)
- **News ticker colours**: orange is general news; green and underlined is an adviser or petitioner wanting a
  meeting (click to open it); yellow is the state of the game, such as paused; red and underlined is an emergency
  (click to go there). (p. 37)
- **Population** on the bar is the Sims living in the city, and can fall. **Date**: new inventions come with the
  years. **Speed**: Turtle, Llama, Cheetah, African Swallow, with separate Pause and Run buttons. **Demand**: bars
  above the letters R, C, I for demand, below for oversupply. (p. 38)
- **Query tool**: works on anything, trees included. A power plant shows capacity and usage; a house the density of
  its zone and its land value. An abandoned building's window says **why it was abandoned**. A box offers to make a
  building **historical**: protected, but it can still be abandoned, and must be unticked before it can be
  demolished. A **Replace** button appears on any building that a user-made one can replace. (pp. 39 to 40, 53)
- **Navigation panel**: a map (click to go there), rotate clockwise and counter-clockwise, zoom in and out a level
  a click. (pp. 40 to 41)
- **View City Layers**, above ground: Transportation, Power Lines, Flora, Zoned Buildings (residential,
  commercial, industrial, airport, seaport), Other Buildings, Zones, each on or off. (p. 41)
- **Underground views** (subways, or water pipes), the colours: brown is open ground, the darkest brown ground that
  cannot be built on, bluish brown where natural water lies above, grey where roads (and rail) run above, dull
  orange zoned but not built on, bright orange zoned and built on. Watered land is blue. Subway stations show in
  both views. (pp. 41 to 42, 50, 118)
- **Data views in the city view**, one at a time: Aura (more blue is better), Crime (more red is more), Density
  (blue), Electric Power (blue powered, white not), Flammability (red), Land Value (blue), Pollution (red), Traffic
  (red, on roads and transit). Also a terrain grid toggle, and Hide Toolbars. (pp. 42 to 43)

### The reference guide: the main toolbar (pp. 43 to 71)

Nine buttons: Landscape, Zone, Build Transportation, Build Utilities, Place Civic/Special Buildings, Emergency,
Meet, Adjust & Review, Change Settings & Exit. A button with a submenu opens it on click-and-hold; the active tool
has a checkmark. Everything is placed with one left click; lines and zones by dragging. The cost shows while placing
and is taken on release. A mistake costs twice: the building, then the demolition. (pp. 43 to 44)

**Landscape** (pp. 44 to 45): plant trees, create surface water (ponds, lakes, rivers, marsh, on undeveloped tiles),
lower, raise, level, demolish. Terrain cannot be lowered or raised where a building, bridge or pond would be
affected.

**Zone** (pp. 45 to 47):
- What gets built is the Sims' choice; the zone only limits it. A dense zone does not fill with towers until
  demand is there.
- Residential: Light is mainly single-family homes, Medium smaller apartment buildings, Dense large apartment
  buildings and high-rises. Commercial: Light is small shops and gas stations, Medium mid-size offices and stores,
  Dense large offices, large stores and skyscrapers. Industrial: Light is farms, small plants and offices by
  conditions, Medium office parks, factories and warehouses, Dense large factories or high-tech complexes.
- **Landfill**: cheap; ruins its land and lowers land value around. Each tile holds a fixed amount; as it fills,
  garbage is seen piling up. The Query window on a landfill tile gives the whole city's disposal capacity. Garbage
  in it decomposes over time. It cannot be demolished while it holds garbage, and can be de-zoned once empty.
- **Seaport**: helps industry and commerce grow and can ship garbage out. Needs water access to a neighbour; at
  least 2 x 6.
- **Airport**: helps commerce grow; at least 3 x 5.
- **De-zone**: not where buildings stand; demolish first.

**Build Transportation** (pp. 48 to 50):
- Lines are straight or diagonal. Roads, highways, rail, subway.
- **Neighbour connection**: draw the line to the map's edge; the engineers ask and name the price.
- **Bridge**: drag straight across the water (the outline is red over the water and blue again on the far bank);
  the engineers name the price. Road, highway and rail.
- **Tunnel**: offered when a road, highway or rail line is dragged to the foot of steep ground and the way under is
  at least six tiles.
- **Highway**: elevated, high capacity, from 1940. An **on-ramp** needs a road and highway crossing (or highway and
  highway) and is placed on the tile at any corner of the crossing.
- **Bus stop**: from 1920, beside a road tile. Sims board only at stops and get off anywhere. Sims do not walk far.
- **Rail**: Sims use it only through a train station, which must touch the track.
- **Subway**: laying it turns the view underground; from 1912; stations must touch the subway line (or stand over
  it, p. 96) and show in both views. A **subway to rail connection** must touch both the subway line and the track.

**Build Utilities** (pp. 50 to 53):
- Newer technology costs more to build and is in general more efficient and cleaner.
- Power plants, one line each: coal is cheap and very dirty; oil gives little power, pollutes a fair amount, is
  cheap; gas gives little for its cost and is cleaner; nuclear can explode and melt down if run over capacity; wind
  is very clean, many are needed, and it works best on hilltops; solar is clean and dear to keep up; microwave;
  fusion is dear, clean and powerful. Years in the table above.
- Water: pipes (seven tiles each way); the pumping station (beside fresh water for full capacity); the water tower
  (smaller, works anywhere at full capacity); the water treatment plant (lowers pollution in the water); the
  desalinization plant (beside salt water for full capacity).
- Garbage: recycling center (less garbage reaches landfills and incinerators), incinerator (large amounts, much air
  pollution), Waste to Energy incinerator (makes power as it burns).

**Place Civic/Special Buildings** (pp. 53 to 56): most show as government zones.
- **Police station**: lowers crime, gives a dispatch unit, has a range shown in the data view. Police and fire
  stations also raise land value. **Jail**: without room in one, criminals go back on the streets.
- **Fire station**: has a range, shown in the data view.
- **Hospital**: takes a fixed number of patients; too few hospitals shortens lives. **School** and **college**:
  fixed places each; colleges matter for high-tech industry. **Library**: keeps adults sharp and improves aura.
  **Museum**: keeps adults entertained and knowledgeable.
- **Parks and recreation**: small park, large park, fountain, pond, playground, marina, zoo, sports park. They
  raise wellbeing, health and happiness. A zoo is the suggested cure when residential demand stops rising.
- **Landmarks**: one of each to a city. **Rewards and opportunities**: buildings given or offered, placed from
  their own window whenever the mayor likes.

**Emergency** (pp. 56 to 59): go to disaster (in the order they began), warning siren (Sims leave the streets; too
many false alarms and they stop listening), dispatch police (a blue marker; good against riots), dispatch
firefighters (a red marker), dispatch crop dusters (white markers, up to three), start a disaster: fire, tornado,
earthquake, riot, UFO, toxic cloud, whirlpool, plague of locusts, space junk. Inside a funded station's range
nothing needs to be sent; dispatch is for what lies outside it. The speed cannot be changed during a disaster.

**Meet** (pp. 59 to 63): seven advisers (Finance, Transportation, City Planning, Environment, Public Safety,
Health, Education and Aura, Utilities), each with news topics, briefings and ordinances. Petitioners offer deals or
complain; a deal can be given an impact analysis, accepted, rejected (they may not return) or the petitioner
dismissed for a while. Neighbours trade power (needs a power line to the border), water (a pipe to the border) and
garbage (a road, highway, rail or seaport connection). The Neighbors window lists the deals; cancelling one costs a
large fee.

**Adjust & Review** (pp. 63 to 69): snapshots; Budget; Neighbors; Ordinances (each with its yearly cost or income;
almost any ordinance pleases some and angers others); Scenario Status; View Data.
- **Data maps**: Aura; Crime (with each police station as a dot in a circle, its precinct); Density; Power (roads,
  lines, plants as dots); Flammability (fire stations and their circles); Land Value; Pollution (air, water and
  garbage shown apart, with landfills, litter tiles and roads); Traffic and Transportation (road and rail density
  and every transit stop); Water Supply; Zones. Any map can be used as the navigation map. (pp. 66 to 67)
- **Charts**: Education (EQ by age), Health (life expectancy), Population (the share that is workforce, and the
  total), Electricity (share by kind of plant, and the year's output), Garbage (share by way of disposal, and the
  year's amount). (pp. 67 to 68)
- **Graphs** against time: Approval Rating (the city's aura), Pollution (combined), Crime, Residents (Sims living
  in the city), Education, Health, Land Value, Traffic, Funds, City Size (residential plus commercial plus
  industrial populations), Commerce (Sims employed there), Industry, National Population, Unemployment, Power %,
  Water % (usage). (pp. 68 to 69)

**Change Settings & Exit** (pp. 69 to 71): preferences, city options (not in a scenario), save, save as, load, new,
exit.

### Customize Your City (pp. 72 to 84)

Replacing a kind of building with a user-made one of the same tile size, from the Query window's Replace button or
from the Building Replacement Manager; every building of that kind in the city changes. Filters by type
(Residential, Commercial, Industrial, Opportunity, Reward) and by size (1 x 1 to 5 x 5). A replaced building's
Query window has a pale yellow background and the architect's name. The set is saved with the city. Nothing here
touches the simulation.

### City Departments: Finance (pp. 86 to 93)

- **Debt**: a city can carry some. Too deep and the Sims look for a new mayor; the adviser warns first. With no
  money, nothing can be built or zoned, and a line being dragged is cancelled. (p. 87) [rule]
- **What goes on being charged** with no money: the departments' budgets, ordinances, and deals to buy power,
  water or garbage disposal. The text says each month. (p. 87)
- **Tax** is the main income, by residential, commercial and industrial. A lower rate raises that zone's demand, a
  higher one lowers it; demand has other causes too. Either move can raise or lower income. (p. 88) [rule]
- **The tax formula**, as printed: tax rate x population of the sector x average land value x a constant. (p. 88)
  **[rule, the only formula in the manual]**
- **Six department budgets**, each with an optimum that changes as the city changes. Over the optimum is waste;
  under it the department works less well and may strike. Police (stations and jails), Fire, Roads (roads and
  highways), Mass Transit (rail and subway track and stations, bus stops, crews), Healthcare (hospitals), Education
  (schools and colleges). (pp. 88 to 89)
- **Budget window**: two faces, Expenditures and Income. The optimum is the pale blue marker on each slider.
  Buttons open Ordinances, Neighbor Deals, Loans (and Business Deals on the income side). End of year funds in
  black means the year makes money, in red that it loses. (pp. 89 to 90)
- **Neighbour deals**: selling brings a payment each month; buying costs a charge each month. **Business deals**:
  a petitioner's building pays a sum each month for as long as it stands, and brings crime or pollution. (p. 90)
- **Loans**: see the numbers table. A payment a year for ten years. (p. 91)
- **Disaster relief** after a catastrophe; a well prepared mayor gets more. (p. 91)
- **Ordinances** mostly cost a sum each month, usually by population; a few bring income. A neighbour deal can be
  ended without the penalty when the neighbour comes to renegotiate. (p. 92)

### City Departments: Transportation (pp. 93 to 97)

- **Sims will walk only so far**, and nothing fills without a way to get around. (p. 93) [rule]
- **Sims prefer their cars.** Plentiful roads bring more Sims to a small city; a big one on roads alone chokes.
  Mass transit takes cars off the road and cuts air pollution, if it is convenient. Some ordinances push Sims
  toward transit. (p. 94)
- **When traffic is bad, Sims will not travel as far**, so a city on roads alone stays small and congested; with
  less traffic they travel further and the city can spread. (p. 123) [rule]
- **Roads** are two lanes. **Highways** are elevated and carry more, further. A highway built over a road joins it
  only through an on-ramp. Crossings are made automatically and can jam when traffic is heavy. (pp. 94 to 95)
- **Bridges**: causeways over short water, suspension bridges over long. Where the banks are not firm enough the
  bridge is refused; raising the land at its ends can help. (p. 95)
- **Bus stops** only where Sims get on. The Query window on a stop gives the Sims using it; on stations and track,
  how well used the trains or subway are. (p. 96)
- **Rail** costs more than roads in time and money and cuts traffic and pollution. (p. 96)
- **The road budget** keeps roads, highways, bridges and tunnels. Without it roads fall apart, the busiest first;
  Sims look for other routes, and if commuting gets too hard they leave. **The mass transit budget**: too low and
  the systems decay and fewer Sims ride; far too low and the workers strike. (pp. 96 to 97) [rule]
- **Connections to neighbours** help industry (exports) and commerce (visiting shoppers), and are needed for
  garbage deals. Any kind to any neighbour. **Seaports and airports count as connections to all neighbours**: a
  seaport for industry, commerce and garbage, but only with a way from the port to the map's edge; an airport for
  industry and commerce only. (p. 97) [rule]

### City Departments: City Planning (pp. 97 to 101)

- **Sims build only on zoned land**, and what they build depends on the zone's type, its density and its land
  value. (p. 98)
- **A usable zone** has power and adequate transport to other zones. Water helps greatly: **light zones can
  develop without water; medium and dense development needs it to last.** Zones develop only when in demand.
  (p. 98) [rule]
- **Residential**: the higher the land value the nicer the buildings. Townhouses in medium zones. (p. 98)
- **Commercial**: demand for it typically rises as a city ages. Light or medium zones are needed for small
  businesses. (p. 98)
- **The zone's density is a ceiling. Land value must be very high for full density to be reached.** (p. 99) [rule]
- **Industrial**: young cities, above all those started in 1900, draw dirty industry, most of all in dense zones.
  Farms come in light zones far from the bustle. With age and education cleaner high-tech industry comes; a city
  started in 2000 is likely to get it from the start. (p. 99) [rule]
- **Airport zones** need power, water and a road nearby, and bring tourists and workers. **Seaport zones** need
  power, water, a road nearby, a shoreline (sea or river) and a way to the map's edge. (p. 99)
- **Landfill zones** decompose slowly and hold an amount set by their size; a full one leaves garbage around the
  city. They need a road. (p. 99)
- **Zoning** costs by the tile, shown while dragging; an area can be zoned over, or de-zoned. (p. 100)
- **Land value**: moved by pollution, crime, convenient access, and what is nearby (a school is good, a toxic
  waste plant is not: "NIMBY" buildings). **As land value changes, the buildings on a zone are replaced.** Rising
  value lets a zone reach higher density. The Query window gives the land value of any building or tile. (p. 101)
  [rule]

### City Departments: Environment (pp. 102 to 105)

- **Garbage** cannot be stopped, only reduced (recycling) and disposed of: landfill, burning, shipping out. With
  nowhere to go it piles up in the city, visibly. High garbage cuts health sharply (shorter lives) and happiness,
  and Sims leave. (pp. 102 to 103) [rule]
- **Landfills** foul the air and sink land value around. They need a road; garbage that cannot reach one is dumped
  in the streets. One cannot be bulldozed; cut its road or rail and it empties itself over time, then de-zone.
  (p. 103)
- **Incinerators** make much air pollution and ash. The Waste to Energy kind burns more and makes power, costs
  more, and is no cleaner. **Both lose efficiency with age**; the Query window gives their capacity. Both need a
  road. (p. 103)
- **Recycling centers** each handle a limited amount, so a big city needs several; they pay for themselves. The
  Trash Presort ordinance raises their efficiency. (p. 104)
- **Garbage deals** need a road, highway, rail or seaport connection. Exporting: the neighbour takes each month
  whatever the city's own landfills and incinerators cannot, for a price by the amount, with a minimum fee even for
  none and a large penalty to cancel. Importing: a fixed amount arrives each month for a payment. (p. 104)
- **Air pollution** is not drawn. It lowers land value and health. The two largest sources are heavy traffic and
  smokestack industry. Trees and parks clean the air a little; so do clean air ordinances. (pp. 104 to 105) [rule]
- **Water pollution** comes mainly from industry. When severe, the water round its source turns brown (p. 105;
  "black" on p. 125). Pumps lose efficiency and health falls. Treatment plants ease minor pollution; the cure is
  cleaner industry. (p. 105) [rule]
- **Pollution in short** (p. 125): industry, power plants, cars and landfills make it; there is air pollution,
  water pollution and, from nuclear plants, radiation. Residential zones near a source are unlikely to develop.
  Factory and landfill waste seeps into the water.

### City Departments: Public Safety (pp. 106 to 111)

- **Crime** lowers land value and makes Sims unhappy. Good police and fire cover **raises** land value. Buildings
  such as casinos draw crime. (p. 106)
- **A police station covers a radius, its precinct. The precinct grows as the police budget is raised.** Outside
  any precinct criminals go free. (p. 107) [rule]
- **Effectiveness** is the chance that a crime inside the precinct ends in an arrest. It is highest in a small
  radius round the station and fades with distance; more funding raises it everywhere in the precinct. **Where
  precincts overlap, effectiveness adds up.** (p. 107) [rule]
- **Under-funded police may strike**, and then few criminals are caught. (p. 107)
- **Jails**: with too few, the police must let new prisoners go, and police effectiveness drops. Sims do not like
  to live near one. (pp. 107 to 108)
- **Lowering crime**: more stations or more budget, jails when needed; high land value goes with low crime; some
  ordinances lower it, some ordinances and buildings raise it. (p. 108)
- **Dispatch**: stations plus one units, placed anywhere at once, a blue marker for police. Police are good against
  riots and useless against other disasters. (p. 108)
- **Fires start at random**, as readily inside cover as outside; inside, they are less likely to do damage
  because the firefighters answer at once. A firebreak can be bulldozed. Disasters cannot be switched off while a
  fire burns. (p. 108) [rule]
- **A fire station covers a radius that grows with the fire budget, up to a limit.** Effectiveness is the chance a
  fire in cover is put out before it does damage; highest near the station, fading with distance, rising with
  funding, adding up where circles overlap. (p. 109) [rule]
- **Flammability**: every building has a rating of its own, shown by the Query window. **The best way to lower a
  building's flammability is water**: a building on a watered tile burns far less readily. Ordinances lower it
  city-wide. (p. 110) [rule]
- **Crop dusters**: up to three, sent to fields; dusting a field the locusts are in destroys the swarm. (p. 110)
- **Disasters** come at random, sometimes with hints on the ticker first. The siren, sounded in time, lessens the
  damage of any disaster; police, fire and crop duster units matter only for riots, fires and locusts. (pp. 110 to
  111)

### City Departments: Health, Education and Aura (pp. 111 to 114)

- **Life expectancy** is 59 in an average city and can be raised to 90. Hospitals are the key: enough of them, easy
  to reach, and above all funded. Under-funding cuts staff and beds; health falls quickly. Long under-funding
  risks a strike, which makes hospitals far less efficient. **Air and water pollution and traffic hold life
  expectancy down** even with good hospitals. Health ordinances help. (p. 112) [rule, two numbers]
- **A hospital's grade** in the Query window: good grades mean longer lives; bad grades mean more funding or more
  hospitals are needed. The number needed follows the population. (p. 126)
- **How Sims learn**: the young learn in classrooms. **Adults only keep what they learned, and it decays** unless
  they have libraries and museums. (p. 112) [rule]
- **Education**: enough schools and colleges that every young Sim has a place. Children who do well pull the whole
  city's average up. Under-funded schools cannot reach even average; very low funding for a long time brings a
  strike, and **what students miss during a strike holds them back for life**. **Libraries and museums cannot
  raise the city's education; they stop adults pulling it down.** High education means less pollution (cleaner
  industry), less crime and happier Sims. (p. 113) [rule]
- **The workforce's EQ** is what counts for industry: high enough, and dirty industry leaves and high-tech comes.
  A longer life means more years of work and a bigger workforce. (p. 68)
- **Aura** is the city's mood, and each neighbourhood has its own. **Raised by** high education, long life, a
  growing economy and desirable buildings such as parks and zoos. **Lowered by** pollution, crime, traffic, too
  many ordinances, high taxes and undesirable buildings such as landfills and prisons. High aura means a high
  approval rating and gifts of buildings. (p. 113) [rule]
- Raising aura: a stadium, an ordinance that cuts pollution, anything that makes an area healthier or gives Sims
  somewhere to unwind. (p. 126)

### City Departments: Utilities (pp. 114 to 120)

- **A building or zone without power for too long is left by its Sims.** Without water they are unhappy but react
  less strongly. Landfills need no power. An unpowered building shows a flashing symbol. (pp. 114 to 115) [rule]
- **How power travels**: every zone and building carries power on. Anything within **five tiles** of a powered
  building or zone is powered, across roads too, so a city can be powered with no lines at all. Lines are for gaps
  wider than five tiles, and for keeping a dirty plant far away. (p. 115) **[number]**
- **Unzoned land carries neither power nor water** (p. 124), but single buildings can be placed on it.
- **Power lines** carry power any distance and also power five tiles to each side along the way. They cross most
  ground and wide water, not ground that is too mountainous. They lower land value; keep them from homes and shops.
  (pp. 115, 126)
- **Plants age and lose output**; the Query window gives current against full capacity. **A plant run over its
  capacity for a while causes blackouts; for months on end, it explodes.** (p. 116) [rule]
- **Blackouts**: when a plant cannot meet demand, **power reaches as far as it can from the plant and stops; the
  buildings furthest from the plant go dark.** Or the grid is broken: a line destroyed, powered land de-zoned, a
  powered building on unzoned land destroyed. (p. 116) [rule]
- **Water**: zones without it never reach full development and are at high risk of fire. A developed zone cut off
  for too long is left by its Sims. (p. 116) [rule]
- **Three pumps, all losing capacity with age.** Pumping station: fresh lakes and rivers, the most water of the
  three, must be very near the water, slowed by water pollution. Water tower: underground springs, anywhere, little
  water, slowed by pollution even more. Desalinization plant: the sea, must be on the coast, less efficient than a
  pumping station, slowed by pollution. All need power. (p. 117) [rule]
- **Pipes** water seven tiles from any part of themselves. They also carry sewage back to the source. (p. 118)
- **Too little water**: a pump gives a fixed amount a month. Water runs out along the pipes from the pump until
  it is used up; land past that point is piped but dry. (p. 118) [rule]
- **Water treatment plants** must be piped into the network to work, and lose efficiency with age. (p. 118)
- **Buying power or water**: needs the connection (a line or a pipe to the border of a neighbour reached by land;
  none can be built across water, so an island city can trade neither). The neighbour supplies whatever the city is
  short of **as measured at the connection point**, so the parts to be served must be joined to it. A monthly
  charge by the amount, a minimum fee, a large penalty to cancel. **Selling**: a fixed amount each month for a
  payment; fail to deliver and the deal ends with a penalty. (pp. 119 to 120)

### Advisor Q&A (pp. 121 to 126)

Rules found only here:

- **Density over time** (p. 123): a new city builds only low-density buildings even on dense zones. **Some
  buildings need a certain city population and a certain land value.** Dense industry appears earlier than dense
  homes or shops. Tall apartments come with population and land value; **skyscrapers in dense commercial zones come
  after the city has a working airport**.
- **Slums** are low land value: crime, pollution, a landfill nearby. (p. 123)
- **Abandonment** (p. 123): Sims leave when **power, water or transport** to the zone is cut. Fix it and they may
  return. They never return to land contaminated by a nuclear explosion.
- **Unzoned land** can take any building from the toolbar; Sims build nothing there. (p. 124)
- **No demand at all** (p. 124): the city has reached a ceiling on what it can sell or on what its Sims can do
  with their free time. **Connections to neighbours** lift the first; **entertainment** lifts the second.
- **Landmarks** are always on offer; rewards are earned. Aliens are drawn to landmarks. (p. 124)
- **Farms** (p. 124): light industrial land away from roads, fairly clean, with low land value. A large light
  industrial zone with roads on fewer than three edges is likely to grow some. Farms are the one thing that grows
  far from a road: the barns must be near one, the fields can spread. As land value or pollution rises, farms turn
  into other light industry, so they are seen in small cities and at the edges of large ones. Farms draw locusts.
- **Tax as a game** (p. 122): raising and lowering taxes to pull Sims in and then squeeze them works for a while
  and then they catch on.
- **Blackouts** (p. 126): check the plants' usage first, then look for a break. **No water** (p. 126): the pumps
  are at their limit, or below their potential because of water pollution or distance from the water.

### Scenario Creator (pp. 155 to 197)

A separate program for writing scenarios as scripts. What it shows about the simulation:

- **The clock has hours and minutes.** A command can be timed to the day, hour and minute ("the 378th day, at
  2:34 p.m."). Two years is 730 days. (pp. 163, 168, 176)
- **What a script can read**, which is a list of the simulation's own totals (pp. 186 to 187): average aura (the
  mayor's rating), average crime, the date, funds, average land value, months elapsed, average pollution of each of
  three kinds (air, water, garbage), population, each of the three tax rates, surplus power, surplus water, total
  debt, average traffic density, counts of structures by kind (generic or specific, in the whole city or within a
  radius of a tile), abandoned buildings, unpowered buildings, unwatered buildings, whether an ordinance is
  enacted, whether a neighbour connection, neighbour deal or business deal is active.
- **Ranges** (p. 196): aura -127 to 127, crime 0 to 255 (0 good), land value 0 to 255 (255 good).
- **Disasters a script can start** (p. 189): earthquake (magnitude 1 to 100), fire (at or near a tile), locusts,
  riot (at or near a tile), space junk, tornado (place, direction, intensity, tiles travelled, speed, premonitions
  on or off), toxic cloud, UFO attack, whirlpool. **Premonitions** are ticker warnings before a disaster; with them
  on, a scripted disaster can start up to eight months after it is called. (p. 197)
- A script can also offer a reward or a business deal, switch neighbour deals and unscripted disasters and business
  deals on and off, fix the speed, move and zoom the view, show ticker lines (critical, notable or trivial
  priority) and pop-up messages.
- Scenarios live in `Cities/Scenarios` under the game's folder. (pp. 169, 193)

### Glossary (pp. 201 to 211)

Mostly the interface's words. Worth keeping: aura is the wellbeing of the city "or a sector therein" (p. 202);
density is the number of Sims or businesses on a tile, and is not set by zoning alone (p. 204); land value is an
assessed value in simoleons (p. 205); there are four neighbouring cities (p. 206); rewards may also follow the time
of year (p. 209); a footprint is a building's tile size (p. 205).

## Where the manual disagrees with itself

| Subject | One place | Another | Which to believe |
|---|---|---|---|
| Airports available | 1930 (p. 47) | 1915 (p. 99) | 1930: `Advisor-Transportation.ini` has it (`INVENTION-NOTES.md`). |
| A loan's total cost | 150% of the loan (p. 91, text) | $30,000 owed on $25,000 borrowed, 120% (p. 91, screenshot) | The screenshot: the game's own `[Bonds] MonthlyPaymentPer1K=10` over ten years is 120% (`PRICES-NOTES.md`). |
| When the departments are paid | "each month" (p. 87) | End of year funds = current funds + the whole year's cash flow (pp. 20, 89, screenshot) | The screenshot, and the longplay: booked by the month, settled at the year's end. |
| How near water a pump must be | within two tiles or it pumps nothing (p. 16) | directly next to it for full capacity (p. 52); "very near" (p. 117) | Both hold: the game gives all of it with water one tile off, a fifth (`WaterPumpDistanceFactor`) two tiles off, nothing further (`WATER-POLLUTION-NOTES.md`). |
| Polluted water's colour | brown (p. 105) | black (p. 125) | Brown: the game's code draws it half-way to PALBASIC's muddy brown, so deep water comes out near black (`WATER-POLLUTION-NOTES.md`). |
| Pipe spacing | waters seven tiles each way (p. 118) | pipes no more than twelve tiles apart for full cover (p. 118) | Seven is stated four times and measured; twelve is advice with a margin. |
| Product name | "Unlimited" throughout | "Web Edition" (pp. 81, 209), "World Edition" (p. 204) | Leftovers from other editions; no meaning. |

## Keyword index

Printed pages. **Bold** is the main entry.

- Abandoned buildings: 39 (reason in Query), **123**, 114, 116
- Advisers: 60, 86, 93, 97, 102, 106, 111, 114
- Ageing (plants, pumps, incinerators, treatment plants): 103, **116**, **117**, 118
- Air pollution: **104**, 125
- Airport: **47**, **99**, 97, 123
- Approval rating: 69, 113, 187
- Aura: 42, 66, **113**, 126, 187, 196, 202
- Blackout: **116**, 126
- Bridges: 48, **95**
- Budget window: 20, 65, **89**
- Bus stops: 49, **96**
- Business deals: **90**, 92
- Charts and graphs: 21, **67 to 69**
- Clean and high-tech industry: 68, **99**, 113, 125
- Commercial zones: 46, **98**
- Connections to neighbours: 48, 62, **97**, 119, 124
- Crime: 42, 66, **106 to 108**, 196
- Crop dusters: 58, **110**
- Data maps and data views: **42**, **66**
- Date and inventions: 38, 51 to 53
- Demand (RCI indicator): 15, 38, 88, **100**, **124**
- Density: 13, 46, **98 to 99**, **123**, 204
- De-zone: 47
- Difficulty: 29
- Disasters: 22, **56 to 59**, **110 to 111**, 189, 197
- Dispatch: 23, 57, **108**, **109**
- Drop shadow (the outline while placing): 12, 44
- Education, EQ: 54, **67**, **112 to 113**
- Farms: 99, **124**
- Fire, fire stations, flammability: 19, 22, 54, **108 to 110**
- Funding and strikes: **88**, 96 to 97, 107, 109, 112, 113
- Garbage: 18, 47, 53, 68, **102 to 104**
- Health, life expectancy: 54, 68, **112**, 126
- Highways and on-ramps: **49**, 94 to 95
- Historical buildings: 39, 53
- Hospitals: 54, **112**, 126
- Incinerators: 53, **103**
- Industrial zones: 46, **99**
- Jails: 54, **107**
- Land value: 15, **101**, 106, 123, 126, 196
- Landfill: 18, **47**, 99, **103**
- Landmarks: **56**, 124
- Landscape tools, terrain: **30 to 32**, **44 to 45**
- Libraries and museums: 55, **113**
- Loans: **91**
- Mass transit: **96**, 97, 122
- Neighbours and deals: **62**, 90, 104, **119 to 120**
- News ticker: **37**
- NIMBY: 101
- Ordinances: **65**, 92, 104, 105, 108, 110, 112
- Parks and recreation: **55**, 105, 113
- Petitioners: **61**
- Pipes: 16 to 17, 52, **118**
- Police: 19, 54, **107 to 108**
- Population, workforce: 38, **68**, 69
- Power, power lines, plants: 14, **51 to 52**, **115 to 116**
- Pumps, water towers, desalinization: 16, 52, **117**
- Query tool: 19, **39 to 40**, 107, 109
- Rail and trains: 49, **96**
- Recycling: 53, **104**
- Residential zones: 46, **98**
- Rewards: **56**, 113, 124, 209
- Roads: 12, 49, **94**, 96
- Schools and colleges: 54 to 55, **113**
- Seaport: **47**, 97, **99**
- Speed: 15, **38**, 56 (disasters), 194 (scenarios)
- Starter towns, real city terrains: 32, 33
- Subway: **50**, 96
- Tax: 21, **88**, 122
- Trees: 32, 45, 105
- Tunnels: **48**, 95
- Underground view: 17, **41 to 42**, 50, **118**
- Water pollution, treatment: 52, **105**, 117, **118**, 125
- Water supply: 16 to 17, **116 to 118**, 126
- Zones, zoning: 13, **45 to 47**, **98 to 100**
