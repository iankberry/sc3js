// The ordinances in the browser, at Retina scale.  Farmsville is opened: the Ordinances window
// lists what the game saved as on offer, under the game's advisers and by the game's own names,
// each with what it costs or brings in a month.  Ticking Legalized Gambling passes it: the
// simulation has it in force, the window's total and the budget's row show its income, and the
// crime the budget window reports goes up (20 points on every tile that had any).  Unticking it repeals it.  Parking Fines and Tourist
// Promotion change what the roads keep of their traffic at the month's end.  A month run with an
// ordinance in force puts its money on the year's books.  The city's file holds what was passed.
// A starter town is offered the six ordinances the game offers from the start.
// usage: python3 serve.py, then node tests/ordinances.mjs [page] [output dir]
// Functions and values of the page itself, used inside p.evaluate (the page is one script, so they
// are its globals).
/* global clock, showBudget */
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
      window.sc3k.sim.city === window.sc3k.city,
    label,
    { timeout: 120000 },
  );
  await frame();
};
const money = (text) => +text.replace(/[$,]/g, '').replace('−', '-');
// the window as the page shows it: the headings and, for each ordinance, its row
const shown = () =>
  p.evaluate(() => ({
    hidden: document.getElementById('laws').hidden,
    headings: [...document.querySelectorAll('#laws tr.grp th')].map((th) => th.textContent),
    rows: [...document.querySelectorAll('#laws input[type=checkbox]')].map((box) => {
      const tr = box.closest('tr');
      return {
        key: box.dataset.key,
        name: tr.querySelector('label').textContent.trim(),
        on: box.checked,
        what: tr.querySelector('.what').textContent,
        month: tr.children[1].textContent,
      };
    }),
    total: document.getElementById('lawm-all') && document.getElementById('lawm-all').textContent,
    note: document.getElementById('lawnote') && document.getElementById('lawnote').textContent,
  }));
const budgetRows = () =>
  p.evaluate(() => {
    const out = {};
    for (const tr of document.querySelectorAll('#budget tbody tr')) {
      out[tr.children[0].textContent] = [tr.children[2].textContent, tr.children[3].textContent];
    }
    out.line = document.getElementById('bgserv').textContent;
    return out;
  });
// The crime layer keeps its map and works a fortieth of it a day (sim/services/crime-pass.js), so a
// change shows within 40 days; here a whole round at once, and the budget shown again.
const crimeRound = () =>
  p.evaluate(() => {
    window.sc3k.sim.crimeRound();
    showBudget();
  });

await openCity('Farmsville');
await p.click('#tab-city');
await p.click('#lawsbtn');
await p.click('#tab-city');
await p.click('#budgetbtn');
await frame();
let w = await shown();
const names = await p.evaluate(() => {
  const s = window.sc3k;
  const out = {};
  for (const law of s.sim.laws.values()) {
    out[law.key] = (s.assets.simText.get(law.text) || '').trim();
  }
  return out;
});
check(
  !w.hidden &&
    w.rows.map((r) => r.key).join() ===
      'reading,sports,curfew,guards,quake,tourists,market,parking,shuttle,gambling',
  'the window lists the ten ordinances Farmsville was saved with on offer',
  w,
);
check(
  w.headings.join('|') ===
    'Health, Education and Aura|Public Safety|City Planner|Transportation|Financial',
  "they stand under the game's advisers, in its order",
  w.headings,
);
check(
  w.rows.every((r) => r.name.length > 3 && r.name === names[r.key] && r.name !== r.key),
  "each by the game's own name",
  [w.rows.map((r) => r.name), names],
);
const pop = await p.evaluate(() => window.sc3k.sim.stats.pop);
const row = (key) => w.rows.find((r) => r.key === key);
check(
  w.rows.every((r) => !r.on) &&
    money(row('gambling').month) === Math.floor(pop / 1050) &&
    money(row('guards').month) === -(Math.floor(pop / 2007) + 1) &&
    money(row('market').month) === 0 &&
    money(w.total) === 0,
  "none is in force, and each shows the game's monthly figure for this population",
  [pop, w],
);
check(
  /Crime \+20 on every tile/.test(row('gambling').what) &&
    /2 points less/.test(row('parking').what) &&
    /nothing here yet/i.test(row('quake').what),
  'and what it does in this rebuild',
  w.rows.map((r) => r.what),
);
const crimeOf = (line) => +(line.match(/crime where people live and work (\d+)/) || [])[1];
await crimeRound();
const before = await budgetRows();
await p.screenshot({ path: S + '/shots/ordinances-window.png' });

// pass Legalized Gambling
await p.check('#law-gambling');
await frame();
w = await shown();
await crimeRound();
let after = await budgetRows();
const inForce = await p.evaluate(() => ({
  on: window.sc3k.sim.enacted('gambling'),
  crime: window.sc3k.sim.lawCrime(),
  unsaved: window.sc3k.unsaved,
}));
check(
  inForce.on && inForce.crime === 20 && inForce.unsaved && row('gambling').on,
  'ticking Legalized Gambling passes it',
  [inForce, row('gambling')],
);
check(
  money(w.total) === Math.floor(pop / 1050) &&
    money(after['Ordinances, income'][1]) > 0 &&
    money(before['Ordinances, income'][1]) === 0 &&
    money(after['Ordinances, costs'][1]) === 0,
  "the window's total and the budget show its income",
  [w.total, before, after],
);
check(crimeOf(after.line) >= crimeOf(before.line) + 10, 'and crime is up where people are', [
  before.line,
  after.line,
]);
await p.screenshot({ path: S + '/shots/ordinances-gambling.png' });

// a month with it in force: the money is on the books
const month = await p.evaluate(() => {
  const sim = window.sc3k.sim;
  let n = 0;
  while (n < 40 && !sim.step().month) {
    n++;
  }
  clock.stale = true;
  return { income: sim.books.ordinances.income, monthly: sim.monthly.ordinances.income };
});
check(
  month.income > 0 && month.income === month.monthly,
  "a month on, the year's books hold a month of it",
  month,
);

// repeal it
await p.uncheck('#law-gambling');
await frame();
w = await shown();
await crimeRound();
after = await budgetRows();
check(
  !(await p.evaluate(() => window.sc3k.sim.enacted('gambling'))) &&
    !row('gambling').on &&
    money(w.total) === 0 &&
    crimeOf(after.line) < crimeOf(before.line) + 5,
  'unticking it repeals it, and crime is as it was',
  [w.total, after.line],
);

// the roads' share at the month's end
await p.check('#law-parking');
const parking = await p.evaluate(() => ({ ...window.sc3k.sim.trafficSettings.keeps }));
await p.check('#law-tourists');
const both = await p.evaluate(() => ({ ...window.sc3k.sim.trafficSettings.keeps }));
check(
  parking.road === 73 && parking.rail === 75 && both.road === 78 && both.rail === 80,
  'Parking Fines and Tourist Promotion change what roads and rails keep of their traffic',
  [parking, both],
);
w = await shown();
check(
  money(w.total) ===
    Math.floor((await p.evaluate(() => window.sc3k.sim.stats.pop)) / 1550) +
      money(row('tourists').month) && money(row('tourists').month) < 0,
  'the total is their two sums',
  w,
);

// the file holds them
const saved = await p.evaluate(() => {
  const city = window.sc3k.city;
  const sim = window.sc3k.sim;
  const out = {};
  for (const law of sim.laws.values()) {
    if (law.on) {
      out[law.key] = [city.raw[law.at], city.raw[law.at + 1]];
    }
  }
  return out;
});
check(
  JSON.stringify(saved) === JSON.stringify({ parking: [1, 1], tourists: [1, 1] }),
  "the city's file holds the two as in force",
  saved,
);

// a starter town
await openCity('Capitol City');
w = await shown();
check(
  !w.hidden &&
    w.rows.map((r) => r.key).join() === 'reading,sports,guards,market,parking,gambling' &&
    w.rows.every((r) => !r.on) &&
    /36 more will come on offer/.test(w.note),
  'a starter town is offered the six ordinances the game offers from the start',
  w,
);
await p.screenshot({ path: S + '/shots/ordinances-new-town.png' });

console.log(fails ? fails + ' FAILED' : 'all passed', '| console errors', JSON.stringify(errs));
await b.close();
process.exit(fails || errs.length ? 1 : 0);
