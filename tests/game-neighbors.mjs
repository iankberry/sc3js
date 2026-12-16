// The Neighbors Map window of the game page (game/city-hall/neighbor-window.js,
// game/city-hall/neighbor-layout.js, game/city-hall/region-map.js; docs/ui/NEIGHBORS-NOTES.md), on
// Berlin, at device scale 2 with the pointer between pixels.
//  1. The Budget's Neighbor Deals button is live and opens the window, 372 x 445 at 50,50, under
//     the game's title, with its X; with the Budget put away it stays, and the clock runs on.
//  2. The four neighbours' names and people where they lie, the city's in the middle; the national
//     population from the city's file; the compass N W S E; the chosen neighbour (the second of the
//     four) in the City field, its outline chosen; one arrow, for the neighbour across the water.
//  3. A click on Upper Marazan's land chooses it: the field has its name, the list one row in the
//     game's words (it gives Berlin its garbage) with the month's money, and a garbage can under its
//     people.
//  4. The window is drawn the same as one drawn from scratch.
//  5. A name typed over the field renames the neighbour in the city, in its deal and on the map.
//  6. Turned once, the neighbours and the compass go round with the view: Upper Marazan's land is
//     then at the top left, N on the right.
//  7. Put away with its X, the toolbar's Neighbors button opens it again where it was.
// The game's words are read by table and number, never quoted.
// usage: python3 serve.py, then node tests/game-neighbors.mjs [page]
/* global NEIGHBOR_TEXT, neighborOpensAt, neighborSpot, openBudget, changeView, clock */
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
  p.evaluate((n) => window.sc3kui.desk.paint.art.text('sc3stringswindow', n), number);
// the words of the labels whose names start with `name`, joined
const said = (name) =>
  p.evaluate((n) => {
    const found = window.sc3kui.desk.find('neighbors');
    return found.controls
      .filter((c) => c.name === n || (c.name.startsWith(n) && /^\d+$/.test(c.name.slice(n.length))))
      .map((c) => c.text)
      .join(' ');
  }, name);
const inWindow = (name) =>
  p.evaluate((n) => {
    const w = window.sc3kui.desk.find('neighbors');
    const c = w.controls.find((k) => k.name === n);
    return c ? { text: c.text, value: c.value, rows: c.rows, chosenSpot: c.chosenSpot } : null;
  }, name);
const neighbours = () =>
  p.evaluate(() => {
    const all = window.sc3k.city.neighbors;
    return all.list.map((n, k) => ({
      name: n.name,
      pop: n.pop,
      spot: neighborSpot(k),
      land: n.land,
      deals: all.deals.filter((d) => d.neighbour === k).map((d) => d.name),
    }));
  });
const commas = (n) => Math.round(n).toLocaleString('en-US');

// ----- 1. the window -----
await p.evaluate(() => openBudget('expenditures'));
await frame();
const day = await p.evaluate(() => window.sc3k.sim.day);
const opens = await click('budget', 'opens-deals');
let win = await piece('neighbors');
const at = await p.evaluate(([w, h]) => neighborOpensAt(w, h), [1280, 800]);
const title = await p.evaluate(() => NEIGHBOR_TEXT.title);
check(
  opens &&
    !opens.disabled &&
    win &&
    win.w === 372 &&
    win.h === 445 &&
    win.x === at[0] &&
    win.y === at[1] &&
    win.title === (await words(title)) &&
    !!(await control('neighbors', 'close')),
  'the Budget’s Neighbor Deals button opens the window, 372 x 445 at 50,50, under the game’s title, with its X',
  win && [opens && opens.disabled, win.x, win.y, win.w, win.h, win.title],
);
await p.evaluate(() => window.sc3kui.desk.close(window.sc3kui.desk.find('budget')));
await frame();
check(
  !!(await piece('neighbors')) && !(await p.evaluate(() => clock.waits())),
  'with the Budget put away the window stays and the clock runs on',
  day,
);

// ----- 2. what it shows -----
let them = await neighbours();
const shown = [];
for (const n of them) {
  shown.push(
    (await said('name-' + n.spot)) === n.name && (await said('pop-' + n.spot)) === commas(n.pop),
  );
}
const cityName = await p.evaluate(() => window.sc3k.name);
const national = await p.evaluate(() => window.sc3k.city.nationalPop);
const textNum = await p.evaluate(() => NEIGHBOR_TEXT);
const letters = [];
for (let k = 0; k < 4; k++) {
  letters.push(await said('letter' + k));
}
check(
  shown.every(Boolean) && them.length === 4,
  'the four neighbours’ names and people where they lie',
  [shown, them],
);
check(
  (await said('name-middle')).replace(/\s+/g, ' ').startsWith('Berlin') || cityName === null
    ? (await said('name-middle')).replace(/\s+/g, ' ').startsWith('Berlin')
    : false,
  'the city’s name in the middle',
  await said('name-middle'),
);
check(
  national > 0 &&
    (await said('nationalPop')) === (await words(textNum.nationalPop)) + ' ' + commas(national),
  'the national population from the city’s file',
  [await said('nationalPop'), national],
);
check(letters.join('') === 'NWSE', 'the compass N W S E (top, left, bottom, right)', letters);
const field = await inWindow('city');
const map = await inWindow('map');
check(
  field && field.text === them[1].name && map.chosenSpot === them[1].spot,
  'the second neighbour is chosen: its name in the City field, its outline',
  [field, map && map.chosenSpot],
);

const arrows = await p.evaluate(() =>
  window.sc3kui.desk
    .find('neighbors')
    .controls.filter((c) => c.name.startsWith('arrow-'))
    .map((c) => [c.name.slice(6), c.x, c.y, c.number]),
);
const ARROW_AT = {
  topLeft: [110, 125, 0x28],
  topRight: [238, 125, 0x2b],
  bottomLeft: [110, 245, 0x29],
  bottomRight: [238, 245, 0x23],
};
const across = them.filter((n) => !n.land).map((n) => n.spot);
check(
  across.length === 1 &&
    arrows.length === 1 &&
    arrows[0][0] === across[0] &&
    arrows[0].slice(1).join() === ARROW_AT[across[0]].join(),
  'one arrow, at the game’s place by its side, for the one neighbour across the water (Hawkin’s Creek)',
  [across, arrows],
);

// ----- 3. choosing Upper Marazan -----
const marazan = them.findIndex((n) => n.deals.length > 0);
const spot = them[marazan].spot;
const label = await control('neighbors', 'pop-' + spot);
await p.mouse.click(label.x + label.w / 2 + 0.25, label.y - 10.25);
await frame();
const kinds = await p.evaluate(() => NEIGHBOR_TEXT.kinds);
const units = await p.evaluate(() => NEIGHBOR_TEXT.units);
const deal = await p.evaluate(
  (n) => window.sc3k.city.neighbors.deals.find((d) => d.neighbour === n),
  marazan,
);
const list = await inWindow('list');
const can = await p.evaluate(
  (s) =>
    window.sc3kui.desk
      .find('neighbors')
      .controls.filter((c) => c.name.startsWith('deal-' + s))
      .map((c) => c.number),
  spot,
);
check(
  (await inWindow('city')).text === them[marazan].name &&
    (await inWindow('map')).chosenSpot === spot &&
    list.rows.length === 1 &&
    list.rows[0][0] === (await words(kinds[deal.kind])) &&
    list.rows[0][1] === '$' + deal.rate + (await words(units[deal.kind >> 1])) &&
    list.rows[0][2] === '$' + commas(deal.monthly) &&
    can.length === 1 &&
    can[0] === 0x24,
  'a click on Upper Marazan’s land chooses it: its name, its deal in the game’s words with the month’s money, a garbage can under its people',
  [await inWindow('city'), list && list.rows, can, deal && deal.kind],
);

// ----- 4. drawn from scratch -----
const area = () =>
  p.evaluate(() => {
    const w = window.sc3kui.desk.find('neighbors');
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
  const w = d.find('neighbors');
  d.close(w);
  window.openNeighbors();
});
await frame();
check(drawn === (await area()), 'the window is drawn the same as one drawn from scratch');

// ----- 5. renaming -----
const fieldAt = await control('neighbors', 'city');
await p.mouse.click(fieldAt.x + fieldAt.w - 3.75, fieldAt.y + fieldAt.h / 2 + 0.25);
for (let k = 0; k < 30; k++) {
  await p.keyboard.press('Backspace');
}
await p.keyboard.type('Oldtown');
await frame();
them = await neighbours();
check(
  them[marazan].name === 'Oldtown' &&
    them[marazan].deals.every((name) => name === 'Oldtown') &&
    (await said('name-' + spot)) === 'Oldtown' &&
    (await p.evaluate(() => window.sc3k.unsaved === true)),
  'a name typed over the field renames the neighbour in the city, in its deal and on the map',
  them[marazan],
);

// ----- 6. turned -----
await p.evaluate(() => changeView(window.sc3k.zoom, 1));
await p.evaluate(() => window.openNeighbors());
await frame();
const turned = [];
for (let k = 0; k < 4; k++) {
  turned.push(await said('letter' + k));
}
check(
  (await p.evaluate((n) => neighborSpot(n), marazan)) === 'topLeft' &&
    (await said('name-topLeft')) === 'Oldtown' &&
    turned.join('') === 'WSEN',
  'turned once, the neighbours and the compass go round with the view',
  [await p.evaluate((n) => neighborSpot(n), marazan), turned],
);
await p.evaluate(() => changeView(window.sc3k.zoom, 0));
await frame();

// ----- 7. the X, then the toolbar -----
const before = await piece('neighbors');
await click('neighbors', 'close');
const gone = !(await piece('neighbors'));
await click('toolbar', 'root7');
const tool = await click('toolbar', 'tool8005');
win = await piece('neighbors');
check(
  gone && tool && !tool.disabled && win && win.x === before.x && win.y === before.y,
  'put away with its X, the toolbar’s Neighbors button opens it again where it was',
  [gone, tool && tool.disabled, win && [win.x, win.y]],
);
check(errs.length === 0, 'no errors on the page', errs);
await b.close();
console.log(fails ? fails + ' failed' : 'all passed');
process.exit(fails ? 1 : 0);
