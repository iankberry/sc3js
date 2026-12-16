// The Budget window of the game page (game/city-hall/budget-window.js, docs/ui/BUDGET-NOTES.md), on
// Berlin.
//  1. The toolbar's Budget button (under the menu with Ordinances) is live and opens the window
//     under the game's title, 500 x 480, where the film's share of the room puts it, on the
//     Expenditures face with its pill pressed; the clock waits while it is up.
//  2. The Expenditures face: the year's budget with the year, the month, the game's headings and
//     the names of the rows; each row's figures are the simulation's books as the game writes
//     money, paid out in red; a slider for each department with its knob where its funding puts
//     it.  The foot's figures follow the books.
//  3. A department's knob dragged to the slider's left end leaves the department nothing: the
//     simulation's funding is 0, and its year end estimate shrinks to the months already paid.
//  4. The Income face: the pill turns the face; the tax rows with their arrows and rates; the up
//     arrow raises the residential rate by one in the simulation and in its field, the down arrow
//     lowers it again; at the game's most the up arrow greys.
//  5. Neighbor Deals' question mark opens the adviser's window with the game's help page and its
//     title; Esc puts it away and leaves the Budget up.
//  6. The tick shuts the window and the clock goes on; opened again it is on the face it was left
//     on and where it was.
//  7. Ctrl + B opens it; its Ordinances button opens the Ordinances window.
//  8. The financial adviser's question mark opens their Discuss window on the news topics, as the
//     game's does (SIMMISC 0x1001e836 posts 0x724a82da; SIMUI 0x10003c19).
// The game's words are read by table and number, never quoted.
// usage: python3 serve.py, then node tests/game-budget.mjs [page]
// Functions and values of the page itself, used inside p.evaluate (the page is one script, so they
// are its globals).
/* global BUDGET_AT, BUDGET_TEXT, budgetMoney, clock, figuresKey, knobLeft, monthWords, rowFigures, budgetOpensAt, TAX_MOST */
import { openBrowser } from './page.mjs';
const [page_ = 'SC3JS.html'] = process.argv.slice(2);
const { b, p, errs } = await openBrowser({
  viewport: { width: 1280, height: 800 },
  deviceScaleFactor: 1,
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
const middle = (c) => [c.x + c.w / 2, c.y + c.h / 2];
const click = async (win, name) => {
  const c = await control(win, name);
  await p.mouse.click(...middle(c));
  await frame();
  return c;
};
// a text of the windows' own table
const words = (table, number) =>
  p.evaluate(([t, n]) => window.sc3kui.desk.paint.art.text(t, n), [table, number]);
const budgetWords = (key) =>
  p.evaluate((k) => window.sc3kui.desk.paint.art.text('sc3stringswindow', BUDGET_TEXT[k]), key);
// the words of a label of the Budget window
const label = (name) =>
  p.evaluate((n) => {
    const win = window.sc3kui.desk.find('budget');
    const found = win && win.controls.find((c) => c.name === n);
    return found ? { text: found.text, colour: found.colour } : null;
  }, name);
const sim = (pick) => p.evaluate(pick);
const openBudgetButton = async () => {
  const bar = await piece('toolbar');
  if (!bar.controls.some((c) => c.name === 'tool8001')) {
    await click('toolbar', 'root7');
  }
  return click('toolbar', 'tool8001');
};

// ----- 1. the window -----
const button = await openBudgetButton();
let win = await piece('budget');
const desk = await p.evaluate(() => [window.sc3kui.desk.w, window.sc3kui.desk.h]);
const at = await p.evaluate(([w, h]) => budgetOpensAt(w, h), desk);
check(
  !button.disabled &&
    win &&
    win.title === (await budgetWords('title')) &&
    win.w === 500 &&
    win.h === 480 &&
    win.x === at[0] &&
    win.y === at[1],
  'the toolbar’s Budget button opens the window, 500 x 480, under the game’s title, where the film’s share of the room puts it',
  win && [button.disabled, win.title, win.x, win.y, win.w, win.h, at],
);
check(await p.evaluate(() => clock.waits()), 'the clock waits while it is up');
const pills = await p.evaluate(() => {
  const w = window.sc3kui.desk.find('budget');
  return ['expenditures', 'income'].map((n) => w.controls.find((c) => c.name === n).chosen);
});
check(
  pills[0] === true && pills[1] === false,
  'it opens on Expenditures, that pill pressed',
  pills,
);

// ----- 2. the Expenditures face -----
const date = await sim(() => window.sc3k.sim.date);
check(
  (await label('year')).text === (await budgetWords('yearBudget')).replace('%s', String(date.y)) &&
    (await label('month')).text === (await p.evaluate((d) => monthWords(d), date)) &&
    (await label('adjust1')).text === (await budgetWords('adjust')) &&
    (await label('name-education')).text === (await budgetWords('education')) &&
    (await label('name-transit')).text === (await budgetWords('transit')),
  'the year’s budget, the month, the headings and the rows’ names in the game’s words',
);
const figuresRight = await p.evaluate(() => {
  const books = window.sc3k.sim.budget();
  const win = window.sc3kui.desk.find('budget');
  const bad = [];
  for (const c of win.controls.filter((x) => /^figure-/.test(x.name))) {
    const [, key, column] = c.name.split('-');
    const value = rowFigures(books, figuresKey('expenditures', key))[Number(column)];
    if (c.text !== budgetMoney(value) || value < 0 !== (c.colour === '#ff0000')) {
      bad.push([c.name, c.text, budgetMoney(value), c.colour]);
    }
  }
  return [win.controls.filter((x) => /^figure-/.test(x.name)).length, bad];
});
check(
  figuresRight[0] === 18 && figuresRight[1].length === 0,
  'eighteen figures, each the books’ sum as the game writes money, red when paid out',
  figuresRight,
);
const knobs = await p.evaluate(() => {
  const win = window.sc3kui.desk.find('budget');
  const funding = window.sc3k.sim.funding;
  return win.controls
    .filter((c) => /^slider-/.test(c.name))
    .map((c) => [c.name, c.value === funding[c.name.slice(7)]]);
});
check(
  knobs.length === 6 && knobs.every(([, ok]) => ok),
  'six sliders, each at its department’s funding',
  knobs,
);
check(
  (await label('foot-endFunds')).text ===
    (await p.evaluate(() => {
      const books = window.sc3k.sim.budget();
      return budgetMoney(books.endFunds);
    })),
  'the foot’s end of year funds are the funds and the year’s cash flow',
);

// ----- 3. a slider -----
const educationBefore = await sim(() => window.sc3k.sim.budget().estimate.spend.education);
const knobAt = await p.evaluate(() => {
  const win = window.sc3kui.desk.find('budget');
  const slider = win.controls.find((c) => c.name === 'slider-education');
  return [win.x + knobLeft(slider.value) + 9, win.y + slider.y + 10, win.x + BUDGET_AT.slider.left];
});
await p.mouse.move(knobAt[0], knobAt[1]);
await p.mouse.down();
await p.mouse.move(knobAt[2] - 30, knobAt[1], { steps: 8 });
await p.mouse.up();
await frame();
const after = await sim(() => [
  window.sc3k.sim.funding.education,
  window.sc3k.sim.budget().estimate.spend.education,
]);
const shown = await label('figure-education-1');
check(
  after[0] === 0 &&
    after[1] < educationBefore &&
    shown.text === (await p.evaluate((v) => budgetMoney(-v), after[1])),
  'Education’s knob dragged to the left end: no funding in the simulation, a smaller estimate, and the window shows it',
  [after, educationBefore, shown],
);

// ----- 4. the Income face -----
await click('budget', 'income');
win = await piece('budget');
check(
  (await label('name-business')).text === (await budgetWords('business')) &&
    (await label('name-r')).text === (await budgetWords('r')) &&
    (await label('toDate1')) !== null &&
    !win.controls.some((c) => /^slider-/.test(c.name)),
  'the Income pill turns the face: business deals, the tax rows, no sliders',
);
const rate0 = await sim(() => window.sc3k.sim.taxRates.r);
await click('budget', 'up-r');
const rate1 = await sim(() => window.sc3k.sim.taxRates.r);
check(
  rate1 === Math.min(rate0 + 1, 20) && (await label('rate-r')).text === String(rate1),
  'the up arrow raises the residential rate by one, in the simulation and its field',
  [rate0, rate1, await label('rate-r')],
);
await click('budget', 'down-r');
check((await sim(() => window.sc3k.sim.taxRates.r)) === rate0, 'the down arrow lowers it again');
await p.evaluate(() => window.sc3k.sim.setTax('c', TAX_MOST));
await click('budget', 'down-c');
await click('budget', 'up-c');
check(
  (await sim(() => window.sc3k.sim.taxRates.c)) === 20 &&
    (await control('budget', 'up-c')).disabled,
  'at the game’s most the up arrow is grey',
);

// ----- 5. a help page -----
await click('budget', 'ask-deals');
const adviser = (await tree()).find(
  (w) => w.name !== 'budget' && w.name !== 'toolbar' && /advis/i.test(w.name),
);
const helpTitle = await words('sc3stringsadvisorhelptitles', 0xbbc);
const shownWords = await p.evaluate(() =>
  JSON.stringify(window.sc3kui.desk.windows.at(-1).controls.map((c) => c.text || '')),
);
check(
  !!adviser && shownWords.includes(helpTitle.trim().slice(0, 12)),
  'Neighbor Deals’ question mark opens the adviser’s window with the game’s help title',
  [adviser && adviser.name, helpTitle],
);
await p.keyboard.press('Escape');
await frame();
check(
  !(await tree()).some((w) => w === adviser || (adviser && w.name === adviser.name)) &&
    !!(await piece('budget')),
  'Esc puts it away and leaves the Budget up',
);

// ----- 6. the tick -----
const place = [(await piece('budget')).x, (await piece('budget')).y];
await click('budget', 'ok');
check(
  !(await piece('budget')) && !(await p.evaluate(() => clock.waits())),
  'the tick shuts the window and the clock goes on',
);
await openBudgetButton();
win = await piece('budget');
check(
  win &&
    win.controls.find((c) => c.name === 'income').chosen &&
    win.x === place[0] &&
    win.y === place[1],
  'opened again it is on the Income face where it was',
  win && [win.x, win.y, place],
);

// ----- 7. Ctrl + B and the Ordinances button -----
await click('budget', 'ok');
await p.keyboard.down('Control');
await p.keyboard.press('KeyB');
await p.keyboard.up('Control');
await frame();
check(!!(await piece('budget')), 'Ctrl + B opens it, as the game’s key list and SIMSPR say');
const opens = await control('budget', 'opens-ordinances');
await click('budget', 'opens-ordinances');
check(
  !opens.disabled && !!(await piece('ordinances')),
  'its Ordinances button opens the Ordinances window, as the toolbar’s button does',
  opens,
);

// ----- 8. the financial adviser's question mark -----
if (!(await piece('budget'))) {
  await openBudgetButton();
}
await click('budget', 'ask-finance');
const discuss = await p.evaluate(() => {
  const win = window.sc3kui.desk.find('discuss');
  return win ? { mode: win.mode, adviser: win.adviser } : null;
});
check(
  discuss && discuss.mode === 'news' && discuss.adviser === 'finance',
  'the financial adviser’s question mark opens their Discuss window on the news topics',
  discuss,
);
check(errs.length === 0, 'no errors on the page', errs);
await b.close();
console.log(fails ? fails + ' failed' : 'all passed');
process.exit(fails ? 1 : 0);
