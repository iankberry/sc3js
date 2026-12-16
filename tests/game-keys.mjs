// The game's keys that open windows, Hide Toolbars, the globe button and the right button's
// scrolling on the game page (docs/ui/FRAME-NOTES.md, "Keys"; docs/ui/MEET-NOTES.md).
//  1. Ctrl + E, R, I, D and Y open the building windows on power plants, rewards, water, landmarks
//     and garbage; Ctrl + W the Neighbors window; Ctrl + P and F4 Preferences; Ctrl + G View City
//     Layers.
//  2. F12 puts the frame's four pieces out of sight and out of reach (a click where the toolbar
//     was reaches the city), the city keeps its place; F12 again brings them back.
//  3. The globe button is live with the game's tip, Visit SimCity Exchange; it asks with the
//     game's words; Cancel opens nothing, OK opens the game's address in a new tab.
//  4. The right button held and moved scrolls the view that way under the pan arrow, nothing
//     while within 24 game pixels (the early mover pointer), the anchor drawn where it was
//     pressed; let go, the anchor goes and the view stays.  A right click that does not move
//     brings the place to the middle.
// usage: python3 serve.py, then node tests/game-keys.mjs [page]
// Functions and values of the page itself, used inside p.evaluate (the page is one script, so they
// are its globals).
/* global pointerShown */
import { chromium } from './page.mjs';
const [page_ = 'SC3JS.html'] = process.argv.slice(2);
const b = await chromium.launch();
// a Retina screen
const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
// the old site is long gone: the tab the globe opens gets a page of ours
let visited = '';
await ctx.route('http://www.simcity.com/**', (route) => {
  visited = route.request().url();
  route.fulfill({ status: 200, contentType: 'text/html', body: '<p>gone</p>' });
});
const errs = [];
const p = await ctx.newPage();
p.on('console', (m) => {
  if (m.type() === 'error') {
    errs.push(m.text());
  }
});
p.on('pageerror', (e) => errs.push(String(e)));
await p.goto('http://localhost:8765/' + page_ + '?still&city=Farmsville');
await p.waitForFunction(
  () =>
    window.sc3k &&
    window.sc3k.scene &&
    window.sc3k.sim &&
    window.sc3k.sim.ready &&
    window.sc3kui &&
    window.sc3kui.desk &&
    window.sc3kui.desk.find('toolbar'),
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
const by = (win) => Object.fromEntries(win.controls.map((c) => [c.name, c]));
const middle = (c) => [c.x + c.w / 2 + 0.3, c.y + c.h / 2 + 0.6];
const shutAll = () =>
  p.evaluate(() => {
    const desk = window.sc3kui.desk;
    for (const win of [...desk.windows]) {
      if (!win.panel) {
        desk.close(win);
      }
    }
  });
const cam = () => p.evaluate(() => [window.sc3k.cam.x, window.sc3k.cam.y]);

// ----- 1. the keys that open windows -----
await p.mouse.move(400.3, 300.6);
const opened = [];
for (const [key, name, extra] of [
  ['Control+e', 'buildings', 'power'],
  ['Control+r', 'buildings', 'rewards'],
  ['Control+i', 'buildings', 'water'],
  ['Control+d', 'buildings', 'landmarks'],
  ['Control+y', 'buildings', 'waste'],
  ['Control+w', 'neighbors', ''],
  ['Control+p', 'preferences', ''],
  ['F4', 'preferences', ''],
  ['Control+g', 'citylayers', ''],
]) {
  await shutAll();
  await p.keyboard.press(key);
  await frame();
  const kind = await p.evaluate((n) => {
    const win = window.sc3kui.desk.find(n);
    return win ? win.shows || true : null;
  }, name);
  opened.push([key, !!kind && (!extra || kind === extra), kind]);
}
check(
  opened.every(([, ok]) => ok),
  'Ctrl + E, R, I, D, Y the building windows; Ctrl + W Neighbors; Ctrl + P and F4 Preferences; Ctrl + G City Layers',
  opened.filter(([, ok]) => !ok),
);
await shutAll();

// ----- 2. F12 -----
const toolbar = await piece('toolbar');
const before = await cam();
await p.keyboard.press('F12');
await frame();
const hidden = await p.evaluate(() =>
  ['toolbar', 'infobar', 'demand', 'smallmap'].map((n) => window.sc3kui.desk.find(n).hidden),
);
const reaches = await p.evaluate(
  ([x, y]) => !window.sc3kui.desk.takes(x, y),
  [toolbar.x + 10, toolbar.y + 100],
);
check(
  hidden.every(Boolean) && reaches && JSON.stringify(await cam()) === JSON.stringify(before),
  'F12 puts the frame’s four pieces out of sight and reach; the city stays where it was',
  [hidden, reaches],
);
await p.keyboard.press('F12');
await frame();
const shown = await p.evaluate(() =>
  ['toolbar', 'infobar', 'demand', 'smallmap'].map((n) => window.sc3kui.desk.find(n).hidden),
);
check(
  shown.every((one) => !one) && (await p.evaluate(() => !window.sc3kui.frameHidden)),
  'F12 again brings them back',
  shown,
);

// ----- 3. the globe -----
const globe = by(await piece('demand')).news;
const globeWords = await p.evaluate(() => {
  const art = window.sc3kui.desk.paint.art;
  return [art.text('sestringsui', 0x190), art.text('sestringsui', 0x1f9)];
});
check(
  !!globe && !globe.disabled && globe.tip === globeWords[0],
  'the globe button is live, its tip Visit SimCity Exchange',
  globe,
);
await p.mouse.click(...middle(globe));
await frame();
let message = await piece('message');
const lines = message
  ? message.controls
      .filter((c) => /^words/.test(c.name))
      .map((c) => c.words)
      .join(' ')
  : '';
check(
  !!message && message.title === globeWords[0] && lines === globeWords[1],
  'it asks with the game’s title and words',
  message && [message.title, lines],
);
const pills = message.controls.filter((c) => /^answer/.test(c.name));
await p.mouse.click(...middle(pills[pills.length - 1]));
await frame();
check(!(await piece('message')) && !visited, 'Cancel opens nothing', visited);
await p.mouse.click(...middle(globe));
await frame();
message = await piece('message');
const [tab] = await Promise.all([
  ctx.waitForEvent('page', { timeout: 10000 }).catch(() => null),
  p.mouse.click(...middle(message.controls.find((c) => c.name === 'answer0'))),
]);
if (tab) {
  await tab.waitForLoadState().catch(() => {});
}
check(
  !!tab && visited === 'http://www.simcity.com/english/exchange/',
  'OK opens the game’s address in a new tab',
  visited,
);
if (tab) {
  await tab.close();
}

// ----- 4. the right button -----
await shutAll();
const start = await cam();
await p.mouse.move(500.3, 350.6);
await p.mouse.down({ button: 'right' });
await frame();
const still = await p.evaluate(() => [pointerShown(), !!window.sc3kui.desk.mark]);
await p.mouse.move(510.3, 355.6);
await p.waitForTimeout(200);
const within = await cam();
await p.mouse.move(620.3, 350.6, { steps: 4 });
await p.waitForTimeout(300);
const going = await cam();
const arrow = await p.evaluate(() => pointerShown());
await p.mouse.up({ button: 'right' });
await frame();
const after = await cam();
await p.waitForTimeout(200);
check(
  still[0] === 'early mover cursor' &&
    still[1] &&
    JSON.stringify(within) === JSON.stringify(start) &&
    going[0] > start[0] &&
    going[1] === start[1] &&
    arrow === 'pan right arrow',
  'held and moved right it scrolls right under the pan arrow; nothing within 24 game pixels (the early mover), the anchor drawn',
  [still, start, within, going, arrow],
);
check(
  !(await p.evaluate(() => !!window.sc3kui.desk.mark)) &&
    JSON.stringify(await cam()) === JSON.stringify(after),
  'let go, the anchor goes and the view stays',
  [after, await cam()],
);
const centred = await p.evaluate(() => {
  const s = window.sc3k;
  return [s.cam.x, s.cam.y];
});
await p.mouse.click(300.3, 250.6, { button: 'right' });
await frame();
const clicked = await cam();
check(
  JSON.stringify(clicked) !== JSON.stringify(centred),
  'a right click that does not move brings the place to the middle',
  [centred, clicked],
);

check(errs.length === 0, 'no errors on the page', errs);
await b.close();
console.log(fails ? fails + ' failed' : 'all passed');
process.exit(fails ? 1 : 0);
