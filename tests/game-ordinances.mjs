// The Ordinances window of the game page (docs/ui/ORDINANCES-NOTES.md).
//  1. The toolbar's Ordinances button (under Adjust & Review) is live and opens the window under
//     the game's title, 384 x 354, where the layout puts it, with no X; its rows are the
//     ordinances on offer in the layout's order with the simulation's own money, and the total
//     is the sum of those in force.  The tick puts it away, and so does Esc; Ctrl + O opens it
//     again where it was dragged to.
//  2. The pixels: the advisers' bars in the title's blue, a cost in force in red, one not in force
//     in grey, the box's lines; after toggling, hovering and scrolling the window is drawn the
//     same as a window drawn from scratch.
//  3. A click on a tick box passes an ordinance, a click on its name repeals it, a click on its
//     cost does neither; the simulation follows, the total follows and the city is unsaved.
//  4. The list moves by the pixel: the wheel and the arrows a row at a time, the track a page,
//     the thumb dragged to the bottom shows the last row; the thumb follows.
//  5. The clock runs while it is up, and its figures follow the city day by day.
// The game's words are read by table and number, never quoted.
// usage: python3 serve.py, then node tests/game-ordinances.mjs [page]
// Functions and values of the page itself, used inside p.evaluate (the page is one script, so they
// are its globals).
/* global ADVISERS, ORDINANCE_AT, clock, ordinanceMost, ordinanceOpensAt, ordinanceRows, ordinanceThumb, page, showOrdinances */
import { openBrowser } from './page.mjs';
const [page_ = 'SC3JS.html'] = process.argv.slice(2);
// a Retina screen
const { b, p, errs } = await openBrowser({
  viewport: { width: 1280, height: 800 },
  deviceScaleFactor: 2,
});
await p.goto(
  'http://localhost:8765/' + page_ + '?still&city=' + encodeURIComponent('Berlin, Germany'),
);
await p.waitForFunction(
  () =>
    window.sc3k &&
    window.sc3k.scene &&
    window.sc3k.sim &&
    window.sc3k.sim.ready &&
    window.sc3kui &&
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
  return found ? found.controls.find((c) => c.name === name) : null;
};
const middle = (c) => [c.x + c.w / 2, c.y + c.h / 2];
// the window as the tests read it
const shown = async () => {
  const win = await piece('ordinances');
  if (!win) {
    return null;
  }
  const by = Object.fromEntries(win.controls.map((c) => [c.name, c]));
  return { ...win, by, list: JSON.parse(by.list.value), total: Number(by.total.value) };
};
// what the window should list: the simulation's ordinances on offer in the layout's order
const wanted = () =>
  p.evaluate(() => {
    const laws = window.sc3k.sim.ordinances();
    const rows = ordinanceRows(laws, ADVISERS);
    return {
      rows: rows.map((row) =>
        row.kind === 'adviser'
          ? { adviser: row.adviser, top: row.top }
          : { key: row.law.key, top: row.top, on: row.law.on, monthly: row.law.monthly },
      ),
      total: laws.reduce((sum, law) => sum + (law.on ? law.monthly : 0), 0),
      most: ordinanceMost(rows),
    };
  });
const title = await p.evaluate(() => window.sc3kui.desk.paint.art.text('sc3stringswindow', 0x76));
// a point of a row as it shows (part-pixel, as a real pointer gives)
const rowPoint = (win, row, x) => [
  win.x + x + 0.25,
  win.y + 59 + row.top - win.list.top + 9 + 0.25,
];

// ----- 1. the toolbar's button -----
let button = null;
for (let root = 1; root <= 9 && !button; root++) {
  const spot = await control('toolbar', 'root' + root);
  if (spot && !spot.disabled) {
    await p.mouse.click(...middle(spot));
    await frame();
    button = await control('toolbar', 'tool8002');
  }
}
check(!!button && !button.disabled, 'the toolbar’s Ordinances button is live', button);
await p.mouse.click(...middle(button));
await frame();
let win = await shown();
const want = await wanted();
const opensAt = await p.evaluate(() =>
  ordinanceOpensAt(window.sc3kui.desk.w, window.sc3kui.desk.h),
);
check(
  !!win &&
    !!title &&
    win.title === title &&
    win.w === 384 &&
    win.h === 354 &&
    win.x === opensAt[0] &&
    win.y === opensAt[1] &&
    !win.by.close &&
    !!win.by.ok,
  'it opens under the game’s title, 384 x 354, where the layout puts it, with a tick and no X',
  win && [win.title, win.x, win.y, opensAt, Object.keys(win.by)],
);
check(
  win && JSON.stringify(win.list.rows) === JSON.stringify(want.rows) && win.total === want.total,
  'its rows are the ordinances on offer in the layout’s order with the simulation’s money, and the total theirs',
  win && [win.list.rows.length, want.rows.length, win.total, want.total],
);
check(
  win && win.list.rows.filter((row) => row.key).length === 42 && win.list.scrolls,
  'Berlin’s 42 ordinances are more than show: the list scrolls',
);
await p.mouse.click(...middle(win.by.ok));
await frame();
check(!(await shown()), 'the tick puts it away');
await p.keyboard.down('Control');
await p.keyboard.press('KeyO');
await p.keyboard.up('Control');
await frame();
win = await shown();
check(!!win, 'Ctrl + O opens it');
// drag it by its plate, put it away with Esc, and open it again where it was left
await p.mouse.move(win.x + 100.25, win.y + 15.25);
await p.mouse.down();
await p.mouse.move(win.x + 140.25, win.y + 45.25, { steps: 4 });
await p.mouse.up();
await p.keyboard.press('Escape');
await frame();
const gone = !(await shown());
await p.keyboard.down('Control');
await p.keyboard.press('KeyO');
await p.keyboard.up('Control');
await frame();
const again = await shown();
check(
  gone && again && again.x === win.x + 40 && again.y === win.y + 30,
  'Esc puts it away, and it opens again where it was dragged to',
  again && [gone, again.x, again.y, win.x, win.y],
);
win = again;

// ----- 2. the pixels -----
// a pixel of the canvas at a point of the window (a pixel of the interface is a CSS pixel)
const pixel = (x, y) =>
  p.evaluate(
    ([x, y]) => {
      const c = document.getElementById('view');
      const ratio = c.width / c.clientWidth;
      const g = c.getContext('2d');
      const d = g.getImageData(
        Math.floor((x + 0.5) * ratio),
        Math.floor((y + 0.5) * ratio),
        1,
        1,
      ).data;
      return [d[0], d[1], d[2]].map((v) => v.toString(16).padStart(2, '0')).join('');
    },
    [x, y],
  );
const firstBar = win.list.rows[0];
const lawOn = win.list.rows.find((row) => row.key && row.on && row.monthly < 0);
const lawOff = win.list.rows.find((row) => row.key && !row.on && row.monthly < 0);
// the ink of a cost: its reddest or greyest pixel among the cost's column of the row
const ink = (row) =>
  p.evaluate(
    ([x, y]) => {
      const c = document.getElementById('view');
      const ratio = c.width / c.clientWidth;
      const g = c.getContext('2d');
      const d = g.getImageData(x * ratio, y * ratio, 30 * ratio, 14 * ratio).data;
      const seen = new Set();
      for (let i = 0; i < d.length; i += 4) {
        seen.add([d[i], d[i + 1], d[i + 2]].map((v) => v.toString(16).padStart(2, '0')).join(''));
      }
      return [...seen];
    },
    [win.x + 326, win.y + 59 + row.top - win.list.top + 2],
  );
const [barFill, barLine, boxDark, onInk, offInk] = [
  await pixel(win.x + 100, win.y + 59 + firstBar.top + 3),
  await pixel(win.x + 100, win.y + 59 + firstBar.top),
  await pixel(win.x + 100, win.y + 58),
  lawOn && lawOn.top < 200 ? await ink(lawOn) : ['none'],
  lawOff && lawOff.top < 200 ? await ink(lawOff) : ['none'],
];
check(
  barFill === '7b92ff' &&
    barLine === 'adb6ff' &&
    boxDark === '7b8aff' &&
    onInk.includes('ff0000') &&
    offInk.includes('808080'),
  'the bar in the title’s blue with its lighter line, the box’s dark line, a cost in force red and one not in force grey',
  [barFill, barLine, boxDark, onInk.slice(0, 6), offInk.slice(0, 6)],
);

// ----- 3. passing and repealing -----
const target = win.list.rows.find((row) => row.key && !row.on && row.top < 180);
const enacted = (key) => p.evaluate((k) => window.sc3k.sim.enacted(k), key);
await p.evaluate(() => (window.sc3k.unsaved = false));
await p.mouse.click(...rowPoint(win, target, 13));
await frame();
let after = await shown();
const wantAfter = await wanted();
check(
  (await enacted(target.key)) &&
    after.list.rows.find((row) => row.key === target.key).on &&
    after.total === wantAfter.total &&
    after.total !== win.total &&
    (await p.evaluate(() => window.sc3k.unsaved)),
  'a click on a tick box passes the ordinance: the simulation, the row and the total follow, and the city is unsaved',
  [target.key, after.total, wantAfter.total, win.total],
);
await p.mouse.click(...rowPoint(after, target, 60));
await frame();
after = await shown();
check(
  !(await enacted(target.key)) && after.total === win.total,
  'a click on its name repeals it, and the total is as it was',
  [after.total, win.total],
);
await p.mouse.click(...rowPoint(after, target, 340));
await frame();
check(!(await enacted(target.key)), 'a click on its cost does neither');
// a window drawn from scratch looks the same as this one after all that
const area = () =>
  p.evaluate((w) => {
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
  }, after);
// the pointer away from the window, so that nothing is lit
await p.mouse.move(after.x + after.w + 50.25, after.y + 200.25);
await frame();
const drawn = await area();
await p.evaluate(() => {
  const desk = window.sc3kui.desk;
  const win = desk.find('ordinances');
  desk.close(win);
  desk.open(win, win.x, win.y);
  showOrdinances();
});
await frame();
check(drawn === (await area()), 'the window is drawn the same as one drawn from scratch');

// ----- 4. scrolling -----
const pageH = await p.evaluate(() => ORDINANCE_AT.view[3]);
const listBox = after.by.list;
await p.mouse.move(listBox.x + 150.25, listBox.y + 100.25);
await p.mouse.wheel(0, 100);
await frame();
let s = await shown();
const stepped = s.list.top;
await p.mouse.click(after.x + 368.25, after.y + 63 + 8.25);
await frame();
s = await shown();
const upped = s.list.top;
await p.mouse.click(after.x + 368.25, after.y + 63 + 218 - 8.25);
await frame();
s = await shown();
const downed = s.list.top;
await p.mouse.click(after.x + 368.25, after.y + 63 + 200.25);
await frame();
s = await shown();
const paged = s.list.top;
check(
  stepped === 18 &&
    upped === 0 &&
    downed === 18 &&
    paged === 18 + pageH &&
    s.list.thumb === (await p.evaluate(([t, m]) => ordinanceThumb(t, m), [paged, s.list.most])),
  'the wheel and the arrows move it a row, the track a page, and the thumb follows',
  [stepped, upped, downed, paged, s.list.thumb],
);
const thumbY = s.list.thumb;
await p.mouse.move(after.x + 368.25, after.y + thumbY + 8.25);
await p.mouse.down();
await p.mouse.move(after.x + 368.25, after.y + 300.25, { steps: 5 });
await p.mouse.up();
await frame();
s = await shown();
check(
  s.list.top === s.list.most && s.list.thumb === 249 && s.list.most === want.most,
  'the thumb dragged down shows the last row, and stops where the film’s does',
  [s.list.top, s.list.most, s.list.thumb],
);

// ----- 5. the clock and the figures -----
const waits = await p.evaluate(() => (clock.waits ? clock.waits() : false));
check(!waits, 'the clock is not held while it is up');
// the population changes: a law's money follows it on the next day
const moved = await p.evaluate(() => {
  window.sc3k.sim.stats.pop += 500000;
  // what the clock reports after a day (app/clock.js)
  page.dayRan({});
  return true;
});
await frame();
const later = await shown();
const wantLater = await wanted();
check(
  moved &&
    JSON.stringify(later.list.rows) === JSON.stringify(wantLater.rows) &&
    later.total === wantLater.total &&
    later.total !== s.total,
  'the next day its figures follow the city',
  [later.total, wantLater.total, s.total],
);

check(!errs.length, 'no errors on the page', errs);
await b.close();
console.log(fails ? fails + ' failed' : 'all passed');
process.exit(fails ? 1 : 0);
