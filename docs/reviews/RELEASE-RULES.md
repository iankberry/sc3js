# Release rules

What may and may not go into this repository, and how the project names itself. The port reads every picture,
sound, font, text table, tiling rule and setting from the player's own copy of the game at run time; the repository
and the built pages hold none of the game's material.

## The project

- **The name is SC3JS.** The pages are built as `dist/SC3JS.html` (the game) and `dist/SC3JS-Viewer.html`
  (the viewer); `package.json` is `sc3js`. The page's own wrapper, title and start screen carry the project's
  name, with a line that it is not EA's. Name the game only to say what the port runs ("an engine that plays SimCity
  3000 Unlimited from your own copy of the game"). Descriptive mentions of SimCity in the notes and comments ("the
  game's Budget window") are fine.
- **The disclaimer** stands near the top and at the end of `README.md`: SimCity and SimCity 3000 are trademarks of
  Electronic Arts; SC3JS is not affiliated with or endorsed by Electronic Arts or Maxis. It goes on the website too.
  No EA or Maxis logo or box art appears anywhere the project makes.
- **The licence is MIT** (`LICENSE`, and the `license` field of `package.json`). It covers the port's own code
  and notes.
- Inside the running page the game's own words and pictures (its title picture, "Exit SimCity 3000" on a button)
  come from the player's files, which is fine.

## Never committed

`.gitignore` covers these; keep it so.

- **The game's files**, unpacked or not: `game/`, and the game's file types wherever they turn up (saved cities
  `.sc3`, `.st3`, `.sct`, scenarios `.snr`, `.dat`, `.ixf` text tables, `.pak`, `.bmp`, `.ini` settings, `.exe`,
  `.dll`, the sound `.xa`, `.wav`, `.fsc`).
- **Pictures made from the game's artwork**: decoded sprite sheets, renders, screenshots, video frames
  (`previews/`, `docs/images/`). The one exception is the landing page: `site/img/` holds a few screenshots of the
  port running, whole screens at a normal zoom, never sprite sheets or single decoded pictures. Keep it to a few, and
  replace rather than add.
- **The manual and the recordings**: they stay in `local/`. The notes index them in their own words
  (`manual-index.md`, `docs/video/`).
- **Game data held as code**: no embedded `base64` or `data:` pictures, no long rows of the game's numbers or bytes,
  no whole sections of a settings file. The tables in the code are record numbers, piece numbers and constants, each
  with a comment saying where it is from: facts needed to read the files, not copies of them. `game-files.json`
  lists file names only.
- **Disassembly or decompiler output**: the notes describe what the code does, with addresses. No code block of it,
  no decompiler names (`param_1`, `iVar3`, `FUN_...`).
- **Other projects' copies**: sc3kre's notes and its function list are linked at their upstream address, not copied
  ([`SC3KRE-NOTES.md`](SC3KRE-NOTES.md)). Nothing that points to where the game itself is shared, or touches its copy
  protection.

## Quoting the game's text

Never quote the game's text beyond a dozen words. Give its first few words and where it lives, the table and the
number: `"Scientific research is the …" (Sc3StringsPetitionerMessage 0x84)`. The reader can see the words in the game
or in the port, which shows them from the player's files. A short headline or a window's title can stay where a note
explains it (the bridge question, the tunnel refusal). Descriptions of what happens, dates, figures and what is on
screen are the project's own words.

The same holds for the manual (short phrases with the page) and for single settings: a line such as
`LevelTerrain=25` or `MonthlyPaymentPer1K=10` that a note explains is a figure, not a copy.

## Open

- **The game's sentences in the code.** About ten short texts are written into the source instead of read from the
  player's files: the bridge, tunnel, power-line platform and two neighbour-connection questions, the two refusals
  (`edit/tables.js`, `edit/tunnels.js`, `app/tool-preview.js`, `app/tool-marks.js`, `game/frame/tools.js`), the
  earthquake headline (`disasters/earthquake.js`), the whirlpool alert (`disasters/alerts.js`) and one tree name in a
  comment (`city/city.js`); five tests check them word for word (`bridge.mjs`, `game-links.mjs`, `highway.mjs`,
  `tunnel.mjs`, `power-water.mjs`). The port reads every other window's words from `SC3StringsWindow` and the ticker
  tables, so reading these the same way would leave none. S.
- **Fallback labels.** A few source files keep short words to show when a table can't be read ('Load City', 'Start
  New City', 'Exit SimCity 3000'). Words this short are fine; the last could read just "Exit".
