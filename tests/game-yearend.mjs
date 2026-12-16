// The year's turn on the game page (sim/city-hall/year-end.js, game/advisers/fired-window.js;
// docs/systems/ YEAR-END-NOTES.md), on Berlin, at device scale 2 with the pointer between pixels.
//  1. With Auto Budget off, the clock running into a new year puts the Budget window up by
//     itself on 1 January; the days stop there and the clock waits until it is put away.
//  2. With Auto Budget on and money in hand, the year turns with no Budget window.
//  3. Funds down to -$150,000 at a month's turn: the Budget adviser's "YOU'RE FIRED!" window, in
//     the game's words, with no X, three round buttons and their words (Load City, Start New City,
//     Exit SimCity 3000) under a shorter paper; Esc leaves it up; the clock waits; it is drawn the
//     same as one drawn from scratch; its words scroll to the last line.
//  4. Load City opens the Load window; put away with the city still below the floor, the fired
//     window comes back.
//  5. Exit SimCity 3000 asks nothing: the city is closed and the page shows where the game would
//     have closed.
// The game's words are read by table and number, never quoted.
// usage: python3 serve.py, then node tests/game-yearend.mjs [page]
/* global chooseSpeed, clock, firedUp, FIRED_CHOICES, FIRED_TOPIC */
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
  await p.mouse.click(...middle(c));
  await frame();
  return c;
};
// Moves the date on, without running the days, to the last day of the month (or of December).
const toLastDay = (december) =>
  p.evaluate((dec) => {
    const sim = window.sc3k.sim;
    for (let n = 0; n < 400; n++) {
      const { m } = sim.date;
      sim.day++;
      const next = sim.date;
      if (next.m !== m && (!dec || next.m === 1)) {
        sim.day--;
        return sim.date;
      }
    }
    return null;
  }, december);
const dateNow = () => p.evaluate(() => window.sc3k.sim.date);
// Runs the clock at the third speed until `until()` holds in the page, then stops it.
const runUntil = async (until, timeout = 30000) => {
  await p.evaluate(() => chooseSpeed(3));
  let ok = true;
  try {
    await p.waitForFunction(until, null, { timeout });
  } catch {
    ok = false;
  }
  return ok;
};

// ----- 1. Auto Budget off -----
await p.evaluate(() => {
  const city = window.sc3k.city;
  city.setChoices({ autoBudget: false });
  city.funds = Math.max(city.funds, 0) + 500000;
});
await toLastDay(true);
const opened = await runUntil(() => !!window.sc3kui.desk.find('budget'));
const turned = await dateNow();
const waits = await p.evaluate(() => clock.waits());
await p.waitForTimeout(1500);
const later = await dateNow();
check(
  opened && turned.m === 1 && turned.d === 1 && waits && later.d === turned.d,
  'Auto Budget off: on 1 January the Budget window comes up by itself and the clock waits',
  [opened, turned, waits, later],
);
await click('budget', 'ok');
const goes = await runUntil(() => window.sc3k.sim.date.d > 1);
await p.evaluate(() => chooseSpeed(0));
check(goes && !(await piece('budget')), 'put away, the days go on');

// ----- 2. Auto Budget on -----
await p.evaluate(() => window.sc3k.city.setChoices({ autoBudget: true }));
await toLastDay(true);
const passed = await runUntil(() => {
  const d = window.sc3k.sim.date;
  return d.m === 1 && d.d > 2;
});
await p.evaluate(() => chooseSpeed(0));
check(
  passed && !(await piece('budget')),
  'Auto Budget on with money: the year turns with no Budget',
);

// ----- 3. fired -----
await p.evaluate(() => {
  window.sc3k.city.funds = -150000;
});
await toLastDay(false);
const fired = await runUntil(() => firedUp());
const win = await piece('adviser');
const parts = win ? Object.fromEntries(win.controls.map((c) => [c.name, c])) : {};
const texts = await p.evaluate(() => {
  const art = window.sc3kui.desk.paint.art;
  const w = window.sc3kui.desk.find('adviser');
  return {
    heading: art.text('sc3stringsadvisorheading', FIRED_TOPIC),
    shown: w && w.heading,
    choices: FIRED_CHOICES.map(({ text }) => art.text(...text)),
    words: ['load', 'new', 'exit'].map((n) => w && w.controls.find((c) => c.name === n + 'Words')),
  };
});
check(
  fired &&
    win &&
    win.w === 384 &&
    win.h === 354 &&
    !parts.close &&
    parts.load &&
    parts.new &&
    parts.exit &&
    texts.shown === texts.heading &&
    texts.words.every((c, k) => c && c.text === texts.choices[k]),
  'funds of -$150,000 at the month’s turn: "YOU’RE FIRED!", 384 x 354, no X, three buttons in the game’s words',
  [fired, win && [win.w, win.h], Object.keys(parts), texts],
);
check(
  parts.paper &&
    parts.paper.h === 183 &&
    parts.load.y - win.y === 248 &&
    parts.exit.y - win.y === 308,
  'the paper is shorter and the buttons stand at 248, 278 and 308',
  parts.paper,
);
const box = await p.evaluate(() => {
  const words = window.sc3kui.desk.find('adviser').controls.find((c) => c.name === 'paper');
  return { scrolls: words.scrolls, last: words.lines[words.lines.length - 1].text };
});
const lastWords = await p.evaluate(() =>
  window.sc3kui.desk.paint.art.text('sc3stringsadvisormessage', FIRED_TOPIC).split('\n').pop(),
);
check(
  box.scrolls && box.last === lastWords,
  'the message runs longer than the shorter paper and scrolls to its last line',
  [box, lastWords],
);
await p.keyboard.press('Escape');
await frame();
const stays = await p.evaluate(() => firedUp() && clock.waits());
check(stays, 'Esc leaves it up; the clock waits');
// drawn from scratch
const area = (w) =>
  p.evaluate((one) => {
    const c = document.getElementById('view');
    const ratio = c.width / c.clientWidth;
    const d = c
      .getContext('2d')
      .getImageData(one.x * ratio, one.y * ratio, one.w * ratio, one.h * ratio).data;
    let sum = 0;
    for (let i = 0; i < d.length; i += 1) {
      sum = (sum * 31 + d[i]) >>> 0;
    }
    return sum;
  }, w);
await p.mouse.move(...middle(parts.load));
await frame();
await p.mouse.move(win.x - 40.3, win.y + 300.6);
await frame();
const drawn = await area(win);
await p.evaluate(() => {
  const d = window.sc3kui.desk;
  const one = d.find('adviser');
  d.close(one);
  d.open(one, one.x, one.y);
});
await frame();
check(drawn === (await area(win)), 'it is drawn the same as one drawn from scratch');

// ----- 4. Load City, put away -----
await p.evaluate(() => {
  window.sc3k.unsaved = false;
});
await click('adviser', 'load');
const loading = !!(await piece('load')) && !(await piece('adviser'));
const waitsLoading = await p.evaluate(() => clock.waits());
await p.keyboard.press('Escape');
await frame();
await frame();
check(
  loading && waitsLoading && !(await piece('load')) && (await p.evaluate(() => firedUp())),
  'Load City opens the Load window; put away below the floor, the fired window comes back',
  [loading, waitsLoading],
);

// ----- 5. Exit -----
await click('adviser', 'exit');
await frame();
const gone = await p.evaluate(() => ({
  city: !!window.sc3k.city,
  windows: window.sc3kui.desk.tree().map((w) => w.name),
}));
check(
  !gone.city && !gone.windows.includes('adviser') && !gone.windows.includes('message'),
  'Exit SimCity 3000 asks nothing: the city is closed',
  gone,
);
check(errs.length === 0, 'no errors on the page', errs);
await b.close();
console.log(fails ? fails + ' failed' : 'all passed');
process.exit(fails ? 1 : 0);
