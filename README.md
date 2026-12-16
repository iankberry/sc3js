# SC3JS

SC3JS is a re-implementation of SimCity 3000 Unlimited in JavaScript. It runs in a web browser and plays the whole
game: building and zoning, the budget, advisers, petitioners and the news ticker, neighbors and deals, disasters,
scenarios, sound and music. The simulation follows the game's own rules, reverse engineered from its code, its settings files
and its saved cities.

**[Website](https://sc3js.com/)** · **[Play in your browser](https://sc3js.com/play/SC3JS.html)** ·
[Open the viewer](https://sc3js.com/play/SC3JS-Viewer.html)

SC3JS is an independent fan project, not affiliated with or endorsed by Electronic Arts or Maxis. SimCity is a
trademark of Electronic Arts. This repository holds only the engine. The game's pictures, sounds, words and cities
come from your own copy of the game.

## What you need

- **A copy of SimCity 3000 Unlimited.** Either an installed game folder (the one that holds `Apps` and `Cities`),
  or GOG's installer, `setup_simcity_3000_unlimited_....exe`. The game runs any computer, Mac and Linux
  included as it reads the game files or the GOG installer directly from the browser.
- **Chrome or Firefox**, on a desktop or laptop. Mobile is not supported. Other browsers may work but are not tested.

Everything stays on your computer. The page reads your game files where they are and uploads nothing.

## Playing

1. Open [the game page](https://sc3js.com/play/SC3JS.html).
2. Choose your game folder, or choose "Use the game's installer instead" and pick GOG's `.exe`. Reading the
   installer takes about ten seconds.
3. The title screen and main menu follow, as in the game. Start a new city, load one of the game's cities, or play a
   scenario.

The page remembers where your game is. In Chrome and Edge a reload opens the folder again by itself, and after the
browser has been closed it takes one click and the browser's "Allow". Firefox and Safari can't reopen a folder, so
the start screen there offers to keep a copy of the game's files in the browser (about 270 MB).

A few keys and buttons of SC3JS's own, beside the game's:

- **The settings button** (the gear in the top left corner), or the `~` key, opens the SC3JS settings window.
  Its tabs hold the display and play settings (window size, full screen, pausing when you switch away), a button to
  the game's Preferences window for sound, music and tips, the cities saved in the browser, where the game is read from,
  the optional extras SC3JS adds to the game, a cheats list, every key, and information about the build.
- **Alt + Enter** (Option + Return on a Mac) plays full screen, sharp on high-resolution screens.

The game's original key bindings work as in the game. The Keys tab of the settings window lists them all.

## Saving and opening cities

Cities are saved **in the browser**. Save and Save As put the city in a "Saved in Browser" folder in the game's Load
window, and the page autosaves every few game months into an "Autosaves" folder beside it. Saved cities stay in that
browser on that computer, so export the ones you want to keep elsewhere:

- The Load and Save As windows have an **Export** button that writes the city out as a `.sc3` file, the same format
  the game itself saves.
- The **Saved cities** tab of the settings window lists every city kept in the browser, and can export them all as
  one zip, delete them, or bring in city files.

You can also open files from anywhere on your computer. The Load window's **Open Other File** button opens saved
cities (`.sc3`), starter towns and terrains (`.st3`, `.sct`) and scenarios (`.snr`), from the original game or anyone
else. A file opened that way is added to the browser's saved cities, and the file on disk is never changed.

## Beyond the game

SC3JS adds a few things the original game doesn't have. Each is off until you turn it on in the **Beyond the game**
tab of the settings window, and with all of them off the game plays and saves exactly as the original does.

- **Clean industry and farm zones.** Four more industrial zones that grow only clean industry, or only farms, and
  answer the game's own industrial demand. A city saved with them still opens in the original game, where they are
  plain industrial zones.
- **Undo and redo.** `Ctrl+Z` (`⌘Z` on a Mac) takes back your last change with a tool and gives its price back, and
  `Shift+Ctrl+Z` (`⇧⌘Z`) puts it back, up to 60 changes, while the city keeps running around it.

[`EXTENSIONS-NOTES.md`](docs/systems/EXTENSIONS-NOTES.md) has the details: how each works and what it keeps in a
city file.

## The viewer

[The viewer](https://sc3js.com/play/SC3JS-Viewer.html) is a sandbox for the simulation. It runs the same engine
without the game's interface, money or petitioners in the way (each can be switched back on), with tools down the
side and panels of the city's figures, data maps, budget and events. It's useful as a sandbox and peaking into the game engine while it is running.

## Running it from a copy of the code

Python 3 is all the build needs:

    git clone https://github.com/iankberry/sc3js
    cd sc3js
    python3 build.py                 # writes dist/SC3JS.html and dist/SC3JS-Viewer.html

Open `dist/SC3JS.html` in a browser and choose your game as above. Adding `?city=Farmsville` to the address goes
straight into that city.

To skip choosing the game each time, put the unpacked game in a `game/` folder at the top of the repository (so that
`game/Apps` and `game/Cities` exist) and serve the pages with `python3 serve.py` (port 8765); they read `game/` and ask
for nothing. A script unpacks GOG's installer into that folder:

    python3 tools/unpack_gog_installer.py setup_simcity_3000_unlimited_....exe game

## Working on the code

The source in `src/` is plain JavaScript modules with no build step of their own: Node runs them as they are, and
`build.py` joins them into the two pages.

The Node checks in `checks/` run the file reader and writer, the renderer, the editing tools and the simulation over
every city in the game folder, and the Playwright tests in `tests/` drive the built pages. Run `npm install` once,
then:

    npm run verify:changed               # only what your changes since origin/main can reach: use this while working
    npm run verify                       # every check and browser test: before merging
    node run.mjs sim money               # the named checks and tests

    npm run lint                         # ESLint
    npm run format                       # Prettier: 100 columns, single quotes

| Path | What it is |
| --- | --- |
| [`src/`](src/) | The source, a folder for each subject (file formats, the city, the artwork, rendering, editing, the simulation, disasters, what moves in the streets, sound) and four for the pages: `app/` (shared), `ui/` (the viewer), `gameui/` (the game's window kit) and `game/` (the game page). |
| [`docs/`](docs/) | The notes: the game's file formats, its rules and where each was found, the interface and sound. |
| [`checks/`](checks/), [`tests/`](tests/) | The Node checks and the browser tests; [`run.mjs`](run.mjs) runs them side by side. |
| [`tools/`](tools/) | Python scripts that unpack the GOG installer and decode single formats, and tools for working through recorded play-throughs. |
| [`site/`](site/) | The website, published with the two built pages under `play/`. |
| [`build.py`](build.py), [`serve.py`](serve.py) | Build the pages into `dist/`, and serve them next to the game. |

More to read:

| File | What it is |
| --- | --- |
| [`FEATURES.md`](docs/FEATURES.md) | What SC3JS does listed feature by feature with detailed notes on each. |
| [`README.md`](docs/README.md) | An index of all notes and docs. Each note gives the game's rule, where it was read (the code's DLL and address, a settings file, saved cities, film of the game), what SC3JS does and in which module, and which figures are estimates. Read the notes for a subject before changing its rules. |
| [`CODE-LAYOUT.md`](docs/dev/CODE-LAYOUT.md) | Lists every module and the rules for existing and new code. |
| [`TESTING.md`](docs/dev/TESTING.md) | How to run the checks and browser tests, and the rules for a new one. |
| [`COMPLETION-INVENTORY.md`](docs/reviews/COMPLETION-INVENTORY.md) | What is not built or uses estimates. |
| [`RELEASE-RULES.md`](docs/reviews/RELEASE-RULES.md) | What may go into the repository. In short, nothing from the game is ever committed: no game files, saved cities, decoded artwork or screenshots, except the website's few screenshots of SC3JS running. |

## How this was made

I used Claude Code to build this port. It wrote most of the code, the notes, and did most of the digging. That includes reading the game's DLLs for its rules, decoding its file formats, and matching
the results against saved cities and film of the game. I chose what to build and iterated to get the simulation to be as accurate to the original game as possible. This involved a good bit playing the game, analyzing long play videos, and referencing the user manual.

As an aside, I started this with the goal of building a native Mac port. While prototyping the viewer in a browser, I discovered the [Te Tāone 3000](https://github.com/prasys/te-taone-3000) project which seems like really solid Mac port. So why not have a fully featured JS port where you can keep the game running in a browser tab :).

The work leans on several sources to achieve close parity with the original game:

- **The game's code.** The rules are read from the game's DLLs, which are studied but never run. The notes give
  the DLL and address for each rule, so anyone can check them.
- **The game's own data.** Its settings files and tables give most of the figures, and the saved cities it ships
  with hold its simulation maps, which SC3JS's rules are fitted against.
- **The game's manual**, compared rule by rule in [`docs/reviews/MANUAL-NOTES.md`](docs/reviews/MANUAL-NOTES.md).
- **Long play-through videos.** Hours of film of the real game, indexed part by part, settled the clock's speeds,
  the interface's layout and much of what the code alone left open
  ([`docs/reviews/LONGPLAYS-NOTES.md`](docs/reviews/LONGPLAYS-NOTES.md)).
- **The community's reverse-engineering of the game**, which often got there first.

### Acknowledgements

- **[sc3kre](https://github.com/nanofives/sc3kre)** by nanofives: reverse-engineering notes and mods for SimCity 3000
  Unlimited. It reads the same build of the game as SC3JS, so its addresses and findings could be checked directly,
  and it settled several rules, among them land value, the tax figure and the clock's speeds
  ([`docs/reviews/SC3KRE-NOTES.md`](docs/reviews/SC3KRE-NOTES.md)). No code is copied from it.
- **[Ben C's long play videos](https://www.youtube.com/@Ben-GoldenEyeDepot/videos)**: full play-throughs of the game,
  which became the film SC3JS is measured against.

## Licence

SC3JS's own code and notes are under the MIT licence ([`LICENSE`](LICENSE)). SimCity and SimCity 3000 are
trademarks of Electronic Arts. SC3JS is not affiliated with or endorsed by Electronic Arts or Maxis. The game and
everything in it remain EA's, and none of it is in this repository.
