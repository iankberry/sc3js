# Take Snapshot and View Snapshots on the game page

The toolbar's Take Snapshot and View Snapshots on the game page.

Each fact below is marked by where it comes from: **the code** (SC3U.EXE and SIMSPR.DLL, read with
capstone; the addresses match the sc3kre project's `functions.csv` for the code, though not for the
strings), **the files** (MenuItem.INI, SEStringsUI, SYS.IXF, AUDIO.INI), or **an estimate**. No
snapshot is taken on either film, so nothing here is measured from film.

## How it is put together

- `src/game/snapshots/snapshot-layout.js`: the rules, pure, so that the Node check reads them: the three
  sizes by the screen's width, the frame centred and cut to the screen, the Maxis mark's corner,
  the window's measures, fitting a picture and showing it at its own size, the count, the record's
  lines, albums, numbers and file names, going round past the ends.
- `src/app/snapshot-store.js`: the snapshots kept in the browser (IndexedDB `sc3k-snapshots`:
  table `shots` for the records, `pictures` for the PNGs under the same id).
- `src/game/snapshots/snapshot-taker.js`: the frame of Take Snapshot (cSC3WinSnapshotTaker): opening at a
  size, following the pointer, the keys, drawing it, reading the screen, the mark, keeping it.
- `src/game/snapshots/snapshot-window.js`: the View Snapshots window (cSC3WinGraphicsViewer), and
  `wireSnapshots()`, which hangs both on the toolbar.
- `game/input.js` gives the frame the pointer and the keys while it is up; `game/main.js` draws it
  over everything else; `app/settings.js` keeps `snapshotAt`, where the window was last left.
- Check: `checks/checksnapshots.mjs`. Browser test: `tests/game-snapshots.mjs`, at device
  scale 2 with pointer positions between pixels.

## How the game does it

**The toolbar (the files, the code).** MenuItem.INI: View Snapshots is button `0x10008010`,
posting `0x2435FF70` with 0. Take Snapshot is button `0x00008011`, command `0x10008020`, with the
list `D0008011` of Small, Medium and Large (SEStringsUI `0x192`-`0x194`), which post `0x2435FF70`
with 1, 2 and 3. The list's colour is (102, 163, 120). SIMSPR `0x10048dcf` passes 0 on as `0x71`
(open the viewer) and anything else as `0x72` with the size.

**The frame (the code).** It opens centred on the pointer at the size picked (the list's number
less one) and follows the pointer. Its sizes come from the screen's width (`0x00430e6b`):

| screen wider than | small | medium | large |
| --- | --- | --- | --- |
| 1200 | 640 x 480 | 800 x 600 | 1024 x 768 |
| 1000 | 480 x 360 | 640 x 480 | 800 x 600 |
| 700 | 480 x 360 | 512 x 384 | 640 x 480 |
| (the rest) | 320 x 240 | 480 x 360 | 512 x 384 |

It is drawn as a white line at half strength, with a box of three lines of help in its top left
corner (SEStringsUI `0xd3`-`0xd5` in MAIN9, 4 in and 4 down, laid on at half strength, at least
10 + 4 wide). The space bar goes round the three sizes, Esc puts it away, Return hides it, reads
the screen and keeps the snapshot; with no key held the frame then goes, with Shift, Ctrl or Alt it
stays for another (`0x0043169a`). A click does what Return does, the right button what Esc does
(`0x00431750`, `0x00431761`). The digits do something in the game's key handler that was not worked
out; here they do nothing.

**The picture (the code).** `TakeSnapshot` (`0x00431a6e`) reads the screen's buffer inside the
frame, cut to the screen, so windows over the city are in the picture too. It lays the Maxis mark
(SYS.IXF `0x651ad637`, 47 x 31) in the bottom right corner, 4 in from each edge, at 0.7
(`0x00431d78`), writes a BMP into `Albums\<city>\` as `"%s-%u%s"` (City-1.bmp, City-2.bmp ...) with
an `.info` file of the city's record and a `.txt` of the description, and plays sound 245, the
camera.

**The window (the code, `0x0042affa`).** 512 x 360 in the middle of the screen, title SEStringsUI
`0xc8`, the tick at (464, 321) and no X (the large window's Back lies where an X would be).

- The viewfinder SYS.IXF `0x2558a4cb` at (6, 40), 296 x 222; the picture is fitted into
  (8, 42, 292, 218).
- Under it the blue band `0x651ad703` at (6, 267), cut to 296 x 34, holding the count `"(%u/%u)"`
  at (8, 274, 53, 21), the arrows `0xa2defe93` and `0xa2defe94` (42 x 32, four frames) at (67, 269)
  and (204, 269), Delete (`0x19e`) at (107, 268, 96, 30) and Zoom In `0x651ad702` (24 x 25, tip
  `0x19f`) at (275, 267).
- The description: a line round (6, 307, 296, 48) and the words inside, at most 511 characters,
  written as the window leaves the snapshot.
- "Albums" (`0x198`) at (310, 36), the list of albums at (311, 54, 194, 115), and the record at
  (311, 179, 192, 132): City, Mayor, Date, Population, Funds (`0x199`-`0x19d`, each with its `%s`).
- Zoom In grows the window to 588 x 476 with the large viewfinder `0x2558a4cc` at (6, 40),
  576 x 430, the picture at its own size and only Back (`0x651ad701`, tip `0x1a0`) at (556, 7) over
  it. A double click on the picture within 500 ms goes from one to the other.
- The arrows go round past the ends. Every button clicks with sound 13. It opens on the open city's
  album, on the snapshot last shown there, else the first. Delete asks nothing first; `0xca` is
  what it says when a file will not go. The window's place is kept in the preferences.

## What a browser cannot do, and what this page does instead

- **No Albums folder on disk.** Snapshots are kept in the browser, in IndexedDB, as the city
  library keeps cities ([CITY-LIBRARY-NOTES.md](CITY-LIBRARY-NOTES.md)). An album is the city's
  name, as the game's folder is. They stay in this browser until deleted; another browser, or a
  private window, has its own.
- **PNG, not BMP.** The picture is kept and handed over as a PNG, the same pixels.
- **Export... (ours).** A button in the room left of the tick hands the snapshot on show to the
  browser as a file, under the game's name for it (`Berlin-3.png`). This is how a snapshot leaves
  the browser.
- **The sizes are in the canvas's pixels**, the game's screen pixels: on a Retina screen at
  interface scale 1 that is one CSS pixel. The help box is drawn at the interface's scale, as the
  windows are. The list of sizes is made each time the frame opens (the game makes it once), so a
  window made larger later has the larger sizes.
- **The record is in words as the page shows them**: the date as m/d/y and the funds with the
  game's simoleon, from the same figures as the Load window's record.

## Estimates

- The help box's colours (black box, white words) and its line spacing.
- The window's own pieces drawn with the kit: the album list uses the kit's list box (its scroll
  pieces 16 wide where the game's are 12), Delete is a pill button 33 tall, the description's line
  is the kit's dark, the record one line for each row.
- The window is modal here (the clock waits). Whether the game's clock runs behind it was not
  looked at.
- The pointer over the frame is the game's `snapshot cursor`; untested in Firefox.
- The digits' meaning in the frame (ignored).
