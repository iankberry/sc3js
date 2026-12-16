// Customize Your City on the game page: the Building List Editor
// (game/buildings/list-editor-window.js; docs/systems/CUSTOMIZE-NOTES.md), on Berlin, at device
// scale 2 with the pointer between pixels.
//  1. The Manager's Edit List opens the editor, 513 x 345 under the game's title, and puts the
//     Manager out of sight: the Active List holds the user-made buildings by name, the first
//     chosen with its picture and size; Remove live, Add grey; Look in shows the Buildings folder
//     and its building files by name.
//  2. Choosing a file takes the Active List's choice away, greys Remove and makes Add live once
//     the file is read; its picture and size show.
//  3. Add puts a file's building in its place by name, marked "+ ".  Adding one whose name is on
//     the list asks the game's question: No changes nothing, Yes puts it in place of the other.
//  4. Remove asks the game's question; Yes takes the building off and chooses the row after it.
//  5. The X keeps nothing: the Manager comes back, the list as it was.
//  6. The tick asks the game's question: Cancel stays, OK changes the list for every city (the
//     building taken off is gone, those put on are there, drawn from their files' pictures) and
//     takes out of the city's set the pair of the building taken off.  The Manager comes back
//     with its list filled again.
//  7. The window is drawn the same as one drawn from scratch.
//  8. The list is kept: the page read again has it.
//  9. The Building Replacement window's Edit List opens it too, and it comes back after.
// 10. Beyond the game, Open Other File takes building files from anywhere on the computer into
//     the Other Files folder (a file that is not one is refused with a notice); one put on the
//     list from there is kept in the browser and read again with the page; taken off the list,
//     the browser forgets it.
// The game's words are read by table and number, never quoted.
// usage: python3 serve.py, then node tests/game-listeditor.mjs [page]
/* global openQuery */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openBrowser } from './page.mjs';
const [page_ = 'SC3JS.html'] = process.argv.slice(2);
const { b, p, errs } = await openBrowser({
  viewport: { width: 1280, height: 800 },
  deviceScaleFactor: 2,
});
const ready = () =>
  p.waitForFunction(
    () =>
      window.sc3k &&
      window.sc3k.scene &&
      window.sc3k.sim &&
      window.sc3k.sim.ready &&
      window.sc3kui.desk,
    null,
    { timeout: 120000 },
  );
await p.goto('http://localhost:8765/' + page_ + '?still&invented&city=Berlin, Germany');
await ready();
let fails = 0;
const check = (ok, what, got) => {
  if (!ok) {
    fails++;
  }
  console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : JSON.stringify(got));
};
const frame = () =>
  p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const settle = () => p.waitForTimeout(400);
const tree = () => p.evaluate(() => (window.sc3kui.desk.draw(), window.sc3kui.desk.tree()));
const piece = async (name) => (await tree()).find((w) => w.name === name);
const control = async (win, name) => {
  const found = await piece(win);
  return found ? found.controls.find((c) => c.name === name) : undefined;
};
const middle = (c) => [c.x + Math.floor(c.w / 2) + 0.25, c.y + Math.floor(c.h / 2) + 0.25];
const click = async (win, name) => {
  const c = await control(win, name);
  await p.mouse.click(...middle(c));
  await frame();
  return c;
};
const words = (number, table = 'sestringsui') =>
  p.evaluate(([n, t]) => window.sc3kui.desk.paint.art.text(t, n), [number, table]);
const question = (number) => words(number, 'bambestringsmain');
const said = async (name) => (await control('listEditor', name)) || {};
const rowsOf = async (name) => ((await said(name)).words || '').split('\n').filter(Boolean);
// clicks row `index` of a list of the editor (its rows `row` tall), scrolled there first
const clickRow = async (name, index, row) => {
  await p.evaluate(
    ([n, i]) => {
      const list = window.sc3kui.desk.find('listEditor').controls.find((c) => c.name === n);
      list.show(i);
    },
    [name, index],
  );
  const list = await said(name);
  const top = await p.evaluate(
    (n) => window.sc3kui.desk.find('listEditor').controls.find((c) => c.name === n).top,
    name,
  );
  await p.mouse.click(list.x + 30.25, list.y + 1 + (index - top) * row + row / 2 + 0.25);
  await frame();
  await settle();
};
const FILE_ROW = 17;
const ACTIVE_ROW = 16;
// the message box's words run together
const boxWords = (box) =>
  box.controls
    .map((c) => c.words || '')
    .join(' ')
    .replace(/\s+/g, ' ');
const sameWords = (box, text) => boxWords(box).includes(text.replace(/\s+/g, ' '));
const fromSettings = async (tool) => {
  const bar = await piece('toolbar');
  if (!bar.controls.some((c) => c.name === tool)) {
    await click('toolbar', 'root8');
  }
  await click('toolbar', tool);
};
const openManager = async () => {
  await fromSettings('tool900a');
  await click('cityoptions', 'select');
  await settle();
};
const openEditor = async () => {
  await click('manager', 'editList');
  await settle();
};
const listed = () =>
  p.evaluate(() =>
    [...window.sc3k.assets.userBuildings.values()]
      .map((one) => one.name)
      .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)),
  );

// ----- 1. the window -----
await openManager();
const editList = await control('manager', 'editList');
check(editList && !editList.disabled, 'the Manager’s Edit List is live', editList);
await openEditor();
const win = await piece('listEditor');
const names = await listed();
check(
  win && win.w === 513 && win.h === 345 && win.title === (await words(0x13b)),
  'Edit List opens the Building List Editor, 513 x 345, under the game’s title',
  win && [win.w, win.h, win.title],
);
check(
  await p.evaluate(() => window.sc3kui.desk.find('manager').hidden),
  'the Manager is out of sight while it is open',
);
check(
  (await rowsOf('active')).join('|') === names.join('|') && (await said('active')).chosen === 0,
  'the Active List holds the user-made buildings by name, the first chosen',
  [await rowsOf('active'), names],
);
const firstLot = await p.evaluate(
  (name) => [...window.sc3k.assets.userBuildings.values()].find((one) => one.name === name).lot,
  names[0],
);
check(
  (await said('size')).words === (await words(0x133)) + ' ' + firstLot + 'x' + firstLot &&
    (await said('picture')).words !== '',
  'its picture and size show',
  [await said('size'), await said('picture')],
);
check(
  !(await said('remove')).disabled &&
    (await said('add')).disabled &&
    (await said('remove')).words === (await words(0x13e)) &&
    (await said('add')).words === (await words(0x13f)),
  'Remove live, Add grey, in the game’s words',
  [await said('remove'), await said('add')],
);
const files = await rowsOf('files');
const served = await p.evaluate(() =>
  window.sc3k.buildingFiles.map((file) =>
    file.path
      .split('/')
      .pop()
      .replace(/\.bld$/i, ''),
  ),
);
check(
  files.length === served.length &&
    files.length > 0 &&
    files.every((name, i) => i === 0 || files[i - 1].toUpperCase() <= name.toUpperCase()) &&
    (await said('folders')).words === 'Buildings\nOther Files' &&
    (await said('folders')).chosen === 0 &&
    (await said('activeLabel')).words === (await words(0x13c)) &&
    (await said('lookInLabel')).words === (await words(0x13d)),
  'Look in shows the Buildings folder (and ours, Other Files) and its building files by name',
  [files, served, await said('folders')],
);

// ----- 2. choosing a file -----
const tutorial = files.indexOf('Tutorial House');
check(tutorial >= 0, 'the folder has the Tutorial House, which is not on the list', files);
await clickRow('files', tutorial, FILE_ROW);
check(
  (await said('active')).chosen === -1 &&
    (await said('remove')).disabled &&
    !(await said('add')).disabled &&
    (await said('picture')).words === 'file' &&
    (await said('size')).words === (await words(0x133)) + ' 1x1',
  'choosing a file takes the Active List’s choice away; Remove grey, Add live; its picture and size show',
  [await said('active'), await said('remove'), await said('add'), await said('size')],
);

// ----- 3. Add -----
await click('listEditor', 'add');
let active = await rowsOf('active');
const tutorialRow = active.indexOf('+ Tutorial House');
check(
  tutorialRow > 0 &&
    active.length === names.length + 1 &&
    active[tutorialRow - 1] < 'Tutorial House' &&
    (tutorialRow === active.length - 1 || active[tutorialRow + 1] > 'Tutorial House'),
  'Add puts the building in its place by name, marked “+ ”',
  active,
);
const hotel = files.indexOf('Hotel Splash');
await clickRow('files', hotel, FILE_ROW);
await click('listEditor', 'add');
let box = await piece('message');
check(
  box && box.title === (await question(0xd)) && sameWords(box, await question(0xe)),
  'adding a building whose name is on the list asks the game’s question',
  box && [box.title, boxWords(box)],
);
await click('message', 'answer1');
check(
  (await rowsOf('active')).join('|') === active.join('|'),
  'No changes nothing',
  await rowsOf('active'),
);
await click('listEditor', 'add');
await click('message', 'answer0');
active = await rowsOf('active');
check(
  active.includes('+ Hotel Splash') &&
    !active.includes('Hotel Splash') &&
    active.length === names.length + 1,
  'Yes puts it in place of the other',
  active,
);

// ----- 4. Remove -----
const dupont = active.indexOf('Dupont House');
await clickRow('active', dupont, ACTIVE_ROW);
check((await said('active')).chosen === dupont, 'a row of the Active List is chosen again');
await click('listEditor', 'remove');
box = await piece('message');
check(
  box && box.title === (await question(0x22)) && sameWords(box, await question(0x23)),
  'Remove asks the game’s question',
  box && [box.title, boxWords(box)],
);
await click('message', 'answer0');
active = await rowsOf('active');
check(
  !active.includes('Dupont House') && (await said('active')).chosen === dupont,
  'Yes takes the building off and chooses the row after it',
  [active, await said('active')],
);

// ----- 5. the X -----
await click('listEditor', 'close');
check(
  !(await piece('listEditor')) &&
    !(await p.evaluate(() => window.sc3kui.desk.find('manager').hidden)) &&
    (await listed()).join('|') === names.join('|'),
  'the X keeps nothing and the Manager comes back',
  await listed(),
);

// ----- 6. the tick -----
// a pair of the city for the Dupont House, which is taken off below
const pair = await p.evaluate(() => {
  const s = window.sc3k;
  const dupont = [...s.assets.userBuildings.values()].find((one) => one.name === 'Dupont House');
  const id = [...s.assets.replaceableList().keys()].find((key) => {
    const record = s.assets.ownOccupant(0x57e, key);
    return record && Math.max(...(record.get(0x66) || [1])) === dupont.lot;
  });
  s.city.replacementSet.replacements.set(id, dupont.number);
  return { id, number: dupont.number };
});
await openEditor();
await clickRow('files', tutorial, FILE_ROW);
await click('listEditor', 'add');
await clickRow('active', (await rowsOf('active')).indexOf('Dupont House'), ACTIVE_ROW);
await click('listEditor', 'remove');
await click('message', 'answer0');
await click('listEditor', 'ok');
box = await piece('message');
check(
  box && box.title === (await question(0xf)) && sameWords(box, await question(0x25)),
  'the tick asks the game’s question',
  box && [box.title, boxWords(box)],
);
await click('message', 'answer1');
check(!!(await piece('listEditor')), 'Cancel leaves the window open');

// ----- 7. drawn from scratch -----
const area = () =>
  p.evaluate(() => {
    const w = window.sc3kui.desk.find('listEditor');
    const c = document.getElementById('view');
    const ratio = c.width / c.clientWidth;
    const d = c
      .getContext('2d')
      .getImageData(w.x * ratio, w.y * ratio, w.w * ratio, w.h * ratio).data;
    let sum = 0;
    for (let i = 0; i < d.length; i += 1) {
      sum = (sum * 31 + d[i]) >>> 0;
    }
    return sum;
  });
await p.mouse.move(20.25, 20.25);
await settle();
await frame();
const drawn = await area();
await p.evaluate(() => {
  const d = window.sc3kui.desk;
  const w = d.find('listEditor');
  d.close(w);
  d.open(w, w.x, w.y);
});
await frame();
check(drawn === (await area()), 'the window is drawn the same as one drawn from scratch');

await click('listEditor', 'ok');
await click('message', 'answer0');
await settle();
const after = await p.evaluate((pairId) => {
  const s = window.sc3k;
  const all = [...s.assets.userBuildings.values()];
  const tutorialHouse = all.find((one) => one.name === 'Tutorial House');
  const table = tutorialHouse && s.assets.spriteTable(tutorialHouse.table);
  const sprites = table ? table.entries.map((entry) => s.assets.sprite(entry.sprite)) : [];
  return {
    names: all.map((one) => one.name),
    tutorial: tutorialHouse && {
      lot: tutorialHouse.lot,
      path: tutorialHouse.path,
      entries: table ? table.entries.length : 0,
      widths: sprites.map((sprite) => sprite && sprite.w),
    },
    pair: s.city.replacementSet.replacements.has(pairId),
    kept: JSON.parse(localStorage.getItem('sc3k-building-list') || 'null'),
    editor: !!window.sc3kui.desk.find('listEditor'),
    manager: window.sc3kui.desk.find('manager') && !window.sc3kui.desk.find('manager').hidden,
  };
}, pair.id);
check(
  !after.editor &&
    after.manager &&
    !after.names.includes('Dupont House') &&
    after.names.includes('Tutorial House'),
  'OK changes the list: the building taken off is gone, the one put on is there; the Manager comes back',
  after,
);
check(
  after.tutorial &&
    after.tutorial.lot === 1 &&
    after.tutorial.entries === 20 &&
    after.tutorial.widths.join() ===
      [8, 8, 8, 8, 16, 16, 16, 16, 32, 32, 32, 32, 64, 64, 64, 64, 64, 64, 64, 64].join(),
  'the building put on is drawn from its file’s picture at the lot’s width in every zoom',
  after.tutorial,
);
check(!after.pair, 'the city’s pair for the building taken off is taken out', after);
check(
  after.kept &&
    after.kept.added.some((one) => /Tutorial House\.bld$/.test(one.path)) &&
    after.kept.removed.includes(pair.number),
  'the browser keeps the list',
  after.kept,
);
const managerList = await p.evaluate(() =>
  window.sc3kui.desk
    .find('manager')
    .controls.find((c) => c.name === 'list')
    .rows.slice(),
);
check(
  managerList.includes('Tutorial House'),
  'the Manager’s list (1 x 1) is filled again and has the building put on',
  managerList,
);
await click('manager', 'close');

// ----- 8. kept -----
await p.reload();
await ready();
const again = await listed();
check(
  again.includes('Tutorial House') && !again.includes('Dupont House'),
  'the page read again has the list as the editor left it',
  again,
);

// ----- 9. the Building Replacement window -----
const one = await p.evaluate(() => {
  const s = window.sc3k;
  const building = s.city.buildings.find(
    (b) => (b.st & 255) === 1 && s.assets.isReplaceable(b.id) && (b.w || 1) === 1,
  );
  return building && { x: building.x, y: building.y };
});
await p.evaluate(([x, y]) => openQuery(x, y), [one.x, one.y]);
await frame();
await click('query', 'replace');
await settle();
const replaceEdit = await control('replacement', 'editList');
check(replaceEdit && !replaceEdit.disabled, 'the Building Replacement window’s Edit List is live');
await click('replacement', 'editList');
await settle();
check(
  !!(await piece('listEditor')) &&
    (await p.evaluate(() => window.sc3kui.desk.find('replacement').hidden)),
  'it opens the editor, the window out of sight',
);
await click('listEditor', 'ok');
await settle();
check(
  !(await piece('listEditor')) &&
    !(await p.evaluate(() => window.sc3kui.desk.find('replacement').hidden)),
  'the tick with nothing changed puts it away and the window comes back',
);

// ----- 10. Open Other File -----
const elsewhere = fs.mkdtempSync(path.join(os.tmpdir(), 'sc3k-other-'));
const unpaintedFile = await p.evaluate(
  () => window.sc3k.buildingFiles.find((file) => /Zweikky Unpainted\.bld$/i.test(file.path)).path,
);
const gameFolder = fs.existsSync('game') ? 'game' : '../game';
const unpaintedPath = [unpaintedFile, unpaintedFile.replace(/^[^/]*\//, '')]
  .map((one) => path.join(gameFolder, one))
  .find((one) => fs.existsSync(one));
fs.copyFileSync(unpaintedPath, path.join(elsewhere, 'My Tower.bld'));
fs.writeFileSync(path.join(elsewhere, 'notes.bld'), 'not a building');
await click('replacement', 'editList');
await settle();
const other = await said('other');
check(
  other && other.words === 'Open Other File...' && other.x + other.w < (await said('ok')).x,
  'Open Other File stands left of the tick',
  other,
);
const chooser = p.waitForEvent('filechooser');
await click('listEditor', 'other');
await (
  await chooser
).setFiles([path.join(elsewhere, 'My Tower.bld'), path.join(elsewhere, 'notes.bld')]);
await settle();
await settle();
check(
  (await said('folders')).chosen === 1 &&
    (await rowsOf('files')).join('|') === 'My Tower' &&
    (await said('files')).chosen === 0 &&
    !(await said('add')).disabled &&
    (await said('picture')).words === 'file',
  'the file picked is listed in Other Files, chosen, with Add live',
  [await said('folders'), await rowsOf('files'), await said('add')],
);
check(
  await p.evaluate(() => {
    const notice = document.getElementById('notice');
    return !notice.hidden && notice.textContent.includes('notes.bld');
  }),
  'a file that is not a building file is refused with a notice',
);
await click('listEditor', 'add');
check(
  (await rowsOf('active')).includes('+ Zweikky Unpainted'),
  'Add puts its building on the list',
  await rowsOf('active'),
);
await click('listEditor', 'ok');
await click('message', 'answer0');
await settle();
const keptOther = await p.evaluate(() => ({
  names: [...window.sc3k.assets.userBuildings.values()].map((one) => one.name),
  kept: JSON.parse(localStorage.getItem('sc3k-building-list') || 'null'),
}));
check(
  keptOther.names.includes('Zweikky Unpainted') &&
    keptOther.kept.added.some((one) => one.path === 'Other Files/My Tower.bld'),
  'the tick puts it on the list, kept by its place in Other Files',
  keptOther,
);
await click('replacement', 'close');
await p.reload();
await ready();
check(
  (await listed()).includes('Zweikky Unpainted'),
  'the page read again draws it from the file the browser keeps',
  await listed(),
);
const showOther = async () => {
  await p.evaluate(() =>
    window.sc3kui.desk
      .find('listEditor')
      .controls.find((c) => c.name === 'folders')
      .change(1),
  );
  await settle();
};
await openManager();
await openEditor();
await showOther();
check(
  (await rowsOf('files')).join('|') === 'My Tower',
  'Other Files still lists it after the page is read again',
  await rowsOf('files'),
);
await clickRow('active', (await rowsOf('active')).indexOf('Zweikky Unpainted'), ACTIVE_ROW);
await click('listEditor', 'remove');
await click('message', 'answer0');
await click('listEditor', 'ok');
await click('message', 'answer0');
await settle();
const forgotten = await p.evaluate(
  () =>
    new Promise((resolve) => {
      const opening = indexedDB.open('sc3k-building-files');
      opening.onsuccess = () => {
        const keys = opening.result.transaction('files').objectStore('files').getAllKeys();
        keys.onsuccess = () => resolve(keys.result);
      };
    }),
);
check(
  !(await listed()).includes('Zweikky Unpainted') && forgotten.length === 0,
  'taken off the list, the browser forgets the file',
  [await listed(), forgotten],
);
fs.rmSync(elsewhere, { recursive: true, force: true });

check(errs.length === 0, 'no errors on the page', errs);
await b.close();
console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
