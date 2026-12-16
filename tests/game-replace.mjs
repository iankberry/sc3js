// Customize Your City on the game page: the Query window's Replace and the Building Replacement
// window (game/buildings/replacement-window.js; docs/systems/CUSTOMIZE-NOTES.md), on Berlin, at
// device scale 2 with the pointer between pixels.
//  1. A building of a kind on the game's list of replaceable buildings has Replace in its Query
//     window, live; one that is not on the list has none.
//  2. Replace opens the Building Replacement window, 578 x 412, its title the game's words with
//     the lot's size run on ("...2x2"); the list holds the user-made buildings of that size, the
//     first chosen and drawn above with its name, architect and size; below, the building asked
//     about with its own name; Replace and Edit List live, Revert grey.
//  3. Choosing another row draws it above; Replace puts it below with the dog-ear and its words,
//     and makes Revert live; Revert takes it out again.  The X keeps nothing.
//  4. Replace and the tick keep it: every building of the kind is the user-made one (its name, its
//     picture in the city), the Query window says so with its architect, and the city's file keeps
//     the pair.  The window is drawn the same as one drawn from scratch.
// The game's words are read by table and number, never quoted.
// usage: python3 serve.py, then node tests/game-replace.mjs [page]
/* global City, openQuery, queryAt */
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

// A building of a replaceable kind, 2 x 2 and standing, and one of a kind that is not.
const found = await p.evaluate(() => {
  const s = window.sc3k;
  const standing = (building) => (building.st & 255) === 1;
  const yes = s.city.buildings.find(
    (building) =>
      standing(building) &&
      (building.w || 1) === 2 &&
      s.assets.isReplaceable(building.id) &&
      !s.assets.replacementOf(building.id),
  );
  const no = s.city.buildings.find(
    (building) =>
      standing(building) &&
      !s.assets.isReplaceable(building.id) &&
      (queryAt(s.sim, building.x, building.y, {}) || {}).what === 'building',
  );
  return {
    yes: yes && { x: yes.x, y: yes.y, id: yes.id, name: s.assets.buildingName(0x57e, yes.id) },
    no: no && { x: no.x, y: no.y },
    users: s.assets.userBuildingsOf(2).map((one) => ({
      name: one.name,
      architect: one.architect,
      number: one.number,
    })),
    kind: yes ? s.city.buildings.filter((building) => building.id === yes.id).length : 0,
  };
});
check(
  found.yes && found.no && found.users.length >= 2,
  'Berlin has a 2 x 2 building of a replaceable kind, one of a kind that is not, and the game has user-made buildings of that size',
  found,
);

// ----- 1. Replace in the Query window -----
await p.evaluate(([x, y]) => openQuery(x, y), [found.no.x, found.no.y]);
await frame();
check(!(await control('query', 'replace')), 'a building not on the list has no Replace');
await p.evaluate(([x, y]) => openQuery(x, y), [found.yes.x, found.yes.y]);
await frame();
const replaceButton = await control('query', 'replace');
check(
  replaceButton && !replaceButton.disabled && replaceButton.words === (await words(0x12c)),
  'a building on the list has Replace, live, in the game’s words',
  replaceButton,
);

// ----- 2. the window -----
await click('query', 'replace');
const win = await piece('replacement');
const said = async (name) => (await control('replacement', name)) || {};
const info = async (name) => (await said(name)).words || '';
const sizeLine = (await words(0x133)) + ' 2x2';
const infoOf = async (one) =>
  [
    (await words(0x139)) + ' ' + one.name,
    (await words(0x132)) + ' ' + one.architect,
    sizeLine,
  ].join('\n');
check(
  win && win.w === 578 && win.h === 412 && win.title === (await words(0x12f)) + '2x2',
  'Replace opens the Building Replacement window, 578 x 412, titled as the game runs the size on',
  win && [win.w, win.h, win.title],
);
const list = await said('list');
check(
  list.words === found.users.map((one) => one.name).join('\n') && list.chosen === 0,
  'the list holds the user-made buildings of the lot’s size, the first chosen',
  list,
);
check(
  (await info('upperInfo')) === (await infoOf(found.users[0])) &&
    (await said('upper')).words !== '',
  'the first is drawn above with its name, architect and size',
  await info('upperInfo'),
);
check(
  (await info('lowerInfo')) === (await infoOf({ name: found.yes.name, architect: '' })),
  'below, the building asked about with its own name',
  await info('lowerInfo'),
);
check(
  !(await said('replace')).disabled &&
    (await said('revert')).disabled &&
    !(await said('editList')).disabled &&
    (await said('editList')).words === (await words(0x12e)),
  'Replace and Edit List live; Revert grey',
  [await said('replace'), await said('revert'), await said('editList')],
);

// ----- 3. choosing, Replace, Revert, the X -----
const pick = found.users.length - 1;
const rowHeight = await p.evaluate(
  () => window.sc3kui.desk.find('replacement').controls.find((c) => c.name === 'list').row,
);
const rowAt = async (index) => {
  const c = await control('replacement', 'list');
  await p.mouse.click(c.x + 20.25, c.y + 1 + index * rowHeight + Math.floor(rowHeight / 2) + 0.25);
  await frame();
};
await rowAt(pick);
check(
  (await said('list')).chosen === pick &&
    (await info('upperInfo')) === (await infoOf(found.users[pick])),
  'choosing another row draws it above',
  [await said('list'), await info('upperInfo')],
);
await click('replacement', 'replace');
const dog = await p.evaluate(
  () => window.sc3kui.desk.find('replacement').controls.find((c) => c.name === 'lower').dogEar,
);
check(
  dog &&
    (await info('lowerInfo')) === (await infoOf(found.users[pick])) &&
    !(await said('revert')).disabled,
  'Replace puts it below with the dog-ear and its words, and Revert goes live',
  [dog, await info('lowerInfo'), await said('revert')],
);
await click('replacement', 'revert');
check(
  (await info('lowerInfo')) === (await infoOf({ name: found.yes.name, architect: '' })) &&
    (await said('revert')).disabled,
  'Revert takes it out again',
  await info('lowerInfo'),
);
await click('replacement', 'replace');
await click('replacement', 'close');
check(
  !(await piece('replacement')) &&
    (await p.evaluate((id) => !window.sc3k.city.replacements.has(id), found.yes.id)),
  'the X puts the window away and keeps nothing',
);

// ----- 4. the tick keeps it -----
await click('query', 'replace');
await rowAt(pick);
await click('replacement', 'replace');
// drawn from scratch
const area = () =>
  p.evaluate(() => {
    const w = window.sc3kui.desk.find('replacement');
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
await frame();
const drawn = await area();
await p.evaluate(() => {
  const d = window.sc3kui.desk;
  const w = d.find('replacement');
  d.close(w);
  d.open(w, w.x, w.y);
});
await frame();
check(drawn === (await area()), 'the window is drawn the same as one drawn from scratch');
await click('replacement', 'ok');
const after = await p.evaluate(
  ([id, x, y]) => {
    const s = window.sc3k;
    const answer = queryAt(s.sim, x, y, {});
    const back = new City(s.city.toFile());
    return {
      kept: s.city.replacements.get(id),
      name: s.assets.buildingName(0x57e, id),
      queryName: answer.name,
      architect: answer.rows.find((r) => r.id === 'architect'),
      table: (s.assets.occupant(0x57e, id).get(0x67) || [[]])[0][1],
      saved: back.replacements.get(id),
    };
  },
  [found.yes.id, found.yes.x, found.yes.y],
);
const chosen = found.users[pick];
check(
  !(await piece('replacement')) &&
    after.kept === chosen.number &&
    after.name === chosen.name &&
    after.queryName === chosen.name &&
    after.table === 0xba1dbf1e,
  'the tick keeps it: every building of the kind is the user-made one, named and drawn as it',
  after,
);
const queryWin = await piece('query');
check(
  !!after.architect &&
    after.architect.label === (await words(0x132)) &&
    after.architect.value === chosen.architect &&
    queryWin.controls.some((c) => c.words === chosen.name),
  'the Query window has its name and its architect',
  after.architect,
);
check(after.saved === chosen.number, 'the city’s file keeps the pair', after);
check(errs.length === 0, 'no errors on the page', errs);
await b.close();
console.log(fails ? fails + ' failed' : 'all passed');
process.exit(fails ? 1 : 0);
