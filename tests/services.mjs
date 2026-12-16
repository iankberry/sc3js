// Services and the budget's departments in the browser, at Retina scale.  A starter town without
// police, schools or hospitals is run for a year; the budget window must list the game's six
// departments, each with a slider at 100%, and the three taxes, each with a slider at 7%, and say
// that there is crime and no cover.  The residential tax is moved to the highest rate and back:
// more tax, and what the rate adds to residential demand turns into a loss and back.  A police
// station, a fire station, a school and a hospital are built: crime at the homes falls and their
// land value rises, the window's line on the services follows, and the stations' upkeep appears
// under their departments.  The police slider is moved with the keyboard and with the mouse: more
// funding widens the station's reach and costs more, under the lowest the workers accept the
// station works at its funding and the slider warns of a strike; days later, by the game's daily
// rule, the workers walk out and the window says so.  A slider is not replaced while the clock runs.  The small map draws the
// city as a diamond, brighter at the police station than far from it.  A home's Query window has a
// word for its crime, and the police station's has a rating: no grey rows left on the home's.
// usage: python3 serve.py, then node tests/services.mjs [page] [output dir]
// Functions and values of the page itself, used inside p.evaluate (the page is one script, so they
// are its globals).
/* global clock, closeQuery, kindOfFam, openQuery, setScene, showBudget, showClock, viewXY */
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
let fails = 0;
const check = (ok, what, got) => {
  if (!ok) {
    fails++;
  }
  console.log(ok ? 'ok  ' : 'FAIL', what, ok ? '' : JSON.stringify(got));
};
const money = (s) => +String(s).replace(/[^0-9-]/g, '');

await p.selectOption('#city', { label: 'Capitol City' });
await p.waitForFunction(
  () =>
    /Capitol/.test(window.sc3k.name) &&
    window.sc3k.sim &&
    window.sc3k.sim.city === window.sc3k.city,
);
await frame();
// a year on, and the homes the test watches
const town = await p.evaluate(() => {
  const s = window.sc3k;
  const sim = s.sim;
  for (let n = 0; n < 365; n++) {
    sim.step();
  }
  clock.stale = true;
  s.unsaved = true;
  const homes = s.city.buildings.filter(
    (building) => kindOfFam(building.fam) === 'r' && (building.st & 255) === 1,
  );
  const mean = (fn) => homes.reduce((t, b) => t + fn(b), 0) / homes.length;
  window.watch = homes;
  return {
    pop: sim.stats.pop,
    homes: homes.length,
    cx: Math.round(mean((b) => b.x)),
    cy: Math.round(mean((b) => b.y)),
    funding: sim.funding,
  };
});
const homes = () =>
  p.evaluate(() => {
    const sim = window.sc3k.sim;
    // the crime layer works a fortieth of its map a day (sim/services/crime-pass.js): a whole round
    // here
    sim.crimeRound();
    const h = window.watch;
    const mean = (fn) => h.reduce((t, b) => t + fn(b), 0) / h.length;
    return {
      crime: mean((b) => sim.crimeAt(b.x, b.y)),
      lv: mean((b) => sim.squareValue(b.x >> 1, b.y >> 1)),
    };
  });
check(
  town.pop > 1500 && town.homes > 20 && Object.values(town.funding).every((v) => v === 100),
  'the town grew for a year and every department starts at 100%',
  town,
);
await frame();
await p.click('#tab-city');
await p.click('#budgetbtn');
await frame();
const rows = () =>
  p.evaluate(() =>
    [...document.querySelectorAll('#budget tbody tr')].map((tr) => ({
      name: tr.children[0].textContent,
      slider: tr.querySelector('input[type=range]')
        ? +tr.querySelector('input[type=range]').value
        : null,
      pct: tr.querySelector('output') ? tr.querySelector('output').textContent : '',
      far: tr.children[2].textContent,
      year: tr.children[3].textContent,
    })),
  );
let r = await rows();
const names = r.map((x) => x.name);
check(
  JSON.stringify(names) ===
    JSON.stringify([
      'Residential tax',
      'Commercial tax',
      'Industrial tax',
      'Transit fares',
      'Ordinances, income',
      'Ordinances, costs',
      'Education',
      'Public Health',
      'Fire',
      'Roads',
      'Police',
      'Mass Transit',
      'Neighbour deals, income',
      'Neighbour deals, costs',
      'Business deals',
      'Cash flow',
      'Funds at the end of the year',
    ]),
  "the budget lists tax by zone and the game's six departments",
  names,
);
check(
  r.filter((x) => x.slider !== null).length === 9 &&
    r.slice(0, 3).every((x) => x.slider === 7 && x.pct === '7%') &&
    r.slice(6, 12).every((x) => x.slider === 100 && x.pct === '100%'),
  'each tax has a slider at 7% and each department one at 100%',
  r,
);
check(
  money(r[10].year) === 0 && money(r[9].year) < 0 && money(r[0].year) > 0,
  'no police cost yet, roads cost, homes pay tax',
  r,
);
// the residential tax slider: End is the highest rate, which brings more tax and takes from
// demand for homes (the bar follows at the end of the month, as the game's does); back at 7% all
// is as it was
const taxed = () =>
  p.evaluate(() => {
    const sim = window.sc3k.sim;
    return {
      rate: sim.taxRates.r,
      pull: sim.demand.tax.r,
      title: document.getElementById('tax-r').title,
      note: document.getElementById('bgnote').textContent,
    };
  });
// the budget's month is the one the clock last closed; a new rate works the month out again at
// today's city, which has moved on since (buildings finished, a Monday's trips), so the figures
// to come back to are today's at 7%
await p.evaluate(() => {
  const sim = window.sc3k.sim;
  sim.demand = sim.wanted();
  sim.month(false);
  showBudget();
});
await frame();
r = await rows();
await p.focus('#tax-r');
const tax7 = await taxed();
const year7 = money(r[0].year);
await p.keyboard.press('End');
await frame();
r = await rows();
const tax20 = await taxed();
check(
  tax7.rate === 7 &&
    tax20.rate === 20 &&
    r[0].pct === '20%' &&
    r[1].pct === '7%' &&
    money(r[0].year) > year7 * 2.5 &&
    tax7.pull > 0 &&
    tax20.pull < -1000 &&
    /takes \d+ off demand/.test(tax20.title) &&
    /adds \d+ to demand/.test(tax7.title) &&
    /average land value, now \d+/.test(tax20.note) &&
    /a rate of \d+% is the highest rate that leaves demand alone/.test(tax20.note),
  'the highest residential tax brings more money and takes from demand for homes',
  [tax7, tax20, r[0], year7],
);
for (let n = 0; n < 13; n++) {
  await p.keyboard.press('ArrowLeft');
}
await frame();
r = await rows();
const taxBack = await taxed();
check(
  taxBack.rate === 7 &&
    r[0].pct === '7%' &&
    money(r[0].year) === year7 &&
    taxBack.pull === tax7.pull,
  'back at 7% the tax and the demand are as they were',
  [taxBack, r[0]],
);
let serv = await text('bgserv');
const h0 = await homes();
check(
  /crime where people live and work \d+ \((low|medium|high)\)/.test(serv) &&
    /police cover 0% of buildings, fire stations 0%/.test(serv) &&
    /education \d+/.test(serv) &&
    /life expectancy \d+ years/.test(serv) &&
    h0.crime > 3,
  'the window says there is crime and no cover',
  [serv, h0],
);

// build the four near the middle of the homes
const built = await p.evaluate(
  ([cx, cy]) => {
    const s = window.sc3k;
    const editor = s.editor;
    const sim = s.sim;
    const cat = editor.catalogue();
    const out = {};
    editor.free = true;
    for (const [name, fam] of [
      ['police', 13130],
      ['fire', 13002],
      ['school', 13010],
      ['hospital', 13310],
    ]) {
      const item = cat.find((i) => i.fam === fam);
      let done = false;
      for (let r = 0; r < 40 && !done; r++) {
        for (let y = cy - r; y <= cy + r && !done; y++) {
          for (let x = cx - r; x <= cx + r && !done; x++) {
            if (
              Math.max(Math.abs(x - cx), Math.abs(y - cy)) !== r ||
              !editor.inside(x, y) ||
              editor.whyNotBuild(item, x, y)
            ) {
              continue;
            }
            if (!editor.build(item, x, y)) {
              out[name] = [x, y];
              done = true;
            }
          }
        }
      }
    }
    editor.free = s.free;
    sim.survey();
    sim.month(false);
    s.scenes.clear();
    setScene();
    showClock();
    return out;
  },
  [town.cx, town.cy],
);
await frame();
const h1 = await homes();
serv = await text('bgserv');
r = await rows();
check(
  built.police && built.fire && built.school && built.hospital,
  'a police station, a fire station, a school and a hospital were built',
  built,
);
check(
  h1.crime < h0.crime - 2 && h1.lv > h0.lv + 2,
  'crime at the homes falls and their land value rises',
  [h0, h1],
);
// (one station of each covers at least two fifths of the town's buildings; how much more depends
// on how far the town has spread in its year, which the day's draws decide: since gap piece 5b,
// whose trips from civic buildings take draws from the same source, Capitol City's year leaves a
// town of more, smaller buildings, and the window says 49% and 40%, where it said more before)
const cover = serv.match(/police cover (\d+)% of buildings, fire stations (\d+)%/);
check(
  cover && +cover[1] >= 40 && +cover[2] >= 40,
  'the window says the stations cover the town',
  serv,
);
check(
  money(r[10].year) < 0 &&
    money(r[8].year) < 0 &&
    money(r[6].year) < 0 &&
    money(r[7].year) < 0 &&
    money(r[11].year) === 0,
  "each department now costs its buildings' upkeep",
  r,
);
const policeYear = money(r[10].year);

// the police slider: End is 120%, a click at its left third is less than the workers accept
const station = () =>
  p.evaluate((at) => {
    const s = window.sc3k;
    const bld = s.editor.buildingAt(at[0], at[1]);
    return {
      ...s.sim.services().stations.get(bld),
      funding: s.sim.funding.police,
      month: s.sim.monthly.spend.police,
    };
  }, built.police);
const s100 = await station();
await p.focus('#fund-police');
await p.keyboard.press('End');
await frame();
const s120 = await station();
r = await rows();
check(
  s100.radius === 29 &&
    s120.funding === 120 &&
    s120.radius === 34 &&
    s120.max === 93 &&
    Math.abs(s120.month - 36) < 1e-6 &&
    r[10].pct === '120%' &&
    money(r[10].year) < policeYear,
  'at 120% the station reaches 34 tiles and costs more',
  [s100, s120, r[10]],
);
const handle = await p.$('#fund-police');
const box = await handle.boundingBox();
await p.mouse.click(box.x + box.width * 0.33 + 0.25, box.y + box.height / 2 + 0.25);
await frame();
const low = await station();
r = await rows();
serv = await text('bgserv');
const h2 = await homes();
const tip = () =>
  p.evaluate(() => [
    document.getElementById('fundv-police').className,
    document.getElementById('fund-police').title,
  ]);
let [neg, title] = await tip();
check(
  low.funding > 25 &&
    low.funding < 55 &&
    low.radius > 8 &&
    low.radius < 20 &&
    r[10].pct === low.funding + '%' &&
    !/on strike/.test(serv) &&
    h2.crime >= h1.crime &&
    neg === '' &&
    /may go on strike/.test(title),
  'under 70% the police work at their funding and are not on strike at once; the slider warns',
  [low, r[10], serv, h2, neg, title],
);
// days pass: they walk out (the game's rule wants the city's crime over 20, which this town's
// is not, so its unrest is set by hand)
const days = await p.evaluate(() => {
  const sim = window.sc3k.sim;
  const unrest = sim.strikeUnrest;
  sim.strikeUnrest = (dept) => (dept === 'police' ? 100 : unrest.call(sim, dept));
  let n = 0;
  while (!sim.striking('police') && n < 4000) {
    sim.serviceStrikes();
    n++;
  }
  sim.strikeUnrest = unrest;
  window.sc3k.scenes.clear();
  setScene();
  showBudget();
  return n;
});
await frame();
const out = await station();
serv = await text('bgserv');
const h3 = await homes();
[neg, title] = await tip();
check(
  days > 0 &&
    days < 4000 &&
    out.radius < 8 &&
    /on strike: Police/.test(serv) &&
    h3.crime > h1.crime + 1 &&
    h3.crime >= h2.crime &&
    neg === 'neg' &&
    /are on strike/.test(title),
  'after ' +
    days +
    ' days the police strike: the reach shrinks, crime comes back, the window says so and the funding is marked',
  [days, out, serv, h3, neg, title],
);
// the slider is the same element after the clock has run, and keeps its value
await p.click('#clock button[data-speed="4"]');
await p.waitForTimeout(1500);
await p.click('#clock button[data-speed="0"]');
await frame();
const kept = await p.evaluate(
  (el) => ({ there: el.isConnected, value: +el.value, funding: window.sc3k.sim.funding.police }),
  handle,
);
check(
  kept.there && kept.value === low.funding && kept.funding === low.funding,
  'the slider stays in place while the clock runs',
  kept,
);
await p.focus('#fund-police');
await p.keyboard.press('Home');
for (let i = 0; i < 100; i++) {
  await p.keyboard.press('ArrowRight');
}
await frame();
const back = await station();
serv = await text('bgserv');
check(
  back.funding === 100 && back.radius === 29 && !/on strike/.test(serv),
  'back at 100% the strike is over',
  [back, serv],
);

// the small map
check(
  await p.evaluate(() => document.getElementById('minimap').hidden),
  'the map is hidden until one is chosen',
);
await p.selectOption('#mapkind', 'police');
await frame();
const map = await p.evaluate((at) => {
  const s = window.sc3k;
  const N = s.city.N;
  const cv = document.getElementById('minimap');
  const g = cv.getContext('2d');
  const px = (x, y) => {
    const [u, w] = viewXY(N, s.rot, x, y, false);
    return [...g.getImageData(u - w + N - 1, u + w, 1, 1).data];
  };
  let far = null;
  for (let y = 2; y < N - 2 && !far; y += 5) {
    for (let x = 2; x < N - 2 && !far; x += 5) {
      if (s.sim.services().police[y * N + x] === 0 && s.city.landAt(x, y) >= s.city.waterAt(x, y)) {
        far = [x, y];
      }
    }
  }
  return {
    hidden: cv.hidden,
    w: cv.width,
    h: cv.height,
    N,
    shown: cv.getBoundingClientRect().width,
    corner: [...g.getImageData(1, 1, 1, 1).data],
    near: px(at[0], at[1]),
    far: far && px(far[0], far[1]),
    legend: document.getElementById('maplegend').textContent,
  };
}, built.police);
check(
  !map.hidden &&
    map.w === 2 * map.N &&
    map.h === 2 * map.N &&
    map.shown > 200 &&
    map.corner[3] === 0 &&
    map.near[3] === 255 &&
    map.far &&
    map.near[2] > map.far[2] + 60 &&
    /bright/.test(map.legend),
  'the police map is a diamond, brighter at the station than far from it',
  map,
);
await p.screenshot({ path: S + '/shots/services-budget.png' });
for (const kind of ['crime', 'fire', 'land']) {
  await p.selectOption('#mapkind', kind);
  await frame();
  const lit = await p.evaluate(() => {
    const cv = document.getElementById('minimap');
    const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] && Math.max(d[i], d[i + 1], d[i + 2]) > 110) {
        n++;
      }
    }
    return n;
  });
  check(lit > 50, 'the ' + kind + ' map shows something', lit);
}
await p.screenshot({ path: S + '/shots/services-landvalue.png' });

// the Query window
const q = await p.evaluate((at) => {
  const s = window.sc3k;
  const T = (id) => s.assets.queryText.get(id);
  const home = window.watch[0];
  const row = (x, y, id) => {
    openQuery(x, y);
    const want = T(id);
    const tr = [...document.querySelectorAll('#qrows tr')].find(
      (tr) => tr.children[0].textContent === want,
    );
    return tr
      ? {
          value: tr.children[1].textContent,
          cls: tr.className + ' ' + tr.children[1].className,
          note: !document.getElementById('qnote').hidden,
        }
      : null;
  };
  const out = {
    home: row(home.x, home.y, 0x1b),
    words: [0x1c, 0x1d, 0x1e, 0x1f, 0x20, 0x21].map(T),
    police: row(at.police[0], at.police[1], 0x8c),
    ratings: [0x8d, 0x8e, 0x8f, 0x90].map(T),
    school: row(at.school[0], at.school[1], 0xb5),
    students: s.sim.people().students,
  };
  closeQuery();
  return out;
}, built);
check(
  q.home && q.words.includes(q.home.value) && !q.home.note,
  "a home's Query window has the game's word for its crime and no grey rows",
  q.home,
);
check(
  q.police && q.ratings.includes(q.police.value),
  "the police station's Query window has a rating",
  q.police,
);
check(
  q.school && money(q.school.value) === q.students && q.students > 0,
  "the school's Query window counts the town's students",
  [q.school, q.students],
);
console.log(fails ? fails + ' FAILED' : 'all passed', '| console errors', JSON.stringify(errs));
await b.close();
process.exit(fails || errs.length ? 1 : 0);
