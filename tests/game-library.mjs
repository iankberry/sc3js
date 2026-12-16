// The game page's library of cities kept in the browser, beyond the game (game/files/library.js,
// docs/ui/CITY-LIBRARY-NOTES.md).  At device scale 2, as on a Retina Mac.
//  1. Save As.  (A city just opened and put away is not autosaved.)  Ctrl + Alt + S opens the game's Save As window (the Load window saving) on the
//     city's name, its File Name typed into; the library is empty and listed as a folder of its
//     own; a name typed over the chosen one and Enter keeps the city in the browser under it
//     behind the "Saving..." box, says so, and the city goes by that name with nothing to save.
//  2. What is kept.  One city in the library with the figures of the bar (population, funds, the
//     date) and the city's own name and mayor in its record; the file's record says the same, and
//     its map is the city's size, a tile a pixel.
//  3. Save.  A month later Ctrl + S writes over the same city with no window: still one city,
//     written later, the record's date a month on.
//  4. Save As again.  A new name adds a second city; a name with a character no file name holds
//     gets the game's "not valid" message and saves nothing; the first city's name gets the
//     game's "File Exists!" question, No leaves the window up, Yes writes over that city.
//  4b. Renaming.  A city renamed in City Options is saved by Ctrl + S under its new name in its own
//     place, with no window, and City Options opens on the new name; renamed to another saved
//     city's name, Ctrl + S opens Save As on it instead; renamed back, it is kept under that name.
//  5. Autosaves.  The page put away (hidden) with a change autosaves the city into the autosaves'
//     folder, from the saved city it belongs to; hidden again with no change writes nothing; with
//     "Autosave in this browser" unticked in the Preferences nothing is written; the rule keeps
//     five and writes over the oldest (checks/checklibrary.mjs has the rest of the rules).
//  6. The Load window.  Load City opens on the library's folder: the autosaves' folder, then the
//     cities; a city shows its map and figures; Export hands the browser its file as kept;
//     Delete asks first and takes a city out; the autosaves' folder lists the newest first, each
//     row with the time it was written.
//  6b. Our settings window's Saved cities page.  It lists the saved city (open now, with its
//     record's figures) and the five autosaves under their own heading; Export hands the browser
//     the file, Export all a zip of the saved cities; Bring in city files keeps a file in the library; Delete asks with a second click,
//     then takes the city out; Open opens an autosave as the Load window's tick does.
//  7. Opening the page again.  With the menu up the page offers the newest autosave; Resume
//     loads it under the city's name; Ctrl + S then saves over the city it was autosaved from
//     with no window; opened again, nothing is offered (the city was saved after it).
//  8. The reasons.  A reason a zone is empty for, kept by the simulation, is saved beside the
//     city's file and read back when the saved city is opened: Query still shows it.
// usage: python3 serve.py, then node tests/game-library.mjs [page]
/* global applyCityChoices, cityChoices, dateOf, openCity, openCityOptions, queryAt, readPreview, settings */
import fs from 'node:fs';
import { chromium } from './page.mjs';
const [page_ = 'SC3JS.html'] = process.argv.slice(2);
const b = await chromium.launch();
const context = await b.newContext({
  viewport: { width: 1280, height: 800 },
  deviceScaleFactor: 2,
  acceptDownloads: true,
});
const p = await context.newPage();
const errs = [];
p.on('console', (m) => {
  // a page put away by the test cannot be told from a closed one: nothing of that is an error
  if (m.type() === 'error') {
    errs.push(m.text());
  }
});
p.on('pageerror', (e) => errs.push(String(e)));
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
// a control's middle, in the page's pixels (part pixels, as a Retina Mac's pointer gives)
const middle = (c) => [c.x + c.w / 2 + 0.25, c.y + c.h / 2 + 0.25];
const gone = (name) =>
  p.waitForFunction((name) => !window.sc3kui.desk.find(name), name, { timeout: 20000 });
const up = (name) =>
  p.waitForFunction(
    (name) => !!(window.sc3kui && window.sc3kui.desk && window.sc3kui.desk.find(name)),
    name,
    { timeout: 60000 },
  );
const gameText = (table, number) =>
  p.evaluate(([t, n]) => window.sc3kui.desk.paint.art.text(t, n), [table, number]);
const partOf = (win, name) => win.controls.find((c) => c.name === name);
const clickIn = async (win, name) => {
  const c = partOf(await piece(win), name);
  await p.mouse.click(...middle(c));
  await frame();
};
const notice = () =>
  p.evaluate(() => {
    const el = document.getElementById('notice');
    return el.hidden ? null : el.textContent;
  });
const hideNotice = () =>
  p.evaluate(() => {
    document.getElementById('notice').hidden = true;
  });
// the library as kept in the browser's database
const kept = () =>
  p.evaluate(
    () =>
      new Promise((done, failed) => {
        const opening = indexedDB.open('sc3k-cities', 1);
        opening.onerror = () => failed(opening.error);
        opening.onsuccess = () => {
          const step = opening.result.transaction('cities', 'readonly');
          const all = step.objectStore('cities').getAll();
          step.oncomplete = () => {
            opening.result.close();
            done(all.result);
          };
        };
      }),
  );
// a kept city's file's record, read in the page
const keptRecord = (id) =>
  p.evaluate(
    (id) =>
      new Promise((done) => {
        const opening = indexedDB.open('sc3k-cities', 1);
        opening.onsuccess = () => {
          const step = opening.result.transaction('files', 'readonly');
          const got = step.objectStore('files').get(id);
          step.oncomplete = () => {
            opening.result.close();
            const record = readPreview(new Uint8Array(got.result));
            done({
              figures: record.figures,
              picture: record.picture ? [record.picture.w, record.picture.h] : null,
              size: got.result.byteLength,
            });
          };
        };
      }),
    id,
  );
const barFigures = () =>
  p.evaluate(() => {
    const sim = window.sc3k.sim;
    return {
      population: sim.shown === undefined ? sim.stats.pop : sim.shown,
      funds: window.sc3k.city.funds,
      day: sim.day,
      size: window.sc3k.city.N,
    };
  });
const choices = () => p.evaluate(() => window.sc3k.city.choices);
const cityReady = (name) =>
  p.waitForFunction(
    (name) =>
      window.sc3k &&
      window.sc3k.city &&
      window.sc3k.name === name &&
      window.sc3k.sim &&
      window.sc3k.sim.ready &&
      window.sc3kui.desk &&
      !window.sc3kui.desk.find('progress'),
    name,
    { timeout: 120000 },
  );
// the page put away, as another tab or a closed window does
const putAway = async () => {
  await p.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
  });
  await p.waitForTimeout(400);
};
const days = (n) =>
  p.evaluate((n) => {
    for (let i = 0; i < n; i++) {
      window.sc3k.sim.step();
    }
  }, n);
// a row of a list, by its place from 0
const rowAt = (list, index) => [list.x + 30.25, list.y + 1 + index * 17 + 8.25];
const typeName = async (name) => {
  // the field's words are all chosen as the window opens: the first key takes their place
  await p.keyboard.type(name);
  await frame();
};
const saveAs = async () => {
  await p.keyboard.press('Control+Alt+s');
  await up('load');
  await frame();
  return piece('load');
};

await p.goto('http://localhost:8765/' + page_ + '?still&invented&city=Farmsville');
await cityReady('Farmsville');
for (const tips of ['tips']) {
  if (await piece(tips)) {
    await p.keyboard.press('Escape');
  }
}
const WORDS = {
  saveAs: await gameText('sc3stringswindow', 0x226),
  exists: await gameText('sc3stringsmessage', 0xd),
  overwrite: await gameText('sc3stringsmessage', 0xc),
  failed: await gameText('sc3stringsmessage', 0x2e),
};

// a city just opened and put away is not autosaved: nothing changed
await putAway();
check((await kept()).length === 0, 'a city just opened, put away, is not autosaved');

// ----- 1. Save As -----
let load = await saveAs();
check(
  load.title === WORDS.saveAs &&
    partOf(load, 'filename').words === 'Farmsville' &&
    partOf(load, 'folders').words === 'Saved in Browser' &&
    partOf(load, 'files').words === '',
  'Ctrl + Alt + S opens the game’s Save As window on the city’s name, on the empty library',
  [load.title, partOf(load, 'filename').words, partOf(load, 'folders').words],
);
await typeName('My Town');
check(
  partOf(await piece('load'), 'filename').words === 'My Town',
  'a name typed takes the place of the chosen one',
  partOf(await piece('load'), 'filename').words,
);
const before = await barFigures();
const ownNames = await choices();
await p.keyboard.press('Enter');
await gone('load');
await gone('progress');
check(
  (await notice()) === 'Saved “My Town” in this browser.' &&
    (await p.evaluate(() => window.sc3k.name)) === 'My Town' &&
    !(await p.evaluate(() => window.sc3k.unsaved)),
  'Enter keeps it in the browser, says so, and the city goes by that name with nothing to save',
  [await notice(), await p.evaluate(() => window.sc3k.name)],
);

// ----- 2. what is kept -----
let cities = await kept();
const town = cities[0];
const date = await p.evaluate((day) => {
  const d = dateOf(day);
  return [d.m, d.d, d.y];
}, before.day);
check(
  cities.length === 1 &&
    town.name === 'My Town' &&
    !town.auto &&
    town.figures.population === before.population &&
    town.figures.population > 0 &&
    town.figures.funds === before.funds &&
    town.figures.year === date[2] &&
    town.figures.name === ownNames.name &&
    town.figures.mayor === ownNames.mayor,
  'one city kept, with the bar’s population, funds and year and the city’s own names',
  [town, before, date, ownNames],
);
let record = await keptRecord(town.id);
check(
  JSON.stringify(record.figures) === JSON.stringify(town.figures) &&
    String(record.picture) === before.size + ',' + before.size &&
    record.size === town.size,
  'its file’s record says the same, with a map a tile a pixel',
  [record, town.figures],
);

// ----- 3. Save -----
await days(31);
await hideNotice();
await p.keyboard.press('Control+s');
await p.waitForFunction(() => !document.getElementById('notice').hidden, null, { timeout: 10000 });
await gone('progress');
cities = await kept();
record = await keptRecord(town.id);
check(
  !(await piece('load')) &&
    cities.length === 1 &&
    cities[0].id === town.id &&
    cities[0].savedAt > town.savedAt &&
    record.figures.day !== town.figures.day,
  'a month later Ctrl + S writes over the same city with no window',
  [cities, record.figures],
);

// ----- 4. Save As again -----
load = await saveAs();
check(
  partOf(load, 'files').words === 'My Town' && partOf(load, 'filename').words === 'My Town',
  'Save As lists the city kept, on its name',
  partOf(load, 'files').words,
);
await typeName('Second');
await p.keyboard.press('Enter');
await gone('load');
await gone('progress');
cities = await kept();
check(
  cities.length === 2 && cities.some((c) => c.name === 'Second'),
  'a new name adds a second city',
  cities.map((c) => c.name),
);
load = await saveAs();
await typeName('a/b');
await p.keyboard.press('Enter');
await up('message');
let message = await piece('message');
check(
  message.title === WORDS.failed && (await piece('load')),
  'a name with a character no file name holds gets the game’s message, the window stays',
  message.title,
);
await p.keyboard.press('Escape');
await gone('message');
await clickIn('load', 'filename');
for (let i = 0; i < 3; i++) {
  await p.keyboard.press('Backspace');
}
load = await piece('load');
const myRow = partOf(load, 'files');
// the first row, My Town (the rows are in the alphabet's order)
await p.mouse.click(...rowAt(myRow, 0));
await frame();
check(
  partOf(await piece('load'), 'filename').words === 'My Town',
  'a row clicked puts its name in the field',
  partOf(await piece('load'), 'filename').words,
);
await p.keyboard.press('Enter');
await up('message');
message = await piece('message');
check(
  message.title === WORDS.exists &&
    message.controls.some((c) => c.words === WORDS.overwrite) &&
    (await piece('load')),
  'the name of a city kept (not the open one) gets the game’s “File Exists!” question',
  message.controls.map((c) => c.words),
);
await clickIn('message', 'answer1');
await gone('message');
check(!!(await piece('load')), 'No leaves the window up');
await p.keyboard.press('Enter');
await up('message');
const secondId = cities.find((c) => c.name === 'Second').id;
await clickIn('message', 'answer0');
await gone('load');
await gone('progress');
cities = await kept();
check(
  cities.length === 2 &&
    (await p.evaluate(() => window.sc3k.name)) === 'My Town' &&
    cities.find((c) => c.name === 'My Town').savedAt >
      cities.find((c) => c.name === 'Second').savedAt,
  'Yes writes over that city',
  cities,
);

// ----- 4b. renaming in City Options -----
const rename = (name) =>
  p.evaluate((name) => {
    applyCityChoices({ ...cityChoices(window.sc3k.city, window.sc3k.name), name });
  }, name);
const savedNow = async () => {
  await hideNotice();
  await p.keyboard.press('Control+s');
  await p.waitForFunction(
    () => !document.getElementById('notice').hidden || !!window.sc3kui.desk.find('load'),
    null,
    { timeout: 10000 },
  );
  await gone('progress');
};
await rename('Renamed Town');
await savedNow();
cities = await kept();
const renamed = cities.find((c) => c.id === town.id);
check(
  !(await piece('load')) &&
    cities.length === 2 &&
    renamed.name === 'Renamed Town' &&
    renamed.figures.name === 'Renamed Town' &&
    (await p.evaluate(() => window.sc3k.name)) === 'Renamed Town' &&
    (await notice()) === 'Saved “Renamed Town” in this browser.',
  'a city renamed in City Options is saved by Ctrl + S under its new name, in its own place, with no window',
  [cities.map((c) => [c.id, c.name]), await p.evaluate(() => window.sc3k.name), await notice()],
);
const optionsName = await p.evaluate(() => {
  openCityOptions();
  const win = window.sc3kui.desk.find('cityoptions');
  const words = win.controls.filter((c) => c.kind === 'edit').map((c) => c.words);
  win.shut();
  return words[0];
});
check(optionsName === 'Renamed Town', 'City Options then opens on the new name', optionsName);
await rename('Second');
await savedNow();
load = await piece('load');
check(
  load &&
    load.title === WORDS.saveAs &&
    partOf(load, 'filename').words === 'Second' &&
    (await kept()).find((c) => c.id === town.id).name === 'Renamed Town',
  'renamed to the name of another saved city, Ctrl + S opens Save As on it and writes nothing yet',
  load && partOf(load, 'filename').words,
);
await p.keyboard.press('Escape');
await gone('load');
await rename('My Town');
await savedNow();
cities = await kept();
check(
  !(await piece('load')) &&
    cities.length === 2 &&
    cities.find((c) => c.id === town.id).name === 'My Town' &&
    (await p.evaluate(() => window.sc3k.name)) === 'My Town',
  'renamed back, Ctrl + S keeps it under that name again',
  cities.map((c) => [c.id, c.name]),
);

// ----- 5. autosaves -----
await days(3);
await putAway();
cities = await kept();
let autos = cities.filter((c) => c.auto);
check(
  autos.length === 1 && autos[0].name === 'My Town' && autos[0].from === town.id,
  'the page put away with a change autosaves the city, from the saved city it belongs to',
  autos,
);
await putAway();
check(
  (await kept()).filter((c) => c.auto).length === 1,
  'put away again with no change, nothing is written',
);
await p.evaluate(() => {
  settings.autosave = false;
});
await days(2);
await putAway();
check((await kept()).filter((c) => c.auto).length === 1, 'with autosaves off, nothing is written');
await p.evaluate(() => {
  settings.autosave = true;
});
const first = autos[0];
for (let i = 0; i < 5; i++) {
  await days(1);
  await putAway();
}
cities = await kept();
autos = cities.filter((c) => c.auto);
check(
  autos.length === 5 && !autos.some((c) => c.savedAt === first.savedAt),
  'five are kept: the sixth is written over the oldest',
  autos.map((c) => [c.id, c.savedAt]),
);

// ----- 6. the Load window -----
await p.keyboard.press('Control+l');
await up('message').catch(() => {});
if (await piece('message')) {
  // the game's question about changes not saved: No
  await clickIn('message', 'answer1');
}
await up('load');
await p.waitForFunction(
  () => {
    const win = window.sc3kui.desk.find('load');
    const map = win && win.controls.find((c) => c.name === 'map');
    return map && map.image;
  },
  null,
  { timeout: 10000 },
);
load = await piece('load');
const rows = partOf(load, 'files').words.split('\n');
check(
  partOf(load, 'folders').words.split('\n').pop() === 'Saved in Browser' &&
    rows.join() === ',Autosaves,My Town,Second' &&
    partOf(load, 'filename').words === 'My Town',
  'Load City opens on the library: the folder above, the autosaves’ folder, then the cities',
  [partOf(load, 'folders').words, rows],
);
const lines = [1, 2, 3, 4, 5].map((n) => partOf(load, 'figure' + n).words);
const mine = (await kept()).find((c) => c.name === 'My Town');
check(
  lines[0].includes(mine.figures.population.toLocaleString('en-US')) &&
    lines[4].includes(mine.figures.name),
  'a city shows its figures',
  [lines, mine.figures],
);
const [download] = await Promise.all([
  p.waitForEvent('download', { timeout: 20000 }),
  clickIn('load', 'exportfile'),
]);
const exported = fs.readFileSync(await download.path());
check(
  download.suggestedFilename() === 'My Town.sc3' && exported.length === mine.size,
  'Export hands the browser its file as kept',
  [download.suggestedFilename(), exported.length, mine.size],
);
// Delete on Second
load = await piece('load');
const list = partOf(load, 'files');
await p.mouse.click(...rowAt(list, 3));
await frame();
check(
  partOf(await piece('load'), 'filename').words === 'Second',
  'Second chosen',
  partOf(await piece('load'), 'filename').words,
);
await clickIn('load', 'delete');
await up('message');
await clickIn('message', 'answer0');
await gone('message');
await frame();
load = await piece('load');
check(
  partOf(load, 'files').words.split('\n').join() === ',Autosaves,My Town' &&
    !(await kept()).some((c) => c.id === secondId),
  'Delete asks first, then takes it out of the library and the list',
  partOf(load, 'files').words,
);
// the autosaves' folder
await p.mouse.click(...rowAt(list, 1));
await p.mouse.click(...rowAt(list, 1));
await frame();
await p.waitForTimeout(300);
load = await piece('load');
const autoRows = partOf(load, 'files').words.split('\n').filter(Boolean);
check(
  autoRows.length === 5 && autoRows.every((row) => /^My Town, \d+:\d\d [AP]M$/.test(row)),
  'the autosaves’ folder lists five, each with the time it was written',
  autoRows,
);
await p.keyboard.press('Escape');
await gone('load');

// ----- 6b. our settings window's Saved cities page -----
const cityRows = () =>
  p.evaluate(() =>
    [...document.querySelectorAll('#citylists section')].map((part) => [
      part.querySelector('h3').textContent,
      [...part.querySelectorAll('.cityrow')].map((row) => ({
        id: +row.dataset.id,
        name: row.querySelector('.cityname').firstChild.textContent,
        open: !!row.querySelector('.citytag'),
        line: row.querySelector('.hint').textContent,
      })),
    ]),
  );
const rowButton = (id, act) => '.cityrow[data-id="' + id + '"] button[data-act="' + act + '"]';
await p.keyboard.press('Backquote');
await p.click('#tabcities');
let parts = await cityRows();
const savedRows = parts.find(([heading]) => heading === 'Saved');
const autoParts = parts.find(([heading]) => heading === 'Autosaves');
check(
  parts.map(([heading]) => heading).join() === 'Saved,Autosaves' &&
    savedRows[1].map((row) => row.name).join() === 'My Town' &&
    savedRows[1][0].open &&
    savedRows[1][0].line.includes(
      'population ' + mine.figures.population.toLocaleString('en-US'),
    ) &&
    autoParts[1].length === 5,
  'the Saved cities page lists the saved city, open now, with its figures, then five autosaves',
  parts,
);
const [fromPage] = await Promise.all([
  p.waitForEvent('download', { timeout: 20000 }),
  p.click(rowButton(mine.id, 'export')),
]);
check(
  fromPage.suggestedFilename() === 'My Town.sc3',
  'its Export hands the browser the file',
  fromPage.suggestedFilename(),
);
// the names in a zip's directory, read from its end record
const zipNames = (bytes) => {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  const end = bytes.length - 22;
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  const names = [];
  for (let i = 0; i < count; i++) {
    const length = view.getUint16(at + 28, true);
    names.push(new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + length)));
    at += 46 + length + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  return names;
};
const [zipped] = await Promise.all([
  p.waitForEvent('download', { timeout: 20000 }),
  p.click('#exportall'),
]);
const zipBytes = fs.readFileSync(await zipped.path());
check(
  /^SC3JS cities \d{4}-\d\d-\d\d\.zip$/.test(zipped.suggestedFilename()) &&
    zipNames(zipBytes).join() === 'My Town.sc3' &&
    zipBytes.includes(exported),
  'Export all saved cities hands the browser one zip of the saved cities, the autosaves left out',
  [zipped.suggestedFilename(), zipNames(zipBytes)],
);
const [chooser] = await Promise.all([
  p.waitForEvent('filechooser', { timeout: 10000 }),
  p.click('#importcities'),
]);
await chooser.setFiles({
  name: 'Third.sc3',
  mimeType: 'application/octet-stream',
  buffer: exported,
});
await p.waitForFunction(() =>
  /Brought in one city/.test(document.getElementById('citiesstatus').textContent),
);
const third = (await kept()).find((c) => c.name === 'Third');
parts = await cityRows();
check(
  !!third &&
    parts[0][1].some((row) => row.id === third.id) &&
    third.figures.population === mine.figures.population,
  'Bring in city files keeps a file in the library, listed with its record’s figures',
  [third, parts[0]],
);
await p.click(rowButton(third.id, 'delete'));
const asked = await p.textContent(rowButton(third.id, 'delete'));
check(
  asked === 'Delete for good?' && (await kept()).some((c) => c.id === third.id),
  'Delete asks first, with a second click',
  asked,
);
await p.click(rowButton(third.id, 'delete'));
await p.waitForFunction(() => /Deleted/.test(document.getElementById('citiesstatus').textContent));
parts = await cityRows();
check(
  !(await kept()).some((c) => c.id === third.id) && !parts[0][1].some((row) => row.id === third.id),
  'and then takes it out of the library and the page',
  parts[0],
);
const someAuto = autoParts[1][4];
await p.click(rowButton(someAuto.id, 'open'));
await up('message').catch(() => {});
if (await piece('message')) {
  // the game's question about changes not saved: No
  await clickIn('message', 'answer1');
}
await cityReady('My Town');
check(
  (await p.evaluate(() => document.getElementById('ours').hidden)) &&
    (await p.evaluate(
      (id) => window.sc3k.cities[window.sc3k.cityIndex].library.id === id,
      someAuto.id,
    )),
  'Open closes our window and opens the city, as the Load window’s tick does',
);
if (await piece('tips')) {
  await p.keyboard.press('Escape');
}

// ----- 7. opening the page again -----
await p.goto('http://localhost:8765/' + page_ + '?still&invented');
await up('message');
message = await piece('message');
const offered = message.controls
  .map((c) => c.words)
  .filter(Boolean)
  .join(' ');
check(
  message.title === 'Autosave' &&
    /Resume "My Town", autosaved (just now|1 minute ago|\d+ minutes ago)\? Resume Not Now$/.test(
      offered,
    ),
  'with the menu up the page offers the newest autosave',
  offered,
);
await clickIn('message', 'answer0');
await cityReady('My Town');
if (await piece('tips')) {
  await p.keyboard.press('Escape');
}
await hideNotice();
await p.keyboard.press('Control+s');
await p.waitForFunction(() => !document.getElementById('notice').hidden, null, { timeout: 10000 });
await gone('progress');
cities = await kept();
check(
  !(await piece('load')) &&
    cities.filter((c) => !c.auto).length === 1 &&
    cities.find((c) => !c.auto).savedAt >
      Math.max(...cities.filter((c) => c.auto).map((c) => c.savedAt)),
  'Resume loads it; Ctrl + S saves over the city it was autosaved from, with no window',
  cities.map((c) => [c.name, c.auto, c.savedAt]),
);
// ----- 8. the reasons a zone is empty or abandoned for -----
// a reason put on a zoned tile, the city saved: the library keeps it beside the file
const reasonAt = await p.evaluate(() => {
  const { city, sim } = window.sc3k;
  for (let k = 0; k < city.N * city.N; k++) {
    const x = k % city.N;
    const y = (k - x) / city.N;
    if (city.zoneAt(x, y) && queryAt(sim, x, y, {}).what === 'land') {
      sim.setWhy(k, 13);
      return [x, y];
    }
  }
  return null;
});
await hideNotice();
await p.keyboard.press('Control+s');
await p.waitForFunction(() => !document.getElementById('notice').hidden, null, { timeout: 10000 });
await gone('progress');
await p.goto('http://localhost:8765/' + page_ + '?still&invented');
await p.waitForFunction(() => window.sc3kui && window.sc3kui.opening, null, { timeout: 120000 });
await p.waitForTimeout(1500);
check(!(await piece('message')), 'opened again, nothing is offered: the city was saved after it');
await p.evaluate(() =>
  openCity(window.sc3k.cities.findIndex((entry) => entry.library && !entry.library.auto)),
);
await cityReady('My Town');
const reason = await p.evaluate(([x, y]) => {
  const { sim } = window.sc3k;
  const row = queryAt(sim, x, y, {}).rows.find((one) => one.id === 0x45e5f4d6);
  return [sim.whyAt(x, y), row && row.label, row && row.value];
}, reasonAt);
check(
  reasonAt &&
    reason.join('|') === '13|Reason for Lack of Development:|Lack of demand for this zone',
  'a saved city opened again still says why a zone is empty (the game forgets; the page keeps it)',
  reason,
);

check(errs.length === 0, 'no errors on the page', errs);
console.log(fails ? fails + ' FAILED' : 'all passed');
await b.close();
process.exit(fails ? 1 : 0);
