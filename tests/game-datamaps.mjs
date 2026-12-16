// The Data Map window, Use As Map and the View City Layers window of the game page
// (game/data/data-map-window.js, game/frame/city-layers-window.js, app/data-maps.js;
// docs/ui/DATA-MAPS-NOTES.md), on Berlin, at device scale 2 with the pointer between pixels.
//  1. The toolbar's View Data button (Adjust & Review) is live and opens the window, 424 x 440 at
//     40,34, on the first map (aura) under its title, with its X; the clock runs on.
//  2. The crime button: its title, its button down, the police coverage shown and switched off by
//     a click; the key's words the game's; the compass N W S E.
//     The zones button: two keys, the game's three words at the top right, four at the foot.
//  3. The pollution button: Show: and its three kinds, Water Pollution chosen by a click.
//  4. The window is drawn the same as one drawn from scratch.
//  5. Use As Map: the small map then shows the pollution map (its pixels change); switched off it
//     shows the city again, as before.
//  6. Turned once, the compass goes round with the view.
//  7. The hotkey (Ctrl + M, the game's list) opens it again where it was after its X.
//  8. The small map's layers button opens View City Layers at 32,32 with the view's choices: Above
//     Ground down, its six tick boxes on, the layers' radio buttons grey; City Layer Views, Crime
//     and Apply colour the city's zones (the city view changes), drawn the same as a view made
//     from scratch; Default View and Apply bring the plain view back, as it was.
// The game's words are read by table and number, never quoted.
// usage: python3 serve.py, then node tests/game-datamaps.mjs [page]
/* global changeView, clock, openDataMap, dataMapKept, dataMapLetters, cityLayersKept, setScene */
import { openBrowser, soundsDiffer, soundsOf } from './page.mjs';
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
  if (c) {
    await p.mouse.click(...middle(c));
    await frame();
  }
  return c;
};
const words = (number) =>
  p.evaluate((n) => window.sc3kui.desk.paint.art.text('sc3stringswindow', n), number);
const inWindow = (win, name) =>
  p.evaluate(
    ([w, n]) => {
      const found = window.sc3kui.desk.find(w);
      const c = found && found.controls.find((one) => one.name === n);
      return c
        ? {
            words: c.words,
            down: c.down,
            on: c.on,
            disabled: c.disabled,
            value: c.set ? c.set.value : undefined,
          }
        : null;
    },
    [win, name],
  );
// a checksum of a part of the screen's canvas, in the layer's pixels
const sumOf = (x, y, w, h) =>
  p.evaluate(
    ([x0, y0, w0, h0]) => {
      const c = document.getElementById('view');
      const ratio = c.width / c.clientWidth;
      const d = c
        .getContext('2d')
        .getImageData(x0 * ratio, y0 * ratio, w0 * ratio, h0 * ratio).data;
      let sum = 0;
      for (let i = 0; i < d.length; i += 1) {
        sum = (sum * 31 + d[i]) >>> 0;
      }
      return sum;
    },
    [x, y, w, h],
  );
const windowSum = async (name) => {
  const w = await piece(name);
  return sumOf(w.x, w.y, w.w, w.h);
};

// ----- 1. the window -----
const day = await p.evaluate(() => window.sc3k.sim.day);
await click('toolbar', 'root7');
const tool = await click('toolbar', 'tool8004');
let win = await piece('datamap');
check(
  tool &&
    !tool.disabled &&
    win &&
    win.w === 424 &&
    win.h === 440 &&
    win.x === 40 &&
    win.y === 34 &&
    win.title === (await words(0x111)) &&
    !!(await control('datamap', 'close')) &&
    (await inWindow('datamap', 'map-aura')).down,
  'the toolbar’s View Data button opens the window, 424 x 440 at 40,34, on the aura map under its title, with its X',
  win && [tool && tool.disabled, win.x, win.y, win.w, win.h, win.title],
);
check(!(await p.evaluate(() => clock.waits())), 'the clock runs on while it is up', day);

// ----- 2. crime -----
await click('datamap', 'map-crime');
win = await piece('datamap');
const crimeKey = [await words(0x23e), await words(0x124)].join(' / ');
check(
  win.title === (await words(0x112)) &&
    (await inWindow('datamap', 'map-crime')).down &&
    !(await inWindow('datamap', 'map-aura')).down &&
    (await inWindow('datamap', 'coverage')).words === (await words(0x2a1)) &&
    (await inWindow('datamap', 'coverage')).on &&
    (await inWindow('datamap', 'key')).words === crimeKey &&
    (await inWindow('datamap', 'compass')).words === 'N W S E',
  'the crime map: its title, its button down, police coverage shown, the key’s words, the compass N W S E',
  [win.title, await inWindow('datamap', 'coverage'), await inWindow('datamap', 'key')],
);
await click('datamap', 'coverage');
check(
  !(await inWindow('datamap', 'coverage')).on && !(await p.evaluate(() => dataMapKept().coverage)),
  'a click on the coverage switches it off',
);

// ----- 2b. zones: two keys -----
await click('datamap', 'map-zones');
const zonesTop = (await Promise.all([0x139, 0x13a, 0x13b].map(words))).join(' / ');
const zonesFoot = (await Promise.all([0x13c, 0x2d5, 0x2d6, 0x2d7].map(words))).join(' / ');
check(
  (await inWindow('datamap', 'topKey')).words === zonesTop &&
    (await inWindow('datamap', 'key')).words === zonesFoot,
  'the zones map: its two keys, residential to industrial at the top, government to landfill below',
  [await inWindow('datamap', 'topKey'), await inWindow('datamap', 'key')],
);

// ----- 3. pollution -----
await click('datamap', 'map-pollution');
const radios = [];
for (const kind of ['air', 'water', 'garbage']) {
  radios.push(await inWindow('datamap', 'kind-' + kind));
}
const wantKinds = [await words(0x2a2), await words(0x2a3), await words(0x2a4)];
check(
  radios.every((r, k) => r && r.words === wantKinds[k]) &&
    radios[0].value === 'air' &&
    (await inWindow('datamap', 'show')).words === (await words(0x2d8)),
  'the pollution map: Show: and its three kinds, air chosen',
  radios,
);
await click('datamap', 'kind-water');
check(
  (await p.evaluate(() => dataMapKept().kind)) === 'water',
  'a click on Water Pollution chooses it',
  await p.evaluate(() => dataMapKept()),
);

// ----- 4. drawn from scratch -----
await p.mouse.move(700.25, 20.25);
await frame();
const drawn = await windowSum('datamap');
await p.evaluate(() => {
  const d = window.sc3kui.desk;
  d.close(d.find('datamap'));
  openDataMap();
});
await frame();
check(
  drawn === (await windowSum('datamap')),
  'the window is drawn the same as one drawn from scratch',
);

// ----- 5. Use As Map -----
const small = await piece('smallmap');
const smallSum = () => sumOf(small.x + 14, small.y + 15, 129, 129);
const cityMap = await smallSum();
await click('datamap', 'useAsMap');
await p.mouse.move(700.25, 20.25);
await frame();
const usedMap = await smallSum();
const shown = await p.evaluate(() => dataMapKept().shown);
check(
  shown &&
    shown.map === 'pollution' &&
    shown.kind === 'water' &&
    (await inWindow('datamap', 'useAsMap')).down &&
    usedMap !== cityMap,
  'Use As Map: the small map shows the pollution map',
  [shown, usedMap === cityMap],
);
await click('datamap', 'useAsMap');
await p.mouse.move(700.25, 20.25);
await frame();
check(
  !(await p.evaluate(() => dataMapKept().shown)) && (await smallSum()) === cityMap,
  'switched off, the small map shows the city again as before',
);

// ----- 6. turned -----
await p.evaluate(() => changeView(window.sc3k.zoom, 1));
await frame();
check(
  (await inWindow('datamap', 'compass')).words === 'W S E N',
  'turned once, the compass goes round with the view',
  await p.evaluate(() => dataMapLetters()),
);
await p.evaluate(() => changeView(window.sc3k.zoom, 0));
await frame();

// ----- 7. the hotkey -----
const before = await piece('datamap');
await click('datamap', 'close');
const gone = !(await piece('datamap'));
const key = await p.evaluate(() =>
  window.sc3kui.desk.paint.art.hotkeys.find((one) => one.command === 22),
);
await p.mouse.move(600.25, 400.25);
await p.keyboard.down('Control');
await p.keyboard.press(String.fromCharCode(key.key));
await p.keyboard.up('Control');
await frame();
win = await piece('datamap');
check(
  gone && key.ctrl && win && win.x === before.x && win.y === before.y,
  'put away with its X, the game’s hotkey opens it again where it was',
  [gone, key, win && [win.x, win.y]],
);
await click('datamap', 'close');

// ----- 8. View City Layers -----
const cityArea = [300, 120, 600, 400];
await p.mouse.move(700.25, 20.25);
await frame();
const plain = await sumOf(...cityArea);
await click('smallmap', 'layers');
const layers = await piece('citylayers');
const kept = await p.evaluate(() => cityLayersKept());
const ticks = [];
for (const name of ['transport', 'power', 'flora', 'zoned', 'other', 'zones']) {
  ticks.push(await inWindow('citylayers', 'tick-' + name));
}
check(
  layers &&
    layers.x === 32 &&
    layers.y === 32 &&
    layers.w === 296 &&
    layers.h === 336 &&
    layers.title === (await words(0x269)) &&
    kept.mode === 'above' &&
    (await inWindow('citylayers', 'head-above')).on &&
    ticks.every((t) => t && t.on && !t.disabled) &&
    (await inWindow('citylayers', 'layer-crime')).disabled,
  'the small map’s layers button opens View City Layers at 32,32: Above Ground down, its six on, the layers grey',
  [layers && [layers.x, layers.y, layers.w, layers.h], kept, ticks],
);
// its sounds as the game's code plays them (SIMUI.DLL 0x10040f37 through 0x10041083;
// docs/sound/WINDOW-SOUNDS-NOTES.md): a heading 12, a tick box or radio 13, Apply and Default
// View 146, the grid 12, the tick and the X 56
{
  const wrong = soundsDiffer(await soundsOf(p, 'citylayers'), {
    'head-above': 'click',
    'head-layers': 'click',
    'tick-power': 'tick',
    'layer-crime': 'tick',
    'under-pipes': 'tick',
    apply: 'small',
    defaults: 'small',
    grid: 'click',
    ok: 'close',
    close: 'close',
  });
  check(!wrong.length, "View City Layers' clicks sound as the game's", wrong);
}
await click('citylayers', 'head-layers');
await click('citylayers', 'layer-crime');
await click('citylayers', 'apply');
await p.evaluate(() => window.sc3kui.desk.close(window.sc3kui.desk.find('citylayers')));
await p.mouse.move(700.25, 20.25);
await frame();
await frame();
const washed = await sumOf(...cityArea);
const options = await p.evaluate(() => ({
  layer: window.sc3k.cityLayer,
  data: !!window.sc3k.scene.options.data,
  zoned: window.sc3k.scene.options.show.zoned,
}));
check(
  options.layer === 'crime' && options.data && options.zoned === false && washed !== plain,
  'City Layer Views, Crime and Apply colour the zones, the zones’ buildings make way',
  [options, washed === plain],
);
await p.evaluate(() => {
  window.sc3k.scenes.clear();
  setScene();
});
await frame();
await frame();
check(
  washed === (await sumOf(...cityArea)),
  'the coloured city is drawn the same as a view made from scratch',
);
await click('smallmap', 'layers');
await click('citylayers', 'defaults');
await click('citylayers', 'apply');
await p.evaluate(() => window.sc3kui.desk.close(window.sc3kui.desk.find('citylayers')));
await p.mouse.move(700.25, 20.25);
await frame();
await frame();
check(
  (await p.evaluate(() => window.sc3k.cityLayer)) === '' && (await sumOf(...cityArea)) === plain,
  'Default View and Apply bring the plain view back, as it was',
);
check(errs.length === 0, 'no errors on the page', errs);
await b.close();
console.log(fails ? fails + ' failed' : 'all passed');
process.exit(fails ? 1 : 0);
