// The sandbox's Sim and Trends tabs.  Sim gives the city-wide figures of the running simulation:
// the demand valves and each part's figures, the same numbers the simulation holds.  Trends draws
// the Graphs window's sixteen figures: a line for each one ticked, in a colour that stays with
// the figure, over 12 months, 10 years or 10 decades, with the numbers in a table beside it.
// usage: python3 serve.py, then node tests/simtabs.mjs [page] [output dir]
import { openBrowser } from './page.mjs';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const OUT = fileURLToPath(new URL('./out', import.meta.url));
const [page_ = 'SC3JS-Viewer.html', S = OUT] = process.argv.slice(2);
fs.mkdirSync(S + '/shots', { recursive: true });
const { b, p, errs } = await openBrowser({
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 2,
});
await p.goto('http://localhost:8765/' + page_ + '?still');
await p.waitForFunction(
  () => window.sc3k && window.sc3k.scene && window.sc3k.editor && window.sc3k.sim,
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
const n = (v) => Math.round(v).toLocaleString('en-US');

// ----- Sim -----
await p.click('#tab-sim');
const sim = await p.evaluate(() => ({
  heads: [...document.querySelectorAll('#simfigures h3')].map((h) => h.textContent),
  valves: [...document.querySelectorAll('#simfigures .valve')].map((v) => [
    v.firstChild.textContent,
    v.lastChild.textContent,
  ]),
  // each row under its heading: 'Power/Made'
  rows: (() => {
    const out = {};
    let head = '';
    for (const e of document.getElementById('simfigures').children) {
      if (e.tagName === 'H3') {
        head = e.textContent;
      } else if (e.classList.contains('kv')) {
        out[head + '/' + e.firstChild.textContent] = e.lastChild.textContent;
      }
    }
    return out;
  })(),
}));
const want = await p.evaluate(() => {
  const s = window.sc3k.sim;
  return {
    valves: ['r', 'c', 'i'].map((k) => s.valves[k].value),
    residents: s.population(),
    jobs: s.stats.jobs,
    made: s.stats.power.own,
    approval: s.approval(),
  };
});
check(
  ['Demand', 'People', 'Buildings', 'Power', 'Water', 'Services', 'Traffic', 'This page'].every(
    (h) => sim.heads.includes(h),
  ),
  'the Sim tab has the demand and each part of the simulation',
  sim.heads,
);
check(
  sim.valves.length === 3 && sim.valves.every(([, v], i) => v === n(want.valves[i])),
  "the demand bars are the game's valves",
  { sim: sim.valves, want: want.valves },
);
check(
  sim.rows['People/Residents'] === n(want.residents) &&
    sim.rows['People/Jobs'] === n(want.jobs) &&
    sim.rows['Power/Made'] === n(want.made) &&
    sim.rows['People/Approval'] === n(want.approval),
  "the figures are the simulation's own",
  { rows: sim.rows, want },
);
await p.click('#steps button[data-step=day]');
await p.waitForFunction(() => !document.querySelector('#steps button').disabled);
const days = await p.evaluate(
  () =>
    [...document.querySelectorAll('#simfigures .kv')].find(
      (r) => r.firstChild.textContent === 'Days run',
    ).lastChild.textContent,
);
check(+days >= 1, 'the page counts the days it runs', days);

// ----- Trends -----
await p.click('#tab-trends');
const trends = () =>
  p.evaluate(() => ({
    lines: Object.fromEntries(
      [...document.querySelectorAll('#trendchart polyline')].map((l) => [
        l.dataset.series,
        { colour: l.getAttribute('stroke'), points: l.getAttribute('points').split(' ').length },
      ]),
    ),
    ticks: document.querySelectorAll('#serieslist input').length,
    rows: document.querySelectorAll('#trendtable tr').length,
  }));
let t = await trends();
check(t.ticks === 16, 'the sixteen figures of the Graphs window can be ticked', t.ticks);
check(
  Object.keys(t.lines).length === 4 && t.lines.residents.points === 12,
  'four are drawn as the tab opens, over the last 12 months',
  t.lines,
);
const crime = t.lines.crime.colour;
await p.click('#serieslist input[data-series=approval]');
await p.click('#serieslist input[data-series=education]');
t = await trends();
check(
  !t.lines.approval && t.lines.education && t.lines.crime.colour === crime,
  'ticking and unticking leaves the other lines their colours',
  t.lines,
);
check(t.rows === 5, 'the table has a row for each line drawn', t.rows);
await p.click('#spans button[data-span=years]');
t = await trends();
check(t.lines.residents.points === 10, 'over 10 years: ten points', t.lines.residents);
const box = await p.locator('#trendchart').boundingBox();
await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
const tip = await p.evaluate(() => {
  const e = document.getElementById('trendtip');
  return e.hidden ? null : e.textContent;
});
check(!!tip && tip.includes('Residents: '), 'pointing at the chart gives the figures there', tip);
await p.screenshot({ path: S + '/shots/simtabs.png' });

check(errs.length === 0, 'no errors on the page', errs);
await b.close();
console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
