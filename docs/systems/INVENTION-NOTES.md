# Inventions by the year

In the game the power, water and garbage menus and the subway, bus stop, airport and highway tools come with the
years (item 5 of `docs/reviews/LONGPLAYS-NOTES.md`, contradiction 9 of `docs/reviews/MANUAL-NOTES.md`). This is
the game's rule as `SIMADV.DLL` has it, the years from its settings, what the longplays show, what the port does
(`src/sim/advisers/inventions.js`) and what is an estimate.

## The years

Three advisers keep a list each. The years are read from their settings files, not written into the code.

| Adviser | File, section | Kind | Thing | Year |
|---|---|---|---|---|
| Utilities | `Advisor-Utilities.ini [POWER_BUILDINGS]` | 12111, 12112 | Coal, oil power plant | 0 (from the start) |
| | | 12113 | Gas power plant | 1955 |
| | | 12115 | Nuclear power plant | 1965 |
| | | 12118 | Wind power plant | 1980 |
| | | 12117 | Solar power plant | 1990 |
| | | 12114 | Microwave power plant | 2020 |
| | | 12116 | Fusion power plant | 2050 |
| | `[WATER_BUILDINGS]` | 12810, 12840 | Pump, water tower | 0 |
| | | 12820 | Water treatment plant | 1935 |
| | | 12830 | Desalinization plant | 1960 |
| Environment | `Advisor-Environment.ini [GARBAGE_BUILDINGS]` | 12851 | Recycling center | 1970 |
| | | 12852 | Incinerator | 1920 |
| | | 12853 | Waste to Energy | 2000 |
| Transportation | `Advisor-Transportation.ini [TRANSPORTATION_ADVANCEMENTS]` | `SUBWAY_AVAILABLE` | Subway (tube, both stations) | 1910 |
| | | `BUS_STATION_AVAILABLE` | Bus stop (12210) | 1920 |
| | | `AIRPORT_AVAILABLE` | Airport zone | 1930 |
| | | `HIGHWAY_AVAILABLE` | Highway and on-ramps | 1940 |

A line of the first two files reads `12113=GasPlant;1955;31`: the kind, a name, the year and the adviser's message
for it. The transportation adviser's own defaults, used when the file has no year, are the same four years (set at
`0x10015768`: 0x776, 0x780, 0x78a, 0x794). Each of its years enables menu items by their ids (`MenuItem.INI`): the
subway's three (0x10004201, 0x10004202, 0x10004009), the bus stop (0x10004004), the airport zone (0x10003006), and
the highway (0x10004301) with its on-ramps (0x10004302), through message 0x25f0a92.

The manual's table has the same years except the subway, which it puts at 1912 (`MANUAL-NOTES.md`). The files win.

## What the game does (SIMADV.DLL)

1. **Opening or starting a city.** Each adviser makes everything on its list whose year is not after the city's year
   available at once, with no message: utilities `0x1001a3ec` (called from `0x1001872a`), environment `0x10010f37`,
   transportation `0x10017528`.
2. **Each look after that.** The adviser draws a number under 100. Only on a draw under 10 does it go on: it takes
   the **first** thing on its list whose year has come and that it does not have yet, makes it available, and gives
   its message. Utilities `0x1001a4ae` (the draw at `0x1001a4e1`) looks at the power list (`+0xa4`) before the water
   list (`+0xa8`), so a due power plant holds back a due water building; environment `0x10010fc9`; transportation
   `0x1001725d`. At most one thing a look from each adviser.
3. **The menus.** The power, water and garbage menus list only what is available (`0x1001c69c`, `0x1001c7d5`, near
   `0x100115a9`). Each has a switch that lists everything whatever the year (settings `0xc2fa8e82` power,
   `0x42fa93fe` water, `0xc2faa2f5` garbage): the cheats "power to the masses", "water in the desert" and "garbage
   in, garbage out" (`docs/ui/CHEATS-NOTES.md`).
4. **The Nuclear Free Zone.** While that ordinance (`0xe0d0722e`) is in force the power menu leaves out the nuclear
   plant (kind 12115, `0x2f53`) at `0x1001c69c`. This answers the Longplay #3 question of why the menus of 2049, 2070
   and 2102 have no nuclear plant though 1992's had.

## The starter towns

Riverfront has windmills standing; opened in 1900 it would offer only coal and oil. The menu rule is right; the
starter town's year is not 1900.

- **A thing standing does not make its kind available.** The power list is touched in four places only: where it is
  read, at opening (by the year), at the look, and by the menu. Nothing looks at what is built.
- **A starter town has a year of its own.** The simulator's record in every city file (entry `617e198d`, number 4001,
  read at `SIMCITY.DLL 0x1000351e`) ends with the day of the year, the year, a number, the year the city began and
  three switches, and the game sets its clock from the first two (`0x1000546b`). The ten starter towns' records say
  day 1 of 1900 for seven of them, 1950 for Suburbia and 2000 for Riverfront and Transitville.
- **The player is not asked for it.** After a starter town or a terrain is loaded the game takes the city's name, the
  mayor's name, the difficulty, the funds or the loan, disasters and auto budget from the New City choices, but the
  year only for a terrain (`SIMINIT.DLL 0x10009074`: the year goes to the clock only in the terrain's mode,
  `0x23172af2`; the rest also in the starter town's, `0x63172b74`).
- **It fits what stands.** With those years nothing in any of the ten towns is ahead of its invention: Suburbia's 13
  bus stops (1920) in 1950, Transitville's subway (1910), wind and solar plants in 2000, Riverfront's 18 wind and 3
  solar plants in 2000. Opened in 1900, three of the ten would hold things not yet invented.

### Every other city and scenario

The same record is the date in every file, and every city and scenario opens in its year with what that year has
invented:

- **The clock is set from the record and from nothing else.** The simulator's day is written in four places only:
  when it is made, by the two routines that set a date, and when a new city takes the year of the New City choices.
  The three lists after the funds are not it: their first day is today in most files, but an earlier day in 16 of the
  28 cities and scenarios, never a later one.
- **The Load window agrees.** The record that window shows (`62f42635`) has the same day and year as the simulator's
  in all 28 files, and Berlin's "2/9/2067" on film is day 40 of 2067; the lists say 1/3/2067.
- **The record against the lists' first day** (the lists' date, then the record's). Cities: Berlin 1/3 to 2/9/2067,
  Craterville 9/3 to 10/6/1933, Frankfurt 7/31/2047 to 10/13/2054, London 1/14 to 5/20/1991, Madrid 5/22 to
  11/14/2076, Seoul 1/1/1950 to 1/3/1999. Scenarios: A Better Betterfeld 2035 to 1/5/2072, Criminalville 9/6 to
  12/6/2065, Fall of the Wall as Berlin, Frankfurtfest 2047 to 1/4/2055, Lord of the Locusts 9/1/1954 to 4/5/1955,
  Rags To Riches as Madrid, Seoul World Cup as Seoul, Separation Anxiety 1953 to 1/4/1990, the Sea and Air tutorial
  2000 to 2/3/2015 and the Transportation one to 11/19/2011. A scenario's record holds its date, not its deadline
  year.
- **What that unlocks.** Seoul in 1999 has everything up to solar power (in 1950 it would have coal, oil, the subway,
  the bus stop, the airport, the highway, the incinerator and water treatment only). Frankfurt in 2054 has fusion
  power. Lord of the Locusts in 1955 has the gas plant.
- **What still stands ahead of its year** is Maxis's own doing and the game would not offer it either: Craterville in
  1933 (wind, solar, nuclear, microwave, recycling), fusion plants in London (1991), Madison (2032) and Seoul (1999),
  Seoul's Waste to Energy (2000) a year early, and Separation Anxiety in 1990 (microwave, fusion, Waste to Energy). A
  thing standing does not put its kind on the menu.
- **The year has leap years** (the game's date routine is the usual one, `SIMCITY.DLL 0x10009511`, and the Load
  window's library has its own copy at `0x10024ad3`), so Farmsville's day 137 of 1904 is 5/16, as the city opens, and
  the port's Load window says so.

The port: `City.day` is the record's day of the year and year in every file, and is written back, so a saved starter
town keeps its date. The three lists are written too, and a later day in them than the record's is taken as today
(older saves of the port kept their date there only). `checkinventions` sections 8 and 9 hold the starter towns'
years, that nothing standing in one is ahead of its year, Riverfront's menu, that all 28 cities and scenarios open on
the date their Load window record shows, and Seoul's, Frankfurt's and Lord of the Locusts' menus.

Not done: what the three lists are. A save by the port does not bring the Load window's record (population, funds,
date) up to date, but for a new city's, which is written anew (`city/city-writing.js`), so that window shows a city
saved by the port as it was when the game last saved it.

## What the longplays show

At 10 in 100 a look, a thing comes on average ten looks after its year begins. The headlines agree with a look a
month: Longplay #1 has "Incinerator Invented" in April 1921; Longplay #3's headlines (the table in
`LONGPLAYS-NOTES.md` 1.2) run from a few months to four years after each year: the subway in winter 1910 to 1911,
gas in March 1957, nuclear in autumn 1969, fusion in December 2050. The long nuclear wait fits the first-on-the-list
rule: the power plants before it (gas) and the water buildings behind it share one draw.

Maxis's saved showcase cities (Craterville, Seoul, London and others) have plants built before their years. They were
made with the switches on, so they say nothing about the rule.

## What the port does

- `sim/advisers/inventions.js` reads the three lists, marks what is due when a city is opened or begun, and makes the
  advisers' monthly look with its own random stream (so the rest of the simulation's draws are untouched). A month's
  inventions come back from `sim.step()` as `out.invented`.
- `sim.whyNotInvented(kind or tool)` gives the reason or null. The editor asks it through `editor.invented` (set by
  the Sim; `editor.notYet()`), so with no Sim nothing is held back.
- Held back until invented: every building on the three lists (`whyNotBuild`), the bus stop and both subway stations,
  the subway tube (`planLine`), the airport zone (`zone()` lays nothing; the preview says why), the highway
  (`planHighway`, highway tunnels) and on-ramps (`planRamp`). The nuclear plant also while the Nuclear Free Zone is
  in force.
- The game page greys the tool (`game/frame/tools.js`), as the game leaves it off the menu, and enables it in the month
  it comes (`refreshToolbar`). The viewer's Building list keeps the row and marks it "Not invented" or, for the nuclear
  plant, "Banned", with the reason on hover (`ui/picker.js`).
- The clock's note line shows "Invented: the Gas Power Plant can now be built" in the month it comes.
- `?invented` on either page (and `{ invented: true }` for a `Sim`) makes everything available, as the game's
  switches do. Tests that build later things in an early city use it.
- `checks/checkinventions.mjs` checks all of this.

## Estimates

- **How often an adviser looks.** Settled: once a month, as in the port. Each adviser hands the framework two
  manipulators when it starts (`0x100042ef`/`0x100042fe` for one, `0x100183d9`/`0x100183e8` for the Utilities
  adviser): one of kind 3 (weekly), whose callback is the adviser's update (slot `0x48`, for Utilities `0x10019ae6`),
  and one of kind 4 (monthly), whose callback (`0x1000f058`, shared by all seven) sets the flag that update looks
  for. So the look runs at the first week of each month.
- **The words.** On the viewer the clock's note line gives one plain sentence instead of the adviser's words. The
  game page shows the adviser's green headline on the ticker and, on a click, the adviser's window with the message
  (`docs/ui/ADVISER-TICKER-NOTES.md`).
- **Saved cities.** What a saved city has already been given is not read from the file: on opening, everything due by
  its year is available, as the game itself does for a city it opens (step 1), so the two agree.

## Not built

- On the viewer, the advisers' windows and the ticker's headlines (the game page has them:
  `docs/ui/ADVISER-TICKER-NOTES.md`).
- The Spaceport's year (`Advisor-CityPlanner.ini`), which belongs to the rewards (`REWARDS-NOTES.md`).
