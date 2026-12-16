# The round trip: what a city file keeps

The round trip is a city saved by the port, opened in SimCity 3000, played, saved there and opened in the port
again. This note says what the port keeps in a city file beyond the map, in the game's own records, and the checks
that need no game:

1. a city played here, saved and opened again comes back with nothing lost that the port reads;
2. the files the port writes keep the shape of the game's own files.

`checks/checkroundtrip.mjs` is the check (about 16 s). The game itself is needed for the last step, which is to
open a port file in SimCity 3000 (the end of this note).

## What a city keeps

| What | Where the game keeps it | Read from | Port |
| --- | --- | --- | --- |
| **The petitioners' queue**: every petition, answered or waiting | Record type 0x206c6e7c, group 0x02619041, instance 0 | SIMADV save 0x1001e98d, 0x1002427b, 0x10024430, 0x1002a175; load 0x10024316, 0x1002455d | `city/petition-queue.js`, `sim/advisers/petitioners.js` |
| **Police and fire strikes**: on strike or not, and the days | Groups 0x00abf2ec (police), 0xa0f42214 (fire), 34 bytes each | SIMSERV, every bundled city | `city/service-strikes.js`, `sim/services/police.js` |
| **The litter flag** on a filler | Bit 0x100 of the building's st word (+0x1c, the word Historical's 0x200 is in) | SIMRCI 0x100182cd sets it | `sim/utilities/garbage.js` |
| **A power plant's four figures** on a plant built here | Keys 0x2351faf8 (months overworked), faf9 (lifespan in months), fafa (month its decline starts), fafb (given up on) | Every plant in the bundled cities carries them; `RADIATION-NOTES.md`, `QUERY-WINDOW-NOTES.md` | `sim/sim.js` (`dateNew`) |
| **The list of records in a new city** | The 8-byte head (count, where the list starts) and the list at the end | Every bundled file | `city/new-city.js` (`withDirectory`) |

A plant's figures are whole months, as in the game's files, so a plant built here declines from four fifths of its
life rounded to the month (`checkquery` allows that half month).

A city opens with the petitioners it had waiting, as the game's does, so the viewer's petition box can be on show
from the first moment. It follows the bar when the bar wraps into more rows, so it never covers the bar's buttons.

`app/save-aside.js` gathers what the simulation holds (the queue, the strike days, the taxes and funding, the rewards
seen, the advisers' topics) into the city just before the page writes it.

### The petitioners' queue

The record starts `01 00 02 00 EF BE AD DE`, then u32 1, u32 the number of petitions, u32 1, u32 1. Each petition is:

- u32 its number, u32 an argument, u32 the handle of its window at the door (made again by the game on load), u32 0;
- u8 0, u8 its life, u8 its age, u8 flags (1 answered, 2 kept, 4 timed, 8 wanted);
- u32 the number of names, then each name: u32 kind, text (u32 length and the letters), u32 first, u32 second, u32
  value.

On load the game marks every petition wanted and puts the ones not answered back at the door. The port does the
same, so an ordinance petition answered before saving does not come again.

A neighbour deal's petition carries the deal in its argument, one number per kind of deal (0x83248fd7, 0x63248ea7,
0x232493d6, 0xc3249313, 0x63249696, 0x232494cf, in the port's order of kinds). Its names are what the window prints:

- buying (kinds 0, 2, 4): %Y% the rate, %W% the least, %Z% the penalty;
- selling (1, 3, 5): %Y% the monthly amount, %X% the size (a tenth of it for kind 5), %Z% the penalty.

An offer's names are worked out from the offer. A complaint's names are what they were when it was filed (London's
0xc3 does not match its deal today), so a complaint read from a file keeps them.

### Strikes

Byte 9 of the 34-byte record is 1 while the department is on strike. The u32 at 10 is the days. The game keeps the
days after a strike ends: Berlin's police show 801 with the strike off. The port writes the days only while on strike
and leaves the old count otherwise. A strike read back carries on from the days the file gives, and ends by the
game's rule (over 800 days for the police, 700 for fire, or funding back at 100%).

### The list of records in a new city

The game's loader goes through the list of records at the end of the file to find every record, so a city without a
right list very probably cannot be opened in the game (the port finds records its own way and would not notice). A
city made with Start New City is written with the 8-byte head and a list that follows the map: each record in the list
moves with the object it sits in. Most begin an object. Seven groups sit inside one, measured from the object's end
or start (`INNER_RECORDS` in `new-city.js`), read from the game's terrains of 192 and 256 tiles, which agree in every
case. A record anywhere else stops the city being made rather than writing a wrong list. A city file that lacks the
list keeps without it: saving it again does not add one.

## The checks

`checkroundtrip.mjs`:

1. **The queue in every file.** 59 files, 732 petitions written back byte for byte (handles aside); the 21 neighbour
   offers have the game's argument and the names worked out here.
2. **Strikes in every file.** Both records found in 14 cities, Berlin's 801 days, written and read back.
3. **Play, save, open again.** Farmsville, Craterville, Madison and Berlin, each with a coal plant built, three
   petitions filed (one answered), a police strike, a tax change, the smoke ordinance and a loan, played 62 days,
   saved as the page saves and opened again. Everything the port reads must be as it was. Saving the reopened city
   again must give the same bytes, but for the advisers' heard topics and the petitions' wanted flags, which the
   game too marks afresh on opening.
   - 3b. Litter: Farmsville with a full landfill; 515 of 1894 fillers carry the flag, and the file keeps it.
   - 3c. A new city: at 192 tiles its 53 records stand where Bonn's own terrain of 192 tiles has them; a city of 128
     tiles keeps its petition and its fire strike through a save.
4. **The shape of every file**, the game's 64 and every file written in 3: the container's entries in order and
   within the file; the packed lengths (chunk +12 and +20 = length − 20, +16 the unpacked length); the list of
   records sorted as the game sorts it and as long as the head says; the first record at 8; every record whose
   layout the port knows read whole.

## Estimates

- The argument of a petition that is not a neighbour deal: written as 0 for petitions filed here. The bundled files
  use numbers whose meaning is not read; those read from a file are kept.
- Kind 1's names are taken to be those of water (the same window). No file has one.
- The waste-to-energy plant's further keys (0xa352179a to c) are not given to one built here.
- Buildings of other families built here carry no figures of their own (schools' efficiency, jails' inmates,
  stations' radius). The port works them out each month; the game may expect them.
- Transit strikes are the port's own estimate and are not saved (no record known).

## Not saved, on purpose

- **Fires burning.** The game keeps them in SIMDSTR records (0x621cda33) tied to the objects on the map, and no
  bundled city has one to read. Writing one wrong could stop the game opening the city. A fire is out when a city is
  opened again.
- **The preferences.** The game keeps them for the program, not in a city (`PREFERENCES-NOTES.md`). The page keeps
  them in the browser.

## What still needs the game

- Open a city saved by the port in SimCity 3000: a city from the game played here, and a new city made here. If it
  opens, play a month, save there and open that file in the port.
- Check in the game that a waiting petitioner comes back after a load, and that a strike carries on.
- See whether a plant or school built here behaves the same as one built in the game after a load.
