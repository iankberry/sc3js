// The opening screens of the game page (docs/ui/OPENING-SCREENS-NOTES.md).  The page is opened with
// no city named, as a player opens it (the other game-* tests name a city and go straight in), and
// with its sound on, read from the sound engine's log (where the folder has the game's sounds:
// without them the three checks of the sound say SKIP).
//  1. The main menu.  No city is open; the menu covers the desk at the largest whole scale that
//     fits, in the middle of a black screen; its seven buttons are where the game has them, with
//     the game's words; the menu's loop is playing.  The title picture comes first and stays at
//     least half a second.
//  2. The buttons.  One under the pointer goes through its pictures and comes back to rest when
//     the pointer leaves; the pointer is on a button only where its picture is not see-through,
//     or on its words.
//  3. Load City.  The window opens in the middle with the game's title over the menu, whose
//     buttons go away while it is up; the list has the folder's folders and cities; the first
//     city is chosen, with its map and five lines of figures; another row shows another city;
//     "Show City Stats" unticked takes map and figures away; a second click on a folder goes
//     into it and the folder above leads back; Esc puts the window away and the buttons return.
//  4. The menu's other buttons.  Starter Town and Real City Terrain open the same window in
//     their folders under their titles; a starter town shows its picture; Play
//     Scenario opens it as Load Scenario in the Scenarios folder, the scenario's picture where the
//     map goes (tests/game-scenarios.mjs plays one); Preferences opens the game's Preferences
// window over the
//     menu (tests/game-prefs.mjs), which Esc puts away.
//  5. Fitting the window.  At 1600 x 1200 the menu is twice as large and its buttons still
//     work; at 640 x 480 nothing breaks.  Our settings window's Information page says which
//     screen is up, and its button opens the game's Preferences over the menu.  A setting for
//     the backdrop that an older page kept is dropped: the menu stays on black.
//  6. Exit on the menu: the game's question in the middle of the screen; Cancel leaves the menu;
//     OK leads to where the game would have closed, and a click there back to the menu.
//  7. Loading a city.  The tick loads the chosen city behind the "Loading..." box; the frame
//     comes up, the loop ends and a song starts; the tips window is in the middle with a tip,
//     Next Tip shows another, and its tick box unticked is kept.
//  8. The Settings menu.  Every button is live (Preferences, City Options, New City, Save City,
//     Save As, Load, Exit); Save City on a city not kept in the browser yet opens the game's Save
//     As window on its name, whose Export to File hands the browser the city's file and whose tick
//     keeps it in the browser behind the "Saving..." box; Ctrl + S then saves over it; Load lists
// the game's four kinds; Exit asks the
//     game's two questions in the middle of the city's part of the screen, Cancel and the second
//     question's X leave the city open, and No leads to the menu with no city, no frame and the
//     loop playing again.
//  9. A second click on a starter town's row opens Starter Town Options (the difficulty, no date
//     or size); its tick loads the town under the name chosen, with no tip this time; with changes
//     not saved, Ctrl + L asks the save question first and No leads to the Load window.
// 10. Beyond the game: the Load window's Open Other File button opens the browser's file window;
//     closing it without a file leaves the window up; the city exported in 8, picked from outside
//     the game folder, is kept in the browser and loads under its file's name, numbered; Load City
//     then opens on the cities kept in the browser.
// usage: python3 serve.py, then node tests/game-opening.mjs [page]
// Functions and values of the page itself, used inside p.evaluate (the page is one script, so they
// are its globals).
/* global MENU_BACKDROP, MENU_BUTTONS, TITLE_PICTURE, UI_FILE, cityFolders, ctx, folderRows, frameLayout, opening, openRoot, settings, showMenu, showTitle, soundState */
import fs from 'node:fs';
import { chromium, soundsDiffer, soundsOf } from './page.mjs';
const [page_ = 'SC3JS.html'] = process.argv.slice(2);
const b = await chromium.launch();
const context = await b.newContext({
  viewport: { width: 1280, height: 800 },
  deviceScaleFactor: 1,
  acceptDownloads: true,
});
const p = await context.newPage();
const errs = [];
p.on('console', (m) => {
  if (m.type() === 'error') {
    errs.push(m.text());
  }
});
p.on('pageerror', (e) => errs.push(String(e)));
// the browser's file windows the page opens, caught from the start (section 10)
const choosers = [];
p.on('filechooser', (chooser) => choosers.push(chooser));
// the next file window the page opens, after `act`
const chooserAfter = async (act) => {
  const before = choosers.length;
  await act();
  for (let wait = 0; choosers.length === before && wait < 100; wait++) {
    await p.waitForTimeout(100);
  }
  return choosers[before];
};
let fails = 0;
const check = (ok, what, got) => {
  if (!ok) {
    fails++;
  }
  console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : JSON.stringify(got));
};
const frame = () =>
  p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const tree = () => p.evaluate(() => (window.sc3kui.desk.draw(), window.sc3kui.desk.tree()));
const piece = async (name) => (await tree()).find((w) => w.name === name);
const control = async (win, name) => {
  const found = await piece(win);
  return found ? found.controls.find((c) => c.name === name) : undefined;
};
// how many pixels of the page a pixel of the desk is
let scale = 1;
const middle = (c) => [(c.x + c.w / 2) * scale, (c.y + c.h / 2) * scale];
const click = async (win, name) => {
  const c = await control(win, name);
  await p.mouse.click(...middle(c));
  await frame();
  return c;
};
// a place on a button of the menu that is surely on it: the middle of its words
const onWords = (button) =>
  p.evaluate(
    ([name, by]) => {
      const win = window.sc3kui.desk.find('opening');
      const one = win.controls.find((c) => c.name === name);
      return [
        (one.x + one.wordsAt[0] + one.wordsSize[0] / 2) * by,
        (one.y + one.wordsAt[1] + one.wordsSize[1] / 2) * by,
      ];
    },
    [button, scale],
  );
const menuClick = async (button) => {
  await p.mouse.click(...(await onWords(button)));
  await frame();
};
// waits for the menu with its buttons on show
const menuUp = () =>
  p.waitForFunction(
    () => {
      const ui = window.sc3kui;
      const win = ui && ui.desk && ui.desk.find('opening');
      return win && ui.opening && win.controls.length === 8 && win.controls.every((c) => !c.hidden);
    },
    null,
    { timeout: 120000 },
  );
const gone = (name) =>
  p.waitForFunction((name) => !window.sc3kui.desk.find(name), name, { timeout: 20000 });
const up = (name) =>
  p.waitForFunction((name) => !!window.sc3kui.desk.find(name), name, { timeout: 20000 });
// one of the game's own texts, by its table and number: the test names them so, as the page does
const gameText = (table, number) =>
  p.evaluate(
    ([table, number]) => window.sc3kui.desk.paint.art.text(table, number),
    [table, number],
  );
const sound = () => p.evaluate(() => soundState());
const loops = async () => (await sound()).log.filter((line) => line.what === 'loop').length;
const now = () =>
  p.evaluate(() => {
    const s = window.sc3k;
    const ui = window.sc3kui;
    return {
      city: s.city ? s.name : null,
      scene: !!s.scene,
      opening: ui.opening,
      stage: opening.stage,
      desk: [ui.desk.w, ui.desk.h],
      windows: ui.desk.windows.map((w) => w.name),
      note: document.getElementById('openingnote').hidden
        ? null
        : document.getElementById('openingnote').textContent,
      notice: document.getElementById('notice').hidden
        ? null
        : document.getElementById('notice').textContent,
    };
  });
// a pixel of the page's canvas as 'r,g,b'
const screenAt = (x, y) =>
  p.evaluate(([x, y]) => [...ctx.getImageData(x, y, 1, 1).data].slice(0, 3).join(), [x, y]);

await p.goto('http://localhost:8765/' + page_ + '?still&sound');
await menuUp();
await frame();

// ----- 1. the main menu -----
let state = await now();
check(
  state.city === null && !state.scene && state.opening && state.stage === 'menu',
  'the page opens on the main menu with no city',
  state,
);
check(
  String(state.desk) === '1280,800' && String(state.windows) === 'opening',
  'the menu is the only thing on a desk of 1280 x 800, at scale 1',
  state,
);
const menu = await piece('opening');
check(
  menu.x === 0 && menu.y === 0 && menu.w === 1280 && menu.h === 800 && menu.panel,
  'it covers the desk',
  [menu.x, menu.y, menu.w, menu.h],
);
const placed = await p.evaluate(() => {
  const desk = window.sc3kui.desk;
  const win = desk.find('opening');
  return MENU_BUTTONS.map((spec) => {
    const one = win.controls.find((c) => c.name === spec.name);
    return [
      spec.name,
      one.x + one.pictureAt[0] - spec.x,
      one.y + one.pictureAt[1] - spec.y,
      one.x + one.wordsAt[0] - spec.label[0],
      one.y + one.wordsAt[1] - spec.label[1],
      one.text,
    ];
  });
});
check(
  placed.length === 7 && placed.every((one) => String(one.slice(1, 5)) === '240,100,240,100'),
  'the seven buttons and their words are where the game has them, 240 right and 100 down',
  placed,
);
const buttonWords = await p.evaluate(() =>
  MENU_BUTTONS.map((spec) => window.sc3kui.desk.paint.art.text(spec.text[0], spec.text[1])),
);
check(
  placed.map((one) => one[5]).join('|') === buttonWords.join('|') &&
    buttonWords.every((words) => words.length > 3) &&
    new Set(buttonWords).size === 7,
  'with the game’s words, each its own',
  placed.map((one) => one[5]),
);
// the screen: black round the backdrop, the backdrop's own pixels at its corners
const corners = await p.evaluate(() => {
  const picture = window.sc3kui.desk.paint.art.picture(UI_FILE.main, MENU_BACKDROP);
  const colour = (x, y) => {
    const value = picture.px[y * picture.w + x];
    return [value & 255, (value >> 8) & 255, (value >> 16) & 255].join();
  };
  const seen = (x, y) => [...ctx.getImageData(x, y, 1, 1).data].slice(0, 3).join();
  return {
    outside: [seen(239, 400), seen(1040, 400), seen(640, 99), seen(640, 700), seen(3, 3)],
    inside: [
      [seen(240, 100), colour(0, 0)],
      [seen(1039, 100), colour(799, 0)],
      [seen(240, 699), colour(0, 599)],
      [seen(1039, 699), colour(799, 599)],
      [seen(640, 130), colour(400, 30)],
    ],
  };
});
check(
  corners.outside.every((c) => c === '0,0,0') &&
    corners.inside.every(([seen, wanted]) => seen === wanted),
  'on the screen the backdrop is in the middle, pixel for pixel, and the rest is black',
  corners,
);
let s = await sound();
// a copy of the game without sound files: the three checks of the sound are then left
// out, and said to be
const hears = s.on;
const heard = (ok, what, got) =>
  hears ? check(ok, what, got) : console.log('SKIP', what, '(no sound files in this folder)');
heard(
  s.on &&
    s.log.length > 0 &&
    s.log[0].what === 'loop' &&
    s.log[0].file === 'music/3kloop.wav' &&
    !s.log.some((line) => line.what === 'loop end' || line.what === 'song'),
  'the menu’s loop is playing and no song',
  s.log.slice(0, 4),
);
// the title picture, then the menu
const title = await p.evaluate(async () => {
  showTitle();
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const picture = window.sc3kui.desk.paint.art.picture(UI_FILE.main, TITLE_PICTURE.number);
  const value = picture.px[0];
  const seen = (x, y) => [...ctx.getImageData(x, y, 1, 1).data].slice(0, 3).join();
  const got = {
    stage: opening.stage,
    controls: window.sc3kui.desk.find('opening').controls.length,
    // the picture is 640 x 480 in the middle of 1280 x 800: its corner at (320, 160)
    corner: [seen(320, 160), [value & 255, (value >> 8) & 255, (value >> 16) & 255].join()],
    outside: [seen(319, 400), seen(960, 400), seen(640, 159), seen(640, 640)],
  };
  const from = performance.now();
  await showMenu();
  got.waited = performance.now() - from;
  got.after = opening.stage;
  return got;
});
check(
  title.stage === 'title' &&
    title.controls === 0 &&
    title.corner[0] === title.corner[1] &&
    title.outside.every((c) => c === '0,0,0'),
  'the title picture stands alone in the middle of a black screen',
  title,
);
check(
  title.waited >= 500 && title.waited < 2000 && title.after === 'menu',
  'it stays at least half a second, then the menu comes',
  [title.waited, title.after],
);
await menuUp();

// ----- 2. the buttons -----
const frameOf = async (name) => (await control('opening', name)).value;
await p.mouse.move(5, 5);
await frame();
check((await frameOf('new')) === 0, 'a button at rest shows its first picture');
await p.mouse.move(...(await onWords('new')));
const frames = [];
for (let i = 0; i < 14; i++) {
  await p.waitForTimeout(90);
  frames.push(await frameOf('new'));
}
check(
  new Set(frames).size >= 6 &&
    frames.every((value) => value >= 0 && value <= 7) &&
    (await p.evaluate(() => window.sc3kui.desk.hot && window.sc3kui.desk.hot.name)) === 'new',
  'under the pointer it goes through its eight pictures',
  frames,
);
check((await frameOf('load')) === 0, 'while the others stay at rest');
await p.mouse.move(5, 5);
await p.waitForTimeout(200);
check((await frameOf('new')) === 0, 'and comes back to rest when the pointer leaves');
// the pointer is on a button only where its picture shows
const spots = await p.evaluate(() => {
  const win = window.sc3kui.desk.find('opening');
  const one = win.controls.find((c) => c.name === 'new');
  const picture = one.art;
  const spec = one.spec;
  const inWords = (x, y) =>
    x >= one.x + one.wordsAt[0] - 2 &&
    y >= one.y + one.wordsAt[1] - 2 &&
    x < one.x + one.wordsAt[0] + one.wordsSize[0] + 2 &&
    y < one.y + one.wordsAt[1] + one.wordsSize[1] + 2;
  let clear = null;
  let solid = null;
  for (let y = 4; y < spec.h - 4 && !(clear && solid); y += 3) {
    for (let x = 4; x < spec.w - 4 && !(clear && solid); x += 3) {
      const at = [one.x + one.pictureAt[0] + x, one.y + one.pictureAt[1] + y];
      // a pixel with its neighbours alike, so that the pointer's place is not on an edge
      const alike = [-1, 0, 1].every((dy) =>
        [-1, 0, 1].every(
          (dx) => !!picture.px[(y + dy) * picture.w + x + dx] === !!picture.px[y * picture.w + x],
        ),
      );
      if (!alike || inWords(...at)) {
        continue;
      }
      // not under another button either
      const others = win.controls.filter((c) => c !== one && c.has && c.has(...at));
      if (others.length) {
        continue;
      }
      if (picture.px[y * picture.w + x]) {
        solid = solid || at;
      } else {
        clear = clear || at;
      }
    }
  }
  return { clear, solid };
});
const hotAt = async ([x, y]) => {
  await p.mouse.move(x + 0.5, y + 0.5);
  await frame();
  return p.evaluate(() => (window.sc3kui.desk.hot ? window.sc3kui.desk.hot.name : null));
};
const onSolid = spots.solid ? await hotAt(spots.solid) : 'no place';
const onClear = spots.clear ? await hotAt(spots.clear) : 'no place';
check(
  onSolid === 'new' && onClear === null,
  'the pointer is on a button where its picture shows and not where it is see-through',
  [spots, onSolid, onClear],
);

// ----- 3. Load City -----
// the game's words the windows are checked against
const WINDOW = 'sc3stringswindow';
const MESSAGE = 'sc3stringsmessage';
const TOD = 'sc3stringstod';
const WORDS = {
  loadCity: await gameText(WINDOW, 0x220),
  loadStarter: await gameText(WINDOW, 0x2cf),
  loadTerrain: await gameText(WINDOW, 0x24c),
  lookIn: await gameText(WINDOW, 0x286),
  loading: await gameText(WINDOW, 0x2dc),
  exit: await gameText('sc3stringsgui', 0xa3),
  leaving: await gameText(MESSAGE, 0x16),
  saveFirst: await gameText(MESSAGE, 0x1f),
  okCancel: [await gameText(MESSAGE, 0x19), await gameText(MESSAGE, 7)].join(),
  yesNo: [await gameText(MESSAGE, 0x1b), await gameText(MESSAGE, 0x1c)].join(),
  tips: await gameText(TOD, 0x3b),
  saveAs: await gameText(WINDOW, 0x226),
  starterOptions: await gameText(WINDOW, 0x2d9),
  newCity: await gameText(WINDOW, 0x282),
};
check(
  Object.values(WORDS).every((words) => words.length > 1) &&
    new Set(Object.values(WORDS)).size === Object.keys(WORDS).length,
  'the folder has the words of the windows this test opens',
  WORDS,
);
await menuClick('load');
await up('load');
await frame();
let load = await piece('load');
check(
  load.title === WORDS.loadCity &&
    load.w === 478 &&
    load.h === 393 &&
    load.x === Math.floor((1280 - 478) / 2) &&
    load.y === Math.floor((800 - 353) / 2),
  'Load City opens the game’s window, 478 x 353 in the middle (and our row of 40 below it)',
  [load.title, load.x, load.y, load.w, load.h],
);
await p.waitForFunction(
  () => window.sc3kui.desk.find('opening').controls.every((c) => c.hidden),
  null,
  { timeout: 5000 },
);
check((await piece('opening')).controls.length === 0, 'the menu’s buttons go away while it is up');
const wantRows = await p.evaluate(() =>
  folderRows(cityFolders(window.sc3k.cities).folders, '').map((row) => [row.kind, row.text]),
);
const partOf = (name) => load.controls.find((c) => c.name === name);
const rowsShown = partOf('files').words.split('\n');
check(
  rowsShown.join('|') === wantRows.map((row) => row[1]).join('|') &&
    rowsShown.slice(0, 3).join() === 'Scenarios,StarterTowns,Terrains' &&
    rowsShown.includes('Farmsville'),
  'the list: the three folders, then the folder’s cities',
  rowsShown,
);
const figuresOf = (win) =>
  [1, 2, 3, 4, 5].map((n) => win.controls.find((c) => c.name === 'figure' + n).words);
// the record of the chosen file is read after the window is up
const chosenShown = () =>
  p.waitForFunction(
    () => {
      const win = window.sc3kui.desk.find('load');
      const map = win && win.controls.find((c) => c.name === 'map');
      return map && map.image;
    },
    null,
    { timeout: 10000 },
  );
await chosenShown();
load = await piece('load');
const firstCity = wantRows.find((row) => row[0] === 'file')[1];
check(
  partOf('files').chosen === 3 && partOf('filename').words === firstCity,
  'the first city is chosen, its name in the File Name field',
  [partOf('files').chosen, partOf('filename').words],
);
let figures = figuresOf(load);
check(
  partOf('map').value === '194 x 194' &&
    /: [\d,]+$/.test(figures[0]) &&
    /: -?\$[\d,]+$/.test(figures[1]) &&
    /: \d+\/\d+\/\d+$/.test(figures[2]) &&
    figures.every((line) => !line.includes('%')) &&
    figures[3].length > 8 &&
    figures[4].length > 8,
  'with its map and five lines of figures',
  [partOf('map').value, figures],
);
check(
  partOf('lookin').words === WORDS.lookIn &&
    partOf('folders').words.includes('Cities') &&
    partOf('stats').on === true,
  'the folders’ list names the Cities folder, and Show City Stats is ticked',
  [partOf('lookin').words, partOf('folders').words, partOf('stats').on],
);
// its sounds as the game's code plays them (SIMINIT.DLL 0x100137ca;
// docs/sound/WINDOW-SOUNDS-NOTES.md): the tick and the X 13, Show City Stats nothing
{
  const wrong = soundsDiffer(await soundsOf(p, 'load'), { ok: 'tick', close: 'tick', stats: '' });
  check(!wrong.length, "the Load window's clicks sound as the game's", wrong);
}
// a row of the list by its place among those on show
const rowAt = (list, index) => [(list.x + 30) * scale, (list.y + 1 + index * 17 + 8) * scale];
await p.mouse.click(...rowAt(partOf('files'), 5));
await frame();
await chosenShown();
load = await piece('load');
const other = figuresOf(load);
check(
  partOf('files').chosen === 5 &&
    partOf('filename').words === wantRows[5][1] &&
    other.join() !== figures.join() &&
    /: [\d,]+$/.test(other[0]),
  'a click on another row shows that city',
  [partOf('files').chosen, partOf('filename').words, other],
);
await click('load', 'stats');
load = await piece('load');
check(
  partOf('stats').on === false &&
    partOf('map').value === '' &&
    figuresOf(load).every((line) => !line) &&
    (await p.evaluate(() => settings.cityStats)) === false,
  'Show City Stats unticked takes the map and the figures away',
  [partOf('stats').on, partOf('map').value, figuresOf(load)],
);
await click('load', 'stats');
await chosenShown();
load = await piece('load');
check(
  partOf('stats').on === true && /: [\d,]+$/.test(figuresOf(load)[0]),
  'and ticked brings them back',
);
// into the starter towns by a second click, and back by the folder above
await p.waitForTimeout(600);
await p.mouse.click(...rowAt(partOf('files'), 1));
await p.mouse.click(...rowAt(partOf('files'), 1));
await frame();
await chosenShown();
load = await piece('load');
let inside = partOf('files').words.split('\n');
check(
  inside[0] === '' &&
    inside.length > 5 &&
    partOf('files').chosen === 1 &&
    partOf('map').value === '162 x 152' &&
    figuresOf(load).every((line) => !line),
  'a second click on StarterTowns goes into it: the folder above first, a town chosen with its picture and no figures',
  [inside.slice(0, 3), partOf('files').chosen, partOf('map').value],
);
await p.waitForTimeout(600);
await p.mouse.click(...rowAt(partOf('files'), 0));
await p.mouse.click(...rowAt(partOf('files'), 0));
await frame();
load = await piece('load');
check(
  partOf('files').words.split('\n').slice(0, 3).join() === 'Scenarios,StarterTowns,Terrains',
  'and a second click on the folder above leads back',
  partOf('files').words.split('\n').slice(0, 3),
);
await p.keyboard.press('Escape');
await gone('load');
await menuUp();
check((await now()).stage === 'menu', 'Esc puts the window away and the buttons return');

// ----- 4. the menu's other buttons -----
for (const [button, heading, first] of [
  ['starter', WORDS.loadStarter, 'starter'],
  ['terrain', WORDS.loadTerrain, 'terrain'],
]) {
  await menuClick(button);
  await up('load');
  await chosenShown();
  load = await piece('load');
  inside = partOf('files').words.split('\n');
  const wanted = await p.evaluate(
    (kind) =>
      folderRows(
        cityFolders(window.sc3k.cities).folders,
        kind === 'starter' ? 'StarterTowns' : 'Terrains',
      ).map((row) => row.text),
    first,
  );
  check(
    load.title === heading &&
      inside.join('|') === wanted.join('|') &&
      inside[0] === '' &&
      partOf('map').value === (first === 'starter' ? '162 x 152' : '194 x 194') &&
      figuresOf(load).every((line) => !line),
    heading + ': the same window in its folder, a picture and no figures',
    [load.title, inside.slice(0, 3), partOf('map').value],
  );
  await p.keyboard.press('Escape');
  await gone('load');
  await menuUp();
}
{
  await menuClick('scenario');
  await up('load');
  await chosenShown();
  load = await piece('load');
  const scenarios = partOf('files')
    .words.split('\n')
    .filter((t) => t);
  check(
    load.title === (await gameText('sestringsui', 2)) &&
      partOf('folders').words.split('\n').pop() === 'Scenarios' &&
      scenarios.length === 13 &&
      partOf('map').value === '163 x 152',
    'Play Scenario: the same window as Load Scenario, in the Scenarios folder, with its picture',
    [load.title, scenarios.length, partOf('map').value],
  );
  await p.keyboard.press('Escape');
  await gone('load');
  await menuUp();
}
await menuClick('preferences');
await up('preferences');
check(
  (await piece('preferences')).title === (await gameText('sc3stringswindow', 0x14e)),
  'Preferences opens the game’s Preferences window over the menu',
  (await piece('preferences')).title,
);
await p.keyboard.press('Escape');
await gone('preferences');
await menuUp();

// ----- 5. fitting the window -----
const sizeTo = async (width, height, deskW, deskH) => {
  await p.setViewportSize({ width, height });
  await p.waitForFunction(
    ([w, h]) => window.sc3kui.desk.w === w && window.sc3kui.desk.h === h,
    [deskW, deskH],
    { timeout: 10000 },
  );
  await frame();
};
await sizeTo(1600, 1200, 800, 600);
scale = 2;
const twice = await p.evaluate(() => {
  const win = window.sc3kui.desk.find('opening');
  return MENU_BUTTONS.every((spec) => {
    const one = win.controls.find((c) => c.name === spec.name);
    return one.x + one.pictureAt[0] === spec.x && one.y + one.pictureAt[1] === spec.y;
  });
});
check(
  twice && (await screenAt(0, 0)) === (await screenAt(1, 1)),
  'at 1600 x 1200 the menu is twice as large: the desk is 800 x 600 and every button at its measured place',
);
await menuClick('load');
await up('load');
load = await piece('load');
check(
  load.x === Math.floor((800 - 478) / 2) && load.y === Math.floor((600 - 353) / 2),
  'and Load City opens at the film’s place, (161, 123)',
  [load.x, load.y],
);
await p.keyboard.press('Escape');
await gone('load');
await sizeTo(640, 480, 640, 480);
scale = 1;
check(
  (await now()).stage === 'menu' && (await piece('opening')).w === 640,
  'at 640 x 480 the menu is still up, its middle on the screen',
);
await sizeTo(1280, 800, 1280, 800);
await menuUp();
// our settings window over the menu: its Information page, and the game's Preferences from it
await p.click('#gear');
await p.waitForSelector('#ours:not([hidden])');
await p.click('#tabinfo');
const info = await p.evaluate(() => document.getElementById('infobody').textContent);
check(
  /Opening screens\s*the main menu/.test(info) && /none open/.test(info),
  'its Information page says the main menu is up',
  info.slice(0, 300),
);
await p.click('#tabgeneral');
await p.click('#openprefs');
await up('preferences');
check(
  (await p.evaluate(() => document.getElementById('ours').hidden)) &&
    !!(await piece('preferences')),
  'its button opens the game’s Preferences over the menu, and our window goes',
);
await p.keyboard.press('Escape');
await gone('preferences');
// a setting the page no longer has is dropped as the page opens: the menu is on black
await p.evaluate(() =>
  localStorage.setItem('sc3k-settings', JSON.stringify({ openingFill: 'cover' })),
);
await p.reload();
await menuUp();
await frame();
check(
  (await screenAt(2, 2)) === '0,0,0' && !(await p.evaluate(() => 'openingFill' in settings)),
  'the menu is at its whole scale on black, whatever an older page kept',
  await screenAt(2, 2),
);

// ----- 6. Exit on the menu -----
await menuClick('exit');
await up('message');
let message = await piece('message');
const messageWords = (win) =>
  win.controls
    .filter((c) => c.name.startsWith('words'))
    .map((c) => c.words)
    .join(' ');
const answers = (win) =>
  win.controls.filter((c) => c.name.startsWith('answer')).map((c) => c.words);
check(
  message.title === WORDS.exit &&
    messageWords(message) === WORDS.leaving &&
    answers(message).join() === WORDS.okCancel &&
    message.w === 288 &&
    message.h === 139 &&
    message.x === Math.floor((1280 - 288) / 2) &&
    message.y === Math.floor((800 - 139) / 2),
  'Exit on the menu: the door opens, then the game’s question, 288 x 139 in the middle',
  [message.title, messageWords(message), answers(message), message.x, message.y],
);
await click('message', 'answer1');
await gone('message');
await menuUp();
check((await now()).stage === 'menu', 'Cancel leaves the menu');
await menuClick('exit');
await up('message');
await click('message', 'answer0');
await gone('message');
await p.waitForFunction(() => opening.stage === 'left', null, { timeout: 5000 });
state = await now();
check(
  state.stage === 'left' && /would close here/.test(state.note || ''),
  'OK leads to the title picture where the game would have closed, with a line of ours',
  state,
);
await p.mouse.click(640, 400);
await menuUp();
state = await now();
check(state.stage === 'menu' && state.note === null, 'a click there brings the menu back', state);

// ----- 7. loading a city -----
const loopsBefore = await loops();
await menuClick('load');
await up('load');
load = await piece('load');
const farm = wantRows.findIndex((row) => row[1] === 'Farmsville');
await p.evaluate((index) => {
  const win = window.sc3kui.desk.find('load');
  win.controls.find((c) => c.name === 'files').show(index);
  window.sc3kui.desk.touch();
}, farm);
await frame();
const listTop = await p.evaluate(
  () => window.sc3kui.desk.find('load').controls.find((c) => c.name === 'files').top,
);
await p.mouse.click(...rowAt(partOf('files'), farm - listTop));
await frame();
await chosenShown();
load = await piece('load');
figures = figuresOf(load);
check(
  partOf('filename').words === 'Farmsville' &&
    figures[0].endsWith(': 36,172') &&
    figures[1].endsWith(': $45,724') &&
    figures[2].endsWith(': 5/16/1904') &&
    figures[3].length > 8 &&
    figures[4].endsWith('Farmsville'),
  'Farmsville’s figures are its own',
  figures,
);
await click('load', 'ok');
await up('progress');
const box = await piece('progress');
check(
  box.title === WORDS.loading &&
    box.w === 256 &&
    box.h === 154 &&
    !(await piece('load')) &&
    !box.controls.some((c) => c.name === 'close'),
  'the tick puts the window away and the "Loading..." box up, with no X',
  [box.title, box.w, box.h],
);
await p.waitForFunction(
  () =>
    window.sc3k.scene &&
    window.sc3k.sim &&
    window.sc3k.sim.ready &&
    !window.sc3kui.desk.find('progress') &&
    window.sc3kui.desk.find('tips'),
  null,
  { timeout: 120000 },
);
await frame();
state = await now();
check(
  state.city === 'Farmsville' &&
    state.scene &&
    !state.opening &&
    !state.windows.includes('opening') &&
    ['toolbar', 'infobar', 'meter', 'smallmap'].filter((name) => state.windows.includes(name))
      .length >= 3,
  'the city opens with its frame and the opening screens are gone',
  state,
);
s = await sound();
const whats = s.log.map((line) => line.what);
heard(
  whats.lastIndexOf('loop end') > 0 && whats.lastIndexOf('song') > whats.lastIndexOf('loop end'),
  'the loop ends and a song starts',
  whats.slice(0, 12),
);
let tips = await piece('tips');
const tipText = (win) =>
  win.controls
    .filter((c) => c.name.startsWith('tip'))
    .map((c) => c.words)
    .join(' ');
const firstTip = tipText(tips);
check(
  tips.title === WORDS.tips &&
    tips.w === 307 &&
    tips.h === 274 &&
    tips.x === Math.floor((1280 - 307) / 2) &&
    tips.y === Math.floor((800 - 274) / 2) &&
    firstTip.length > 20 &&
    !tips.controls.some((c) => c.name === 'close'),
  'the tips window is in the middle of the screen with a tip and no X',
  [tips.title, tips.x, tips.y, tips.w, tips.h, firstTip],
);
await click('tips', 'next');
tips = await piece('tips');
check(
  tipText(tips).length > 20 && tipText(tips) !== firstTip,
  'Next Tip shows another',
  tipText(tips),
);
await click('tips', 'show');
tips = await piece('tips');
check(
  tips.controls.find((c) => c.name === 'show').on === false &&
    (await p.evaluate(() => settings.tips)) === false,
  '"Show tips at startup" unticked is kept with the page’s settings',
);
await click('tips', 'ok');
await gone('tips');

// ----- 8. the Settings menu -----
await p.evaluate(() => openRoot(8));
await frame();
let bar = await piece('toolbar');
const tool = (number) => bar.controls.find((c) => c.name === 'tool' + number);
check(
  ['9001', '900a', '9002', '9006', '9003', '9004', '9005'].every(
    (n) => tool(n) && !tool(n).disabled,
  ),
  'every button of the Settings menu is live',
  bar.controls.filter((c) => c.name.startsWith('tool')).map((c) => [c.name, c.disabled]),
);
// a download as { name, bytes }
const saved = async (act) => {
  const [download] = await Promise.all([p.waitForEvent('download', { timeout: 20000 }), act()]);
  const bytes = fs.readFileSync(await download.path());
  return { name: download.suggestedFilename(), bytes };
};
// Save City: the city is not kept in the browser yet, so the game's Save As window asks for its
// name first (tests/game-library.mjs goes through the library itself)
await p.mouse.click(...middle(tool('9002')));
await up('load');
load = await piece('load');
check(
  load.title === WORDS.saveAs &&
    partOf('filename').words === 'Farmsville' &&
    partOf('export') &&
    partOf('export').words === 'Export to File...',
  'Save City on a city not kept yet opens the game’s Save As window on the city’s name',
  [load.title, partOf('filename').words, partOf('export')],
);
const file = await saved(() => p.mouse.click(...middle(partOf('export'))));
check(
  file.name === 'Farmsville.sc3' && file.bytes.length > 100000,
  'its Export to File hands the browser the city’s file',
  [file.name, file.bytes.length],
);
await p.mouse.click(...middle(partOf('ok')));
await gone('load');
await gone('progress');
state = await now();
check(
  /Saved .Farmsville. in this browser/.test(state.notice || '') &&
    !(await p.evaluate(() => window.sc3k.unsaved)),
  'its tick keeps the city in the browser behind the “Saving...” box and says so',
  state.notice,
);
await p.evaluate(() => {
  document.getElementById('notice').hidden = true;
});
await p.keyboard.press('Control+s');
await p.waitForFunction(() => !document.getElementById('notice').hidden, null, { timeout: 10000 });
await gone('progress');
state = await now();
check(
  !state.windows.includes('load') && /Saved .Farmsville. in this browser/.test(state.notice || ''),
  'Ctrl + S saves over it with no window',
  state,
);
// the Load button's list
await p.evaluate(() => openRoot(8));
await frame();
bar = await piece('toolbar');
if (!tool('9003')) {
  await p.evaluate(() => openRoot(8));
  await frame();
  bar = await piece('toolbar');
}
await p.mouse.click(...middle(tool('9003')));
await frame();
const kinds = await piece('toollist');
check(
  kinds && kinds.controls.filter((c) => c.name.startsWith('item')).length === 4,
  'Load lists the game’s four kinds',
  kinds && kinds.controls.map((c) => [c.name, c.words, c.disabled]),
);
await click('toollist', 'item2');
await up('load');
load = await piece('load');
const room = await p.evaluate(() => frameLayout(window.sc3kui.desk.w, window.sc3kui.desk.h).city);
check(
  load.title === WORDS.loadStarter && partOf('files').words.startsWith('\n'),
  'its second name opens the Load window on the starter towns',
  [load.title, partOf('files').words.slice(0, 40)],
);
await p.keyboard.press('Escape');
await gone('load');
// Exit
const exitNow = async () => {
  await p.evaluate(() => openRoot(8));
  await frame();
  bar = await piece('toolbar');
  if (!tool('9005')) {
    await p.evaluate(() => openRoot(8));
    await frame();
    bar = await piece('toolbar');
  }
  await p.mouse.click(...middle(tool('9005')));
  await up('message');
  return piece('message');
};
message = await exitNow();
check(
  message.title === WORDS.exit &&
    messageWords(message) === WORDS.leaving &&
    answers(message).join() === WORDS.okCancel &&
    message.x === room.x + Math.floor((room.w - 288) / 2) &&
    message.y === room.y + Math.floor((room.h - 139) / 2),
  'Exit asks the game’s first question in the middle of the city’s part of the screen',
  [messageWords(message), message.x, message.y, room],
);
await click('message', 'answer1');
await gone('message');
check((await now()).city === 'Farmsville', 'Cancel leaves the city open');
await exitNow();
await click('message', 'answer0');
await p.waitForFunction(
  (words) => {
    const win = window.sc3kui.desk.find('message');
    return win && win.controls.some((c) => c.words === words);
  },
  WORDS.saveFirst,
  { timeout: 5000 },
);
message = await piece('message');
check(
  messageWords(message) === WORDS.saveFirst &&
    answers(message).join() === WORDS.yesNo &&
    message.x === room.x + Math.floor((room.w - 288) / 2),
  'OK asks the second, whether to save the game, Yes or No',
  [messageWords(message), answers(message)],
);
await click('message', 'close');
await gone('message');
check((await now()).city === 'Farmsville', 'its X leaves the city open too');
await exitNow();
await click('message', 'answer0');
await p.waitForFunction(
  (words) => {
    const win = window.sc3kui.desk.find('message');
    return win && win.controls.some((c) => c.words === words);
  },
  WORDS.saveFirst,
  { timeout: 5000 },
);
await click('message', 'answer1');
await menuUp();
await frame();
state = await now();
check(
  state.city === null && !state.scene && state.opening && String(state.windows) === 'opening',
  'No leads to the menu: no city, no frame, nothing else on the desk',
  state,
);
heard((await loops()) === loopsBefore + 1, 'and the menu’s loop plays again', [
  loopsBefore,
  await loops(),
]);
check(
  (await screenAt(3, 3)) === '0,0,0' && (await screenAt(640, 130)) !== '0,0,0',
  'the menu is on the screen again',
  [await screenAt(3, 3), await screenAt(640, 130)],
);

// ----- 9. a starter town, and the save question before loading -----
await menuClick('starter');
await up('load');
await chosenShown();
load = await piece('load');
const town = partOf('filename').words;
await p.waitForTimeout(600);
await p.mouse.click(...rowAt(partOf('files'), 1));
await p.mouse.click(...rowAt(partOf('files'), 1));
await up('starteroptions');
const options = await piece('starteroptions');
const optionNames = options.controls.map((c) => c.name);
check(
  options.title === WORDS.starterOptions &&
    optionNames.includes('level3') &&
    !optionNames.includes('year1900') &&
    !optionNames.includes('size256') &&
    !(await now()).city,
  'a second click on a starter town’s row opens Starter Town Options: the difficulty, no date or size',
  [options.title, optionNames],
);
await click('starteroptions', 'ok');
await p.waitForFunction(
  () =>
    window.sc3k.scene &&
    window.sc3k.sim &&
    window.sc3k.sim.ready &&
    !window.sc3kui.desk.find('progress') &&
    !window.sc3kui.opening,
  null,
  { timeout: 120000 },
);
await p.waitForTimeout(500);
state = await now();
check(
  state.city === WORDS.newCity &&
    !state.windows.includes('tips') &&
    state.windows.includes('toolbar'),
  'its tick loads the town under the name chosen, with no tip this time',
  [town, state],
);
await p.evaluate(() => {
  window.sc3k.unsaved = true;
});
await p.keyboard.press('Control+l');
await up('message');
message = await piece('message');
check(
  messageWords(message) === WORDS.saveFirst,
  'with changes not saved Ctrl + L asks the save question first',
  messageWords(message),
);
await click('message', 'answer1');
await up('load');
load = await piece('load');
check(
  load.title === WORDS.loadCity && (await now()).city === WORDS.newCity,
  'No leads to the Load window, the town still open under it',
  load.title,
);

// ----- 10. a city file from anywhere on the computer -----
const otherFile = partOf('other');
check(
  otherFile &&
    otherFile.words === 'Open Other File...' &&
    otherFile.x + otherFile.w <= partOf('ok').x,
  'the Load window has our Open Other File button, left of the tick',
  otherFile,
);
// the browser's file window, left without a file
let chooser = await chooserAfter(() => p.mouse.click(...middle(otherFile)));
check(
  chooser && chooser.isMultiple() && (await now()).windows.includes('load'),
  'it opens the browser’s file window (several files may be brought in at once), and the Load window stays up',
  chooser && chooser.isMultiple(),
);
// closed without a file (Playwright's way of pressing Cancel)
await chooser.setFiles([]);
await frame();
check(
  (await now()).windows.includes('load') && (await now()).city !== 'Farmsville (2)',
  'closing it without a file leaves the Load window up and the town open',
  await now(),
);
const elsewhere = fs.mkdtempSync('/tmp/sc3k-other-');
const pickedPath = elsewhere + '/' + file.name;
fs.writeFileSync(pickedPath, file.bytes);
chooser = await chooserAfter(() => p.mouse.click(...middle(otherFile)));
await chooser.setFiles(pickedPath);
await p.waitForFunction(
  () =>
    window.sc3k.city &&
    window.sc3k.name === 'Farmsville (2)' &&
    window.sc3k.sim &&
    window.sc3k.sim.ready &&
    !window.sc3kui.desk.find('progress'),
  null,
  { timeout: 120000 },
);
state = await now();
check(
  state.city === 'Farmsville (2)' &&
    !state.windows.includes('load') &&
    state.windows.includes('toolbar') &&
    !(await p.evaluate(() => window.sc3k.unsaved)),
  'a city file picked from elsewhere is kept in the browser and loads under its file’s name (numbered: “Farmsville” is kept already), with nothing to save',
  state,
);
if (state.windows.includes('tips')) {
  await click('tips', 'ok');
}
await p.keyboard.press('Control+l');
await up('load');
load = await piece('load');
check(
  load.controls.find((c) => c.name === 'folders').words.includes('Saved in Browser') &&
    partOf('files').words.split('\n').filter(Boolean).join() === 'Farmsville,Farmsville (2)',
  'Load City now opens on the cities kept in the browser, the two of them',
  [load.controls.find((c) => c.name === 'folders').words, partOf('files').words],
);
await p.keyboard.press('Escape');
await gone('load');
fs.rmSync(elsewhere, { recursive: true, force: true });

check(errs.length === 0, 'no errors on the page', errs);
console.log(fails ? fails + ' FAILED' : 'all passed');
await b.close();
process.exit(fails ? 1 : 0);
