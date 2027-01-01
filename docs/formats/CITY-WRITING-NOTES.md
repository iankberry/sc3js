# Writing a city file

The port saves a city in the game's own format, so that the file can go back to SimCity 3000 and to the port. The
code is `src/city/city-writing.js` (`serialize`, `joinRecords`, `toFile`, methods of `City`) and
`src/city/city-records.js` (a new building's record). The layout it writes is the one
[`SAVED-CITY-NOTES.md`](SAVED-CITY-NOTES.md) describes. The viewer's **Save city** downloads the result as
`<name> (edited).sc3`, which "Open city file" reads back.

## The container

`toFile` keeps the file's directory and its slots (1,024 of 20 bytes in the game's files, so the data starts at
offset 20,484) and lays the entries end to end in their original order. Only the big chunk changes size in an
ordinary save, so every later entry's offset moves. Entries the port adds where a file has none (the record of
replaced buildings, a scenario in progress, the record of what the port does beyond the game) take new rows of the
directory. The simulator's record (`617E198D`) is written with the day and the year; the Load window's record
(`62F42635`) is rewritten with the city's figures and map; the add-on sets record is rewritten when the sets
change.

## The big chunk

`u32 0x67, u32 4, "0.90", u32 packed length + 4, u32 unpacked length, u32 packed length + 4` (the first 12 bytes
copied from the file), then the RefPack stream ([`IXF-REFPACK-NOTES.md`](IXF-REFPACK-NOTES.md)). All three sizes are
written anew. The unpacked length here is the whole of it, also where the stream's own three bytes are too few
(over 16 MB, a map of 896 tiles or more: [`BIG-MAPS-NOTES.md`](BIG-MAPS-NOTES.md)); the reader goes by it then.

## The unpacked data

`serialize` rebuilds the data as:

1. everything up to and including the building list's 8-byte object header;
2. the building records: a record read from the file is copied byte for byte, with its st word as the building has
   it now and the name typed over in the Query window where there is one; a new one is written as below;
3. an object (version 2) holding `u32 building count, u32 1`;
4. one version-4 list object for each **non-empty** network list (surface, pipes, subway), 8-byte records;
5. a version-4 object `u32 count0, count1, count2, u32 1`;
6. the rest of the original data from the tile grid on. The trees and zones are changed in place there, and so are
   the other layers the simulation keeps where it read them (the budget's sums, strikes, the parade, the residents
   by age, the history, the books, each building's last trip). The neighbours, the City Planner's record, the loans,
   the petitioners' queue and the advisers' lists are written anew where they were.

`joinRecords` then writes the list of records at the end again, so that every record is where the list says, with
the two numbers at the start made again. A file whose list does not hold (none of the game's own) goes out without
one, as it came. What each layer saves is in its own note; `docs/reviews/ROUND-TRIP-NOTES.md` lists what a saved
city keeps and what is left out on purpose.

## A new piece or building

- **A network record**: `u32 pos, u32 0x3000 << 16 | id`.
- **A building record** (`newRecord`, as `SIMGEOM.DLL` 0x1001d611 writes one): `pos, flags, family, class, type, id`,
  the year and day of the year it was built where it has them (flag `0x00400000`), its st word, then its own figures
  where the simulation set any (flag `0x00800000`). flags = `0x68100000 | width | depth << 6` (the value on 96% of
  saved buildings), family = occupant property `0x65`, class = `0x207EDC0E` (98.7%), type = `0x57E`. A building is
  placed with quarter-turn 0 (only 1.5% of saved buildings are turned).
- **Under a placed building** the zone plane gets 22 (civic lot) unless the tile already has the building's own kind
  of zone; bulldozing the building clears the 22. A new network piece clears the zone and any tree under it.

## Checked

- `checks/checksave.mjs`: every bundled file read, written back unchanged and read again comes back byte for
  byte ([`IXF-REFPACK-NOTES.md`](IXF-REFPACK-NOTES.md)).
- `checks/checkedit.mjs`: on every city with room it builds, saves, reads back and undoes to the original bytes
  ([`../systems/BUILD-MODE-NOTES.md`](../systems/BUILD-MODE-NOTES.md)).
- `checks/checkroundtrip.mjs`: a city played here, saved and opened again loses nothing, and the files keep the
  shape of the game's own (`docs/reviews/ROUND-TRIP-NOTES.md`).
- `checks/checkbigmaps.mjs`: the same for maps of 512 to 1,024 tiles ([`BIG-MAPS-NOTES.md`](BIG-MAPS-NOTES.md)).

## Open

A city saved by the port has not yet been opened in the original game. That needs the game itself
(`docs/reviews/ROUND-TRIP-NOTES.md`, "What still needs the game").
