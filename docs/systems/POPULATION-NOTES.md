# The population on the bar

The population on the bar is the game's own figure from `SIMRCI.DLL`: the residents valve's supply, counted once a
month. This note gives the game's rule and what the saved cities show, what the port does, and why the game's figure
"breathes", falling by a quarter or more every year or so in the longplays (`LONGPLAYS-NOTES.md` 2.7,
`LONGPLAYS-NOTES.md` 2.7).

## What the game does

1. **The figure.** The residential layer's `GetPopulation` (`SIMRCI.DLL` `0x10025199`, slot 30 of
   `cISC3ResidentialLayer`) asks the valve layer for its residents valve's figure. That is the valve layer's slot 10
   (`+0x28`), last month's supply of valve 3000. The bar, the residents graph (`0x10024347`, its first call) and the
   budget's tax table all read it.
2. **How the valve is filled** (`0x1002f5af`, the valve layer's manipulator, which every agent type gets on the
   clock's monthly tier: `GetManipulator` `0x1002f218` gives code 4).
   - For each building the manipulator first asks its state (interface `0xe0faadc7`, slot `+0x4c`). It counts the
     building only when the answer is 1, occupied.
   - It then adds `SC3ValveLayer.ini`'s supply for the building's family, times the building's two sides, to the
     building's valves.
   - So every occupied building with a residents figure counts, whatever its zone. That includes the Military Base:
     four pieces of 5 by 5 at 20 residents a tile, 2,000 soldiers.
3. **The month.** The valve layer's `EndOfMonth` (`0x1002efe8`) closes each valve's month. The supply it added up
   becomes "last month's" and the count starts again from nothing. So the figure on the bar moves once a month and
   stands still in between, whatever is built or knocked down.

## What the saved cities show

- **The record a file shows** in the Load window (`formats/city-preview.js`) holds the population. In all 25 saved
  cities and scenarios whose valves have run, it is exactly the saved residents valve's supply. Every file also keeps
  this month's count at 0, even ones saved on the 29th, so the month's count is made in one go.
- **Counted from the buildings**, the month's figure is the game's to 0.5% in 8 of the 11 files saved in a month's
  first week, and to 3.5% in all of them. The rest is what changed between the month's count and the save: a file
  saved on the 1st may have been saved before that day's count.
- **Today's homes are not the figure.** A count of the residents of today's occupied homes leaves out the Military
  Base and is not last month's. Madrid was saved on 22 May with many homes being rebuilt. The game shows 1,176,537
  people there; today's homes hold 1,087,920.
- **The tax table.** Read at this figure, the table gives the game's own tax figures in 72 of the 75 saved valves.
  Read at today's homes, it gives 67. `checkdemand`'s tax rates read back match in 63 of 66.

## What the port does

- `sim/growth/demand.js` `population()`: the residents valve's supply as the last month added it up (`valveFlows()`,
  which counts every occupied building with a residents figure, the Military Base among them). A city whose valves have
  never run, such as a new city or a starter town, is counted from its homes until its first month.
- The bar (`sim.shown`) is `population()`. It is read when a city opens and on the first of each month.
- The tax table (`taxOf`, `keptTaxRates`, `evenTax` in the budget window) reads `population()`.
- `stats.pop` is today's residents in occupied homes. Everything else that sizes the city by its people still reads
  it: the residents by age, garbage, land value's centre, the neighbours. Whether the game reads `GetPopulation`
  there too was not followed.
- `checks/checkpopulation.mjs` checks all of this.

## The dips

The counting cannot make the dips. The figure is the people in occupied buildings, counted once a month. It falls
only when homes stop being occupied: they are abandoned, or knocked down to be built afresh and under construction
until finished. Both belong to the zone developers (`ZONE-DEVELOPER-NOTES.md`), which follow the game's rules. The
dips are a cycle of homes against jobs that those rules make on their own.

**What the video shows.** In the first longplay's opening years (part 1) the three demand bars were read every second
beside the population. Before each of the six dips of 1901 to 1908 the residential bar climbs high, drops to nothing,
stands below nothing for three to five months while the town loses 5% to 10% a month, and comes back to nothing. The
big fall, 34% to 56% in one month, comes at the second monthly count after that (January 1902, April 1903, June 1904,
June 1905, October 1906, December 1907). The industrial bar is the mirror image. Two frames ten seconds apart (7:56
and 8:06) show the blocks as rubble and then as lawns and building sites.

**Why.** Three rules, one after another, in the game and the port:

1. **Homes outrun jobs.** Homes are asked for at two residents a job. A block rebuilt denser once it has water adds
   homes faster than the shops and industry add jobs, and the bar comes down.
2. **Below nothing, homes empty.** The developer's rule (c) abandons up to the bar's worth of homes a pass.
3. **Back above nothing, the emptied blocks are built afresh.** An abandoned medium home cannot simply be moved back
   into. The picker of a new lot's class (`SIMRCI.DLL` `0x100295dc`) takes a class only when its lowest land value is
   above the best so far, so on land worth 75 or less it picks the light class and never the medium one. Another
   class means the lot is built afresh, and the test of the ground for the new lot (`0x10033368`) lets it take every
   neighbour of the old class, occupied ones too. Whole blocks go at once, and the count falls until they are
   finished.

On land worth 77 or more the picker gives the denser class, the same class moves back in and no block is lost. That
is why the dips shrink as a city grows richer: a quarter to two thirds of an early town, 4% to 12% from 60,000
people.

**The port does the same.** A new town of medium zones with water (sixteen blocks, most of them homes, on the Bonn
terrain), run for nine years eleven times over, loses 15% or more of its people in a month three to seven times (five
in the middle run), most often 11 to 15 months apart, by 15% to 58%, and every time after its residential bar has
stood below nothing. The video's early town does it every 12 to 15 months. `checks/checkpopulation.mjs` section 5
holds this.

`checksim`'s town, which has light zones and no water, falls about every four years: without the denser rebuild the
cycle is slow. Farmsville, run for 12 years, moves by 3% to 9% from month to month and falls by 21% and 24% when the
bar comes down to nothing.

**Still open: big cities.** In the first longplay at 300,000 people (part 15, 2008 to 2011) the residential bar
stands at its ceiling but for two spells, and the falls are small; one of them (8% in two counts, late 2010, made
good the month after) is not this cycle and was not explained. The port's Madison, Sacramento and Frankfurt, run for
8 to 12 years, fall by 3% to 8% in a month once in 2.5 to 12 years. The two are not like for like, since nobody zones
in the port's runs.

## Estimates

- **The state question.** Interface `0xe0faadc7`'s slot `+0x4c` is read as the building's state, where 1 is occupied.
  Every saved city agrees: their abandoned homes and homes under construction (London has 87,600 people's worth
  abandoned) are not in the figure.
- **The two sides.** The manipulator multiplies by two bytes of the building (its slots `+0xd8` and `+0xd4`). They
  are taken to be its width and depth, which every saved city bears out.
