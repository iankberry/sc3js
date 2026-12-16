# The game's files and the installer

The port plays SimCity 3000 Unlimited from the player's own copy of the game. It was worked out on the GOG
installer `setup_simcity_3000_unlimited_2.0.949(a)_ddrawfix_(77026).exe` (562,783,752 bytes). The game's files, and
any pictures decoded from them, stay on the player's computer and are never in the repository.

## The installer

- Inno Setup 5.6.2 (unicode). The game's files are stored in GOG's "Galaxy" form: each file is split into
  zlib-compressed parts, one Inno file entry per part. The entry's script strings carry the real name
  (`before_install(md5, name, parts)`) and the sizes (`after_install(md5, packed, unpacked)`).
- `tools/unpack_gog_installer.py <installer.exe> <outdir>` unpacks it without running it, in about five seconds. It
  checks every stored part against the installer's SHA-1 and every finished file against GOG's MD5. The result is
  3,481 files, 617 MB, in a folder named `game/`.
- Not unpacked unless asked (`--redist`): the DirectX and redistributable installers (159 files, Windows only).

## The installer in the browser

Both pages' start screens take the installer in place of a folder ("Use the game's installer instead"), for players
who cannot run it, on a Mac above all. Nothing is run and nothing is written to disk: `formats/inno-setup.js` reads
the installer's records, and `app/installer.js` unpacks the files the pages read (`app/game-files.js`, about 450 MB of
the 617) into memory and hands them on as a folder's files are. In headless Chromium it took about nine seconds,
every visit; the page remembers the installer as it does a folder (a handle in Chrome and Edge, the copy in the
browser where the box is ticked in Firefox and Safari).

What it reads, from the start of the .exe:

- **The loader's table.** Inno Setup's loader keeps a table of where things are in a resource of the .exe; it is
  found by its first 12 bytes (`rDlPtS` and 6 more) in the first megabytes, and checked by its CRC-32. Its last two
  numbers are where the records start (64 bytes of version string first: `Inno Setup Setup Data (5.6.2) (u)`) and
  where the packed files start (0 when they are in `.bin` files beside it, each with a 12-byte head of its own).
- **Two blocks of records.** Each is a CRC-checked head (CRC-32, stored size, packed or not), then the stored bytes in
  pieces of 4,096 each led by its CRC-32, then LZMA as a whole: five bytes of properties and a stream with no size.
  The first block holds the header (34 strings, then the count of every list), the languages, messages,
  permissions, types, components, tasks, folders and the files, in that order, and more lists after them that are
  not needed; the second, where each file's bytes are (74 bytes each in 5.6.2).
- **Every Windows version range is 20 bytes**: the lowest and the first one not allowed, each Windows' and NT's
  (build, minor, major) and NT's service pack. Read as 10 the header runs 10 bytes short.
- **Flags** are a bit each, packed in bytes, three bytes stored as four. The header's own number of them changes with
  the version (45 in 5.6.2).
- **Files.** A file entry names where it goes (`{app}\Apps\...`, `{tmp}\...`) and which data entry holds its bytes.
  GOG's installers put every file of the game in `{tmp}` under a name of its own MD5, split into parts, and say
  where it really goes in the script calls written on the entries (the section above). `before_install_dependency`
  marks GOG's own helpers and the redistributables, which are left out. A part is deflated (zlib) after it is
  unpacked.
- **Chunks.** A data entry names a chunk (its slice and its place there), where the file's bytes start inside the
  chunk once it is unpacked, and their size; a chunk starts with `zlb` and 0x1a, then LZMA2 in this installer (one
  byte of dictionary size). This installer packs nearly every part in a chunk of its own (3,295 chunks), so only
  the chunks with a wanted file are read, each as far as its last wanted part.
- **x86 code** may be stored with its calls and jumps made relative (a flag on the data entry); it is put back. None
  of the files the pages read has it.

Read: Inno Setup 5.5 to 6.4 in its Unicode build, and the few installers whose version string says one thing and
whose records another (tried in turn). Tried on the one installer above only, against the files `innoextract`
gives: all 3,481 of the game's files the same, byte for byte. Not read: an installer with a password; bzip2-packed
chunks; an installer older than 5.5. `tests/game-installer.mjs` opens the game page and the viewer from the
installer (it looks for it as `SC3K_INSTALLER`, or in `local/` or `~/Downloads`).

## What is in the game folder

| Where | What | Format, and where the port reads it |
|---|---|---|
| `Apps/SC3U.exe` and 30 `SIM*.DLL` / `GZ*.DLL` | the game program, split by subsystem (SIMRCI, SIMECO, SIMNTWRK, SIMDSTR, SIMUI ...) | 32-bit Windows code; read for the rules, never run |
| `Apps/ddraw.dll`, `DDrawCompat.ini` | GOG's graphics fix for modern Windows | not needed |
| `Apps/Res/Sprites/*.DAT` (and `BuildingSets/`, `FloraSets/`) | 63,931 sprites: buildings, roads, vehicles, people, flora, effects, disasters | IXF; [`SPRITES-NOTES.md`](SPRITES-NOTES.md), `formats/sprite.js` |
| `Apps/Res/UI/Shared/*.IXF` | full-screen and interface pictures | IXF of 16-bit pictures; `formats/ui-picture.js`, `docs/ui/INTERFACE-NOTES.md` |
| `Apps/Res/Text/<LANG>/*.IXF`, `*.FBF` | all the game's text in seven languages; bitmap fonts | `formats/text-table.js`, `formats/fbf.js`; `docs/ui/LANGUAGES-NOTES.md` |
| `Apps/Res/Occupant`, `SSimData`, `Sprites/CSATTRIB*.IXF`, `BUILDFAM.IXF` | the building and sprite attribute tables (records start `TKB1` or `BIN`), building families, the street sim's tables | `formats/tables.js`, `formats/settings.js`, `assets/movers.js` |
| `Apps/Res/TilingRules/*.txt` | the tables that join road, rail, power, pipe, highway and subway pieces | plain text; [`../systems/TILING-NOTES.md`](../systems/TILING-NOTES.md) |
| `Apps/Res/Dirt/PALETTE` | land, water, soil and zone colour tables | BMP and IXF; [`PALETTES-NOTES.md`](PALETTES-NOTES.md) |
| `Apps/Res/Sound` | 19 music tracks, about 800 sound effects, `.FSC` ambience scripts | Maxis XA (ADPCM) and WAV; `formats/xa.js`, `formats/fsc.js`, `docs/sound/` |
| `Apps/Res/UI/Shared/MOVIES/INTRO.TGQ` | the intro film | EA TGQ; not decoded (a browser cannot play it) |
| `Apps/Sys/SYS.PAK` | the packed `.ini` settings files | [`SETTINGS-NOTES.md`](SETTINGS-NOTES.md), `formats/settings.js` |
| `Cities/*.sc3`, `StarterTowns/*.st3`, `Terrains/*.sct`, `Scenarios/*.snr` | 15 cities, 10 starter towns, 21 terrains, 13 scenarios | IXF, main chunk RefPack-compressed; [`SAVED-CITY-NOTES.md`](SAVED-CITY-NOTES.md) |
| `Buildings/*.bld` | 17 Building Architect buildings | IXF; `formats/bld.js`, `docs/systems/CUSTOMIZE-NOTES.md` |
| `Apps/Baapp.exe`, `Apps/BACustom`, `Apps/BARender`, `Apps/Res/BA` | Building Architect Plus and its art | a separate program; left out |
| `Apps/ScenarioCreator` | the scenario creator | Microsoft Access databases (`.mde`); left out |

The containers are described in [`IXF-REFPACK-NOTES.md`](IXF-REFPACK-NOTES.md).

## The files the page asks for

In a browser the player picks the game folder and the page reads the files it needs from it. When the folder is
served over http instead, `game-files.json` lists the files to fetch: the artwork, the palettes, the tiling
tables, `Apps/Sys/SYS.PAK`, `Apps/Res/BUILDFAM.IXF`, the `SSimData` tables and the rest. A file a new part of the
port reads must be added there too.

## Tools

Python 3 scripts in `tools/`, standard library only, for looking at the files outside the page:

    python3 tools/unpack_gog_installer.py setup_simcity_3000_unlimited_....exe game
    python3 tools/unpack_syspak.py game/Apps/Sys/SYS.PAK outdir          # the 51 settings files as text
    python3 tools/sheet.py game/Apps/Res/Sprites/0000000A_Landmarks.DAT out.png [min_width] [max_count]
    python3 tools/uiimage.py game/Apps/Res/UI/Shared/MAIN.IXF 10 title.png

`tools/ixf.py`, `refpack.py`, `sprite.py`, `tkb.py` and `ssim.py` are the readers they share.

## Checked

- Unpacking: the SHA-1 of every stored part and the MD5 of every finished file match the installer's own values.
- Sprites: every 25th sprite of all 37 sprite files (2,577) decodes without a failure; contact sheets were looked at
  by eye.
- Cities: all 59 bundled city, starter town, terrain and scenario files unpack to their declared size and parse
  (`checks/checkall.mjs`, [`../systems/CITY-VIEW-NOTES.md`](../systems/CITY-VIEW-NOTES.md)).
