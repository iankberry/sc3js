// The Graphs and Charts pages of the game's View Data window (game/data/graphs-page.js,
// game/data/charts-page.js, city/history.js, city/books.js; docs/ui/HISTORY-NOTES.md), on Berlin,
// at device scale 2 with the pointer between pixels.
//  1. The strip's Graphs button turns the window to its Graphs page: its title, its button down,
//     sixteen tick boxes with the game's names, Funds, City Size and Power ticked, 1 Year chosen;
//     the graph's labels are the ticked figures' with their newest values from the city's file.
//  2. A click on Approval Rating ticks it and its line is drawn (the graph changes); 10 Years
//     shows the years kept.
//  3. The page is drawn the same as one drawn from scratch.
//  4. The Charts button: its title, five radio buttons, Education chosen, its two lines of words;
//     Electricity and Garbage show their totals; the page is drawn the same from scratch.
//  5. A map's button turns the window back to that map.
//  6. A month on, the newest month of each figure is the month's.
// The game's words are read by table and number, never quoted.
// usage: python3 serve.py, then node tests/game-graphs.mjs [page]
/* global openDataMap, dataMapKept, graphsKept, chartsKept */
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

const redrawn = async () => {
  await p.mouse.move(700.25, 20.25);
  await frame();
  const drawn = await windowSum('datamap');
  await p.evaluate(() => {
    const d = window.sc3kui.desk;
    d.close(d.find('datamap'));
    openDataMap();
  });
  await frame();
  return drawn === (await windowSum('datamap'));
};
const graphWords = async () => (await inWindow('datamap', 'graph')).words;
const history = (key) => p.evaluate((k) => window.sc3k.sim.history.series[k], key);

// ----- 1. Graphs -----
await click('toolbar', 'root7');
await click('toolbar', 'tool8004');
await click('datamap', 'graphs');
let win = await piece('datamap');
const ticks = win.controls.filter((c) => c.name.startsWith('tick-'));
const names = await Promise.all(
  [
    0x1d2, 0x167, 0x169, 0x162, 0x16e, 0x16d, 0x16f, 0x166, 0x283, 0x161, 0x163, 0x164, 0x168,
    0x165, 0x16b, 0x16c,
  ].map(words),
);
const ticked = ticks.filter((t) => t.on).map((t) => t.name.slice(5));
check(
  win.title === (await words(0x184)) &&
    (await inWindow('datamap', 'graphs')).down &&
    !(await inWindow('datamap', 'map-aura')).down &&
    ticks.length === 16 &&
    ticks.every((t, i) => t.words === names[i]) &&
    ticked.join() === 'funds,citySize,power' &&
    (await inWindow('datamap', 'range-year')).value === 'year',
  'Graphs: its title and button, the sixteen figures by name, Funds, City Size and Power ticked, 1 Year',
  [win.title, ticks.map((t) => t.words), ticked],
);
const size = await history('citySize');
const funds = await history('funds');
const label = (await words(0x1d6)).replace('%s', size.months[0].toLocaleString('en-US'));
check(
  (await graphWords()) === [await words(0x283), label, await words(0x16b)].join(' / ') &&
    funds.months[0] > 0,
  'the labels: the ticked figures, City Size with its newest month from the file',
  [await graphWords(), label],
);

// ----- 2. a tick and a span -----
const before = await windowSum('datamap');
await click('datamap', 'tick-approval');
check(
  (await p.evaluate(() => graphsKept())).ticked.includes('approval') &&
    (await graphWords()).startsWith(await words(0x1d2)) &&
    (await windowSum('datamap')) !== before,
  'Approval Rating ticked: its line and label drawn',
  await p.evaluate(() => graphsKept()),
);
await click('datamap', 'range-tenYears');
check(
  (await p.evaluate(() => graphsKept().range)) === 'tenYears' &&
    (await graphWords()).includes(
      (await words(0x1d6)).replace('%s', size.years[0].toLocaleString('en-US')),
    ),
  '10 Years: City Size labelled with its newest year',
  await graphWords(),
);

// ----- 3. drawn from scratch -----
check(await redrawn(), 'the Graphs page is drawn the same as one drawn from scratch');

// ----- 4. Charts -----
await click('datamap', 'charts');
win = await piece('datamap');
const radios = win.controls.filter((c) => c.name.startsWith('chart-'));
const radioWords = await Promise.all([0x1dd, 0x1e0, 0x1e1, 0x1de, 0x1df].map(words));
const people = await p.evaluate(() => window.sc3k.sim.population());
check(
  win.title === (await words(0x183)) &&
    (await inWindow('datamap', 'charts')).down &&
    !(await inWindow('datamap', 'graphs')).down &&
    radios.length === 5 &&
    radios.every((r, i) => r.words === radioWords[i]) &&
    (await inWindow('datamap', 'chart-education')).value === 'education',
  'Charts: its title and button, five radio buttons, Education chosen',
  [win.title, radios.map((r) => r.words)],
);
const firstWords = (await words(0x1e2)).split('%s')[0];
check(
  (await inWindow('datamap', 'chart')).words.startsWith(firstWords),
  'Education: its two lines of words',
  (await inWindow('datamap', 'chart')).words,
);
await click('datamap', 'chart-population');
check(
  (await inWindow('datamap', 'chart')).words.startsWith(
    (await words(0x1fc)).replace('%s', people.toLocaleString('en-US')),
  ),
  'Population: the total population',
  (await inWindow('datamap', 'chart')).words,
);
await click('datamap', 'chart-electricity');
const powerWords = (await inWindow('datamap', 'chart')).words;
await click('datamap', 'chart-garbage');
const garbageWords = (await inWindow('datamap', 'chart')).words;
check(
  powerWords.startsWith((await words(0x289)).split('%s')[0]) &&
    !powerWords.includes(' 0 ') &&
    garbageWords.startsWith((await words(0x1f8)).split('%s')[0]) &&
    (await p.evaluate(() => chartsKept().chart)) === 'garbage',
  'Electricity and Garbage: the year totals from the city’s books',
  [powerWords, garbageWords],
);
check(await redrawn(), 'the Charts page is drawn the same as one drawn from scratch');

// ----- 5. back to a map -----
await click('datamap', 'map-crime');
win = await piece('datamap');
check(
  win.title === (await words(0x112)) &&
    (await inWindow('datamap', 'map-crime')).down &&
    !(await inWindow('datamap', 'charts')).down &&
    (await p.evaluate(() => dataMapKept().page)) === 'map',
  'a map button turns the window back to its map',
  [win.title],
);

// ----- 6. a month on -----
const month = await p.evaluate(() => {
  const sim = window.sc3k.sim;
  let figures = null;
  const was = sim.historyMonth.bind(sim);
  sim.historyMonth = (date) => (figures = was(date));
  for (let n = 0; n < 400 && !figures; n++) {
    sim.step();
  }
  sim.historyMonth = was;
  return figures;
});
const after = await history('citySize');
check(
  !!month && after.months[0] === month.citySize && after.months[1] === size.months[0],
  'a month on: the newest month is the month’s figure, the one before moved on',
  [month && month.citySize, after.months.slice(0, 2), size.months[0]],
);
check(errs.length === 0, 'no errors on the page', errs);
await b.close();
console.log(fails ? fails + ' failed' : 'all passed');
process.exit(fails ? 1 : 0);
