// A parade on the game page (disasters/parade.js, motion/parade.js, docs/systems/PARADE-NOTES.md).
//  1. The parade's petitioner (petition 301) opens the petitioner's window with its heading, the
//     holiday's parade named on it (no %PARADENAME% left) and two buttons; its yes agrees the
//     parade.
//  2. The day comes: the parade sets out, its headline goes on the ticker's queue in the game's
//     red, and the view goes to its street, near enough to see the floats.
//  3. Go To Disaster is live while it runs (the game lists a parade among the emergencies) and
//     brings the street back to the middle of the city's part of the screen.
//  4. The floats come down the street, with people out to watch, and nothing else drives on it.
//  5. When the last float has gone, the headline is off the ticker and Go To is grey again.
// The game's words are read by table and number, never quoted.
// usage: python3 serve.py, then node tests/game-parade.mjs [page] [picture]
// Functions and values of the page itself, used inside p.evaluate (the page is one script, so they
// are its globals).
/* global centreInFrame, changeView, cityPart, openPetition, page, paradeName, state, tileUnder */
import { openBrowser } from './page.mjs';
const [page_ = 'SC3JS.html', picture] = process.argv.slice(2);
const { b, p, errs } = await openBrowser({
  viewport: { width: 1280, height: 800 },
  deviceScaleFactor: picture ? 2 : 1,
});
await p.goto('http://localhost:8765/' + page_ + '?still&city=Farmsville');
await p.waitForFunction(
  () =>
    window.sc3k &&
    window.sc3k.scene &&
    window.sc3k.sim &&
    window.sc3k.sim.ready &&
    window.sc3kui &&
    window.sc3kui.desk &&
    window.sc3kui.desk.find('toolbar'),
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
const control = (win, name) => win && win.controls.find((c) => c.name === name);
const press = async (c) => {
  await p.mouse.click(c.x + c.w / 2 + 0.3, c.y + c.h / 2 + 0.6);
  await frame();
};
// the Emergency menu's buttons that are live (the menu opened first)
const live = async () => {
  if (!control(await piece('toolbar'), 'toola001')) {
    await press(control(await piece('toolbar'), 'root9'));
  }
  return (await piece('toolbar')).controls
    .filter((c) => /^tool/.test(c.name) && !c.disabled)
    .map((c) => c.name.slice(4));
};
const PARADE = 0x12d;
const TRIGGERED = 0x42c1ed2d;
const RED = '#ff0000';
const redParade = () =>
  p.evaluate(
    ([table, colour]) =>
      window.sc3kui.ticker.news.queues
        .flat()
        .filter(
          (item) =>
            item.table === table &&
            item.colour === colour &&
            (item.number === 0x3e9 || item.number === 0x3ea),
        ).length,
    [TRIGGERED, RED],
  );
// the city's opening headlines are set aside
await p.evaluate(() => {
  page.dayRan({ advice: window.sc3k.sim.takeAdviceNews() });
  for (const queue of window.sc3kui.ticker.news.queues) {
    queue.length = 0;
  }
  window.sc3kui.ticker.items = [];
});

// ----- 1. the petition -----
const asked = await p.evaluate((n) => {
  const sim = window.sc3k.sim;
  sim.petition(n, 1, 3);
  sim.parade.state = 0xd;
  page.dayRan({});
  openPetition(window.sc3kui.desk, 'p' + n);
  const w = window.sc3kui.desk.find('petition');
  const words = w && w.controls.find((c) => c.name === 'words');
  return {
    open: !!w,
    title: w && w.title,
    words: words ? words.lines.join(' ') : '',
    name: paradeName(state.assets),
  };
}, PARADE);
const win = await piece('petition');
check(
  asked.open &&
    asked.title &&
    control(win, 'yes') &&
    control(win, 'no') &&
    asked.name &&
    asked.title.startsWith(asked.name) &&
    !/%/.test(asked.title + asked.words),
  "the parade's petitioner opens the window, the holiday's parade named on it, no names left out",
  asked,
);
await press(control(win, 'yes'));
const note = await piece('petitionNote');
check(
  (await p.evaluate(() => window.sc3k.sim.parade.state)) === 0x13,
  'its yes agrees the parade',
  await p.evaluate(() => window.sc3k.sim.parade.state),
);
if (note) {
  await press(control(note, 'ok'));
}

// ----- 2. the day comes -----
await p.evaluate(() => {
  changeView(0, state.rot);
  centreInFrame(2, 2);
});
const set = await p.evaluate(() => {
  const sim = window.sc3k.sim;
  const out = sim.startParade();
  page.dayRan({ parade: out });
  const part = cityPart();
  const tile = tileUnder(Math.floor(part.w / 2), Math.floor(part.h / 2));
  return {
    started: !!(out && out.started),
    at: out && out.started ? [out.started.x, out.started.y] : null,
    tile,
    zoom: state.zoom,
    state: sim.parade.state,
  };
});
check(set.started && set.state === 0, 'the parade sets out', set);
check((await redParade()) === 1, "its headline is on the ticker's queue, in the game's red", null);
check(
  set.tile &&
    set.at &&
    Math.abs(set.tile[0] - set.at[0]) <= 3 &&
    Math.abs(set.tile[1] - set.at[1]) <= 3 &&
    set.zoom >= 2,
  'the view goes to its street, near enough to see the floats',
  set,
);

// ----- 3. Go To -----
check((await live()).includes('a001'), 'Go To Disaster is live while it runs', await live());
await p.evaluate(() => centreInFrame(2, 2));
await live();
await press(control(await piece('toolbar'), 'toola001'));
const went = await p.evaluate(() => {
  const part = cityPart();
  const run = window.sc3k.sim.parade.running;
  return {
    tile: tileUnder(Math.floor(part.w / 2), Math.floor(part.h / 2)),
    route: run ? [run.route.x0, run.route.y0, run.route.x1, run.route.y1] : null,
  };
});
check(
  went.tile &&
    went.route &&
    went.tile[0] >= went.route[0] - 3 &&
    went.tile[0] <= went.route[2] + 3 &&
    went.tile[1] >= went.route[1] - 3 &&
    went.tile[1] <= went.route[3] + 3,
  'Go To Disaster brings the street to the middle of the city',
  went,
);

// ----- 4. the floats and the people -----
// the page's disaster loop and the street sim, a half second at a time; what was most seen
const march = (ticks) =>
  p.evaluate((n) => {
    const sim = window.sc3k.sim;
    const motion = state.motion;
    const seen = (window.paradeSeen = window.paradeSeen || { floats: 0, others: 0, watchers: 0 });
    state.speed = state.speed || 1;
    for (let i = 0; i < n; i++) {
      page.runDisasters(0.5);
      motion.tick(0.5);
      const run = sim.parade.running;
      if (!run) {
        break;
      }
      seen.floats = Math.max(seen.floats, motion.cars.filter((c) => c.float && !c.last).length);
      seen.others += motion.cars.filter((c) => !c.float && !c.last && run.closed.has(c.k)).length;
      let w = 0;
      for (const list of motion.watching.values()) {
        w += list.length;
      }
      seen.watchers = Math.max(seen.watchers, w);
    }
    window.sc3k.dirty = true;
    return seen;
  }, ticks);
// the first ticks let what was on the street go
await march(3);
await p.evaluate(() => {
  window.paradeSeen = null;
});
await march(60);
if (picture) {
  // the Meet window the yes brought up is put away, and the first float brought to the middle, close
  await p.evaluate(() => {
    const desk = window.sc3kui.desk;
    const meet = desk.find('meet');
    if (meet) {
      desk.close(meet);
    }
    const car = state.motion.cars.find((c) => c.float && !c.last);
    if (car) {
      changeView(3, state.rot);
      centreInFrame((car.k % state.motion.N) + 0.5, Math.floor(car.k / state.motion.N) + 0.5);
    }
    // things are drawn moving only while they move (?still keeps them out)
    state.moving = true;
    window.sc3k.dirty = true;
  });
  await frame();
  await frame();
  await p.screenshot({ path: picture });
  await p.evaluate(() => {
    state.moving = false;
  });
  console.log('picture:', picture);
}
const seen = await march(200);
check(seen.floats >= 2, 'the floats come down the street', seen);
check(seen.watchers > 0, 'people come out to watch', seen);
check(seen.others === 0, 'nothing else drives on the street', seen);

// ----- 5. over -----
// the page's own disaster loop runs the parade to its end (app/disasters.js)
await p.evaluate(() => {
  for (let i = 0; i < 2000 && window.sc3k.sim.paradeOn(); i++) {
    page.runDisasters(0.5);
  }
});
await frame();
const after = { on: await p.evaluate(() => window.sc3k.sim.paradeOn()), red: await redParade() };
check(!after.on && after.red === 0, 'when it ends its headline is off the ticker', after);
check(!(await live()).includes('a001'), 'and Go To Disaster is grey again', await live());
console.log(errs.length ? 'page errors: ' + errs.join(' | ') : 'no page errors');
await b.close();
process.exit(fails || errs.length ? 1 : 0);
