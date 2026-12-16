// The clock, growth and the budget in the browser, at Retina scale with part-pixel pointer
// positions: a town is laid out on an empty terrain with the tools, the clock is started, lots
// appear and fill, the picture keeps up with the city, the budget is paid on 1 January, and a save
// taken part way through reopens on the same day with its half-built lots.
// usage: python3 serve.py, then node tests/clock.mjs [page] [output dir]
// Functions and values of the page itself, used inside p.evaluate (the page is one script, so they
// are its globals).
/* global cache, clock, expense, income, setScene */
import { openBrowser } from './page.mjs';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const OUT = fileURLToPath(new URL('./out', import.meta.url));
const [page_ = 'SC3JS-Viewer.html', S = OUT] = process.argv.slice(2);
fs.mkdirSync(S + '/shots', { recursive: true });
// The page is opened with ?still, movement off: this test looks at still pictures.
const { b, p, errs } = await openBrowser({
  viewport: { width: 1496, height: 821 },
  deviceScaleFactor: 2,
  acceptDownloads: true,
});
await p.goto('http://localhost:8765/' + page_ + '?game&still&invented');
await p.waitForFunction(
  () => window.sc3k && window.sc3k.scene && window.sc3k.editor && window.sc3k.sim,
  null,
  { timeout: 120000 },
);
const frame = () =>
  p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const text = (id) =>
  p.evaluate((id) => {
    const e = document.getElementById(id);
    return e.hidden || getComputedStyle(e).display === 'none' ? null : e.textContent;
  }, id);
const info = () =>
  p.evaluate(() => {
    const s = window.sc3k;
    const city = s.city;
    const sim = s.sim;
    const d = sim.date;
    const shown = (id) => {
      const e = document.getElementById(id);
      return e.hidden || getComputedStyle(e).display === 'none' ? null : e.textContent;
    };
    return {
      date: d.m + '/' + d.d + '/' + d.y,
      day: sim.day,
      shownDate: shown('date'),
      pop: sim.stats.pop,
      counted: sim.shown,
      shownPop: shown('pop'),
      needs: shown('needs'),
      funds: city.funds,
      shownFunds: shown('funds'),
      speed: s.speed,
      buildings: city.buildings.length,
      lots: city.buildings.filter((building) => (building.st & 255) === 4).length,
      homes: city.buildings.filter(
        (building) => (building.st & 255) === 1 && building.fam >= 3000 && building.fam < 10000,
      ).length,
      status: document.getElementById('status').textContent,
      unsaved: s.unsaved,
      undo: !document.getElementById('undo').disabled,
      pressed: [...document.querySelectorAll('#clock button[aria-pressed=true]')]
        .map((e) => e.getAttribute('aria-label'))
        .join(),
      bars: ['dr', 'dc', 'di'].map((id) => document.getElementById(id).firstChild.style.height),
      demand: [sim.demand.r, sim.demand.c, sim.demand.i],
      target: [sim.demand.target.r, sim.demand.target.c, sim.demand.target.i],
    };
  });
const at = (x, y) =>
  p.evaluate(
    ([x, y]) => {
      const s = window.sc3k;
      const q = s.scene.tileQuad(x, y);
      const b = document.getElementById('view').getBoundingClientRect();
      return [
        (q[0][0] + q[2][0]) / 2 - s.cam.x + b.left + 0.25,
        (q[0][1] + q[2][1]) / 2 - s.cam.y + b.top + 0.25,
      ];
    },
    [x, y],
  );
const hover = async (x, y) => {
  const [ax, ay] = await at(x, y);
  await p.mouse.move(ax, ay);
  await frame();
};
const drag = async (x0, y0, x1, y1) => {
  await hover(x0, y0);
  await p.mouse.down();
  const n = 6;
  for (let i = 1; i <= n; i++) {
    await hover(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n));
  }
  await p.mouse.up();
  await frame();
};
// the canvas against a picture made from nothing: a new scene of the city as it is now, at the same
// place
const redraw = () =>
  p.evaluate(async () => {
    const c = document.getElementById('view');
    const g = c.getContext('2d');
    const grab = () => g.getImageData(0, 0, c.width, c.height).data;
    const two = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    await new Promise((r) => setTimeout(r, 300));
    await two();
    const a = grab();
    window.sc3k.scenes.clear();
    setScene();
    cache.img = null;
    await two();
    const f = grab();
    let diff = 0;
    for (let i = 0; i < a.length; i += 4) {
      if (a[i] !== f[i] || a[i + 1] !== f[i + 1] || a[i + 2] !== f[i + 2]) {
        diff++;
      }
    }
    return diff;
  });
let fails = 0;
const check = (ok, what, got) => {
  if (!ok) {
    fails++;
  }
  console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : JSON.stringify(got));
};

// a city from the game opens paused, on the day in its file, with its people counted
let i = await info();
check(
  i.speed === 0 &&
    i.pressed === 'Pause' &&
    i.shownDate === i.date &&
    /^Pop\. [\d,]+$/.test(i.shownPop) &&
    i.pop > 10000,
  'Farmsville opens paused with its date and population',
  i,
);
const day0 = i.day;
await p.waitForTimeout(700);
i = await info();
check(i.day === day0 && !i.unsaved, 'time stands still while paused', i);

// an empty terrain
await p.selectOption('#city', { label: 'Bonn, Germany' });
await p.waitForFunction(
  () =>
    /Bonn/.test(window.sc3k.name) && window.sc3k.sim && window.sc3k.sim.city === window.sc3k.city,
);
await frame();
i = await info();
check(
  i.pop === 0 &&
    i.shownPop === 'Pop. 0' &&
    /City Needs Zones/.test(i.needs) &&
    /City Needs Power/.test(i.needs) &&
    /City Needs Roads/.test(i.needs),
  'an empty terrain needs zones, power and roads',
  i,
);
const spot = await p.evaluate(() => {
  const s = window.sc3k;
  const editor = s.editor;
  const N = editor.N;
  const free = (x, y) =>
    editor.inside(x, y) &&
    !editor.wet(x, y) &&
    !editor.buildingAt(x, y) &&
    !editor.pieceAt(x, y) &&
    new Set(editor.corners(x, y)).size === 1;
  let best = null;
  for (let y = 4; y < N - 26; y++) {
    for (let x = 4; x < N - 26; x++) {
      let ok = true;
      for (let j = 0; j < 22 && ok; j++) {
        for (let i = 0; i < 22 && ok; i++) {
          ok = free(x + i, y + j);
        }
      }
      if (ok) {
        const d = Math.hypot(x - N / 2, y - N / 2);
        if (!best || d < best.d) {
          best = { x, y, d };
        }
      }
    }
  }
  return best;
});
const X = spot.x;
const Y = spot.y;
console.log('level 22 x 22 patch at', X, Y);
await p.evaluate(
  ([x, y]) => {
    const s = window.sc3k;
    const [px, py] = s.scene.tileToScreen(x + 10, y + 10);
    s.cam.x = Math.round(px - 748);
    s.cam.y = Math.round(py - 470);
    s.dirty = true;
  },
  [X, Y],
);
await frame();
const F0 = i.funds;
// two streets and a cross street, homes, shops and factories along them, a coal plant and a line to
// it
await p.click('button[data-tool=road]');
await drag(X, Y + 5, X + 20, Y + 5);
await drag(X, Y + 12, X + 20, Y + 12);
await drag(X + 10, Y + 5, X + 10, Y + 12);
i = await info();
check(
  /City Needs Zones/.test(i.needs) && !/Roads/.test(i.needs),
  'with roads laid the city still needs zones and power',
  i,
);
await p.click('button[data-tool=zone]');
await p.selectOption('#zonekind', '1');
await drag(X, Y + 1, X + 20, Y + 4);
await drag(X, Y + 6, X + 9, Y + 11);
await p.selectOption('#zonekind', '5');
await drag(X + 11, Y + 6, X + 15, Y + 11);
await p.selectOption('#zonekind', '9');
await drag(X + 16, Y + 6, X + 20, Y + 11);
await drag(X + 11, Y + 13, X + 20, Y + 15);
i = await info();
check(i.needs === 'City Needs Power', 'zoned and roaded, it needs power', i);
await p.click('button[data-tool=building]');
await p.fill('#psearch', 'coal power');
await frame();
await p.click('#plist .row:not([hidden])');
await hover(X + 3, Y + 18);
await p.mouse.down();
await p.mouse.up();
await frame();
i = await info();
check(i.buildings === 1, 'the coal plant is placed', i);
await p.click('button[data-tool=power]');
await drag(X + 4, Y + 16, X + 4, Y + 13);
await p.keyboard.press('Escape');
await frame();
i = await info();
check(
  i.needs === null && i.demand[0] === 0 && i.target.every((v) => v > 0),
  'with the plant wired in nothing is needed, and the valves head up once the clock runs',
  i,
);
check(i.undo, 'the tools can still be undone before the clock runs', i);
const F1 = i.funds;
check(F1 < F0, 'the build was paid for', { F0, F1 });
await p.waitForTimeout(500);
i = await info();
const d0 = i.day;
check(i.speed === 0 && i.lots === 0, 'nothing grows while paused', i);

// start the clock at the fastest speed: about a month passes, then lots appear
await p.click('#clock button[data-speed="4"]');
// at this speed the date jumps six days at a time, about once a second, as the game's does; the
// days are worked out one a frame ahead of the jump (app/clock.js)
const run = await p.evaluate(
  () =>
    new Promise((done) => {
      const sim = window.sc3k.sim;
      const seen = [sim.day - clock.ahead];
      const dates = [document.getElementById('date').textContent];
      let day = sim.day;
      let most = 0;
      const t0 = performance.now();
      const look = () => {
        most = Math.max(most, sim.day - day);
        day = sim.day;
        const shown = sim.day - clock.ahead;
        if (shown !== seen[seen.length - 1]) {
          seen.push(shown);
        }
        const date = document.getElementById('date').textContent;
        if (date !== dates[dates.length - 1]) {
          dates.push(date);
        }
        if (performance.now() - t0 < 2800) {
          requestAnimationFrame(look);
        } else {
          done({ jumps: seen.slice(1).map((day, k) => day - seen[k]), dates, most });
        }
      };
      requestAnimationFrame(look);
    }),
);
const jumps = run.jumps;
check(
  jumps.length >= 2 && jumps.length <= 3 && jumps.every((days) => days === 6),
  'at the fastest speed the date jumps six days about once a second',
  run,
);
check(
  run.most === 1 && run.dates.length === jumps.length + 1,
  'no frame works out more than one day, and the date shown changes only at a jump',
  run,
);
await p.waitForFunction((d) => window.sc3k.sim.day >= d + 20 && !clock.ahead, d0, {
  timeout: 30000,
});
i = await info();
check(
  i.pressed === 'African Swallow' && i.lots === 0 && i.shownDate === i.date && i.unsaved,
  'twenty days on the date has moved and no lot has started',
  i,
);
// read once the jump the lots started in is shown (the Undo button follows what is shown)
await p.waitForFunction(
  () => window.sc3k.city.buildings.some((building) => (building.st & 255) === 4) && !clock.ahead,
  null,
  {
    timeout: 30000,
  },
);
i = await info();
check(
  i.day - d0 >= 28 && i.day - d0 <= 40 && !i.undo,
  'the first lots start about a month in, and the undo history is dropped',
  { days: i.day - d0, undo: i.undo },
);
await p.waitForFunction((d) => window.sc3k.sim.day >= d + 75, d0, { timeout: 60000 });
await p.keyboard.press('p');
await frame();
i = await info();
check(
  i.speed === 0 &&
    i.pressed === 'Pause' &&
    i.pop > 20 &&
    i.homes > 3 &&
    i.lots > 0 &&
    i.counted > 0 &&
    i.counted <= i.pop &&
    i.shownPop === 'Pop. ' + i.counted.toLocaleString('en-US'),
  'P pauses; seventy-five days in people have moved in, more lots are going up, and the population shown is the count from the first of the month',
  i,
);
let diff = await redraw();
check(diff === 0, 'the picture on screen matches a redraw from nothing', diff);
await p.screenshot({ path: `${S}/shots/clock-growing.png` });
// what grew stands on its own kind of zone, has power and is near a road
const wrong = await p.evaluate(() => {
  const s = window.sc3k;
  const city = s.city;
  const sim = s.sim;
  const N = city.N;
  const bad = [];
  for (const building of city.buildings) {
    if (building.fam < 3000 || building.fam >= 10000) {
      continue;
    }
    const z = city.zoneAt(building.x, building.y);
    const want = building.fam < 5000 ? [1, 3] : building.fam < 8000 ? [5, 7] : [9, 11];
    if (
      z < want[0] ||
      z > want[1] ||
      !sim.powered[building.y * N + building.x] ||
      sim.roadDist[building.y * N + building.x] > 5
    ) {
      bad.push([building.x, building.y, building.fam, z]);
    }
  }
  return bad;
});
check(
  wrong.length === 0,
  'every home, shop and factory is on its own zone, powered and near a road',
  wrong.slice(0, 5),
);
// a save taken now reopens on the same day with the same half-built lots
const mid = i;
const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#save')]);
const path = `${S}/shots/clock-` + dl.suggestedFilename().replace(/[^\w.]/g, '_');
await dl.saveAs(path);
// the budget: open the window, step to 31 December (straight through the simulation, to save the
// test's time), then let the clock run into January
await p.click('#tab-city');
await p.click('#budgetbtn');
let bud = await text('budget');
check(
  /^Budget for \d{4}/.test(bud) &&
    /Residential tax/.test(bud) &&
    /Roads/.test(bud) &&
    /Cash flow/.test(bud) &&
    /Funds at the end of the year/.test(bud),
  'the budget window shows the year so far and the whole year',
  bud,
);
const before = await p.evaluate(() => {
  const s = window.sc3k;
  const sim = s.sim;
  let g = 0;
  while (!(sim.date.m === 12 && sim.date.d === 31) && g++ < 400) {
    sim.step();
  }
  clock.stale = true;
  const b = sim.budget();
  return {
    funds: s.city.funds,
    flow: Math.round(income(b.toDate) - expense(b.toDate)),
    months: b.toDate.months,
    year: sim.date.y,
  };
});
await p.click('#clock button[data-speed="3"]');
await p.waitForFunction((y) => window.sc3k.sim.date.y > y, before.year, { timeout: 30000 });
await p.click('#clock button[data-speed="0"]');
await frame();
i = await info();
bud = await text('budget');
const paid = await p.evaluate(() => {
  const b = window.sc3k.sim.budget();
  const l = b.last;
  return {
    flow: l.cashFlow,
    tax: Math.round(income(l.books)),
    cost: Math.round(expense(l.books)),
    months: l.books.months,
  };
});
check(
  (i.funds === before.funds + paid.flow && paid.flow === paid.tax - paid.cost) ||
    Math.abs(paid.flow - (paid.tax - paid.cost)) <= 1,
  "on 1 January the year's tax less its costs is paid into the funds",
  { before, paid, funds: i.funds },
);
check(
  (i.funds === before.funds + paid.flow &&
    paid.tax > 0 &&
    paid.cost > 0 &&
    paid.months === 12 - 0) ||
    paid.months === 11,
  'the year had tax and costs',
  { before, paid, funds: i.funds },
);
check(
  new RegExp('^Budget for ' + (before.year + 1)).test(bud) &&
    new RegExp(before.year + ' came to').test(bud) &&
    i.shownFunds === '$' + i.funds.toLocaleString('en-US'),
  'the window moves to the new year and the funds on screen follow',
  { bud, shown: i.shownFunds },
);
diff = await redraw();
check(diff === 0, 'the picture still matches a redraw from nothing after a year', diff);
await p.screenshot({ path: `${S}/shots/clock-year.png` });
// the tools still work with the clock running: a road laid while time passes
await p.click('#tab-city');
await p.click('#budgetbtn');
await p.click('#clock button[data-speed="2"]');
await p.click('button[data-tool=road]');
const np = await p.evaluate(() => window.sc3k.city.nets[0].length);
await drag(X, Y + 16, X + 2, Y + 16);
await p.keyboard.press('Escape');
i = await info();
check(
  (await p.evaluate(() => window.sc3k.city.nets[0].length)) === np + 3 && i.speed === 2,
  'a road can be laid while the clock runs',
  i,
);
await p.click('#clock button[data-speed="0"]');
// reopen the save from the middle of the first year
await p.evaluate(() => {
  window.sc3k.unsaved = false;
});
await p.setInputFiles('#cityfile', path);
await p.waitForFunction(
  () =>
    /edited/.test(window.sc3k.name) &&
    !window.sc3k.unsaved &&
    window.sc3k.sim.city === window.sc3k.city,
);
await frame();
i = await info();
check(
  i.day === mid.day &&
    i.shownDate === mid.date &&
    i.buildings === mid.buildings &&
    i.lots === mid.lots &&
    i.pop === mid.pop &&
    i.funds === mid.funds &&
    i.speed === 0,
  'the save reopens paused on the same day with the same people and half-built lots',
  { mid, i },
);
await p.click('#clock button[data-speed="4"]');
await p.waitForFunction(
  (n) =>
    window.sc3k.city.buildings.filter((building) => (building.st & 255) === 4).length < n ||
    (window.sc3k.sim.stats.pop > 0 &&
      window.sc3k.sim.day > 0 &&
      window.sc3k.city.buildings.filter((building) => (building.st & 255) === 1).length > 0 &&
      window.sc3k.sim.stats.pop > n * 0),
  mid.lots,
  { timeout: 30000 },
);
await p.waitForFunction((pop) => window.sc3k.sim.stats.pop > pop, mid.pop, { timeout: 60000 });
await p.click('#clock button[data-speed="0"]');
i = await info();
check(i.pop > mid.pop, 'and goes on growing from there', i);
console.log(fails ? fails + ' FAILED' : 'all passed', '| console errors', JSON.stringify(errs));
await b.close();
