# Cities kept in the browser: the library and autosaves

A page cannot write over a file in the game folder, so the game page keeps the cities it saves in the browser's own
storage: a library of cities, autosaves with an offer to resume, and export and import of files.

None of this is the game's: the game keeps every city in its Cities folder and has no autosave. Where the game has a
window or words for a part of it, they are used; everything else is ours and said here.

## What it does

- **Save City** writes over the city of the library the open city belongs to, behind the game's "Saving..." box,
  with no window, under the name the city goes by now: a city renamed in City Options is kept in its own place under
  the new name, not the old. Where another saved city has the
  new name, or the name could be no file's, the Save As window opens on it instead (with the game's "File Exists!"
  question on Enter). A city not in the library yet (one from the game folder, a new city, one opened from elsewhere)
  opens the Save As window first, as the game does for a city never saved.
- **Save As** is the game's Save As window: the Load window with the title "Save As" (SC3StringsWindow 0x226),
  listing the library's cities, its File Name typed into (all chosen as it opens, so the first key replaces it).
  A row clicked puts its name in the field. Enter or the tick saves. A name that is empty, too long or holds one of
  `\ / : * ? " < > |` gets the game's "City Save Failed." with its "not valid" text (SC3StringsMessage 0x2e, 0x27).
  The name of another city in the library gets the game's "File Exists!" / "Overwrite existing file?" (0xd, 0xc)
  with Yes and No; the open city's own name is written over without asking. After saving the city goes by that
  name.
- **The Load window** lists the library as a folder under Cities named "Saved in Browser" (ours), its autosaves in
  a folder "Autosaves" inside it, newest first, each row "Farmsville, 3:14 PM" (the day and month before the time when
  not today). Load City opens on the library's folder when it holds a saved city (ours: they are the player's own);
  the folder list leads up to Cities. Rows show their map and figures as the game folder's do.
- **Our row of buttons**: the window is 40 pixels taller than the game's (478 x 393 against 353), the game's part
  where the game has it, and the row under it holds **Export...** (the chosen file, as kept, to the downloads, under
  its name) and **Delete...** (a city of the library, after a question). In Save As the row has Delete only, and
  the Open Other File place holds **Export to File...**, which downloads the open city as it stands.
- **Open Other File...** brings the file into the library (under its file's name, numbered "(2)" where a saved
  city has the name) and opens it; several files can be picked at once, and are then listed in the library's
  folder. Where the browser keeps no library, it opens the file alone, unlisted.
- **Autosaves.** Five are kept; a new one is written over the oldest, never over the autosave the open city was
  opened from. One is written when three of the city's months have passed since the last save or autosave, or after
  five minutes with a change while the clock is stopped or slow, but never within a minute of the last; and at once
  when the page is hidden (another tab, the window shrunk) or going away (closed, reloaded), if anything changed. An
  autosave remembers the saved city it came from, so after resuming one, Save writes over that city.
- **Resume.** When the menu comes up, the page offers the newest autosave ("Resume "Farmsville", autosaved 2 minutes
  ago?", Resume or Not Now), unless the city was saved after it. Not offered when the address names a city.
- **Our settings window's Saved cities page** lists the whole library outside the game's windows: the saved cities
  then the autosaves, newest first, each with when it was saved, its record's year, population and funds, and its
  size; the open city's row says so. Open (the game's save question first, then as the Load window's tick), Export,
  Delete (a second click confirms, as a page of ours has no game question), "Bring in city files..." (as Open
  Other File, without opening) and "Export all saved cities (zip)" (the saved cities, not the autosaves, in a zip
  named by the day). A line says what the cities take, what the page keeps in the browser in all, and
  whether the browser has said it will keep it when short of room ([`GAME-PAGE-NOTES.md`](GAME-PAGE-NOTES.md),
  "Our own window").
- **Preferences** has a tick of ours, "Autosave in this browser" (on as it comes), right of the game's two in
  General Options; kept by the tick as the game's own choices are (setting `autosave`).
- **The Load window's record.** Saving (here and in the viewer) writes the record a city file shows of itself
  (entry `0x62f42635`, [`OPENING-SCREENS-NOTES.md`](OPENING-SCREENS-NOTES.md), "The record a city file shows") anew:
  population, funds, the date, the names and the map, so a saved file does not keep the figures it was opened
  with. The map is ours: a pixel a tile, water, land by height, trees, zones
  (brighter where built), roads and rails, buildings, in the small map's colours. A terrain's or starter town's
  record (a picture alone) is left as it was. An exported file therefore shows its figures in the game's own Load
  window too (not tried in the real game).

## Where it is kept, and what a browser does with it

- A database of its own, `sc3k-cities`, beside the remembered folder's: table `cities` holds what the window lists
  (name, ending, autosave or not, when, the figures, the size, which saved city an autosave came from), table
  `files` the bytes under the same number. A city is a few hundred kilobytes (Farmsville 248 KB, Seoul 720 KB).
- Writing a city's file takes some tens of milliseconds, so an autosave is not felt.
- The first time a city is saved or brought in, the page asks the browser to keep the library when it is short of
  room (`navigator.storage.persist()`). Chrome answers without asking; Firefox may ask once.
- Chrome keeps one store for every page opened as a file, so every page in `dist` sees the same library.
  Firefox keeps a store for each file path: a test page under another name has a library of its own.
- A private window may keep nothing, or forget it when closed. Where the library cannot be used, Save and Save As
  hand the browser a file to download, and say why.
- Clearing the browser's site data for files deletes the library. Export what matters.
- **Beyond the file** (a choice of the port's). The `files` table also holds, under `beyond-` and the city's
  number, what the page keeps of a city that the game's file has no place for: so far `{ why }`, the reasons its
  zones are empty or abandoned for (`QUERY-ROWS-NOTES.md`). Written in the same step as the file by Save, Save As
  and every autosave, read when the city is opened (`entry.beyond()`, `app/loading.js`), deleted with the city. The
  file itself is untouched, so an exported file, and a file brought in, carry no reasons.

## Code

`app/city-library.js` (the database), `app/save-file.js` (the file's bytes with the record anew, download),
`game/files/library-layout.js` (rules, pure), `game/files/library.js` (the page's side: list, save, autosave, import,
export, delete, resume), `game/files/load-window.js` (the window in both modes, our row), `game/files/file-commands.js`
(Save, Save As, the offer), `game/files/folder.js` (lists the library after the game folder's cities; a library city
opens under its own name). A library city is an entry of `state.cities` with `library` (its record); one taken out stays
in the list with `gone`, so no other entry moves. Check `checks/checklibrary.mjs`, test `tests/game-library.mjs`;
sections 8 and 10 of `tests/game-opening.mjs` follow Save and Open Other File into the library.

## Estimates and choices of ours

- The folder names, the row names, five autosaves, three months, five minutes, a minute; the longest name (64).
- Load City opening on the library's folder.
- No question before the page closes: with autosaves on the hidden page is saved, and the clock running marks every
  city as changed, so a "Leave site?" question would come every time.
- A page closed while an autosave is being written may lose that one (the browser decides); the one before it stays.

## Not built

- Writing back over a file on the disk where Chrome allows it (its file handles).
- Renaming a city of the library without opening it (rename it in City Options and save).
