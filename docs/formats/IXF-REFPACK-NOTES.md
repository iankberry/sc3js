# The IXF container and RefPack

Most of the game's files are IXF containers, and most of the large entries in them are RefPack-compressed. The port
reads both with `src/formats/ixf.js` and `src/formats/refpack.js` (plain ES modules with no dependencies that
run in a browser and in Node), and writes RefPack when it saves a city. `tools/ixf.py` and `tools/refpack.py` are the
same readers in Python.

## IXF

Used by `.ixf .dat .sc3 .sct .st3 .snr .bld`.

- Magic `D7 81 C3 80`, then a directory of 20-byte records `type, group, instance, offset, length` (u32 each,
  little-endian). The directory ends at an all-zero record or at the first entry's data, whichever comes first.
- An entry is named by its type, group and instance. A sprite's group is the object id with its zoom and rotation
  ([`SPRITES-NOTES.md`](SPRITES-NOTES.md)); in a city file the type names the part of the simulator the record
  belongs to ([`SAVED-CITY-NOTES.md`](SAVED-CITY-NOTES.md)).
- The game's city files keep 1,024 directory slots, so their data starts at offset 20,484. A file written by the port
  keeps the slots it read ([`CITY-WRITING-NOTES.md`](CITY-WRITING-NOTES.md)).

## RefPack

Electronic Arts' "QFS" compression, signature `10 FB`. Used for sprites, interface pictures and saved cities.

- Header: a flags byte and `FB`; if bit 0 of the flags is set, 3 more bytes follow; then the unpacked size as 3
  bytes, big-endian. Data of 16 MB or more (a city on a map of 896 tiles or more,
  [`BIG-MAPS-NOTES.md`](BIG-MAPS-NOTES.md)) has the low 24 bits of its size there; `refpack` takes the whole size
  from its caller, who reads it beside the data (a city's big chunk keeps it in its head).
- Then control codes, each giving a run of literal bytes and a copy from earlier output:

| First byte | Bytes | Literals | Copy length | Distance |
|---|---|---|---|---|
| `00`-`7F` | 2 | `c & 3` | `((c & 0x1C) >> 2) + 3` | `((c & 0x60) << 3) + b1 + 1` |
| `80`-`BF` | 3 | `b1 >> 6` | `(c & 0x3F) + 4` | `((b1 & 0x3F) << 8) + b2 + 1` |
| `C0`-`DF` | 4 | `c & 3` | `((c & 0x0C) << 6) + b3 + 5` | `((c & 0x10) << 12) + (b1 << 8) + b2 + 1` |
| `E0`-`FB` | 1 | `((c & 0x1F) << 2) + 4` | none | |
| `FC`-`FF` | 1 | `c & 3`, then the stream ends | none | |

## The packer

`refpackCompress` writes the `10 FB` header with a 3-byte size, then matches greedily with short hash chains,
emitting the 2-, 3- and 4-byte copy codes, literal runs and the `0xFC | n` ending. Its output for a city is 2% to 3%
smaller than the game's own, and any RefPack reader, the one above included, unpacks it to the same bytes.

## Checked

- Every one of the 59 bundled city files unpacks to its declared size.
- `checks/checksave.mjs`: each of the 59 files is unpacked, rebuilt (byte for byte the same before any edit),
  packed, written and read back; the unpacked data is identical and every other entry of the container is
  untouched, but for the record of replaced buildings, which a file without one gets, empty
  (`docs/systems/CUSTOMIZE-NOTES.md`). The 59 files are 25.5 MB in and 24.9 MB out.
