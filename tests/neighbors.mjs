// The neighbours in the browser, at Retina scale.  Berlin is opened: the Neighbours window lists
// its four neighbours with their people and connections, and the deal the file keeps (a
// neighbour's garbage taken for money), which is on the budget's books.  In Capitol City a road
// is laid to the edge of the map with the road tool: the engineer's question comes up with the
// game's price, and answering it connects the road, takes the money and shows in the window.  In
// Farmsville, with the landfill made full, a neighbour offers by itself to take the garbage on
// the first of a month; the offer is in the window and can be refused.
// usage: python3 serve.py, then node tests/neighbors.mjs [page] [output dir]
// Functions and values of the page itself, used inside p.evaluate (the page is one script, so they
// are its globals).
/* global clock, showClock */
import { openBrowser } from './page.mjs';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const OUT = fileURLToPath(new URL('./out', import.meta.url));
const [page_ = 'SC3JS-Viewer.html', S = OUT] = process.argv.slice(2);
fs.mkdirSync(S + '/shots', { recursive: true });
const { b, p, errs } = await openBrowser({
  viewport: { width: 1496, height: 821 },
  deviceScaleFactor: 2,
});
// leaving a city with changes asks first
p.on('dialog', (dialog) => dialog.accept());
await p.goto('http://localhost:8765/' + page_ + '?game&still&invented');
await p.waitForFunction(
  () => window.sc3k && window.sc3k.scene && window.sc3k.editor && window.sc3k.sim,
  null,
  { timeout: 120000 },
);
const frame = () =>
  p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
let fails = 0;
const check = (ok, what, got) => {
  if (!ok) {
    fails++;
  }
  console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : JSON.stringify(got));
};
const openCity = async (label) => {
  await p.selectOption('#city', { label });
  await p.waitForFunction(
    (name) =>
      window.sc3k.name.includes(name) &&
      window.sc3k.sim &&
      window.sc3k.sim.city === window.sc3k.city &&
      window.sc3k.motion &&
      window.sc3k.motion.city === window.sc3k.city,
    label,
    { timeout: 120000 },
  );
  await frame();
};
// bring a place (in tiles, fractions allowed) to the middle, clear of the toolbar
const show = async (x, y) => {
  await p.evaluate(
    ([x, y]) => {
      const s = window.sc3k;
      const c = document.getElementById('view');
      const q = s.scene.tileToScreen(x, y);
      s.cam.x = Math.round(q[0] - c.width / 2);
      s.cam.y = Math.round(q[1] - c.height / 2 - 60);
      s.dirty = true;
    },
    [x, y],
  );
  await frame();
};
const clickTile = async (x, y) => {
  const [ax, ay] = await p.evaluate(
    ([x, y]) => {
      const s = window.sc3k;
      const q = s.scene.tileQuad(x, y);
      const box = document.getElementById('view').getBoundingClientRect();
      return [
        (q[0][0] + q[2][0]) / 2 - s.cam.x + box.left + 0.25,
        (q[0][1] + q[2][1]) / 2 - s.cam.y + box.top + 0.25,
      ];
    },
    [x, y],
  );
  await p.mouse.move(ax, ay);
  await frame();
  await p.mouse.down();
  await p.mouse.up();
  await frame();
};
// runs the clock to the first of a month, so many times, and has the picture made again
const months = (count) =>
  p.evaluate((count) => {
    const sim = window.sc3k.sim;
    for (let m = 0; m < count; m++) {
      let n = 0;
      while (n < 40 && !sim.step().month) {
        n++;
      }
    }
    clock.stale = true;
    window.sc3k.dirty = true;
    showClock();
  }, count);
const windowShown = () =>
  p.evaluate(() => {
    const frame = document.getElementById('neighbors');
    const tables = frame.querySelectorAll('table');
    return {
      hidden: frame.hidden,
      cities: [...tables[0].querySelectorAll('tbody tr')].map((tr) =>
        [...tr.children].map((td) => td.textContent),
      ),
      deals: [...tables[1].querySelectorAll('tr')].map((tr) => ({
        text: tr.children[0].textContent,
        buttons: [...tr.querySelectorAll('button')].map((button) => button.textContent),
      })),
    };
  });

// ----- Berlin: the window and a deal the file keeps -----
await openCity('Berlin, Germany');
await p.click('#tab-city');
await p.click('#nbbtn');
await frame();
let w = await windowShown();
const kept = await p.evaluate(() => {
  const all = window.sc3k.city.neighbors;
  return {
    names: all.list.map((n) => n.name),
    pops: all.list.map((n) => n.pop),
    deal: all.deals[0],
  };
});
check(
  !w.hidden &&
    w.cities.length === 4 &&
    w.cities.every(
      (row, n) =>
        row[0].startsWith(kept.names[n] + 'Mayor ') &&
        /to the (top|bottom) (left|right)/.test(row[0]) &&
        row[1] === kept.pops[n].toLocaleString('en-US'),
    ),
  'the Neighbours window lists the four neighbours with their mayors, sides and people',
  w.cities,
);
check(
  w.cities.some((row) => /\d+ roads?/.test(row[2])) &&
    w.cities.some((row) => /\d+ highway tiles/.test(row[2])),
  'and the connections to each',
  w.cities.map((row) => row[2]),
);
check(
  w.deals.length === 6 &&
    w.deals.some(
      (row) =>
        row.text.startsWith('Take garbage from ' + kept.names[kept.deal.neighbour]) &&
        /11,900 tons a month at \$9 for 100 tons; \$1,071 a month to the city/.test(row.text) &&
        row.buttons.join() === 'End',
    ),
  'the deal the file keeps is shown with its terms',
  w.deals,
);
check(
  w.deals.filter((row) => /No offer: /.test(row.text)).length === 5,
  'and the other five kinds say why no neighbour offers them',
  w.deals,
);
await p.screenshot({ path: S + '/shots/neighbors-berlin.png' });
await p.click('#tab-city');
await p.click('#budgetbtn');
await frame();
const income = await p.evaluate(() => window.sc3k.sim.budget().estimate.deals.income);
check(income >= 1071, "the deal's income is on the budget's books", income);
await p.click('#tab-city');
await p.click('#budgetbtn');
// the City tab's parts open side by side, each with its own button
await p.click('#tab-city');
await p.click('#lawsbtn');
await frame();
check(
  await p.evaluate(
    () => !document.getElementById('neighbors').hidden && !document.getElementById('laws').hidden,
  ),
  'the Ordinances window opens beside the Neighbours window',
);
await p.click('#tab-city');
await p.click('#nbbtn');
await p.click('#tab-city');
await p.click('#lawsbtn');

// ----- Capitol City: a road to the edge -----
await openCity('Capitol City');
const way = await p.evaluate(() => {
  const { editor } = window.sc3k;
  const N = editor.N;
  for (let y = N >> 1; y < N - 8; y++) {
    const line = editor.lineTiles(5, y, 0, y);
    if (editor.planNet('road', line.tiles, line.alongX).ok) {
      return [5, y];
    }
  }
  return null;
});
check(!!way, 'there is a row where a road can run to the edge', way);
await p.keyboard.press('2');
await show(3, way[1]);
await clickTile(way[0], way[1]);
await clickTile(0, way[1]);
const laid = await p.evaluate(
  ([y]) => ({
    hidden: document.getElementById('ask').hidden,
    text: document.getElementById('asktext').textContent,
    funds: window.sc3k.city.funds,
    road: window.sc3k.editor.carries('road', 0, y),
    name: window.sc3k.city.neighbors.list[0].name,
  }),
  [way[1]],
);
check(laid.road, 'the road tool lays the road to the edge', laid);
check(
  !laid.hidden &&
    laid.text ===
      'This road reaches the edge of the map.  Connect it to ' + laid.name + ' for $2,500?',
  'and the engineer asks whether to connect it, at the price of the game',
  laid,
);
await p.screenshot({ path: S + '/shots/neighbors-ask.png' });
await p.click('#askyes');
await frame();
const linked = await p.evaluate(
  ([y]) => ({
    hidden: document.getElementById('ask').hidden,
    funds: window.sc3k.city.funds,
    tiles: window.sc3k.city.neighbors.links.road.map((t) => [t >>> 16, t & 0xffff]),
    count: window.sc3k.city.neighbors.list[0].counts.road,
    status: document.getElementById('status').textContent,
    give: window.sc3k.sim.stats.give[5001] - window.sc3k.sim.tuning.outside[5001],
    y,
  }),
  [way[1]],
);
check(
  linked.hidden &&
    linked.funds === laid.funds - 2500 &&
    linked.count === 1 &&
    linked.tiles.length === 1 &&
    linked.tiles[0][0] === 0 &&
    linked.tiles[0][1] === way[1] &&
    /Connected to .* for \$2,500/.test(linked.status),
  'answering Connect makes the connection and takes the money',
  linked,
);
check(linked.give === 12000, 'the connection adds to the trade on offer', linked.give);
await p.click('#tab-city');
await p.click('#nbbtn');
await frame();
w = await windowShown();
check(w.cities[0][2] === '1 road', 'the window shows the new connection', w.cities);
await p.screenshot({ path: S + '/shots/neighbors-connected.png' });
// laying over it again asks nothing; Undo takes the connection back
await clickTile(way[0], way[1]);
await clickTile(0, way[1]);
check(
  await p.evaluate(() => document.getElementById('ask').hidden),
  'a road that is connected is not asked about again',
);
await p.keyboard.press('Escape');
// (laying the same road again may count as a change of its own)
for (let tries = 0; tries < 2; tries++) {
  if (await p.evaluate(() => window.sc3k.city.neighbors.links.road.length)) {
    await p.click('#undo');
    await frame();
  }
}
const undone = await p.evaluate(() => ({
  funds: window.sc3k.city.funds,
  tiles: window.sc3k.city.neighbors.links.road.length,
}));
check(undone.funds === laid.funds && undone.tiles === 0, 'Undo takes the connection back', undone);
await p.click('#tab-city');
await p.click('#nbbtn');

// ----- Farmsville: a neighbour's offer comes by itself -----
await openCity('Farmsville');
await p.evaluate(() => {
  const s = window.sc3k;
  const N = s.city.N;
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      if (s.city.zoneAt(x, y) === 17) {
        s.city.setGarbageWord(x, y, 0x8000 | 32767);
      }
    }
  }
  s.editor.changes++;
});
await months(2);
await p.click('#tab-city');
await p.click('#nbbtn');
await frame();
w = await windowShown();
const offer = await p.evaluate(() => {
  const found = window.sc3k.sim.offerOf(4);
  return found ? { ...found } : null;
});
check(
  offer &&
    w.deals.some(
      (row) =>
        /^Send garbage to \S.* \(on offer\)/.test(row.text) &&
        row.buttons.join() === 'Accept,Refuse',
    ),
  'with the landfill full a neighbour offers to take the garbage',
  [offer, w.deals],
);
await p.screenshot({ path: S + '/shots/neighbors-offer.png' });
await p.click('#nbdeals button[data-do="decline"][data-kind="4"]');
await frame();
w = await windowShown();
check(
  w.deals.some(
    (row) => /^Send garbage/.test(row.text) && /No offer: refused lately/.test(row.text),
  ),
  'a refused offer is gone and is not made again at once',
  w.deals,
);
await months(1);
check(await p.evaluate(() => !window.sc3k.sim.offerOf(4)), 'nor on the first of the next month');

console.log(fails ? fails + ' FAILED' : 'all passed', '| console errors', JSON.stringify(errs));
await b.close();
process.exit(fails || errs.length ? 1 : 0);
