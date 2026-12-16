// Rewards and landmarks in the browser, at Retina scale.  Farmsville is opened.  The Building list
// has the game's rewards and business deals under a heading of their own, the Lighthouse greyed as
// "Locked" with the reason under the pointer, the deals as "No offer".  The clock is set running:
// within a week the City Planner's petitioner comes about the Lighthouse, in the game's own words,
// with the game's two buttons.  A yes puts the box away, the line under the bar says the Lighthouse
// is in the list, and its row is no longer grey.  A landmark is placed for nothing, then its row is
// greyed as "Placed".  The Budget window has a row for business deals.
// usage: python3 serve.py, then node tests/rewards.mjs [page] [output dir]
// Functions of the page itself, used inside p.evaluate (the page is one script, so they are its
// globals).
/* global afterEdit */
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
await p.selectOption('#city', { label: 'Farmsville' });
await p.waitForFunction(
  () =>
    window.sc3k.name.includes('Farmsville') &&
    window.sc3k.sim &&
    window.sc3k.sim.city === window.sc3k.city,
  null,
  { timeout: 120000 },
);
await frame();

// the rows under the Rewards heading: [name, word and size, grey, reason]
const menu = () =>
  p.evaluate(() => {
    const rows = [];
    let inside = false;
    for (const row of document.getElementById('plist').children) {
      if (row.className === 'grp') {
        inside = row.textContent === 'Rewards and opportunities';
        continue;
      }
      if (inside) {
        rows.push([
          row.children[1].textContent,
          row.lastChild.textContent,
          row.classList.contains('off'),
          row.title,
        ]);
      }
    }
    return rows;
  });
const rowOf = (rows, name) => rows.find((row) => row[0] === name);

// ----- the Rewards list -----
await p.click('button[data-tool=building]');
await frame();
let rows = await menu();
const counts = await p.evaluate(() => {
  const all = [...window.sc3k.sim.rewards.values()];
  return { rewards: all.length, lighthouse: window.sc3k.sim.rewards.get(14550) };
});
check(
  rows.length === counts.rewards && rows.length >= 20,
  'the Building list has the rewards and business deals under a heading of their own',
  [rows.length, counts.rewards],
);
const lighthouseName = await p.evaluate(() => {
  const s = window.sc3k;
  const item = s.editor.catalogue().find((it) => it.fam === 14550);
  return item.name;
});
let light = rowOf(rows, lighthouseName);
check(
  light && light[2] && /^Locked/.test(light[1]) && /not unlocked yet/i.test(light[3]),
  'the Lighthouse is grey, "Locked", with the reason under the pointer',
  light,
);
const deals = rows.filter((row) => /^No offer/.test(row[1]));
check(deals.length >= 4, 'the business deals are grey, "No offer"', rows);

// ----- a petitioner -----
// the day the petitioner came: the clock runs on after it, so it is noted as it happens
const day0 = await p.evaluate(() => {
  const sim = window.sc3k.sim;
  const week = sim.rewardWeek;
  sim.rewardWeek = function () {
    const came = week.call(this);
    if (came.length && !window.cameOn) {
      window.cameOn = this.day;
    }
    return came;
  };
  return sim.day;
});
await p.click('#clock button[data-speed="4"]');
await p.waitForFunction(() => !document.getElementById('petition').hidden, null, {
  timeout: 60000,
});
await p.click('#clock button[data-speed="0"]').catch(() => {});
const box = await p.evaluate(() => {
  const s = window.sc3k;
  return {
    head: document.getElementById('pethead').textContent,
    body: document.getElementById('petbody').textContent,
    name: document.getElementById('petname').textContent,
    yes: document.getElementById('petyes').textContent,
    no: document.getElementById('petno').textContent,
    noHidden: document.getElementById('petno').hidden,
    fam: s.sim.petitions[0] && s.sim.petitions[0].fam,
    day: window.cameOn,
  };
});
check(box.fam === 14550, 'the first petitioner comes about the Lighthouse', box);
check(box.day - day0 <= 7, 'within a week', [day0, box.day]);
check(
  box.head.length > 3 &&
    box.body.length > 40 &&
    !/%[A-Z]+%/.test(box.body) &&
    box.yes &&
    box.no &&
    !box.noHidden,
  "in the game's own words, with its two buttons",
  box,
);
await p.screenshot({ path: S + '/shots/rewards-petition.png' });
await p.click('#petyes');
await frame();
const after = await p.evaluate(() => ({
  hidden: document.getElementById('petition').hidden,
  status: document.getElementById('status').textContent,
  unlocked: window.sc3k.sim.rewards.get(14550).unlocked,
}));
check(after.hidden && after.unlocked, 'a yes puts the box away and unlocks the Lighthouse', after);
check(/is in the Rewards list/.test(after.status), 'the line says so', after.status);
rows = await menu();
light = rowOf(rows, lighthouseName);
check(light && !light[2] && !/^Locked/.test(light[1]), 'its row is no longer grey', light);

// ----- a landmark -----
const placed = await p.evaluate(() => {
  const s = window.sc3k;
  const { editor, city } = s;
  const item = editor.catalogue().find((it) => it.fam >= 18000 && it.fam < 19000);
  const funds = city.funds;
  for (let y = 2; y < city.N - 8; y++) {
    for (let x = 2; x < city.N - 8; x++) {
      // a bare place, so that no trees have to be cleared ($5 a tile)
      const bare = () => editor.footprint(item, x, y).every(([tx, ty]) => !city.floraAt(tx, ty));
      if (!editor.whyNotBuild(item, x, y) && bare()) {
        editor.build(item, x, y);
        return { name: item.name, cost: funds - city.funds, again: editor.whyNotBuild(item, x, y) };
      }
    }
  }
  return null;
});
check(placed && placed.cost === 0, 'a landmark is placed for nothing', placed);
// placed from outside the tools, so told to the page as a tool's change is
await p.evaluate(() => afterEdit());
await frame();
const landmarkRow = await p.evaluate((name) => {
  for (const row of document.querySelectorAll('#plist .row[data-offer]')) {
    if (row.children[1].textContent === name) {
      return [row.lastChild.textContent, row.classList.contains('off'), row.title];
    }
  }
  return null;
}, placed && placed.name);
check(
  placed &&
    /already placed/.test(placed.again) &&
    landmarkRow &&
    landmarkRow[1] &&
    /^Placed/.test(landmarkRow[0]),
  'then a second is refused and its row is grey, "Placed"',
  [placed, landmarkRow],
);

// ----- the Budget window -----
await p.click('#tab-city');
await p.click('#budgetbtn');
await frame();
const budget = await p.evaluate(() => !!document.getElementById('bg-business-0'));
check(budget, 'the Budget window has a row for business deals', budget);

check(errs.length === 0, 'no errors on the page', errs);
await b.close();
console.log(fails ? fails + ' failed' : 'rewards: all ok');
process.exit(fails ? 1 : 0);
