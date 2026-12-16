// Take Snapshot and View Snapshots on the game page (docs/ui/SNAPSHOTS-NOTES.md).
//  1. The toolbar's two buttons are live; Take Snapshot opens its list of the game's three sizes.
//  2. Picking a size puts the frame up at that size by the layout's rule, centred on the pointer,
//     and it follows the pointer; the space bar goes round the sizes.  It is drawn over the city
//     as a white line at half strength.
//  3. A click keeps a snapshot: the frame goes, the picture is the canvas inside the frame pixel
//     for pixel but for the Maxis mark in its bottom right corner, kept in the city's album with
//     the city's record.  Shift + Return keeps one and leaves the frame up; Esc and the right
//     button put it away keeping nothing.
//  4. View Snapshots opens the game's window, 512 x 360 under its title, on the snapshot last
//     taken; the count, the record, the arrows going round, the description kept, Zoom In and
//     Back, a double click on the picture, Export... handing over a PNG, Delete; the tick puts it
//     away and its place is kept.
// The game's words are read by table and number, never quoted.
// usage: python3 serve.py, then node tests/game-snapshots.mjs [page]
// Functions and values of the page itself, used inside p.evaluate (the page is one script, so they
// are its globals).
/* global VIEWER_AT, WATERMARK, allSnapshots, cityRecordFigures, ctx, display, settings, snapshotPicture, snapshotSizes, snapshotsNow, snapshotsReady, taker, takerFrame */
import { chromium } from './page.mjs';
const [page_ = 'SC3JS.html'] = process.argv.slice(2);
const b = await chromium.launch();
// a Retina screen
const ctx_ = await b.newContext({
  viewport: { width: 1280, height: 800 },
  deviceScaleFactor: 2,
  acceptDownloads: true,
});
const errs = [];
const p = await ctx_.newPage();
p.on('console', (m) => {
  if (m.type() === 'error') {
    errs.push(m.text());
  }
});
p.on('pageerror', (e) => errs.push(String(e)));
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
const middle = (c) => [c.x + c.w / 2 + 0.25, c.y + c.h / 2 + 0.25];
const text = (number) =>
  p.evaluate((n) => window.sc3kui.desk.paint.art.text('sestringsui', n), number);
const takerNow = () =>
  p.evaluate(() => ({
    up: taker.up,
    index: taker.index,
    sizes: taker.sizes,
    frame: takerFrame(),
    count: taker.count,
    busy: taker.busy,
  }));
// a point over the city, away from the frame round it (part-pixel, as a real pointer gives)
const CITY = [400.25, 330.25];

// ----- 1. the toolbar's buttons -----
const findButton = async (name) => {
  for (let root = 1; root <= 9; root++) {
    const spot = await control('toolbar', 'root' + root);
    if (spot && !spot.disabled) {
      await p.mouse.click(...middle(spot));
      await frame();
      const found = await control('toolbar', name);
      if (found) {
        return found;
      }
    }
  }
  return null;
};
let take = await findButton('tool8011');
const view = await control('toolbar', 'tool8010');
check(!!take && !take.disabled, 'the toolbar’s Take Snapshot button is live', take);
check(!!view && !view.disabled, 'the toolbar’s View Snapshots button is live', view);
// a click on the list's button opens its list
const openList = async () => {
  take = await control('toolbar', 'tool8011');
  await p.mouse.click(...middle(take));
  await frame();
  return piece('toollist');
};
let list = await openList();
const sizeWords = [await text(0x192), await text(0x193), await text(0x194)];
const items = list ? list.controls.filter((c) => /^item\d$/.test(c.name)) : [];
const itemWords = await p.evaluate(() =>
  window.sc3kui.desk
    .find('toollist')
    .controls.filter((c) => c.text)
    .map((c) => c.text),
);
check(
  items.length === 3 && JSON.stringify(itemWords) === JSON.stringify(sizeWords) && !!sizeWords[0],
  'its list holds the game’s Small, Medium and Large',
  [itemWords, sizeWords],
);

// ----- 2. the frame -----
await p.mouse.click(...middle(items[1]));
await p.mouse.move(...CITY);
await frame();
let now = await takerNow();
const want = await p.evaluate(() => snapshotSizes(display.w));
const cellsPerCss = await p.evaluate(() => display.ratio / display.cell);
const cityCell = CITY.map((v) => Math.floor(v * cellsPerCss));
check(
  now.up &&
    now.index === 1 &&
    JSON.stringify(now.sizes) === JSON.stringify(want) &&
    now.frame.w === want[1][0] &&
    now.frame.h === want[1][1],
  'Medium puts the frame up at the middle size of the layout’s rule for the screen',
  [now, want],
);
check(
  Math.abs(now.frame.x + now.frame.w / 2 - cityCell[0]) <= 1 &&
    Math.abs(now.frame.y + now.frame.h / 2 - cityCell[1]) <= 1,
  'it is centred on the pointer and follows it',
  [now.frame, cityCell],
);
check(!(await piece('toollist')), 'the list is put away');
await p.keyboard.press('Space');
await frame();
const second = (await takerNow()).index;
await p.keyboard.press('Space');
await p.keyboard.press('Space');
await frame();
check(
  second === 2 && (await takerNow()).index === 1,
  'the space bar goes round the three sizes',
  second,
);
// the line: half white over what is under it
const line = await p.evaluate(async () => {
  const wait = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const f = takerFrame();
  const at = [f.x, f.y + Math.floor(f.h / 2)];
  const read = () => [...ctx.getImageData(at[0], at[1], 1, 1).data];
  window.sc3k.dirty = true;
  await wait();
  const over = read();
  taker.up = false;
  window.sc3k.dirty = true;
  await wait();
  const under = read();
  taker.up = true;
  window.sc3k.dirty = true;
  await wait();
  return { over, under };
});
check(
  [0, 1, 2].every((i) => Math.abs(line.over[i] - (line.under[i] + 255) / 2) <= 1),
  'the frame’s line is white at half strength over the city',
  line,
);

// ----- 3. a snapshot -----
const before = await p.evaluate(() => allSnapshots().then((all) => all.length));
const expected = await p.evaluate(() => {
  const f = takerFrame();
  return { frame: f };
});
await p.mouse.click(...CITY);
await p.waitForFunction(() => taker.count === 1 && !taker.busy, null, { timeout: 10000 });
await frame();
now = await takerNow();
check(!now.up, 'a click keeps a snapshot and puts the frame away');
const kept = await p.evaluate(async (f) => {
  const all = await allSnapshots();
  const shot = all[all.length - 1];
  const blob = await snapshotPicture(shot.id);
  const image = await createImageBitmap(blob);
  const c = new OffscreenCanvas(image.width, image.height);
  const g = c.getContext('2d');
  g.drawImage(image, 0, 0);
  const got = g.getImageData(0, 0, image.width, image.height).data;
  // the canvas as it is now, without the frame: what the snapshot is of
  window.sc3k.dirty = true;
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const x = Math.max(0, f.x);
  const y = Math.max(0, f.y);
  const screen = ctx.getImageData(x, y, image.width, image.height).data;
  const markX = image.width - WATERMARK.w - WATERMARK.in;
  const markY = image.height - WATERMARK.h - WATERMARK.in;
  let outside = 0;
  let inside = 0;
  for (let j = 0; j < image.height; j++) {
    for (let i = 0; i < image.width; i++) {
      const k = (j * image.width + i) * 4;
      const differs =
        got[k] !== screen[k] || got[k + 1] !== screen[k + 1] || got[k + 2] !== screen[k + 2];
      const inMark = i >= markX && i < markX + WATERMARK.w && j >= markY && j < markY + WATERMARK.h;
      if (differs && inMark) {
        inside++;
      } else if (differs) {
        outside++;
      }
    }
  }
  return {
    count: all.length,
    shot,
    w: image.width,
    h: image.height,
    outside,
    inside,
    name: cityRecordFigures().name,
  };
}, expected.frame);
check(
  kept.count === before + 1 && kept.w === expected.frame.w && kept.h === expected.frame.h,
  'it is kept in the browser at the frame’s size',
  [kept.count, before, kept.w, kept.h, expected.frame],
);
check(
  kept.outside === 0 && kept.inside > 200,
  'the picture is the canvas inside the frame, pixel for pixel, with the Maxis mark in its corner',
  [kept.outside, kept.inside],
);
check(
  kept.shot.album === kept.name &&
    kept.shot.number >= 1 &&
    kept.shot.info.name === kept.name &&
    !!kept.shot.info.date &&
    !!kept.shot.info.funds,
  'it goes in the city’s album with the city’s record',
  kept.shot,
);
// Shift + Return keeps one and leaves the frame up; Esc puts it away
list = await openList();
await p.mouse.click(...middle(list.controls.find((c) => c.name === 'item1')));
await p.mouse.move(...CITY);
await frame();
await p.keyboard.press('Shift+Enter');
await p.waitForFunction(() => taker.count === 2 && !taker.busy, null, { timeout: 10000 });
await frame();
now = await takerNow();
check(now.up && now.index === 0, 'Shift + Return keeps one and leaves the frame up', now);
await p.keyboard.press('Escape');
await frame();
check(!(await takerNow()).up, 'Esc puts it away');
list = await openList();
await p.mouse.click(...middle(list.controls.find((c) => c.name === 'item3')));
await p.mouse.move(...CITY);
await frame();
await p.mouse.click(...CITY, { button: 'right' });
await frame();
now = await takerNow();
check(!now.up && now.count === 2, 'the right button puts it away keeping nothing', now);

// ----- 4. the window -----
const viewButton = await findButton('tool8010');
await p.mouse.click(...middle(viewButton));
await frame();
await p.evaluate(() => snapshotsReady());
await p.waitForFunction(() => snapshotsNow().pictureReady, null, { timeout: 10000 });
let win = await piece('snapshots');
const by = (w) => Object.fromEntries(w.controls.map((c) => [c.name, c]));
let parts = by(win);
const title = await text(0xc8);
const state = await p.evaluate(() => snapshotsNow());
check(
  win.w === 512 && win.h === 360 && !!title && win.title === title && !parts.close && !!parts.ok,
  'View Snapshots opens 512 x 360 under the game’s title, with the tick and no X',
  [win.w, win.h, win.title, Object.keys(parts)],
);
const of = state.shots.length;
check(
  state.album === kept.name && of >= 2 && parts.count.words === '(' + of + '/' + of + ')',
  'it opens on the city’s album, on the snapshot last taken',
  [state.album, parts.count.words, of],
);
const cityLine = (await text(0x199)).replace('%s', kept.name);
check(parts.info1.words === cityLine, 'the record says the city', [parts.info1.words, cityLine]);
const drawn = JSON.parse(parts.picture.value);
check(
  drawn && drawn.w <= 292 && drawn.h <= 218 && (drawn.w >= 291 || drawn.h >= 217),
  'the picture is fitted into the viewfinder',
  drawn,
);
await p.mouse.click(...middle(parts.previous));
await frame();
win = await piece('snapshots');
check(by(win).count.words === '(' + (of - 1) + '/' + of + ')', 'the left arrow goes back one');
await p.mouse.click(...middle(parts.previous));
for (let i = 0; i < of - 1; i++) {
  await p.mouse.click(...middle(parts.next));
}
await frame();
win = await piece('snapshots');
check(
  by(win).count.words === '(' + (of - 1) + '/' + of + ')',
  'the arrows go round past the ends',
  by(win).count.words,
);
// the description is kept as the window leaves the snapshot
await p.mouse.click(...middle(parts.description));
await p.keyboard.type('Snow on the hills');
await p.mouse.click(...middle(parts.next));
await p.mouse.click(...middle(parts.previous));
await frame();
win = await piece('snapshots');
const keptWords = await p.evaluate(async () => {
  const shown = snapshotsNow();
  const all = await allSnapshots();
  return all.find((s) => s.id === shown.shots[shown.at].id).description;
});
check(
  by(win).description.words === 'Snow on the hills' && keptWords === 'Snow on the hills',
  'the description is kept with the snapshot',
  [by(win).description.words, keptWords],
);
// Zoom In and Back
await p.mouse.click(...middle(parts.zoomIn));
await frame();
win = await piece('snapshots');
parts = by(win);
check(
  win.w === 588 &&
    win.h === 476 &&
    !!parts.back &&
    !parts.zoomIn &&
    !parts.albums &&
    (await p.evaluate(() => snapshotsNow().big)),
  'Zoom In shows the picture at its own size in the larger window, Back above it',
  [win.w, win.h, Object.keys(parts)],
);
const big = JSON.parse(parts.picture.value);
const shotNow = await p.evaluate(() => {
  const s = snapshotsNow();
  return s.shots[s.at];
});
const room = await p.evaluate(() => VIEWER_AT.big);
check(
  big && big.w === Math.min(room[2], shotNow.w) && big.h === Math.min(room[3], shotNow.h),
  'at its own size',
  [big, shotNow.w, shotNow.h, room],
);
await p.mouse.click(...middle(parts.back));
await frame();
win = await piece('snapshots');
parts = by(win);
check(win.w === 512 && win.h === 360 && !parts.back, 'Back brings the window back');
await p.mouse.dblclick(...middle(parts.picture));
await frame();
check((await p.evaluate(() => snapshotsNow().big)) === true, 'a double click zooms in');
win = await piece('snapshots');
await p.mouse.dblclick(...middle(by(win).picture));
await frame();
check((await p.evaluate(() => snapshotsNow().big)) === false, 'and another zooms out');
win = await piece('snapshots');
parts = by(win);
// Export
const [download] = await Promise.all([
  p.waitForEvent('download', { timeout: 10000 }),
  p.mouse.click(...middle(parts.export)),
]);
check(
  /-\d+\.png$/.test(download.suggestedFilename()),
  'Export... hands over a PNG under the game’s name for it',
  download.suggestedFilename(),
);
// Delete
await p.mouse.click(...middle(parts.delete));
await p.waitForFunction((n) => snapshotsNow().shots.length === n - 1, of, { timeout: 10000 });
await frame();
win = await piece('snapshots');
const left = await p.evaluate(() => allSnapshots().then((all) => all.length));
check(
  by(win).count.words.endsWith('/' + (of - 1) + ')') && left === before + 1,
  'Delete takes the snapshot out at once',
  [by(win).count.words, left],
);
// the tick, and its place kept
await p.mouse.click(...middle(by(win).ok || win.controls.find((c) => c.kind === 'tick')));
await frame();
const place = await p.evaluate(() => settings.snapshotAt);
check(
  !(await piece('snapshots')) && Array.isArray(place) && place[0] === win.x && place[1] === win.y,
  'the tick puts it away and its place is kept',
  place,
);
check(errs.length === 0, 'no errors on the page', errs);
await b.close();
console.log(fails ? fails + ' failed' : 'all passed');
process.exit(fails ? 1 : 0);
