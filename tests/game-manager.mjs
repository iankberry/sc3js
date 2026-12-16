// Customize Your City on the game page: the Building Replacement Manager
// (game/buildings/manager-window.js; docs/systems/CUSTOMIZE-NOTES.md), on Berlin, at device scale 2
// with the pointer between pixels.
//  1. City Options' Select opens the Manager, 635 x 478 under the game's title: the list of the
//     user-made buildings of the size chosen (1 x 1 at first) with the first drawn beside it and
//     its words; the strip of the replaceable buildings the filters let through, homes of 1 x 1 at
//     first, the first current, and the count of them "of 338"; Replace and Edit List live, Revert
//     grey.
//  2. The filters: a size changes the list, the strip, the count and the size under the frame;
//     a kind changes the strip.  Every building on the strip is of the kind and size chosen.
//  3. The arrows: one and four along, never past either end.
//  4. Replace puts the list's building on the current one (the dog-ear), Revert takes it off; the
//     X keeps nothing.
//  5. The tick keeps it for the city: every building of the kind is the user-made one, and the
//     file keeps the pair.  The window opens again on the filters and building it was left on.
//  6. Import Set opens the game's city file window under its own title; a city file chosen there
//     adds its set to the city's at once.
//  7. Clear Set asks the game's question; Yes empties the city's set at once.
//  8. The window is drawn the same as one drawn from scratch.
//  9. New City Options' Select opens it on the new city's own set (empty), which the city gets
//     when it is made.
// The game's words are read by table and number, never quoted.
// usage: python3 serve.py, then node tests/game-manager.mjs [page]
/* global City */
import { openBrowser } from './page.mjs';
const [page_ = 'SC3JS.html'] = process.argv.slice(2);
const { b, p, errs } = await openBrowser({
  viewport: { width: 1280, height: 800 },
  deviceScaleFactor: 2,
});
await p.goto('http://localhost:8765/' + page_ + '?still&invented&city=Berlin, Germany');
await p.waitForFunction(
  () =>
    window.sc3k &&
    window.sc3k.scene &&
    window.sc3k.sim &&
    window.sc3k.sim.ready &&
    window.sc3kui.desk,
  null,
  { timeout: 120000 },
);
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
const words = (number) =>
  p.evaluate((n) => window.sc3kui.desk.paint.art.text('sestringsui', n), number);
const said = async (name) => (await control('manager', name)) || {};
// the window's own state, for what the tree does not show
const held = () =>
  p.evaluate(() => {
    const w = window.sc3kui.desk.find('manager');
    const strip = w.controls.find((c) => c.name === 'strip');
    return {
      current: strip.current,
      cells: strip.cells.map((cell) => ({
        id: cell.entry.id,
        lot: cell.entry.lot,
        kind: cell.entry.kind,
        one: cell.one ? cell.one.number : null,
      })),
    };
  });
const fromSettings = async (tool) => {
  const bar = await piece('toolbar');
  if (!bar.controls.some((c) => c.name === tool)) {
    await click('toolbar', 'root8');
  }
  await click('toolbar', tool);
};
const openFromCityOptions = async () => {
  await fromSettings('tool900a');
  await click('cityoptions', 'select');
  await settle();
};
const users = (size) =>
  p.evaluate(
    (n) =>
      window.sc3k.assets
        .userBuildingsOf(n)
        .map((one) => ({ name: one.name, architect: one.architect, number: one.number })),
    size,
  );

// ----- 1. the window -----
await openFromCityOptions();
const win = await piece('manager');
const count = (shown) => words(0x138).then((t) => t.replace('%x%', shown).replace('%y%', 338));
let state = await held();
const ones = await users(1);
check(
  win && win.w === 635 && win.h === 478 && win.title === (await words(0x135)),
  'Select opens the Building Replacement Manager, 635 x 478, under the game’s title',
  win && [win.w, win.h, win.title],
);
check(
  (await said('list')).words === ones.map((one) => one.name).join('\n') &&
    (await said('list')).chosen === 0 &&
    (await said('info')).words.includes(ones[0].name),
  'the list holds the 1 x 1 user-made buildings, the first chosen and drawn with its words',
  [await said('list'), await said('info')],
);
check(
  state.cells.length > 0 &&
    state.cells.every((cell) => cell.kind === 0 && cell.lot === 1) &&
    state.current === 0 &&
    (await said('count')).words === (await count(state.cells.length)),
  'the strip holds the homes of 1 x 1, the first current, and the count says how many of 338',
  [state.cells.length, await said('count')],
);
check(
  !(await said('replace')).disabled &&
    (await said('revert')).disabled &&
    !(await said('editList')).disabled &&
    (await said('size')).words === (await words(0x133)) + '1x1',
  'Replace and Edit List live; Revert grey; the size under the frame',
  [await said('replace'), await said('revert'), await said('editList'), await said('size')],
);

// ----- 2. the filters -----
await click('manager', 'size2');
state = await held();
const twos = await users(2);
check(
  state.cells.length > 0 &&
    state.cells.every((cell) => cell.kind === 0 && cell.lot === 2) &&
    (await said('list')).words === twos.map((one) => one.name).join('\n') &&
    (await said('size')).words === (await words(0x133)) + '2x2' &&
    (await said('count')).words === (await count(state.cells.length)) &&
    (await said('size2')).on &&
    !(await said('size1')).on,
  'a size changes the list, the strip, the count and the size under the frame',
  [state.cells.length, await said('list'), await said('size'), await said('count')],
);
await click('manager', 'kind2');
state = await held();
check(
  state.cells.length > 0 &&
    state.cells.every((cell) => cell.kind === 1 && cell.lot === 2) &&
    (await said('kind2')).on &&
    !(await said('kind1')).on,
  'a kind changes the strip',
  state.cells.length,
);

// ----- 3. the arrows -----
await click('manager', 'on1');
const one = (await held()).current;
await click('manager', 'on4');
const five = (await held()).current;
await click('manager', 'back1');
const four = (await held()).current;
for (let i = 0; i < 4; i++) {
  await click('manager', 'back4');
}
const start = (await held()).current;
check(
  one === 1 && five === Math.min(5, state.cells.length - 1) && four === five - 1 && start === 0,
  'the arrows step one and four along, and never past the first',
  [one, five, four, start],
);
await settle();

// ----- 4. Replace, Revert, the X -----
await click('manager', 'on1');
await click('manager', 'replace');
state = await held();
const replacedId = state.cells[state.current].id;
check(
  state.cells[state.current].one === twos[0].number && !(await said('revert')).disabled,
  'Replace puts the list’s building on the current one, and Revert goes live',
  [state.cells[state.current], await said('revert')],
);
await click('manager', 'revert');
state = await held();
check(
  state.cells[state.current].one === null && (await said('revert')).disabled,
  'Revert takes it off',
  state.cells[state.current],
);
await click('manager', 'replace');
await click('manager', 'close');
check(
  !(await piece('manager')) &&
    (await p.evaluate((id) => !window.sc3k.city.replacements.has(id), replacedId)),
  'the X keeps nothing',
);
await click('cityoptions', 'close');

// ----- 5. the tick -----
await openFromCityOptions();
state = await held();
check(
  (await said('size2')).on &&
    (await said('kind2')).on &&
    state.cells[state.current].id === replacedId,
  'it opens again on the filters and the building it was left on',
  [await said('size2'), await said('kind2'), state.current],
);
await click('manager', 'replace');

// ----- 8. drawn from scratch -----
const area = () =>
  p.evaluate(() => {
    const w = window.sc3kui.desk.find('manager');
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
  const w = d.find('manager');
  d.close(w);
  d.open(w, w.x, w.y);
});
await frame();
check(drawn === (await area()), 'the window is drawn the same as one drawn from scratch');

await click('manager', 'ok');
const after = await p.evaluate((id) => {
  const s = window.sc3k;
  const back = new City(s.city.toFile());
  return {
    kept: s.city.replacements.get(id),
    name: s.assets.buildingName(0x57e, id),
    saved: back.replacements.get(id),
    unsaved: s.unsaved,
  };
}, replacedId);
check(
  !(await piece('manager')) &&
    after.kept === twos[0].number &&
    after.name === twos[0].name &&
    after.saved === twos[0].number &&
    after.unsaved,
  'the tick keeps it for the city: the kind is the user-made one, and the file keeps the pair',
  after,
);

// ----- 6. Import Set -----
// a city file of the folder with a set of its own: Berlin as it is, with one more pair
const other = await p.evaluate(() => {
  const s = window.sc3k;
  const set = s.city.replacementSet;
  const ones = s.assets.userBuildingsOf(1);
  const id = [...s.assets.replaceableList().keys()].find(
    (key) =>
      !set.replacements.has(key) && (s.assets.ownOccupant(0x57e, key).get(0x66) || [0])[0] === 1,
  );
  set.replacements.set(id, ones[0].number);
  set.types.set(id, 0x207edc0e);
  const bytes = s.city.toFile();
  set.replacements.delete(id);
  set.types.delete(id);
  s.cities.push({ path: 'Cities/Zz Imported.sc3', read: async () => bytes.slice().buffer });
  return { id, number: ones[0].number };
});
await openFromCityOptions();
await click('manager', 'importSet');
const load = await piece('load');
check(
  load && load.title === (await words(0x140)),
  'Import Set opens the game’s city file window under its own title',
  load && load.title,
);
await p.evaluate(() => {
  const w = window.sc3kui.desk.find('load');
  const files = w.controls.find((c) => c.name === 'files');
  const index = files.rows.findIndex((row) => /Zz Imported/.test(row.name || row));
  files.chosen = index;
  files.pick(index);
});
await frame();
await click('load', 'ok');
await settle();
const imported = await p.evaluate(
  ([id, before]) => {
    const s = window.sc3k;
    return {
      added: s.city.replacements.get(id),
      kept: s.city.replacements.get(before),
    };
  },
  [other.id, replacedId],
);
check(
  !(await piece('load')) &&
    (await piece('manager')) &&
    imported.added === other.number &&
    imported.kept === twos[0].number,
  'the set of the city chosen is added to the city’s at once, and the city’s own pairs stay',
  imported,
);

// ----- 7. Clear Set -----
await click('manager', 'clearSet');
const box = await piece('message');
const clearWords = await words(0x141);
check(
  box &&
    box.title === (await words(0x2bf)) &&
    box.controls
      .map((c) => c.words || '')
      .join(' ')
      .replace(/\s+/g, ' ')
      .includes(clearWords.replace(/\s+/g, ' ')),
  'Clear Set asks the game’s question',
  box && [box.title, box.controls.map((c) => c.words)],
);
await click('message', 'answer0');
state = await held();
check(
  (await p.evaluate(() => window.sc3k.city.replacements.size)) === 0 &&
    state.cells.every((cell) => cell.one === null),
  'Yes empties the city’s set at once',
  await p.evaluate(() => window.sc3k.city.replacements.size),
);
await click('manager', 'close');
await click('cityoptions', 'close');

// ----- 9. New City Options -----
// the Settings menu's New City asks the save question first; No opens New City Options over the
// city
await fromSettings('tool9004');
if (await piece('message')) {
  await click('message', 'answer1');
}
await p.waitForFunction(() => window.sc3kui.desk.find('newcity'), null, { timeout: 10000 });
await p.evaluate(() => {
  const set = window.sc3k.city.replacementSet;
  const ones = window.sc3k.assets.userBuildingsOf(1);
  const id = [...window.sc3k.assets.replaceableList().keys()][0];
  set.replacements.set(id, ones[0].number);
});
await click('newcity', 'select');
await settle();
state = await held();
check(
  (await piece('manager')) && state.cells.every((cell) => cell.one === null),
  'New City Options’ Select opens it on the new city’s own set, empty, not the open city’s',
  state.cells.filter((cell) => cell.one),
);
await click('manager', 'close');
await p.keyboard.press('Escape');
await frame();
check(errs.length === 0, 'no errors on the page', errs);
await b.close();
console.log(fails ? fails + ' failed' : 'all passed');
process.exit(fails ? 1 : 0);
