// The residents by age in the browser, at Retina scale.  London is opened: the simulation starts
// from the ages the game saved (an educated, long-lived city), and the budget window has a line on
// them and a chart with a bar for every five years of age and a line for their education.  A
// January makes everybody a year older.  With the schools paid nothing the grade falls and the
// teachers walk out by the game's rule; the window says so, and paid in full they come back.  The
// city's file holds the ages, the grades and the strike.  A starter town opens with the ages of a
// new city.
// usage: python3 serve.py, then node tests/residents.mjs [page] [output dir]
// Functions of the page itself, used inside p.evaluate (the page is one script, so they are its
// globals).
/* global showBudget, readResidents */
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
// what the simulation has on the residents, and what the window shows of it
const residents = () =>
  p.evaluate(() => {
    const sim = window.sc3k.sim;
    const canvas = document.getElementById('bgages');
    const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
    let bars = 0;
    let line = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] > 100 && data[i + 2] > data[i] + 40) {
        bars++;
      } else if (data[i + 3] > 100 && data[i] > 200 && data[i + 2] < 160) {
        line++;
      }
    }
    const sum = (table) => table.reduce((a, v) => a + v, 0);
    return {
      text: document.getElementById('bgpeople').textContent,
      services: document.getElementById('bgserv').textContent,
      bars,
      line,
      young: sim.ageShare(0, 19),
      old: sim.ageShare(66, 89),
      work: sim.workforce(),
      eq: sim.eq,
      life: sim.life,
      all: sum(sim.ages.share),
      share: [...sim.ages.share],
      learnt: [...sim.ages.eq],
      saved: sim.ages === window.sc3k.city.residents,
      grades: { ...sim.ages.grades },
      out: { ...sim.ages.out },
      funding: sim.funding.education,
      striking: sim.striking('education'),
      title: document.getElementById('fund-education').title,
      marked: document.getElementById('fundv-education').className,
    };
  });
const line = (text) => {
  const m = text.match(
    /^Residents: (\d+)% under 20, (\d+)% of working age \(education (\d+)\), (\d+)% older {2}· {2}the oldest are (\d+) to (\d+)$/,
  );
  return m && m.slice(1).map(Number);
};

await openCity('London, England');
await p.click('#tab-city');
await p.click('#budgetbtn');
await frame();
let r = await residents();
check(
  r.saved &&
    Math.abs(r.all - 1) < 1e-4 &&
    r.eq > 95 &&
    r.eq < 110 &&
    r.life > 70 &&
    r.life < 80 &&
    Math.abs(r.work.share - 0.674) < 0.01 &&
    r.work.eq === 113,
  'London opens with the ages the game saved: an educated city that lives long',
  [r.eq, r.life, r.work, r.all, r.saved],
);
let shown = line(r.text);
check(
  shown &&
    shown[0] === Math.round(100 * r.young) &&
    shown[1] === Math.round(100 * r.work.share) &&
    shown[2] === r.work.eq &&
    shown[3] === Math.round(100 * r.old) &&
    shown[5] === shown[4] + 4 &&
    shown[5] > 60,
  'the budget window has a line on the residents by age',
  [r.text, r.young, r.work, r.old],
);
check(
  r.bars > 2000 && r.line > 150,
  "under it a chart: a bar for every five years of age and a line for the bands' education",
  [r.bars, r.line],
);
await p.screenshot({ path: S + '/shots/residents-london.png' });

// a January: everybody is a year older, and the newborn are about as many as last year's
const before = r;
await p.evaluate(() => {
  const sim = window.sc3k.sim;
  sim.folk = null;
  sim.residentsMonth(true);
  showBudget();
});
await frame();
r = await residents();
{
  // what each age gets when the shares are made to add up to 1 again, and what the ages past
  // their life expectancy lose, move a share by a little
  let moved = 0;
  for (let age = 1; age < 60; age++) {
    moved = Math.max(moved, Math.abs(r.share[age] - before.share[age - 1]));
  }
  check(
    moved < 5e-4 &&
      Math.abs(r.all - 1) < 1e-4 &&
      Math.abs(r.share[0] - before.share[0]) < 2e-3 &&
      r.learnt[41] < before.learnt[40] + 1 &&
      r.learnt[41] > before.learnt[40] * 0.97 &&
      line(r.text) !== null,
    'in January everybody is a year older, and those past school age have forgotten a little',
    [moved, r.all, r.share[0], before.share[0], r.learnt[41], before.learnt[40], r.text],
  );
}

// the schools paid nothing: the grade falls, and the teachers walk out
await p.focus('#fund-education');
await p.keyboard.press('Home');
await frame();
const months = await p.evaluate(() => {
  const sim = window.sc3k.sim;
  let n = 0;
  while (!sim.striking('education') && n < 200) {
    sim.folk = null;
    sim.residentsMonth(false);
    n++;
  }
  showBudget();
  return n;
});
await frame();
r = await residents();
check(
  r.funding < 70 &&
    months > 0 &&
    months < 200 &&
    r.striking &&
    (r.out.school >= 0 || r.out.college >= 0) &&
    /on strike: Education/.test(r.services) &&
    r.marked === 'neg' &&
    /on strike: they accept no less than 100%/.test(r.title),
  'paid ' +
    r.funding +
    '%, after ' +
    months +
    ' months the teachers are on strike, and the window says so',
  [months, r.funding, r.grades, r.out, r.services, r.title],
);
await p.screenshot({ path: S + '/shots/residents-strike.png' });

// the file holds the ages, the grades and the strike
const file = await p.evaluate(() => {
  const s = window.sc3k;
  const { city } = s;
  city.serialize();
  const again = readResidents(city.raw, city.view, 0, city.residentsEnd);
  const same = (a, c) => a.every((v, i) => v === c[i]);
  return {
    there: again !== city.residents,
    share: same(again.share, s.sim.ages.share),
    eq: same(again.eq, s.sim.ages.eq),
    life: same(again.life, s.sim.ages.life),
    grades: { ...again.grades },
    out: { ...again.out },
  };
});
check(
  file.there &&
    file.share &&
    file.eq &&
    file.life &&
    JSON.stringify(file.grades) === JSON.stringify(r.grades) &&
    JSON.stringify(file.out) === JSON.stringify(r.out),
  "the city's file holds the ages, the grades and the strike",
  [file, r.grades, r.out],
);

// paid in full they come back
await p.focus('#fund-education');
await p.keyboard.press('Home');
for (let i = 0; i < 100; i++) {
  await p.keyboard.press('ArrowRight');
}
await frame();
await p.evaluate(() => {
  const sim = window.sc3k.sim;
  sim.folk = null;
  sim.residentsMonth(false);
  showBudget();
});
await frame();
r = await residents();
check(
  r.funding === 100 &&
    !r.striking &&
    r.out.school === -1 &&
    r.out.college === -1 &&
    !/on strike: Education/.test(r.services) &&
    r.marked === '',
  'paid in full again, they are back the month after',
  [r.funding, r.out, r.services, r.marked],
);

// a starter town has the ages of a new city
await openCity('Capitol City');
r = await residents();
shown = line(r.text);
check(
  Math.abs(r.eq - 52) < 1.5 &&
    Math.abs(r.life - 59.1) < 0.5 &&
    Math.abs(r.work.share - 0.675) < 0.01 &&
    shown &&
    shown[1] === 68 &&
    shown[2] === 57 &&
    shown[4] === 60 &&
    r.bars > 2000,
  'a starter town opens with the ages of a new city: nobody over 64, education 52 (57 for those of working age)',
  [r.eq, r.life, r.work, r.text, r.bars],
);
await p.screenshot({ path: S + '/shots/residents-new-town.png' });

console.log(fails ? fails + ' FAILED' : 'all passed', '| console errors', JSON.stringify(errs));
await b.close();
process.exit(fails || errs.length ? 1 : 0);
