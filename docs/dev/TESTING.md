# Running the checks and browser tests

There are 102 Node checks (`checks/check*.mjs`) and 79 browser tests (`tests/*.mjs`, 38 of them named
`game-*`, which open the game page; the rest open the viewer). `run.mjs` runs them side by side, slowest first,
and, when asked, only the ones a change can reach.

The viewer's tests open it with `?game`, which turns on every one of the game's mechanics that the sandbox leaves
off (`docs/ui/VIEWER-NOTES.md`), so that they test the game's rules; a test that wants one off turns its switch off.

A full run (`npm run verify`, 176 jobs) takes 14 to 15 minutes on a 12-core Mac. Its length is set by a few
long checks, `checkscenarios` above all, not by the number of jobs: see "What is slow" below.

## The commands

From the top of the repository (`npm install` once):

| Command                                             | What runs                                                                                 |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `npm run verify:changed` (`node run.mjs --changed`) | only what the files changed since `origin/main` reach, checks and tests side by side      |
| `npm run verify` (`node run.mjs`)                   | every check and every browser test, side by side                                          |
| `npm run verify:release` (`node run.mjs --release`) | the same, with every scenario played to its end (`SC3K_FULL=1`): the run before a release |
| `npm run check:all` (`node run.mjs checks`)         | every check                                                                               |
| `npm test` (`node run.mjs tests`)                   | every browser test (builds the pages and starts `serve.py` itself)                        |
| `node run.mjs sim money`                            | the named ones (`sim` and `checksim` both name the check)                                 |
| `npm run check`                                     | the five quickest checks, one after another                                               |

Options: `--changed <ref>` compares with another branch or commit (`--changed HEAD` takes only what is not committed
yet), `-j N` keeps N cores busy (default: every core, or `SC3K_JOBS` if set, which is the way to change it for
`npm run verify`), `-q` prints a line for each that passes and the whole output only of those that fail, `--list`
says what would run, on how many cores, and why, without running it.

Every output is kept in `tests/out/logs/<name>.txt` (git-ignored), and the times in
`tests/out/run-times.json`, which the next run uses to start the slowest first and to share out the cores (so the
first run in a fresh checkout is slower than the ones after it). The summary at the end lists each job with its time,
slowest first, and the exit code is 1 when anything failed. `node tests/run-all.mjs` is the same as `npm test`.

## Which to use

- **While working:** the checks and tests the change is about, by name, or `npm run verify:changed`. Look at its first
  line ("N of M reached"): a change to a shared module (anything under `src/city/`, `src/formats/` or `src/render/`,
  or `run.mjs` itself) reaches nearly everything, which is the full run under another name.
- **Before merging to main:** `npm run verify`, ideally in a throwaway worktree (see "Testing a branch without
  touching your checkout").
- **Before a release:** `npm run verify:release`. `checkscenarios` plays each scenario for two game years in the
  other runs. Only London Fires and Getting Started end within that; the rest are cut short (five run about five
  years: Betterfeld, Criminalville, Fall of the Wall, Lord of the Locusts and Separation Anxiety; five more two to four:
  Frankfurtfest, Rags To Riches, Seoul World Cup, Top of the World, Sea and Air) and are checked only for knowing every
  command and showing their goals.
  `--release` sets `SC3K_FULL=1`, which plays them to their ends and asks each to end with a rank. Its times go to `run-times-release.json`, apart from the everyday ones.
- A change that touches only notes or the Python tools reaches nothing, and the runner says so.

## What a change reaches

- **Checks:** each check is followed through its imports (the plain `import ... from './x.js'` that `build.py`
  allows, through `checks/render-node.mjs`, `checks/compare.mjs` and `checks/spread.mjs` into `src`). A check runs
  when it, or any module it pulls in, changed. The checks read nothing else from the repository, only the game folder.
- **Browser tests:** all of them load a built page (the viewer, or the game page for those named `game-*`), so any
  change under `src`, `build.py`, `serve.py` or `game-files.json` runs every test. Otherwise a test runs only when
  its own file, or a module it imports (`tests/page.mjs`), changed.
- **Everything:** a change to `run.mjs` or `package.json`.

## How a run judges pass and fail

- A **check** fails by its exit code. Some print an `ok` or `FAIL` line for each thing they test and exit 1 on any
  `FAIL`; others stop with an error at the first `must` that fails; `checkall`, `checkedit` and `checksave` exit 1
  when their `bad` list is not empty.
- A **browser test** fails by its exit code, a line starting `FAIL`, `<n> FAILED`, or console errors listed after
  `errors`.
- **Reports** count as passed if they run to the end, and are marked so in the summary: read their logs.
  `checkjoins` and `checkrules` list how often the game's own pieces disagree with ours (never nought);
  `drag-redraw`, `every-tool` and `every-view` print what they saw.

## Rules for a new check or test

- **Shared start.** A check takes what many share from `checks/kit.mjs`: `cityFiles(folder, pattern)` lists the game's
  city files under a folder (the city endings by default), `must(ok, what)` stops at a broken rule, and
  `checker(style, onFail)` makes the `check(ok, what, got)` that prints `ok` or `FAIL` for each thing tested (styles
  `'columns'`, `'plain'` and `'json'`). A browser test opens its page
  with `openBrowser(contextOptions)` from `tests/page.mjs`, which gives back `{ b, ctx, p, errs }` with console
  errors and page errors gathered in `errs`; a test that filters its errors itself imports only `chromium` from there.

- **Inventions.** A city holds back what has not been invented by its year (`docs/systems/INVENTION-NOTES.md`).
  Every check opens its `Sim` with `{ invented: true }` and every browser test opens the page with `?invented`, so
  that they can build anything in any city; only `checkinventions` looks at the rule itself. Do the same unless the
  check is about the years.
- **Movement.** Browser tests other than `motion` open the page with `?still` (nothing moves), so that pictures can be
  compared.
- **Retina.** Browser tests run at device scale 2 with part-pixel pointer positions, and compare the canvas with a
  redraw from scratch: scale 1 misses bugs that show at once on a Retina screen.
- **Page globals.** Browser tests call the page's globals inside `p.evaluate` and name them in a `/* global */` line.
  `tests/query.mjs` builds code from strings, which no rename tool or linter sees.
- **Timing.** A test that waits on the clock fails when the machine is busy. Wait on the state you test instead
  (`crews` waits for its two emergency vehicles to arrive with `waitForFunction`, not for 20 seconds).
- **Colours.** A car or a person can have a pixel of the slate the map's edge is drawn in: a test that looks for
  the backdrop counts only patches of it (`motion` counts a pixel only when the ones right of it and below it match).

## Cores

- **How the cores are shared.** `run.mjs` adds up the work (each job's seconds last time, multiplied by the cores it
  had), divides by the cores, and gives a check that spreads (below) enough cores to end at three quarters of that;
  every other job has one. Jobs start slowest first, and nothing starts ahead of a wide check that is waiting for its
  cores. `--list` shows the cores each check would get.
- **Fewer or more jobs than cores are both worse.** On a 12-core Mac `-j 8` and `-j 10` were slower than 12, and `-j 16`
  made the `engines` test time out; `-j 6` on 4 cores made the `fire` test fail. The browser tests time what the page
  does, so do not ask for more cores than there are.
- **Memory.** Every thread of a check that spreads reads the game's files for itself: 0.5 to 0.7 GB a thread. A check
  starts no more threads than one for each 1.5 GB of the computer's memory.

### A check that spreads

Nine checks go through their files on several cores at once with `checks/spread.mjs`: `checkbridges`,
`checkgrading`, `checkhighways`, `checkplaythrough`, `checkpower`, `checkscenarios`, `checksim`, `checksound` and
`checktunnels`. A check
that goes through the game's cities one by one and adds up what it finds can do the same:

```js
import { overFiles, sum } from './spread.mjs';
const perFile = (file) => {
  // ... the work for one file, with its own tallies ...
  return { found, bad };
};
const { found, bad } = sum(await overFiles(import.meta.url, files, perFile));
```

`overFiles` starts the check's own script again in worker threads; each takes the next file nobody has taken (the
biggest first) and posts what `perFile` returned. The results come back in the files' order, and `sum` adds them up
in that order (numbers add, lists follow one another, Sets and objects are joined), so the check prints what it
printed when it went through the files one after another. Three rules:

- Everything above the call runs once in every thread: it must only prepare (read the game's files, define
  functions), not print or count.
- The work for one file must depend on nothing another file left behind.
- What is not a sum (a greatest value, a list cut off at twelve) the check works out itself from the list of
  results: see `longestWire` in `checkpower` and `odd` in `checkbridges`.

`start` does the same without waiting, for a check with other work of its own to do meanwhile. Run by hand a check
uses every core; `SC3K_WIDTH=1` makes it go through its files in its own thread. After changing a check this way,
compare its output with the old one's, on one core and on several.

## What is slow

The time is in the game's own code under `src`, so making it faster speeds up the page as well. A change meant
only to speed things up is proved by hashing the state of every bundled city and scenario after 60 days (its daily
results, file, traffic planes and figures) before and after, and by every check's output.

| Check                        | Where the time goes |
| ---------------------------- | ------------------- |
| `checkscenarios`             | Every scenario runs up to two game years with nobody playing (`--release` plays each to its end, up to five years). A scenario cannot be split over cores, so the longest sets the check's length. A big city's day is 70 to 90 ms on one core (London about 70, Madrid about 92, Europolis about 72). |
| `checkplaythrough`           | Four scenarios played to their end; Criminalville's 726 days set its length, for the same reason. |
| `checkhighways`              | The highway rule loop of `settleHighway` (`edit/highway-rules.js`); the complex rules are looked up by the piece they ask for on their own tile. |
| `checkbridges`               | Over half in `refpackCompress` (`formats/refpack.js`), packing the whole city on each save; a candidate that cannot beat the best match so far is passed over at its first byte. |
| `checkgrading`, `checkpower` | `fits` (`edit/curves.js`); the curve rules look at each tile round the one tried once for all of them. |
| `checksim`                   | `Sim.survey` and the pollution sums, as for the scenarios. |

**A day's work in a large city.** On one core, 90 days of London (65,536 tiles, 16,224 buildings) from the saved
file: the survey (`sim/survey.js`) runs on most days (the city builds something nearly every day) at about 31 ms; the
trips on the Mondays at about 151 ms; the pollution layer's day about 8 ms and the aura's about 6 ms; the water's
spread (`flow`) about 20 ms. The trees' share of the pollution sums is kept while the trees stay put. Tried with no
gain: sorting the water's growing rounds by number keys, typed queues for the road distances and the power spread.
What is left is mostly memory: the trips' marks and the survey's spreads read the whole map.

To profile a check: `SC3K_WIDTH=1 node --cpu-prof checks/checkx.mjs` writes a profile when the check ends; or
`SC3K_WIDTH=1 timeout -s INT 45 node --prof checks/checkx.mjs`, then `node --prof-process isolate-*.log`, to look at
the first 45 seconds. (`--cpu-prof` with a timer to stop it early does not work: the checks keep Node busy and the
timer never fires.)

## Testing a branch without touching your checkout

Test a branch in a worktree under the git-ignored `local/`, so your own checkout stays as it is:

```sh
git fetch origin <branch>
git worktree add --detach local/test-worktree FETCH_HEAD
ln -s "$PWD/game" local/test-worktree/game
ln -s "$PWD/node_modules" local/test-worktree/node_modules
(cd local/test-worktree && node run.mjs -q)
git worktree remove --force local/test-worktree && git worktree prune
```

One run at a time on a machine: the runner uses port 8765.

## On a machine without the game

The game data is never in a clone: copy the unpacked game folder over (a tar in parts if it must travel in pieces),
and link it as `game` at the top of the clone. If `npm ci` installs a Playwright whose browser is not installed but
another Playwright with its browser is, move `node_modules/playwright` and `node_modules/playwright-core` aside so
that the installed one is found.
