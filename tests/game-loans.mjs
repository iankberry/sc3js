// The Loans and Business Deals windows of the game page (game/city-hall/loan-window.js,
// game/city-hall/business-window.js; docs/ui/LOANS-NOTES.md), on Berlin, at device
// scale 2 with the pointer between pixels.
//  1. The Budget's Loans button is live (Berlin's file keeps a loans record) and opens the Loans
//     window over the Budget, 360 x 400 in the middle of the screen, under the game's title; the
//     Budget cannot be reached while it is up; the clock waits.
//  2. With no loans: the four headings, an empty table, $0 borrowed (black), the limit of
//     $250,000, the field at 5000 with its down arrow grey, Accept Loan live.
//  3. The up arrow makes it 10000; Accept Loan takes out a loan of $10,000 in the simulation: the
//     funds rise by it, a row shows the month and year it matures, $12,000 in all and owed (red)
//     and $0 paid, and $10,000 is borrowed (red).
//  4. Ten loans in all reach the limit: the field gives way to the game's words for it and Accept
//     Loan greys.
//  5. The window is drawn the same as one drawn from scratch; the tick puts it away and the
//     Budget's Loans row then has the year's payments to come.
//  6. The question mark opens the adviser's window with the game's help page on loans.
//  7. The Income face's Business Deals button opens the Business Deals window, 328 x 196, with
//     the game's words; a named row for each of Berlin's deal buildings (a prison and a toxic waste
//     plant) and a total that is the month's business income; its tick puts it away.
// The game's words are read by table and number, never quoted.
// usage: python3 serve.py, then node tests/game-loans.mjs [page]
/* global LOAN_TEXT, BUSINESS_TEXT, loanOpensAt, clock, openBudget, openLoans, businessNowRows, businessName */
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
// the pointer a quarter of a pixel off the middle, as a Retina screen gives it
const middle = (c) => [c.x + Math.floor(c.w / 2) + 0.25, c.y + Math.floor(c.h / 2) + 0.25];
const click = async (win, name) => {
  const c = await control(win, name);
  await p.mouse.click(...middle(c));
  await frame();
  return c;
};
const words = (table, number) =>
  p.evaluate(([t, n]) => window.sc3kui.desk.paint.art.text(t, n), [table, number]);
const loanWords = (key, k) =>
  p.evaluate(
    ([key, k]) =>
      window.sc3kui.desk.paint.art.text(
        'sc3stringswindow',
        k === undefined ? LOAN_TEXT[key] : LOAN_TEXT[key][k],
      ),
    [key, k],
  );
// the words of the labels of a window whose names start with `name`, joined
const said = (win, name) =>
  p.evaluate(
    ([w, n]) => {
      const found = window.sc3kui.desk.find(w);
      return found.controls
        .filter(
          (c) => c.name === n || (c.name.startsWith(n) && /^\d+$/.test(c.name.slice(n.length))),
        )
        .map((c) => c.text)
        .join(' ');
    },
    [win, name],
  );
const colourOf = (win, name) =>
  p.evaluate(
    ([w, n]) => window.sc3kui.desk.find(w).controls.find((c) => c.name === n).colour,
    [win, name],
  );
const sim = (pick, arg) => p.evaluate(pick, arg);
const openBudget_ = async (face) => {
  await p.evaluate((f) => openBudget(f), face);
  await frame();
};

// ----- 1. the window -----
await openBudget_('expenditures');
const opens = await click('budget', 'opens-loans');
const win = await piece('loans');
const desk = await p.evaluate(() => [window.sc3kui.desk.w, window.sc3kui.desk.h]);
const at = await p.evaluate(([w, h]) => loanOpensAt(w, h), desk);
check(
  !opens.disabled &&
    win &&
    win.w === 360 &&
    win.h === 400 &&
    win.x === at[0] &&
    win.y === at[1] &&
    win.title === (await loanWords('title')),
  'the Budget’s Loans button opens the Loans window, 360 x 400, in the middle of the screen, under the game’s title',
  win && [opens.disabled, win.x, win.y, win.w, win.h, at, win.title],
);
const covered = await p.evaluate(() => {
  const d = window.sc3kui.desk;
  const budget = d.find('budget');
  return d.windowAt(budget.x + 10, budget.y + budget.h - 10);
});
check(covered === null, 'the Budget cannot be reached while it is up', covered);
check(await p.evaluate(() => clock.waits()), 'the clock waits');

// ----- 2. no loans -----
const heads = [];
for (let k = 0; k < 4; k++) {
  heads.push(
    (await said('loans', 'head' + k)) === (await loanWords('heads', k)).replace(/\s+/g, ' ') ||
      (await said('loans', 'head' + k)),
  );
}
const field = await control('loans', 'amount');
check(
  heads.every((h) => h === true) &&
    win.controls.filter((c) => c.name.startsWith('loan-')).length === 0 &&
    (await said('loans', 'borrowed')) === (await loanWords('borrowed')) &&
    (await said('loans', 'borrowedSum')) === '$0' &&
    (await colourOf('loans', 'borrowedSum')) === '#000000' &&
    (await said('loans', 'limitSum')) === '$250,000' &&
    field.value === '5000' &&
    !field.hidden &&
    !(await control('loans', 'accept')).disabled,
  'no loans: the headings, an empty table, $0 borrowed in black, the limit, 5000 in the field and Accept Loan live',
  [heads, field],
);

// ----- 3. a loan -----
const funds = await sim(() => window.sc3k.city.funds);
const date = await sim(() => window.sc3k.sim.date);
// the up arrow is the field's top left corner
await p.mouse.click(field.x + 5.25, field.y + 4.25);
await frame();
check((await control('loans', 'amount')).value === '10000', 'the up arrow makes it 10000');
await click('loans', 'accept');
const after = await sim(() => ({
  funds: window.sc3k.city.funds,
  loans: window.sc3k.sim.loanBook().list,
}));
const row = await p.evaluate(() =>
  [0, 1, 2, 3].map((k) => {
    const c = window.sc3kui.desk.find('loans').controls.find((c) => c.name === 'loan-0-' + k);
    return c && [c.text, c.colour];
  }),
);
check(
  after.funds === funds + 10000 &&
    after.loans.length === 1 &&
    row[0][0] === date.m + '/' + (date.y + 10) &&
    row[1][0] === '$12,000' &&
    row[2][0] === '$12,000' &&
    row[2][1] === '#ff0000' &&
    row[3][0] === '$0' &&
    (await said('loans', 'borrowedSum')) === '$10,000' &&
    (await colourOf('loans', 'borrowedSum')) === '#ff0000',
  'Accept Loan takes out $10,000: the funds rise by it, the row shows when it matures, $12,000 in all and owed, $0 paid; $10,000 borrowed in red',
  [after, row],
);

// ----- 4. the limit -----
for (let k = 0; k < 9; k++) {
  await click('loans', 'accept');
}
const full = await p.evaluate(() => {
  const f = (n) => window.sc3kui.desk.find('loans').controls.find((c) => c.name === n);
  return { amountHidden: !!f('amount').hidden, acceptOff: !!f('accept').disabled };
});
check(
  (await sim(() => window.sc3k.sim.loanBook().list.length)) === 10 &&
    full.amountHidden &&
    (await said('loans', 'atLimit')) === (await loanWords('atLimit')) &&
    full.acceptOff,
  'ten loans: the field gives way to the game’s words for the limit, and Accept Loan greys',
);

// ----- 5. drawn from scratch; the tick -----
const area = () =>
  p.evaluate(() => {
    const w = window.sc3kui.desk.find('loans');
    const c = document.getElementById('view');
    const ratio = c.width / c.clientWidth;
    const d = c
      .getContext('2d')
      .getImageData(w.x * ratio, w.y * ratio, w.w * ratio, w.h * ratio).data;
    let sum = 0;
    for (let i = 0; i < d.length; i += 1) {
      sum = (sum * 31 + d[i]) >>> 0;
    }
    return sum;
  });
await p.mouse.move(20.25, 20.25);
await frame();
const drawn = await area();
await p.evaluate(() => {
  const d = window.sc3kui.desk;
  const w = d.find('loans');
  d.close(w);
  d.open(w, w.x, w.y);
  openLoans();
});
await frame();
check(drawn === (await area()), 'the window is drawn the same as one drawn from scratch');

// ----- 6. the question mark -----
await click('loans', 'ask');
const adviser = await piece('adviser');
const helpTitle = await words('sc3stringsadvisorhelptitles', 0xbbe);
check(
  !!adviser && JSON.stringify(adviser).includes(helpTitle.slice(0, 12)),
  'the question mark opens the adviser’s window with the game’s help page on loans',
  adviser && adviser.name,
);
await p.evaluate(() => window.sc3kui.desk.close(window.sc3kui.desk.find('adviser')));
await frame();
await click('loans', 'ok');
const rowAfter = await p.evaluate(() => {
  const w = window.sc3kui.desk.find('budget');
  return w.controls.find((c) => c.name === 'figure-loans-1').text;
});
const year = await sim(() => window.sc3k.sim.budget().estimate.loans);
check(
  !(await piece('loans')) && year > 0 && rowAfter === budgetMoneyText(-year),
  'the tick puts it away; the Budget’s Loans row then has the year’s payments to come',
  [rowAfter, year],
);
function budgetMoneyText(n) {
  const r = Math.round(n) || 0;
  return (r < 0 ? '-$' : '$') + Math.abs(r).toLocaleString('en-US');
}

// ----- 7. Business Deals -----
await openBudget_('income');
const bizButton = await click('budget', 'opens-business');
const biz = await piece('business');
const bizWords = (key) =>
  p.evaluate((k) => window.sc3kui.desk.paint.art.text('sc3stringswindow', BUSINESS_TEXT[k]), key);
const bizNow = await p.evaluate(() => {
  const { rows, total } = businessNowRows();
  const list = window.sc3kui.desk.find('business').controls.find((c) => c.name === 'list');
  return {
    rows: rows.length,
    shown: list.rows.length,
    names: list.rows.map((r) => businessName(r.id)),
    total,
    totalText: '+$' + total.toLocaleString('en-US'),
    income: window.sc3k.sim.businessIncome(),
  };
});
check(
  !bizButton.disabled &&
    biz &&
    biz.w === 328 &&
    biz.h === 196 &&
    biz.title === (await bizWords('title')) &&
    (await said('business', 'current')) === (await bizWords('current')) &&
    (await said('business', 'monthly')) === (await bizWords('monthly')) &&
    (await said('business', 'total')) === (await bizWords('total')) + ' ' + bizNow.totalText &&
    bizNow.total === bizNow.income &&
    bizNow.rows > 0 &&
    bizNow.names.every((name) => name.length > 0),
  'the Income face’s Business Deals button opens the window, 328 x 196, in the game’s words; a row for each of Berlin’s deal buildings, named, and a total that is the month’s business income',
  biz && [biz.w, biz.h, biz.title, await said('business', 'total'), bizNow],
);
await click('business', 'ok');
check(!(await piece('business')) && !!(await piece('budget')), 'its tick puts it away');
check(errs.length === 0, 'no errors on the page', errs);
await b.close();
console.log(fails ? fails + ' failed' : 'all passed');
process.exit(fails ? 1 : 0);
