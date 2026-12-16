# Ageing: power plants, pumps and the other buildings that wear out

Power plants, pumps, water towers, desalinization plants, treatment plants, incinerators, Waste to Energy plants
and recycling centers have an age and a lifespan. Power plants and the three water makers give less once their
decline starts and nothing at the end; the garbage buildings' capacity falls the same way
([`GARBAGE-NOTES.md`](GARBAGE-NOTES.md)). A building placed in the port is dated, and the date is saved with the
city the way the game saves it. The Query window shows "Age (Max)" and, under the name, "(Aging)" once the decline
has started and "(Defunct)" at the end ([`../ui/QUERY-WINDOW-NOTES.md`](../ui/QUERY-WINDOW-NOTES.md)). What a plant
that is overworked or exploded leaves is in [`POWER-GRID-NOTES.md`](POWER-GRID-NOTES.md) and
[`RADIATION-NOTES.md`](RADIATION-NOTES.md).

Each section says where it comes from: **the game's files**, **the game's saved cities**, **the video**, or **an
estimate**.

## From the game's files

- **Lifespans**, in the settings inside `Apps/Sys/SYS.PAK`. `SC3PowerLayer.ini` has a section for each plant with
  `MaxLifeSpan` and `DeclineAge` in months and `PercentageVariationInLongevity=15`: coal and oil 70 years with
  decline from 56, gas and microwave 80 from 64, nuclear and fusion 60 from 48, solar 100 from 80, wind 120 from
  96, Waste to Energy 70 from 56 (840 and 672 months). `SC3WaterLayer.ini` has `WaterPumpLife=110`,
  `WaterTowerLife=130`, `DesaltPlantLife=100`, in years, and no decline age. `SC3Tune.ini` has the treatment plant
  (70 years, decline from 64), the incinerator (80 from 64) and the recycling center (75 from 67.5).

## A building's record in a saved city

After the six numbers every building's record starts with, what follows depends on the bits of its flags word:

| Flag | What follows |
|---|---|
| `00200000` | a name: a length and the text |
| `00400000` | **the year it was built and the day of that year**, two numbers |
| (always) | the state word |
| `00800000` | **a list of the building's own figures**: a count, then pairs of key and value |
| `01000000` | a list of texts: a count, then key, length and text (a stadium's team name is key `43530181`) |
| `02000000` | a list of pairs with fractions in them (a hospital has one) |

Only the city's own buildings carry a date: plants, pumps, schools, landmarks and so on (flags `68500000`, or
`68d00000` with figures). Homes, shops and factories do not. The game dates its own buildings to the day, which
is what makes "Age" possible. The figures by kind of building:

| Building | Keys | What they hold |
|---|---|---|
| Power plants, Waste to Energy | `2351faf8` to `2351fafb` | `faf8` the months overworked, `faf9` the plant's lifespan in months, `fafa` the month its decline starts (four fifths of the lifespan), `fafb` given up on ([`POWER-GRID-NOTES.md`](POWER-GRID-NOTES.md)) |
| Pump, tower, desalinization | `8351fdf3` to `8351fdf6` | `fdf3` low half the maximum capacity, high half the current one; `fdf4` low half the usage, high half a kind (3 pump, 2 tower, 5 desalinization); one flag says how the pump stands to its water ([`WATER-POLLUTION-NOTES.md`](WATER-POLLUTION-NOTES.md)) |
| Water treatment | `0351d624` to `0351d627` | [`WATER-POLLUTION-NOTES.md`](WATER-POLLUTION-NOTES.md) |
| Recycling center | `4352c330`, `4352c331` | 45 and 50,000: its percentage and the people it serves |
| Incinerator | `e352c57c` to `e352c57e` | its daily 1,500, what it has taken this month, 45,000 ([`GARBAGE-NOTES.md`](GARBAGE-NOTES.md)) |
| Police, fire, school, hospital, college, library, museum, jail | their own two or three keys | [`BUDGET-DEPARTMENTS-NOTES.md`](BUDGET-DEPARTMENTS-NOTES.md), "What a station keeps" |
| Bus, rail and subway stations | `6352cccf`, `6352ccd0` | not read |

## From the game's saved cities

- **A plant's lifespan is rolled when it is built and saved with it**, which is why two coal plants differ.
- **The pumps' current capacity** is often lower than age alone explains (London's pumps of 20 years give 300 of
  1,500). London's pumps stand two tiles from the Thames, and a pump two tiles from its water gives a fifth;
  pollution in the water lowers it too. Both are built: [`WATER-POLLUTION-NOTES.md`](WATER-POLLUTION-NOTES.md).

## From the video

- Output falls in a straight line from the age the decline starts to nothing at the end of the life. A coal plant
  61 years into a life of 63 gives 981 of 6,000; one 54 into 67 gives 5,667; a microwave plant 57 into 69 gives
  12,145 of 14,000: the three fit the straight line to within 3% of their full output. A pump of 69 gives 1,109 of
  1,500 and pumps of 55 give 1,491 and 1,489.
- "(Aging)" is under the name once the decline has started.
- Every pump's maximum is 110 years; plants of one kind differ (coal 77, 63, 67; oil 79, 61, 74).

## What it does to the game's own cities

With old pumps giving less, four of the 36 piped cities want more water than their pumps give when they are
opened: Madrid and its scenario Rags to Riches (75% of what is wanted), Moscow and Criminalville (98%). In Madrid's
file every tower's saved usage equals its saved capacity, so the game's own Madrid is at its limit too. Their dense
buildings furthest along the pipes lose water and stand abandoned until pumps are added or replaced.
`checkwater.mjs` counts these four apart.

## Estimates

- **A pump, tower or desalinization plant starts its decline at half its life** (`PUMP_DECLINE` in `sim/rules.js`).
  The files give no decline age for them; the 69-year-old pump's 1,109 fits a straight line from 55 years (which
  gives 1,118), and pumps of 55 are still at 1,490.
- **A plant built in the port gets a lifespan within the game's 15% of the setting**, fixed by where it stands and
  its number. The game presumably rolls dice. A power plant built here has its four figures written as the game
  keeps them, so its life is saved with it; the other kinds are worked out again from the setting.
- **A building read from a file with no date** keeps its record byte for byte and is dated when the city is opened;
  that date is not saved.

## How it is put together

- `src/sim/tuning.js`: `tuning.span`, the lifespans by family (`{ life, decline, vary }` in months).
- `src/sim/sim.js`: `span(building)` (a saved plant's own figures, else the setting moved within its
  variation), `age(building)` (from the saved year and day, or the day the port first saw it), `dateNew(building)`
  (dates a new building and sets flag `00400000`), `vigour(building)` (1 until the decline, then a straight line
  to 0).
- `src/city/city.js` reads and writes a building's year and day (`b.year`, `b.yday`), figures (`b.props`) and
  texts (`b.texts`).

## Checked

`node checks/checkquery.mjs`, its second part: in a new town a pump and a coal plant are dated, the dates are
saved and read back, the pump gives 1,500, 1,500, 1,118 and 0 at 0, 55, 69 and 110 years, and the plant 6,000
until four fifths of its life (within 15% of 70 years), half of that half way down, and nothing at the end, with
"(Aging)" after its decline starts. Over the 59 cities no plant or pump gives more than it was built to, and those
past their decline give less and are marked.
