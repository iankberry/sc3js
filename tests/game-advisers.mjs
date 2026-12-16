// The news ticker and the adviser's window of the game page (docs/ui/ADVISER-TICKER-NOTES.md).
//  1. Under ?still the ticker stands empty, so the other tests' pictures stay as they were.
//  2. Running, it brings in filler headlines from the right, orange, not underlined, 2 pixels
//     every 50 milliseconds, on the strip over the ticker's black (the layer is not drawn again),
//     where the ticker keeps them; a changed headline is drawn on the same tape without starting
//     its movement again; stopped and started, a new tape takes over once it moves (the layer
//     draws meanwhile).  The strip goes on moving while the page's script is busy.  With the page's mark over it, the
//     strip goes and the headlines are drawn in the ticker's part of the layer; then it is back.
//  3. Something invented (the bus stop in Farmsville, 1904, its year put back for the test): the
//     transportation adviser's headline comes on the ticker, green and underlined, the city's
//     name in it; over it the pointer is the game's hand.
//  4. A click on it opens the adviser's window where the layout puts it: the adviser's title, the
//     heading and message of the topic, the topic's picture, the face in the topic's mood, the
//     name in two lines.  The clock does not wait for it; the face moves.  A topic with no
//     picture has no picture box.  A click on a filler
//     does nothing; the X puts the window away.  Reading the topic takes its headline off the
//     newscast; the topic stays on the adviser's list.
//  5. The city opened with what its advisers had to say (the file's unread topics, then their
//     look as it opens): every one of the seven has topics and their headlines waited; a month's
//     look puts on only what changed; the City Planner's window has the planner's title and name.
//     Saved, the file has the topics, and the read one marked.
//  6. Disasters let go: the Public Safety adviser's reports filed, their headlines on the newscast
//     (the later edition's too), the figures in the report's words.
// The game's words are read by table and number, never quoted.
// usage: python3 serve.py, then node tests/game-advisers.mjs [page]
// Functions and values of the page itself, used inside p.evaluate (the page is one script, so they
// are its globals).
/* global ADVISOR_TABLE, closeCity, adviserOpensAt, adviserTopic, state, stripNow, clock, facePicture, headlineAt, openAdviser, page, pointerShown, City, INVENTION_LIFE, TOPIC */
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
const tree = () => p.evaluate(() => (window.sc3kui.desk.draw(), window.sc3kui.desk.tree()));
const piece = async (name) => (await tree()).find((w) => w.name === name);
const items = () =>
  p.evaluate(() =>
    window.sc3kui.ticker.items.map(({ text, colour, clickable, x, w }) => ({
      text,
      colour,
      clickable,
      x,
      w,
    })),
  );
const bar = await piece('infobar');
const ticker = bar.controls.find((c) => c.name === 'ticker');

// 1. still
await p.waitForTimeout(600);
check((await items()).length === 0, 'under ?still the ticker stands empty');

// the city's advisers have spoken as it opened, and their headlines wait (5.); they are set
// aside here, so that the fillers and the one headline of 2. to 4. are seen by themselves
const opening = await p.evaluate(() => {
  const sim = window.sc3k.sim;
  const kept = window.sc3k.city.adviserLists;
  page.dayRan({ advice: sim.takeAdviceNews() });
  const news = window.sc3kui.ticker.news;
  const out = {
    waiting: news.waiting,
    topics: Object.fromEntries(
      Object.keys(sim.topics).map((who) => [who, sim.adviserTopics(who).length]),
    ),
    unread: Object.fromEntries(
      Object.keys(kept).map((who) => [
        who,
        kept[who].topics.filter((topic) => !topic.read).map((topic) => topic.advice),
      ]),
    ),
    read: Object.keys(kept).flatMap((who) =>
      kept[who].topics.filter((topic) => topic.read).map((topic) => [who, topic.advice]),
    ),
    listed: Object.fromEntries(
      Object.keys(sim.topics).map((who) => [who, sim.adviserTopics(who).map((t) => t.advice)]),
    ),
  };
  for (const queue of news.queues) {
    queue.length = 0;
  }
  return out;
});

// 2. running
await p.evaluate(() => {
  window.sc3kui.ticker.running = true;
  window.sc3k.moving = true;
});
await p.waitForTimeout(1500);
const now = await items();
check(
  now.length > 0 && now.every((item) => item.colour === '#ffc61a' && !item.clickable && item.text),
  'running, filler headlines come in: orange, not underlined',
  now,
);
const pace = await p.evaluate(async () => {
  const t = window.sc3kui.ticker;
  const desk = window.sc3kui.desk;
  const drawn = desk.drawn;
  const parts = desk.parts || 0;
  const x0 = t.items[0].x;
  const t0 = t.last;
  await new Promise((r) => setTimeout(r, 1000));
  return {
    px: x0 - t.items[0].x,
    ms: t.last - t0,
    drawn: desk.drawn - drawn,
    parts: (desk.parts || 0) - parts,
  };
});
check(pace.px === (pace.ms / 50) * 2 && pace.px >= 30, '2 pixels every 50 milliseconds', pace);
check(pace.drawn === 0 && pace.parts === 0, 'on the strip, the layer is not drawn again', pace);
// the headlines are on the strip over the ticker's black, which the browser moves
const strip = await p.evaluate(() => {
  const now = stripNow();
  const canvas = document.querySelector('#tickerstrip canvas');
  const px = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
  let orange = 0;
  for (let i = 0; i < px.length; i += 4) {
    orange += px[i] === 0xff && px[i + 1] === 0xc6 && px[i + 2] === 0x1a ? 1 : 0;
  }
  const wide = canvas.getBoundingClientRect().width;
  return { ...now, orange, onStrip: window.sc3kui.ticker.onStrip, wide, window: innerWidth };
});
check(
  strip.shown &&
    strip.onStrip &&
    Math.abs(strip.box.x - ticker.x) < 1 &&
    Math.abs(strip.box.y - ticker.y) < 1 &&
    Math.abs(strip.box.w - ticker.w) < 1 &&
    Math.abs(strip.box.h - ticker.h) < 1,
  'running, the headlines are on the strip, over the ticker’s black',
  { strip, ticker },
);
check(strip.orange > 20, 'the filler is drawn in orange on the strip', strip.orange);
// no wider than the window (Firefox moves a wider one only as far as the page last drew it)
check(
  strip.wide <= strip.window && strip.wide <= 4000 && strip.wide >= ticker.w,
  'the tape is no wider than the window',
  strip,
);
// where the browser shows the first headline is where the ticker keeps it (a step either way)
const place = await p.evaluate(() => {
  const t = window.sc3kui.ticker;
  const now = stripNow();
  const tapeAt = t.items[0].x + ((t.last - now.start) / 50) * 2;
  const css = now.box.w / t.width;
  return { shown: (now.moved + tapeAt * css) / css, kept: t.items[0].x };
});
check(
  Math.abs(place.shown - place.kept) <= 2,
  'the strip shows the headlines where the ticker keeps them',
  place,
);
// a headline changed (as one coming in is) is drawn on the same tape: its movement is not
// started again and no other tape is laid
const redrawn = await p.evaluate(async () => {
  const t = window.sc3kui.ticker;
  // not while one tape hands over to the next
  while (stripNow().waiting) {
    await new Promise((r) => setTimeout(r, 50));
  }
  const before = stripNow();
  t.items[0].colour = '#ffffff';
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const after = stripNow();
  const canvas = document.querySelector('#tickerstrip canvas');
  const px = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
  let white = 0;
  for (let i = 0; i < px.length; i += 4) {
    white += px[i] === 0xff && px[i + 1] === 0xff && px[i + 2] === 0xff ? 1 : 0;
  }
  t.items[0].colour = '#ffc61a';
  return { start: [before.start, after.start], tapes: after.tapes, waiting: after.waiting, white };
});
check(
  redrawn.start[0] === redrawn.start[1] &&
    redrawn.tapes === 1 &&
    !redrawn.waiting &&
    redrawn.white > 20,
  'a changed headline is drawn on the same tape, its movement left alone',
  redrawn,
);
// stopped and started again, the ticker's clock no longer matches the tape: a new one is laid and
// waits, the headlines drawn in the layer meanwhile, until the browser runs its movement
const restart = await p.evaluate(async () => {
  const t = window.sc3kui.ticker;
  const two = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  t.running = false;
  await two();
  const stopped = stripNow();
  t.running = true;
  await new Promise((r) => requestAnimationFrame(r));
  await new Promise((r) => requestAnimationFrame(r));
  const first = { ...stripNow(), onStrip: t.onStrip };
  await new Promise((r) => setTimeout(r, 300));
  const later = { ...stripNow(), onStrip: t.onStrip };
  return { stopped, first, later };
});
check(
  !restart.stopped.shown &&
    !restart.stopped.waiting &&
    !restart.first.shown &&
    !restart.first.onStrip &&
    restart.later.shown &&
    restart.later.onStrip &&
    restart.later.tapes === 1,
  'started again, a new tape waits (the layer draws) and then takes over',
  restart,
);
// the strip goes on while the page's script is busy: the browser's frames keep coming every
// 50 milliseconds, each one new, through a second and a half of script; with the ticker
// stopped, none are new
const busyFrames = async () => {
  const cdp = await p.context().newCDPSession(p);
  const frames = [];
  cdp.on('Page.screencastFrame', (f) => {
    frames.push({ t: f.metadata.timestamp * 1000, data: f.data });
    cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', { format: 'png', everyNthFrame: 1 });
  await p.waitForTimeout(300);
  const busy = await p.evaluate(
    () =>
      new Promise((r) =>
        setTimeout(() => {
          const from = performance.timeOrigin + performance.now();
          const end = performance.now() + 1500;
          while (performance.now() < end) {
            // the script is busy
          }
          r([from, performance.timeOrigin + performance.now()]);
        }, 0),
      ),
  );
  await p.waitForTimeout(300);
  await cdp.send('Page.stopScreencast');
  await cdp.detach();
  // the frames that differ from the one before
  return frames.filter(
    (f, i) => i && f.t > busy[0] + 100 && f.t < busy[1] - 100 && f.data !== frames[i - 1].data,
  ).length;
};
const moving = await busyFrames();
await p.evaluate(() => {
  window.sc3kui.ticker.running = false;
});
await frame();
const stopped = await busyFrames();
check(
  moving >= 8 && stopped <= 1,
  'the strip moves on while the script is busy (frames in 1.3 s: running, stopped)',
  { moving, stopped },
);
await p.evaluate(() => {
  window.sc3kui.ticker.running = true;
});
await frame();
// something of the game's over the ticker (here the page's mark): the strip goes and the
// headlines are drawn in the layer again, only the ticker's part of it
const under = await p.evaluate(async () => {
  const desk = window.sc3kui.desk;
  desk.mark = () => {};
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const drawn = desk.drawn;
  const parts = desk.parts || 0;
  await new Promise((r) => setTimeout(r, 500));
  return {
    shown: stripNow().shown,
    onStrip: window.sc3kui.ticker.onStrip,
    drawn: desk.drawn - drawn,
    parts: (desk.parts || 0) - parts,
  };
});
check(
  !under.shown && !under.onStrip && under.drawn === 0 && under.parts > 0,
  'covered, the strip goes; only the ticker’s part of the layer is drawn again',
  under,
);
// the orange is drawn inside the ticker's black
const orange = await p.evaluate(
  ([x, y, w, h]) => {
    const g = document.querySelector('canvas').getContext('2d');
    const px = g.getImageData(x, y, w, h).data;
    let found = 0;
    for (let i = 0; i < px.length; i += 4) {
      found += px[i] === 0xff && px[i + 1] === 0xc6 && px[i + 2] === 0x1a ? 1 : 0;
    }
    return found;
  },
  [ticker.x, ticker.y, ticker.w, ticker.h],
);
check(orange > 20, 'covered, the filler is drawn in orange in the ticker', orange);
const back = await p.evaluate(async () => {
  window.sc3kui.desk.mark = null;
  await new Promise((r) => setTimeout(r, 300));
  return stripNow().shown;
});
check(back, 'uncovered, the strip comes back', back);

// 3. the bus stop comes
const posted = await p.evaluate(() => {
  const sim = window.sc3k.sim;
  const bus = sim.inventions.advisers[2].find((item) => item.advice === 100);
  bus.available = false;
  bus.year = 1900;
  const rnd = sim.inventRnd;
  sim.inventRnd = () => 0;
  const came = sim.inventionMonth();
  sim.inventRnd = rnd;
  // the adviser files it as a topic (the rest of that look is left out here, so that only this
  // headline waits)
  for (const item of came) {
    sim.fileTopic(item.adviser, item.advice, 0, INVENTION_LIFE[item.adviser], TOPIC.invention);
  }
  page.dayRan({ invented: came, advice: sim.takeAdviceNews() });
  return { came: came.map((item) => item.advice), waiting: window.sc3kui.ticker.news.waiting };
});
check(
  posted.came.includes(100) && posted.waiting === 1,
  'the bus stop is invented and its headline waits',
  posted,
);
const expected = await p.evaluate(() => {
  const art = window.sc3kui.desk.paint.art;
  return art.text('sc3stringsadvisorticker', 100).replace(/%YOURCITY%/g, window.sc3k.name);
});
let green = null;
for (let i = 0; i < 80 && !green; i++) {
  await p.waitForTimeout(250);
  green = (await items()).find((item) => item.clickable && item.x > 0 && item.x + 40 < ticker.w);
}
check(
  green && green.colour === '#20ff2f' && green.text === expected,
  'the adviser’s headline runs in green with the city’s name',
  green,
);
// over it, the hand; over a filler, the arrow
await p.evaluate(() => {
  window.sc3kui.ticker.running = false;
});
const over = await p.evaluate(() => {
  const t = window.sc3kui.ticker;
  return t.items.find((item) => item.clickable && item.x > 0);
});
const overX = ticker.x + over.x + 10;
await p.mouse.move(overX, ticker.y + 8);
await frame();
check(
  (await p.evaluate(() => pointerShown())) === 'hand cursor',
  'over the headline the pointer is the hand',
);
const underline = await p.evaluate(
  ([x, y]) => {
    const g = document.querySelector('canvas').getContext('2d');
    const at = (yy) => Array.from(g.getImageData(x, yy, 1, 1).data.slice(0, 3)).join(',');
    return { line: at(y + 15), below: at(y + 16) };
  },
  [ticker.x + over.x + 3, ticker.y],
);
check(
  underline.line === '32,255,47' && underline.below === '0,0,0',
  'it is underlined 10 below its capitals',
  underline,
);

// 4. the window
await p.mouse.click(overX, ticker.y + 8);
await frame();
const win = await piece('adviser');
const want = await p.evaluate(() => {
  const desk = window.sc3kui.desk;
  const art = desk.paint.art;
  return {
    at: adviserOpensAt(desk.w, desk.h),
    title: art.text('sc3stringswindow', 0x72),
    heading: art.text('sc3stringsadvisorheading', 100),
    name: art.text('sc3stringswindow', 0x15b).split(' '),
    face: facePicture('transportation', 1),
  };
});
const on = await p.evaluate(() => {
  const w = window.sc3kui.desk.find('adviser');
  return w && { face: w.face.number, mood: w.mood, advice: w.advice, message: w.message };
});
check(
  win && win.x === want.at[0] && win.y === want.at[1] && win.w === 384 && win.h === 354,
  'the adviser’s window opens where the layout puts it, 384 by 354',
  win && [win.x, win.y, win.w, win.h],
);
check(win && win.title === want.title, 'its title is the adviser’s', win && win.title);
const words = (name) => (win.controls.find((c) => c.name === name) || {}).words;
check(win && words('line0') === want.heading, 'the heading is the topic’s', win && words('line0'));
check(on && on.advice === 100 && on.message.length > 100, 'the message is the topic’s', on);
check(
  win && words('name1') === want.name[0] && words('name2') === want.name[1],
  'the name in two lines',
  win && [words('name1'), words('name2')],
);
check(on && on.face === want.face && on.mood === 1, 'the face in the topic’s mood', on);
check(win && win.controls.some((c) => c.name === 'topic'), 'the topic’s picture is there');
check(!(await p.evaluate(() => clock.waits && clock.waits())), 'the clock does not wait for it');
const frames = await p.evaluate(async () => {
  const w = window.sc3kui.desk.find('adviser');
  const seen = new Set();
  for (let i = 0; i < 30; i++) {
    seen.add(w.face.frame);
    await new Promise((r) => setTimeout(r, 100));
  }
  return seen.size;
});
check(frames > 1, 'the face moves', frames);
// a topic with no picture: no picture box at all (SIMUI.DLL's 0x62be500b only for a picture)
const bare = await p.evaluate(() => {
  const ini = state.assets.ini;
  const art = window.sc3kui.desk.paint.art;
  for (let advice = 1; advice < 0x1000; advice++) {
    if (art.text(ADVISOR_TABLE.heading, advice) && !adviserTopic(ini, advice).topic) {
      const w = openAdviser(window.sc3kui.desk, 'transportation', advice);
      const names = w ? w.controls.map((c) => c.name) : null;
      return { advice, names };
    }
  }
  return null;
});
check(
  bare &&
    bare.names &&
    !bare.names.includes('topicPaper') &&
    !bare.names.includes('topic') &&
    bare.names.includes('paper'),
  'a topic with no picture has no picture box',
  bare,
);
// a filler does nothing; the X shuts the window
const filler = await p.evaluate(() => {
  const t = window.sc3kui.ticker;
  const item = t.items.find((one) => !one.clickable && one.x > 0 && one.x + 20 < t.width);
  return item && item.x;
});
if (filler !== undefined && filler !== null) {
  await p.evaluate(() => window.sc3kui.desk.close(window.sc3kui.desk.find('adviser')));
  await p.mouse.click(ticker.x + filler + 5, ticker.y + 8);
  await frame();
  check(!(await piece('adviser')), 'a click on a filler opens nothing');
  await p.mouse.click(overX, ticker.y + 8);
  await frame();
}
const shut = (await piece('adviser')).controls.find((c) => c.name === 'close');
await p.mouse.click(shut.x + shut.w / 2, shut.y + shut.h / 2);
await frame();
check(!(await piece('adviser')), 'the X puts the window away');
check(
  (await p.evaluate((x) => headlineAt(x), over.x + 2)) !== null,
  'the headline is still on the ticker',
);
// reading the topic took its headline off the newscast (sim/advisers/advisers.js readTopic); the
// topic stays on the adviser's list, read
const read = await p.evaluate(() => {
  const topic = window.sc3k.sim.adviserTopics('transportation').find((t) => t.advice === 100);
  const queued = window.sc3kui.ticker.news.queues.flat().some((item) => item.number === 100);
  return { topic, queued };
});
check(
  read.topic && read.topic.read && !read.topic.on && !read.queued,
  'the topic read: its headline comes off the newscast, the topic stays',
  read,
);

// 5. the city's topics as it opened: the file's unread ones, then the advisers' look
const whos = Object.keys(opening.topics);
const count = whos.reduce((sum, who) => sum + opening.topics[who], 0);
check(
  whos.length === 7 && whos.every((who) => opening.topics[who] > 0) && opening.waiting >= 7,
  'the city opened with topics from all seven advisers, their headlines waiting',
  opening,
);
check(
  whos.some((who) => opening.unread[who].some((advice) => opening.listed[who].includes(advice))),
  'topics the file had unread are on the lists again',
  [opening.unread, opening.listed],
);
// a month's look files only what changed, and the City Planner's window has the planner's title
// and name
const month = await p.evaluate(() => {
  const advice = window.sc3k.sim.adviserMonth();
  page.dayRan({ advice });
  return advice.posted.length;
});
check(month < count, 'a month’s look puts on only what changed', [month, count]);
const planner = await p.evaluate(() => {
  const desk = window.sc3kui.desk;
  const art = desk.paint.art;
  const topic = window.sc3k.sim.adviserTopics('planner')[0];
  const w = openAdviser(desk, 'planner', topic ? topic.advice : 0x10f);
  const out = {
    title: w.title,
    want: art.text('sc3stringswindow', 0x6d),
    name: w.controls.filter((c) => /^name/.test(c.name)).map((c) => c.words),
    wantName: art.text('sc3stringswindow', 0x156).split(' '),
    heading: w.heading.length,
  };
  desk.close(w);
  return out;
});
check(
  planner.title === planner.want &&
    planner.name.join(' ') === planner.wantName.join(' ') &&
    planner.heading > 0,
  'the City Planner’s window: the planner’s title and name, a heading',
  planner,
);

// saved, the file has the advisers' topics (the bus stop's read), the tax rates and the funding
const kept = await p.evaluate(() => {
  const { sim, city } = window.sc3k;
  sim.setTax('c', 9);
  sim.setFunding('roads', 85);
  sim.saveTaxRates();
  city.funding = sim.funding;
  city.adviserTopics = sim.topicsToSave();
  const back = new City(city.toFile());
  const lists = back.adviserLists;
  return {
    topics: Object.keys(lists).reduce((sum, who) => sum + lists[who].topics.length, 0),
    listed: Object.keys(sim.topics).reduce((sum, who) => sum + sim.topics[who].length, 0),
    bus: lists.transportation.topics.find((topic) => topic.advice === 100),
    rates: back.taxRates,
    funding: back.funding,
  };
});
check(
  kept.topics === kept.listed &&
    kept.topics > 7 &&
    kept.bus &&
    kept.bus.read &&
    kept.bus.invention &&
    kept.bus.life === 120,
  'saved, the file has every topic, the one read marked so',
  kept,
);
check(
  kept.rates && kept.rates.c === 9 && kept.rates.r === 6 && kept.funding.roads === 85,
  'and the tax rates and the funding as they were set',
  [kept.rates, kept.funding],
);

// 6. disasters' reports (disasters/reports.js): a tornado that destroyed seven things at
// $12,345 and a toxic cloud are let go from the advisers' list; the Public Safety adviser files
// both, their headlines go on the newscast (the toxic cloud's from the later edition's tables),
// and the tornado's window has the figures in its words
const reports = await p.evaluate(() => {
  const { sim } = window.sc3k;
  const desk = window.sc3kui.desk;
  const art = desk.paint.art;
  sim.alertList.set({ lost: 7, cost: 12345 }, { key: 0x036ba84e, kind: 'tornado', news: null });
  sim.alertList.set({ lost: 2, cost: 40 }, { key: 0xe47f6914, kind: 'toxic', news: null });
  const filed = sim.alertTick().reports.map((one) => one.advice);
  page.dayRan({ advice: sim.takeAdviceNews() });
  const news = window.sc3kui.ticker.news;
  const queued = news.queues.flat().map((item) => item.number);
  const w = openAdviser(desk, 'safety', 0x90);
  const words = w.controls
    .filter((c) => /^line/.test(c.name))
    .map((c) => c.text)
    .join(' ');
  desk.close(w);
  return {
    filed,
    queued: [0x90, 0x191].filter((n) => queued.includes(n)),
    headline: !!art.text('sc3stringsadvisorticker', 0x191),
    heading: art.text('sc3stringsadvisorheading', 0x191).length,
    marks: /%X%|%Y%/.test(words),
    seven: / 7 /.test(' ' + words + ' '),
    cost: words.includes('$12,345'),
  };
});
check(
  reports.filed.join() === '144,401' && reports.queued.length === 2 && reports.headline,
  'a tornado and a toxic cloud let go: the Public Safety reports (0x90, 0x191) and their headlines',
  reports,
);
check(
  !reports.marks && reports.seven && reports.cost,
  "the tornado's report has its count and cost in the words",
  reports,
);

// the city closed (Exit to the menu): the strip is taken away at once, with nothing left on it,
// and the city's headlines go with it
const closed = await p.evaluate(async () => {
  const t = window.sc3kui.ticker;
  t.running = true;
  const two = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  while (!stripNow().shown) {
    await two();
  }
  closeCity();
  await two();
  const box = document.getElementById('tickerstrip');
  return {
    shown: stripNow().shown,
    tapes: box.querySelectorAll('canvas').length,
    hidden: box.style.display === 'none',
    onStrip: t.onStrip,
    items: t.items.length,
    news: !!t.news,
  };
});
check(
  !closed.shown &&
    closed.tapes === 0 &&
    closed.hidden &&
    !closed.onStrip &&
    closed.items === 0 &&
    !closed.news,
  'the city closed, the ticker goes from the screen with its headlines',
  closed,
);

check(errs.length === 0, 'no errors on the page', errs);
console.log(fails ? fails + ' FAILED' : 'all passed');
await b.close();
process.exit(fails ? 1 : 0);
