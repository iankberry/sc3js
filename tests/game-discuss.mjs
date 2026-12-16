// The advisers' Discuss window and its pages of help on the game page, which the Ordinances
// window's question marks open (docs/ui/ADVISER-DISCUSS-NOTES.md).
//  1. The question marks on the advisers' bars are live: lit under the pointer, and a click opens
//     that adviser's Discuss window on their ordinance briefings, titled with their long name; the
//     Ordinances window stays up.  The HEA adviser's opens on theirs, in place of the first.
//  2. The list is the adviser's ordinance briefings from the simulation, by the titles of their
//     pages; the drop-down's Briefings shows the adviser's briefings, News Topics their topics not
//     yet read.
//  3. A double click on an ordinance briefing opens its page in the adviser's window: the title of
//     the adviser's ordinances, the page's title and words, the left arrow beside the X, the
//     Review Ordinances plate; its book brings the Ordinances window to the front and the page
//     stays.  The left arrow opens the Discuss window again on the same list, where the page
//     stood.
//  4. A long briefing scrolls (the wheel, the arrow, to its end); a briefing has no Review
//     Ordinances plate.  A topic of news opened from the list is read, and has the left arrow.
//  5. The Discuss window and a page are drawn the same as when drawn from scratch, after the
//     pointer has been over them.
// The game's words are read by table and number, never quoted.
// usage: python3 serve.py, then node tests/game-discuss.mjs [page]
// Functions and values of the page itself, used inside p.evaluate (the page is one script, so they
// are its globals).
/* global ADVISER_CLASS, BRIEFINGS, HELP_TABLE, ORDINANCE_AT, PAGE_TITLE, openOrdinanceWindow */
import { openBrowser } from './page.mjs';
const [page_ = 'SC3JS.html'] = process.argv.slice(2);
// a Retina screen
const { b, p, errs } = await openBrowser({
  viewport: { width: 1280, height: 800 },
  deviceScaleFactor: 2,
});
await p.goto(
  'http://localhost:8765/' + page_ + '?still&city=' + encodeURIComponent('Berlin, Germany'),
);
await p.waitForFunction(
  () =>
    window.sc3k &&
    window.sc3k.scene &&
    window.sc3k.sim &&
    window.sc3k.sim.ready &&
    window.sc3kui &&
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
const by = (win) => Object.fromEntries(win.controls.map((c) => [c.name, c]));
const middle = (c) => [c.x + c.w / 2 + 0.25, c.y + c.h / 2 + 0.25];
const front = () =>
  p.evaluate(() => {
    const list = window.sc3kui.desk.windows.filter((w) => !w.panel);
    return list.length ? list[list.length - 1].name : '';
  });
// what the page's own objects say
const facts = await p.evaluate(() => {
  const art = window.sc3kui.desk.paint.art;
  const sim = window.sc3k.sim;
  const help = (number) => art.text(HELP_TABLE.title, number);
  const out = {};
  for (const [who, id] of Object.entries(ADVISER_CLASS)) {
    out[who] = {
      ordinances: sim.ordinanceBriefings(id).map((n) => [n, help(n)]),
      briefings: BRIEFINGS[who].map((n) => [n, help(n)]),
      pageTitle: art.text('sc3stringswindow', PAGE_TITLE[who].ordinances),
    };
  }
  return out;
});
const longName = (number) =>
  p.evaluate((n) => (window.sc3k.assets.simText.get(n) || '').trim(), number);

// ----- 1. the question marks -----
await p.evaluate(() => openOrdinanceWindow());
await frame();
const ordinances = await piece('ordinances');
const viewTop = await p.evaluate(() => ORDINANCE_AT.view[1]);
const bubbleAt = await p.evaluate(() => ORDINANCE_AT.bubble);
const rows = await p.evaluate(() => {
  const list = window.sc3kui.desk.find('ordinances').controls.find((c) => c.name === 'list');
  return list.rows.map((row) => ({ adviser: row.adviser || 0, top: row.top }));
});
const bars = rows.filter((row) => row.adviser);
// the point of an adviser's question mark on the screen, the list scrolled to `top`
const bubblePoint = (row, top = 0) => [
  ordinances.x + bubbleAt[0] + 18.25,
  ordinances.y + viewTop + row.top - top + bubbleAt[1] + 12.25,
];
// scrolls the Ordinances list to show a bar at its top and brings the window to the front
const showBar = (row) =>
  p.evaluate((top) => {
    const desk = window.sc3kui.desk;
    const win = desk.find('ordinances');
    const list = win.controls.find((c) => c.name === 'list');
    list.scrollTo(top);
    desk.open(win, win.x, win.y);
    return list.top;
  }, row.top);
// the bubble's pixels: under the pointer and away from it
const bubblePixels = (row) =>
  p.evaluate(
    ([x, y]) => {
      const c = document.getElementById('view');
      const ratio = c.width / c.clientWidth;
      const d = c
        .getContext('2d')
        .getImageData((x - 18) * ratio, (y - 12) * ratio, 36 * ratio, 24 * ratio).data;
      let sum = 0;
      for (let i = 0; i < d.length; i += 1) {
        sum = (sum * 31 + d[i]) >>> 0;
      }
      return sum;
    },
    [Math.floor(bubblePoint(row)[0]), Math.floor(bubblePoint(row)[1])],
  );
const utilities = bars[0];
await p.mouse.move(ordinances.x + 30.25, ordinances.y + 200.25);
await frame();
const plain = await bubblePixels(utilities);
await p.mouse.move(...bubblePoint(utilities));
await frame();
const lit = await bubblePixels(utilities);
const live = await p.evaluate(() => {
  const list = window.sc3kui.desk.find('ordinances').controls.find((c) => c.name === 'list');
  return !!list.ask;
});
check(live && plain !== lit, 'the question mark is live and lit under the pointer', { live });
await p.mouse.click(...bubblePoint(utilities));
await frame();
let discuss = await piece('discuss');
const utilitiesId = await p.evaluate(() => ADVISER_CLASS.utilities);
check(
  !!discuss &&
    utilities.adviser === utilitiesId &&
    discuss.title === (await longName(0x51)) &&
    !!(await piece('ordinances')),
  'a click opens the Utilities adviser’s Discuss window under their long name; the Ordinances window stays',
  discuss && discuss.title,
);
let parts = discuss ? by(discuss) : {};
const modes = parts.mode ? parts.mode.words.split('\n') : [];
check(
  !!parts.mode && parts.mode.chosen === 2 && modes.length === 3 && !parts.back,
  'it opens on the third row of its drop-down, its ordinance briefings, with no left arrow',
  parts.mode,
);
check(
  !!parts.list &&
    parts.list.words === facts.utilities.ordinances.map(([, words]) => words).join('\n'),
  'the list is the adviser’s ordinance briefings from the simulation, by their pages’ titles',
  [parts.list && parts.list.words, facts.utilities.ordinances],
);
const heaBar = bars.find((row) => row.adviser === 0xc28d0f40);
await p.mouse.click(...bubblePoint(heaBar));
await frame();
const windows = (await tree()).filter((w) => w.name === 'discuss');
discuss = windows[0];
parts = discuss ? by(discuss) : {};
check(
  windows.length === 1 &&
    discuss.title === (await longName(0x53)) &&
    parts.list.words === facts.health.ordinances.map(([, words]) => words).join('\n'),
  'the HEA adviser’s question mark opens theirs in its place, under the long name',
  discuss && [discuss.title, parts.list.words],
);

// ----- 2. the drop-down -----
const choose = async (index) => {
  const now = by(await piece('discuss'));
  await p.mouse.click(...middle(now.mode));
  await frame();
  await p.mouse.click(now.mode.x + 30.25, now.mode.y + now.mode.h + 1 + index * 18 + 9.25);
  await frame();
  return by(await piece('discuss'));
};
parts = await choose(1);
check(
  parts.mode.chosen === 1 &&
    parts.list.words === facts.health.briefings.map(([, words]) => words).join('\n'),
  'Briefings shows the adviser’s briefings',
  parts.list.words,
);
parts = await choose(0);
const unread = await p.evaluate(() => {
  const art = window.sc3kui.desk.paint.art;
  return window.sc3k.sim
    .adviserTopics('health')
    .filter((topic) => !topic.read)
    .map((topic) => [topic.advice, art.text('sc3stringsadvisorheading', topic.advice)]);
});
check(
  parts.mode.chosen === 0 &&
    parts.list.words.split('\n').filter(Boolean).length === unread.length &&
    unread.every(([, words], k) => parts.list.words.split('\n')[k].startsWith(words.slice(0, 8))),
  'News Topics shows the adviser’s topics not yet read (' + unread.length + ')',
  [parts.list.words, unread],
);
parts = await choose(2);
check(parts.mode.chosen === 2, 'and Ordinances their ordinance briefings again');

// ----- 3. a page of an ordinance briefing -----
const discussAt = await piece('discuss');
await p.mouse.dblclick(parts.list.x + 60.25, parts.list.y + 1 + 14 + 7.25);
await frame();
let page = await piece('adviser');
let pageParts = page ? by(page) : {};
const [secondNumber, secondTitle] = facts.health.ordinances[1];
const pageWords = await p.evaluate(
  (n) => window.sc3kui.desk.paint.art.text(HELP_TABLE.text, n),
  secondNumber,
);
check(
  !!page &&
    !(await piece('discuss')) &&
    page.title === facts.health.pageTitle &&
    page.x === discussAt.x &&
    page.y === discussAt.y,
  'a double click opens the page in the adviser’s window, under the adviser’s ordinances’ title, in the Discuss window’s place',
  page && [page.title, page.x, page.y, discussAt.x, discussAt.y],
);
check(
  !!pageParts.paper &&
    pageParts.paper.words.startsWith(secondTitle) &&
    pageParts.paper.words
      .replace(/\s+/g, ' ')
      .includes(pageWords.slice(0, 40).replace(/\s+/g, ' ')),
  'the page has its title and its words',
  pageParts.paper && pageParts.paper.words.slice(0, 120),
);
check(
  !!pageParts.back &&
    pageParts.back.x + pageParts.back.w === pageParts.close.x - 1 &&
    pageParts.back.y === pageParts.close.y &&
    !!pageParts.reviewOrdinances &&
    !!pageParts.review1 &&
    !pageParts.topicPaper,
  'the left arrow stands against the X; the Review Ordinances plate and its book; no picture’s paper',
  pageParts,
);
await p.evaluate(() => {
  const desk = window.sc3kui.desk;
  desk.open(desk.find('adviser'), desk.find('adviser').x, desk.find('adviser').y);
});
await p.mouse.click(...middle(pageParts.reviewOrdinances));
await frame();
check(
  (await front()) === 'ordinances' && !!(await piece('adviser')),
  'the book brings the Ordinances window to the front and the page stays',
  await front(),
);
await p.evaluate(() => {
  const desk = window.sc3kui.desk;
  const win = desk.find('adviser');
  desk.open(win, win.x, win.y);
});
await frame();
page = await piece('adviser');
pageParts = by(page);
await p.mouse.click(...middle(pageParts.back));
await frame();
discuss = await piece('discuss');
parts = discuss ? by(discuss) : {};
check(
  !!discuss &&
    !(await piece('adviser')) &&
    parts.mode.chosen === 2 &&
    discuss.x === page.x &&
    discuss.y === page.y,
  'the left arrow opens the Discuss window again on the same list, where the page stood',
  discuss && [parts.mode.chosen, discuss.x, page.x],
);

// ----- 4. a long briefing, a topic -----
// the financial adviser's longest briefing
await p.evaluate(() => window.sc3kui.desk.close(window.sc3kui.desk.find('discuss')));
const financeBar = bars.find((row) => row.adviser === 0x628d0c45);
const financeTop = await showBar(financeBar);
await frame();
await p.mouse.click(...bubblePoint(financeBar, financeTop));
await frame();
parts = await choose(1);
const longest = await p.evaluate(() => {
  const art = window.sc3kui.desk.paint.art;
  const list = BRIEFINGS.finance;
  let best = 0;
  list.forEach((n, k) => {
    if (art.text(HELP_TABLE.text, n).length > art.text(HELP_TABLE.text, list[best]).length) {
      best = k;
    }
  });
  return best;
});
await p.mouse.dblclick(parts.list.x + 60.25, parts.list.y + 1 + longest * 14 + 7.25);
await frame();
page = await piece('adviser');
pageParts = by(page);
let scroll = JSON.parse(pageParts.paper.value);
check(
  page.title ===
    (await p.evaluate(() =>
      window.sc3kui.desk.paint.art.text('sc3stringswindow', PAGE_TITLE.finance.briefings),
    )) &&
    scroll.scrolls &&
    scroll.most > 0 &&
    !pageParts.reviewOrdinances,
  'a long briefing scrolls; a briefing has no Review Ordinances plate',
  [page.title, scroll, Object.keys(pageParts)],
);
await p.mouse.move(pageParts.paper.x + 100.25, pageParts.paper.y + 100.25);
await p.mouse.wheel(0, 100);
await frame();
const wheeled = JSON.parse(by(await piece('adviser')).paper.value).top;
await p.mouse.click(
  pageParts.paper.x + pageParts.paper.w - 8.25,
  pageParts.paper.y + pageParts.paper.h - 8.25,
);
await frame();
const arrowed = JSON.parse(by(await piece('adviser')).paper.value).top;
// the thumb dragged to the bottom
const thumbY = await p.evaluate(() => {
  const words = window.sc3kui.desk.find('adviser').controls.find((c) => c.name === 'paper');
  return words.thumb;
});
await p.mouse.move(pageParts.paper.x + pageParts.paper.w - 8.25, page.y + thumbY + 8.25);
await p.mouse.down();
await p.mouse.move(pageParts.paper.x + pageParts.paper.w - 8.25, page.y + 400.25, { steps: 5 });
await p.mouse.up();
await frame();
scroll = JSON.parse(by(await piece('adviser')).paper.value);
check(
  wheeled > 0 && arrowed === wheeled + 1 && scroll.top === scroll.most,
  'the wheel and the arrow move it a line, and the thumb dragged to the bottom shows its last line',
  [wheeled, arrowed, scroll],
);
// a page drawn from scratch looks the same, the pointer away
const area = (w) =>
  p.evaluate((win) => {
    const c = document.getElementById('view');
    const ratio = c.width / c.clientWidth;
    const d = c
      .getContext('2d')
      .getImageData(win.x * ratio, win.y * ratio, win.w * ratio, win.h * ratio).data;
    let sum = 0;
    for (let i = 0; i < d.length; i += 1) {
      sum = (sum * 31 + d[i]) >>> 0;
    }
    return sum;
  }, w);
// the face holds still while pixels are compared
const still = () =>
  p.evaluate(() => {
    const desk = window.sc3kui.desk;
    for (const win of desk.windows) {
      if (win.face) {
        win.face.frame = 0;
      }
    }
    desk.touch();
  });
await p.mouse.move(page.x - 40.25, page.y + 300.25);
await still();
await frame();
const drawnPage = await area(page);
await p.evaluate(() => {
  const desk = window.sc3kui.desk;
  const win = desk.find('adviser');
  desk.close(win);
  desk.open(win, win.x, win.y);
});
await still();
await frame();
check(drawnPage === (await area(page)), 'a page is drawn the same as one drawn from scratch');

// a topic of news
pageParts = by(await piece('adviser'));
await p.mouse.click(...middle(pageParts.back));
await frame();
parts = await choose(0);
const topics = await p.evaluate(() =>
  window.sc3k.sim.adviserTopics('finance').filter((topic) => !topic.read),
);
if (topics.length) {
  await p.mouse.dblclick(parts.list.x + 60.25, parts.list.y + 1 + 9.25);
  await frame();
  page = await piece('adviser');
  pageParts = page ? by(page) : {};
  // a topic with a life is read (sim/advisers/advisers.js readTopic, as the ticker reads it)
  const after = await p.evaluate((advice) => {
    const topic = window.sc3k.sim.topics.finance.find((t) => t.advice === advice);
    return topic && { read: topic.read, readable: !!(topic.life || topic.keep || topic.renew) };
  }, topics[0].advice);
  check(
    !!page && !!pageParts.back && !!pageParts.line0 && after && after.read === after.readable,
    'a topic of news opens in the adviser’s window with the left arrow, and is read as the ticker reads it',
    [after, Object.keys(pageParts)],
  );
} else {
  console.log('note the financial adviser has no topic unread in Berlin');
}

// ----- 5. the Discuss window drawn from scratch -----
await p.evaluate(() => window.sc3kui.desk.close(window.sc3kui.desk.find('adviser')));
await showBar(utilities);
await frame();
await p.mouse.click(...bubblePoint(utilities));
await frame();
discuss = await piece('discuss');
parts = by(discuss);
await p.mouse.move(...middle(parts.list));
await p.mouse.click(parts.list.x + 60.25, parts.list.y + 1 + 9.25);
await p.mouse.move(...middle(parts.mode));
await frame();
await p.mouse.move(discuss.x - 40.25, discuss.y + 300.25);
await still();
await frame();
const drawn = await area(discuss);
await p.evaluate(() => {
  const desk = window.sc3kui.desk;
  const win = desk.find('discuss');
  desk.close(win);
  desk.open(win, win.x, win.y);
});
await still();
await frame();
check(
  drawn === (await area(discuss)),
  'the Discuss window is drawn the same as one drawn from scratch',
);

check(errs.length === 0, 'no errors on the page', errs);
await b.close();
console.log(fails ? fails + ' failed' : 'all passed');
process.exit(fails ? 1 : 0);
