// The Meet window of the game page (docs/ui/MEET-NOTES.md).
//  1. Ctrl + A opens it, as the toolbar's Meet button does (tests/game-frame.mjs): 383 x 354,
//     under the game's title, in the middle of the screen the first time; "Advisors:" and
//     "Petitioner Issues:"; the seven advisers' small faces in the game's order, each by the mood
//     of the adviser's topics not yet read.
//  2. Its list holds the headings of the petitioners waiting, in the order they came, and follows
//     them after a day: one who comes is added.
//  3. A face opens that adviser's Discuss window on their News Topics, with the left arrow beside
//     the X, in place of the Meet window; the arrow opens the Meet window again, where it was left.
//  4. A double click on a petitioner opens their window with the left arrow (the title gives way
//     to it), in place of the Meet window; the arrow comes back.
//  5. An answer, after the petitioner's note, opens the Meet window, without that petitioner.
//  6. The game shows one of the advisers' windows at a time: a petitioner's headline opened from
//     the ticker puts the Meet window away.
//  7. The window is drawn the same as one drawn from scratch, after the pointer has been over it.
// The game's words are read by table and number, never quoted.
// usage: python3 serve.py, then node tests/game-meet.mjs [page]
// Functions and values of the page itself, used inside p.evaluate (the page is one script, so they
// are its globals).
/* global ADVISER_PEOPLE, MEET_ORDER, adviserMood, openPetition, page, petitionPart, settings,
   smallFace */
import { openBrowser } from './page.mjs';
const [page_ = 'SC3JS.html'] = process.argv.slice(2);
// a Retina screen
const { b, p, errs } = await openBrowser({
  viewport: { width: 1280, height: 800 },
  deviceScaleFactor: 2,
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
const windows = () =>
  p.evaluate(() => window.sc3kui.desk.windows.filter((w) => !w.panel).map((w) => w.name));
const by = (win) => Object.fromEntries(win.controls.map((c) => [c.name, c]));
// the middle of a control, in part pixels, as a Retina pointer gives
const middle = (c) => [c.x + c.w / 2 + 0.3, c.y + c.h / 2 + 0.6];
const press = async (c) => {
  await p.mouse.click(...middle(c));
  await frame();
};
const STADIUM = 14600;
const STATUE = 14150;
const DISPOSAL = 19001;

// a petitioner at the door, and the day's turn the page follows
const knock = (fam, kind) =>
  p.evaluate(
    ([f, k]) => {
      const sim = window.sc3k.sim;
      sim.knock(sim.rewards.get(f), k);
      page.dayRan({});
      return sim.rewards.get(f).petition;
    },
    [fam, kind],
  );
// a petition's heading, names put in, as the petitioner's window shows it
const heading = (fam) =>
  p.evaluate(
    (f) => petitionPart(window.sc3kui.desk.paint.art, 'heading', window.sc3k.sim.rewards.get(f)),
    fam,
  );
// the city's own petitioners, if any, are sent away so that the list holds only these
await p.evaluate(() => {
  const sim = window.sc3k.sim;
  sim.petitions.length = 0;
  page.dayRan({});
});

// ----- 1. Ctrl + A -----
const stadium = await knock(STADIUM, 'reward');
await p.mouse.move(400.3, 300.6);
await p.keyboard.press('Control+a');
await frame();
let meet = await piece('meet');
let parts = meet ? by(meet) : {};
const words = await p.evaluate(() => {
  const art = window.sc3kui.desk.paint.art;
  return [0x62, 0x63, 0x64].map((n) => art.text('sc3stringswindow', n));
});
const desk = await p.evaluate(() => [window.sc3kui.desk.w, window.sc3kui.desk.h]);
check(
  !!meet &&
    meet.w === 383 &&
    meet.h === 354 &&
    meet.title === words[0] &&
    meet.x === Math.round((desk[0] - 383) / 2) &&
    meet.y === Math.round((desk[1] - 354) / 2),
  'Ctrl + A opens the Meet window, 383 x 354, under the game’s title, in the middle the first time',
  meet && [meet.w, meet.h, meet.title, meet.x, meet.y, desk],
);
check(
  parts.advisors && parts.advisors.words === words[2] && parts.issues.words === words[1],
  '“Advisors:” and “Petitioner Issues:”',
  [parts.advisors, parts.issues],
);
const faces = await p.evaluate(() => {
  const win = window.sc3kui.desk.find('meet');
  return MEET_ORDER.map((who) => {
    const c = win.controls.find((one) => one.name === who);
    return {
      who,
      x: c.x,
      y: c.y,
      w: c.w,
      h: c.h,
      number: c.number,
      wanted: smallFace(ADVISER_PEOPLE[who].face, adviserMood(who)),
    };
  });
});
check(
  faces.map((f) => f.who).join() ===
    'finance,health,planner,environment,safety,transportation,utilities' &&
    faces.every(
      (f, k) =>
        f.x === 19 + 52 * k && f.y === 60 && f.w === 45 && f.h === 56 && f.number === f.wanted,
    ),
  'the seven small faces in the game’s order, 52 apart, each by its adviser’s mood',
  faces,
);

// ----- 2. the list -----
const stadiumWords = await heading(STADIUM);
check(
  parts.list && parts.list.words.split('\n').filter(Boolean).join('|') === stadiumWords,
  'the list holds the petitioner waiting, by their heading',
  [parts.list && parts.list.words, stadiumWords],
);
const disposal = await knock(DISPOSAL, 'deal');
meet = await piece('meet');
parts = by(meet);
const disposalWords = await heading(DISPOSAL);
check(
  parts.list.words.split('\n').filter(Boolean).join('|') === stadiumWords + '|' + disposalWords &&
    disposalWords.length > 0 &&
    !!disposal &&
    !!stadium,
  'after a day, one who came is added under the first',
  parts.list.words,
);

// ----- 3. a face -----
// moved first, so that the window comes back where it was left
await p.mouse.move(meet.x + 150.3, meet.y + 15.6);
await p.mouse.down();
await p.mouse.move(meet.x + 110.3, meet.y + 5.6, { steps: 4 });
await p.mouse.up();
await frame();
meet = await piece('meet');
const left = [meet.x, meet.y];
await press(by(meet).planner);
const discuss = await piece('discuss');
const dparts = discuss ? by(discuss) : {};
check(
  !!discuss &&
    !(await piece('meet')) &&
    dparts.mode.chosen === 0 &&
    !!dparts.back &&
    dparts.back.x + dparts.back.w === dparts.close.x - 1,
  'a face opens the adviser’s Discuss window on News Topics, with the left arrow, in place of the Meet window',
  discuss && [dparts.mode.chosen, !!dparts.back, await windows()],
);
await press(dparts.back);
meet = await piece('meet');
check(
  !!meet && !(await piece('discuss')) && meet.x === left[0] && meet.y === left[1],
  'the arrow opens the Meet window again, where it was left',
  meet && [meet.x, meet.y, left],
);

// ----- 4. a petitioner from the list -----
parts = by(meet);
await p.mouse.dblclick(parts.list.x + 60.3, parts.list.y + 1 + 14 + 7.6);
await frame();
let win = await piece('petition');
const wparts = win ? by(win) : {};
const fullTitle = await p.evaluate(
  () => window.sc3kui.desk.find('petition') && window.sc3kui.desk.find('petition').heading,
);
check(
  !!win &&
    !(await piece('meet')) &&
    fullTitle === disposalWords &&
    !!wparts.back &&
    wparts.back.x + wparts.back.w === wparts.close.x - 1,
  'a double click opens that petitioner’s window with the left arrow, in place of the Meet window',
  win && [fullTitle, !!wparts.back, await windows()],
);
await press(wparts.back);
check(
  !!(await piece('meet')) && !(await piece('petition')),
  'the arrow comes back to the Meet window',
  await windows(),
);

// ----- 5. an answer -----
meet = await piece('meet');
parts = by(meet);
await p.mouse.dblclick(parts.list.x + 60.3, parts.list.y + 1 + 7.6);
await frame();
win = await piece('petition');
await press(by(win).yes);
const note = await piece('petitionNote');
check(!!note && !(await piece('meet')), 'yes: the petitioner’s note first', await windows());
await press(by(note).ok);
meet = await piece('meet');
check(
  !!meet &&
    !(await piece('petition')) &&
    by(meet).list.words.split('\n').filter(Boolean).join('|') === disposalWords,
  'its tick opens the Meet window, without the petitioner answered',
  meet && [await windows(), by(meet).list.words],
);
// a gift sent away with no note opens it straight away
await knock(STATUE, 'gift');
await p.evaluate((fam) => openPetition(window.sc3kui.desk, fam), STATUE);
win = await piece('petition');
check(!(await piece('meet')) && !!win, 'a petitioner’s window puts the Meet window away');
await press(by(win).dismiss);
check(
  !!(await piece('meet')) && !(await piece('petition')),
  'a gift dismissed opens the Meet window at once',
  await windows(),
);

// ----- 6. one at a time -----
await p.evaluate(
  (fam) =>
    window.sc3kui.ticker.news.queues
      .flat()
      .find((m) => m.open)
      ?.open(window.sc3kui.desk) || openPetition(window.sc3kui.desk, fam),
  DISPOSAL,
);
await frame();
check(
  !(await piece('meet')) && !!(await piece('petition')),
  'a petitioner’s headline opened from the ticker puts the Meet window away',
  await windows(),
);
check(
  !(await p.evaluate(() => window.sc3kui.desk.find('petition').fromMeet)) &&
    !by(await piece('petition')).back,
  'and has no arrow back',
);

// ----- 7. drawn from scratch -----
await p.keyboard.press('Control+a');
await frame();
meet = await piece('meet');
parts = by(meet);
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
await p.mouse.move(...middle(parts.finance));
await frame();
await p.mouse.move(...middle(parts.list));
await frame();
await p.mouse.move(meet.x - 40.3, meet.y + 300.6);
await frame();
const drawn = await area(meet);
await p.evaluate(() => {
  const d = window.sc3kui.desk;
  const one = d.find('meet');
  d.close(one);
  d.open(one, one.x, one.y);
});
await frame();
check(drawn === (await area(meet)), 'the window is drawn the same as one drawn from scratch');
await p.evaluate(() => settings && window.sc3kui.desk.find('meet').shut());
check(
  JSON.stringify(await p.evaluate(() => settings.meetAt)) === JSON.stringify([meet.x, meet.y]),
  'put away, its place is kept',
  await p.evaluate(() => settings.meetAt),
);

check(errs.length === 0, 'no errors on the page', errs);
await b.close();
console.log(fails ? fails + ' failed' : 'all passed');
process.exit(fails ? 1 : 0);
