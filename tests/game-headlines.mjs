// The ticker's triggered headlines on the game page as the clock stops and runs and the year
// turns (docs/ui/HEADLINES-NOTES.md).
//  1. Farmsville, a saved city, opens with one waking line and "Simulation Paused" queued, the
//     latter kept.
//  2. The clock runs: "Simulation Paused" comes off.  It stops: it goes back.  It stops with it
//     already standing: nothing more.
//  3. The turn of a city's tenth year queues its birthday; the turn of its eleventh nothing.
// The game's words are read by table and number, never quoted.
// usage: python3 serve.py, then node tests/game-headlines.mjs [page]
// Functions and values of the page itself, used inside p.evaluate (the page is one script, so they
// are its globals).
/* global chooseSpeed, page */
import { openBrowser } from './page.mjs';
const [page_ = 'SC3JS.html'] = process.argv.slice(2);
const { b, p, errs } = await openBrowser({
  viewport: { width: 1280, height: 800 },
  deviceScaleFactor: 1,
});
await p.goto('http://localhost:8765/' + page_ + '?still&city=Farmsville');
await p.waitForFunction(
  () =>
    window.sc3k && window.sc3k.sim && window.sc3k.sim.ready && window.sc3kui && window.sc3kui.desk,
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
const TRIGGERED = 0x42c1ed2d;
const PAUSED = 0x2f9;
const WAKING = [0x2ed, 0x2ee, 0x2ef, 0x2f0, 0x2f1, 0x2f2];
// the triggered headlines waiting, queue by queue, and those kept while the clock stands
const news = () =>
  p.evaluate((table) => {
    const t = window.sc3kui.ticker;
    return {
      queues: t.news.queues.map((q) => q.filter((m) => m.table === table).map((m) => m.number)),
      kept: t.kept.slice(),
    };
  }, TRIGGERED);
const all = (n) => n.queues.flat();

// 1. opening
await frame();
const opened = await news();
check(
  opened.queues[0].join() === String(PAUSED) &&
    all(opened).filter((n) => WAKING.includes(n)).length === 1 &&
    opened.kept.join() === String(PAUSED),
  'Farmsville opens with one waking line and “Simulation Paused” in queue 0, kept',
  opened,
);

// 2. the clock
await p.evaluate(() => chooseSpeed(1));
await frame();
const running = await news();
check(
  !all(running).includes(PAUSED) && !running.kept.length,
  'the clock runs: “Simulation Paused” comes off',
  running,
);
await p.evaluate(() => chooseSpeed(0));
await frame();
const stopped = await news();
check(
  stopped.queues[0].join() === String(PAUSED) && stopped.kept.join() === String(PAUSED),
  'it stops: “Simulation Paused” goes back',
  stopped,
);
await frame();
check(
  (await news()).queues[0].length === 1,
  'still stopped: nothing more',
  (await news()).queues[0],
);

// 3. the turn of the year, by the year the city's record says it was founded in
const birthday = await p.evaluate((table) => {
  const s = window.sc3k;
  const t = window.sc3kui.ticker;
  const founded = s.city.founded;
  const real = Object.getOwnPropertyDescriptor(s.sim, 'date');
  const turn = (y) => {
    Object.defineProperty(s.sim, 'date', { value: { y, m: 1, d: 1 }, configurable: true });
    try {
      page.dayRan({});
    } finally {
      if (real) {
        Object.defineProperty(s.sim, 'date', real);
      } else {
        delete s.sim.date;
      }
    }
    return t.news.queues
      .flat()
      .filter((m) => m.table === table)
      .map((m) => m.number);
  };
  return { founded, tenth: turn(founded + 10), eleventh: turn(founded + 11) };
}, TRIGGERED);
check(
  birthday.founded === 1900 &&
    birthday.tenth.includes(0x1f4) &&
    birthday.eleventh.length === birthday.tenth.length,
  'Farmsville was founded in 1900: the turn of its tenth year queues the birthday, its eleventh nothing',
  birthday,
);

check(!errs.length, 'no errors on the page', errs);
await b.close();
console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
