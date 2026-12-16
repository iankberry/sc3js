// The petitioners of the game page (docs/ui/PETITIONS-NOTES.md).
//  1. A petitioner who comes with a reward (the Stadium, put at the door here) puts the petition's
//     green headline on the ticker, once; it runs underlined with the city's name in it.
//  2. A click on it opens the petitioner's window in the middle of the screen (no place is kept
//     yet): the petition's heading
//     on the plate, the petitioner's name and face, the words on the paper (they scroll: the
//     Stadium's are 16 lines and 13 show), "Take Action:" and the two round buttons with the
//     petition's words, "Impact Analysis:" and the bubble.  The clock does not wait for it.  Drawn
//     piece by piece, the window is what a fresh drawing of the whole layer makes.
//  3. The bubble lays the adviser's note over the window (the adviser's full title, the advice, the
//     adviser's face): the clock waits; its tick puts it away and the window stays.
//  4. The first button says yes: the Stadium is unlocked, may be placed and is in the city's
//     record; the petitioner's answer comes on a note, the headline after a yes waits and the
//     green one is gone; the note's tick puts both away.
//  5. The next window opens where the last was left.  A reward the City Planner gives without
//     asking (the Statue) has one button, "Dismiss Petitioner", no Impact Analysis and the long
//     paper; dragged by its title, then sent away by the button with no note, the window opens
//     where it was left the next time (6.).
//  6. A business deal (the disposal plant) names the money it pays a month; the second button
//     says no: the petitioner's second answer, the headline after a no, and the deal refused.
//  7. A petitioner sent away by the simulation (the Lighthouse, its test failed) takes their
//     headline off the ticker and shuts their window.
//  8. One who still waits a month on has their headline put up again.
//  9. A petition beyond rewards and deals (the gambling ordinance's) opens the window with its
//     heading and two buttons; its yes passes the ordinance.
// 10. An adviser's petition with no buttons in the game's words has Dismiss Petitioner.
// 11. Discuss Deal in the Neighbors window on a deal to buy water shuts that window and shows the
//     deal's terms with its figures; Cancel Deal ends it.
// The game's words are read by table and number, never quoted.
// usage: python3 serve.py, then node tests/game-petitions.mjs [page]
// Functions and values of the page itself, used inside p.evaluate (the page is one script, so they
// are its globals).
/* global clock, money, neighborNow, openNeighbors, openPetition, page, petitionOpensAt, settings */
import { openBrowser } from './page.mjs';
const [page_ = 'SC3JS.html'] = process.argv.slice(2);
const { b, p, errs } = await openBrowser({
  viewport: { width: 1280, height: 800 },
  deviceScaleFactor: 2,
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
const tree = () => p.evaluate(() => (window.sc3kui.desk.draw(), window.sc3kui.desk.tree()));
const piece = async (name) => (await tree()).find((w) => w.name === name);
const windows = () => p.evaluate(() => window.sc3kui.desk.windows.map((w) => w.name));
const control = (win, name) => win && win.controls.find((c) => c.name === name);
// a click in the middle of a control (part pixels, as a Retina pointer gives)
const press = async (c) => {
  await p.mouse.click(c.x + c.w / 2 + 0.3, c.y + c.h / 2 + 0.6);
  await frame();
};
// what the newscast holds of a petition: [group in hex] of each headline waiting
const waitingFor = (number) =>
  p.evaluate(
    (n) =>
      window.sc3kui.ticker.news.queues.flatMap((q) =>
        q.filter((m) => m.number === n).map((m) => m.table.toString(16)),
      ),
    number,
  );
const STADIUM = 14600;
const STATUE = 14150;
const DISPOSAL = 19001;
const LIGHTHOUSE = 14550;
const PARK = 14003;
const CAME = '26dd322';
const YES = 'e27ebf4d';
const NO = 'e27ebf70';

// the city's opening headlines are set aside, so that the petitioner's are seen by themselves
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
await p.evaluate(() => {
  page.dayRan({ advice: window.sc3k.sim.takeAdviceNews() });
  for (const queue of window.sc3kui.ticker.news.queues) {
    queue.length = 0;
  }
  window.sc3kui.ticker.items = [];
});

// 1. the Stadium's petitioner comes
const stadium = await knock(STADIUM, 'reward');
await p.evaluate(() => page.dayRan({}));
check(
  JSON.stringify(await waitingFor(stadium)) === JSON.stringify([CAME]),
  'the petitioner’s headline waits, once',
  await waitingFor(stadium),
);
const expected = await p.evaluate((n) => {
  const art = window.sc3kui.desk.paint.art;
  return art.text('sc3stringspetitionerticker', n).replace(/%YOURCITY%/g, window.sc3k.name);
}, stadium);
const bar = await piece('infobar');
const ticker = control(bar, 'ticker');
await p.evaluate(() => {
  window.sc3kui.ticker.running = true;
  window.sc3k.moving = true;
});
let green = null;
for (let i = 0; i < 80 && !green; i++) {
  await p.waitForTimeout(250);
  green = await p.evaluate((w) => {
    const item = window.sc3kui.ticker.items.find(
      (one) => one.clickable && one.x > 0 && one.x + 40 < w,
    );
    return item ? { text: item.text, colour: item.colour, x: item.x } : null;
  }, ticker.w);
}
await p.evaluate(() => {
  window.sc3kui.ticker.running = false;
  window.sc3k.moving = false;
});
check(
  green && green.colour === '#20ff2f' && green.text === expected,
  'it runs in green with the city’s name',
  { green, expected },
);

// 2. the window
const clockBefore = await p.evaluate(() => clock.waits());
green = await p.evaluate(() => window.sc3kui.ticker.items.find((one) => one.clickable));
await p.mouse.click(ticker.x + green.x + 10.3, ticker.y + 8.6);
await frame();
let win = await piece('petition');
const want = await p.evaluate((n) => {
  const art = window.sc3kui.desk.paint.art;
  const desk = window.sc3kui.desk;
  return {
    at: petitionOpensAt(desk.w, desk.h),
    heading: art.text('sc3stringspetitionerheading', n),
    name: art.text('sc3stringspetitionername', n),
    button1: art.text('sc3stringspetitionerbutton1', n),
    button2: art.text('sc3stringspetitionerbutton2', n),
    take: art.text('sc3stringswindow', 0x78),
  };
}, stadium);
check(
  win && win.x === want.at[0] && win.y === want.at[1] && win.title === want.heading,
  'a click on it opens the petitioner’s window where the layout puts it, its heading on top',
  { win: win && [win.x, win.y, win.title], want },
);
const shown = await p.evaluate(() => {
  const w = window.sc3kui.desk.find('petition');
  const words = w.controls.find((c) => c.name === 'words');
  return { lines: words.lines.length, fits: words.fits, scrolls: words.scrolls };
});
check(
  control(win, 'name').words === want.name &&
    control(win, 'button1').words === want.button1 &&
    control(win, 'button2').words === want.button2 &&
    control(win, 'takeAction').words === want.take &&
    control(win, 'face') &&
    control(win, 'yes') &&
    control(win, 'no') &&
    control(win, 'impact') &&
    !control(win, 'impact').disabled,
  'the name, the face, Take Action and the two buttons with the petition’s words, the bubble',
  win,
);
check(
  shown.scrolls && shown.lines === 16 && shown.fits === 13,
  'the words scroll: 16 lines, 13 show',
  shown,
);
check(!clockBefore && !(await p.evaluate(() => clock.waits())), 'the clock does not wait', null);
const words = control(win, 'words');
await p.mouse.move(words.x + 50.3, words.y + 50.6);
for (let i = 0; i < 5; i++) {
  await p.mouse.wheel(0, 100);
  await frame();
}
const top = await p.evaluate(
  () => window.sc3kui.desk.find('petition').controls.find((c) => c.name === 'words').top,
);
check(top === 3, 'the wheel scrolls the words a line a turn, to their end', top);
// drawn as it went, then from scratch: the same pixels
const clip = { x: win.x, y: win.y, width: win.w, height: win.h };
const asWent = await p.screenshot({ clip });
await p.evaluate(() => {
  window.sc3kui.desk.stale = true;
  window.sc3kui.desk.touch();
});
await frame();
const fresh = await p.screenshot({ clip });
check(asWent.equals(fresh), 'the window is what a fresh drawing of the layer makes', null);

// 3. the adviser's analysis
await press(control(win, 'impact'));
let note = await piece('petitionNote');
const advice = await p.evaluate((n) => {
  const art = window.sc3kui.desk.paint.art;
  return {
    title: window.sc3k.assets.simText.get(0x53).trim(),
    first: art.text('sc3stringspetitioneradvice', n).split(' ')[0],
  };
}, stadium);
check(
  note &&
    note.x === win.x + 23 &&
    note.y === win.y + 50 &&
    control(note, 'heading').words === advice.title &&
    control(note, 'line0').words.startsWith(advice.first) &&
    control(note, 'face').x > control(note, 'paper').x,
  'the bubble lays the health adviser’s note over the window, the face on the right',
  { note, advice },
);
check(await p.evaluate(() => clock.waits()), 'the clock waits for the note', null);
await press(control(note, 'ok'));
check(
  JSON.stringify(await windows()).includes('"petition"') &&
    !(await windows()).includes('petitionNote'),
  'its tick puts it away; the window stays',
  await windows(),
);

// 4. yes
win = await piece('petition');
await press(control(win, 'yes'));
note = await piece('petitionNote');
const said = await p.evaluate(
  ([fam, n]) => {
    const sim = window.sc3k.sim;
    const item = sim.rewards.get(fam);
    const art = window.sc3kui.desk.paint.art;
    return {
      unlocked: item.unlocked,
      offered: window.sc3k.editor.offered({ fam, id: item.id }) === null,
      kept: window.sc3k.city.rewardItems.some((one) => one.id === item.id && one.unlocked),
      waiting: sim.petitions.some((one) => one.fam === fam),
      first: art.text('sc3stringspetitionerreaction1', n).split(' ')[0],
    };
  },
  [STADIUM, stadium],
);
check(
  said.unlocked && said.offered && said.kept && !said.waiting,
  'yes unlocks the Stadium: it may be placed, and the city keeps it',
  said,
);
check(
  note &&
    control(note, 'line0').words.startsWith(said.first) &&
    control(note, 'face').x < control(note, 'paper').x,
  'the petitioner’s answer comes on a note, the face on the left',
  note,
);
check(
  JSON.stringify(await waitingFor(stadium)) === JSON.stringify([YES]),
  'the headline after a yes waits, the green one is gone',
  await waitingFor(stadium),
);
await press(control(note, 'ok'));
check(
  !(await windows()).some((name) => name.startsWith('petition')),
  'the note’s tick puts the note and the window away',
  await windows(),
);

// 5. a gift, where the last window was left
const kept = await p.evaluate(() => settings.petitionAt);
await knock(STATUE, 'gift');
await p.evaluate((fam) => openPetition(window.sc3kui.desk, fam), STATUE);
win = await piece('petition');
check(
  kept && win.x === kept[0] && win.y === kept[1] && kept[0] === want.at[0],
  'the next petitioner’s window opens where the last one was left',
  { kept, at: [win.x, win.y] },
);
// dragged by its title and put away, it opens there the next time
await p.mouse.move(win.x + 200.3, win.y + 15.6);
await p.mouse.down();
await p.mouse.move(win.x + 100.3, win.y - 35.4, { steps: 4 });
await p.mouse.up();
await frame();
win = await piece('petition');
const dragged = [win.x, win.y];
const gift = await p.evaluate(
  () => window.sc3kui.desk.find('petition').controls.find((c) => c.name === 'words').h,
);
const dismiss = await p.evaluate(() =>
  window.sc3kui.desk.paint.art.text('sc3stringswindow', 0x2de),
);
check(
  control(win, 'dismiss') &&
    !control(win, 'yes') &&
    !control(win, 'impact') &&
    [control(win, 'dismiss1').words, control(win, 'dismiss2').words].join(' ') === dismiss &&
    gift === 291,
  'a gift has one button, Dismiss Petitioner, no Impact Analysis and the long paper',
  win,
);
await press(control(win, 'dismiss'));
check(
  !(await windows()).some((name) => name.startsWith('petition')) &&
    !(await p.evaluate((fam) => window.sc3k.sim.petitions.some((one) => one.fam === fam), STATUE)),
  'its button sends the petitioner away with no note',
  await windows(),
);

// 6. a deal, refused
const disposal = await knock(DISPOSAL, 'deal');
await p.evaluate((fam) => openPetition(window.sc3kui.desk, fam), DISPOSAL);
const moved = await piece('petition');
check(
  moved.x === dragged[0] && moved.y === dragged[1] && dragged[0] === want.at[0] - 100,
  'dragged and put away, the window opens where it was left',
  { dragged, at: [moved.x, moved.y] },
);
const pays = await p.evaluate((fam) => {
  const w = window.sc3kui.desk.find('petition');
  return { message: w.message, sum: money(window.sc3k.sim.rewards.get(fam).amount) };
}, DISPOSAL);
check(pays.message.includes(pays.sum + ' a month'), 'a deal names what it pays a month', pays);
win = await piece('petition');
await press(control(win, 'no'));
note = await piece('petitionNote');
const refused = await p.evaluate(
  ([fam, n]) => ({
    day: window.sc3k.sim.rewards.get(fam).refused === window.sc3k.sim.day,
    unlocked: window.sc3k.sim.rewards.get(fam).unlocked,
    first: window.sc3kui.desk.paint.art.text('sc3stringspetitionerreaction2', n).split(' ')[0],
  }),
  [DISPOSAL, disposal],
);
check(
  refused.day &&
    !refused.unlocked &&
    note &&
    control(note, 'line0').words.startsWith(refused.first) &&
    JSON.stringify(await waitingFor(disposal)) === JSON.stringify([NO]),
  'no refuses the deal; the second answer, the headline after a no',
  { refused, note, waiting: await waitingFor(disposal) },
);
await press(control(note, 'ok'));

// 7. sent away by the simulation
const lighthouse = await knock(LIGHTHOUSE, 'reward');
await p.evaluate((fam) => openPetition(window.sc3kui.desk, fam), LIGHTHOUSE);
await p.evaluate((fam) => {
  window.sc3k.sim.withdraw(fam);
  page.dayRan({});
}, LIGHTHOUSE);
check(
  !(await windows()).includes('petition') && (await waitingFor(lighthouse)).length === 0,
  'one sent away takes their headline off and shuts their window',
  { windows: await windows(), waiting: await waitingFor(lighthouse) },
);

// 8. a month on
const park = await knock(PARK, 'reward');
const again = await p.evaluate((n) => {
  const sim = window.sc3k.sim;
  const news = window.sc3kui.ticker.news;
  news.remove(0x026dd322, n);
  const day = sim.day;
  sim.day = day + 29;
  page.dayRan({});
  const early = news.queues.some((q) => q.some((m) => m.number === n));
  sim.day = day + 30;
  page.dayRan({});
  const late = news.queues.some((q) => q.some((m) => m.number === n));
  sim.day = day;
  return { early, late };
}, park);
check(!again.early && again.late, 'one still waiting a month on is put up again', again);

// 9. a petition beyond rewards and deals: the gambling ordinance's, answered yes in the window
const law = await p.evaluate(() => {
  const sim = window.sc3k.sim;
  sim.setOrdinance('gambling', false);
  sim.petition(0x69, 1, 120);
  page.dayRan({});
  openPetition(window.sc3kui.desk, 'p' + 0x69);
  const w = window.sc3kui.desk.find('petition');
  const art = window.sc3kui.desk.paint.art;
  return {
    open: !!w,
    yes: art.text('sc3stringspetitionerbutton1', 0x69),
    heading: art.text('sc3stringspetitionerheading', 0x69),
    title: w && w.title,
  };
});
win = await piece('petition');
check(
  law.open && control(win, 'yes') && control(win, 'no') && law.title === law.heading,
  "an ordinance's petitioner opens the window with its heading and two buttons",
  law,
);
await press(control(win, 'yes'));
note = await piece('petitionNote');
check(
  (await p.evaluate(() => window.sc3k.sim.enacted('gambling'))) && !!note,
  'its yes passes the ordinance, and the answer comes on a note',
  note,
);
if (note) {
  await press(control(note, 'ok'));
}

// 10. an adviser's petition with no buttons in the game's words has Dismiss Petitioner
await p.evaluate(() => {
  const sim = window.sc3k.sim;
  sim.petition(0x5f, 1, 12);
  page.dayRan({});
  openPetition(window.sc3kui.desk, 'p' + 0x5f);
});
win = await piece('petition');
check(
  win && control(win, 'dismiss') && !control(win, 'yes'),
  'a petition with no buttons has Dismiss Petitioner',
  win,
);
if (win) {
  await press(control(win, 'dismiss'));
}
check(
  !(await p.evaluate(() => window.sc3k.sim.petitions.some((one) => one.fam === 'p' + 0x5f))),
  'and is sent away',
  null,
);

// 11. Discuss Deal: a deal to buy water, its terms in the petitioners' window, Cancel Deal
const terms = await p.evaluate(() => {
  const sim = window.sc3k.sim;
  const offer = sim.termsOf(0, 2);
  sim.city.neighbors.offers.push(offer);
  sim.accept(2);
  neighborNow.chosen = offer.neighbour;
  openNeighbors();
  return { rate: money(offer.rate), penalty: money(offer.penalty), name: offer.name };
});
win = await piece('neighbors');
check(
  win && control(win, 'discuss') && !control(win, 'discuss').disabled,
  'Discuss Deal is live with a deal chosen',
  win,
);
await press(control(win, 'discuss'));
win = await piece('petition');
const talk = await p.evaluate(() => {
  const w = window.sc3kui.desk.find('petition');
  return {
    message: w && w.message,
    heading: window.sc3kui.desk.paint.art.text('sc3stringspetitionerheading', 0xec),
    title: w && w.title,
    neighbours: !!window.sc3kui.desk.find('neighbors'),
  };
});
check(
  win &&
    !talk.neighbours &&
    talk.title === talk.heading.replace('%NEIGHBOR%', terms.name) &&
    talk.message.includes(terms.rate) &&
    talk.message.includes(terms.penalty) &&
    talk.message.includes(terms.name),
  "it shuts the Neighbors window and shows the deal's terms with its own figures",
  { talk, terms },
);
if (win) {
  await press(control(win, 'yes'));
}
check(!(await p.evaluate(() => window.sc3k.sim.dealOf(2))), 'Cancel Deal ends the deal', null);
note = await piece('petitionNote');
if (note) {
  await press(control(note, 'ok'));
}

check(errs.length === 0, 'no errors on the page', errs);
await b.close();
console.log(fails ? fails + ' failed' : 'all passed');
process.exit(fails ? 1 : 0);
