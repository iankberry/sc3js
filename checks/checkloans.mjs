// The game's loans and the Loans and Business Deals windows without a browser
// (sim/city-hall/loans.js, city/city.js loans, game/city-hall/loan-layout.js,
// game/city-hall/business-layout.js; docs/ui/LOANS-NOTES.md, docs/ui/LOANS-NOTES.md).
//  1. The saved loans: the four cities with loans keep ten each where the game's record puts
//     them (the number at the record's 1253rd byte, 25 bytes a loan, then the year's payments, the
//     months' and what is borrowed), each loan's sums agreeing (total = monthly x 120, owed + paid
//     = total, borrowed = the loans' amounts); a city written unchanged is the same bytes; with a
//     loan less it is 25 bytes shorter and reads back with the rest whole.
//  2. The rules (IssueBond, SIMMISC 0x10009150): a loan is rounded down to a step of $5,000 and
//     refused for nothing, over $25,000, past the limit of $250,000 or with ten out; a loan of
//     $25,000 pays $250 a month, $30,000 in all, matures ten years on in the month it was taken out
//     and puts its money in the funds at once.
//  3. The months: each loan pays its monthly sum off what it owes, into the year's books, the
//     Budget's Loans row and the record's month; a loan with nothing owed is done and leaves
//     what is borrowed, and the next one is passed over that month (the game's loop); the
//     window's figures follow; saved and read back the loans are as they were.
//  4. The Loans window's layout: four columns of 88 from x 4, the table from 6,73 with ten rows of
//     18 from 74 and three white bands of 35, as the manual's picture of the window has them.
//  5. The Business Deals window: its rows are the deal buildings that stand, each with what it
//     brings in a month, nothing while it does not work; the total is the month's business income
//     in the simulation's books; the words are in the game's table.  The castle is no row, and the
//     four deals come in the Budget adviser's order (SIMADV.DLL 0x10006383).
// usage: node checks/checkloans.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { City } from '../src/city/city.js';
import { Editor } from '../src/edit/editor.js';
import { parseTextTable } from '../src/formats/text-table.js';
import {
  BUSINESS_AT,
  BUSINESS_OWN_WORDS,
  businessMoney,
  businessRows,
  placeOf,
  plateButton,
} from '../src/game/city-hall/business-layout.js';
import { budgetMoney, rowFigures } from '../src/game/city-hall/budget-layout.js';
import {
  LOAN_AT,
  LOAN_OWN_WORDS,
  loanBands,
  loanCells,
  loanCellsAt,
  loanColumn,
  loanColumnAt,
  loanTable,
} from '../src/game/city-hall/loan-layout.js';
import { Sim } from '../src/sim/sim.js';
import { loadAssets } from './render-node.mjs';
import { checker, cityFiles } from './kit.mjs';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
const root = process.argv[2] || GAME;
let failures = 0;
const check = checker('columns', () => failures++);
const files = cityFiles(path.join(root, 'Cities'), /\.(sc3|st3|snr)$/i);
const named = (word) => files.find((f) => path.basename(f).startsWith(word) && /\.sc3$/i.test(f));
const readCity = (file) => new City(new Uint8Array(fs.readFileSync(file)));

// 1. the saved loans
{
  const withLoans = [];
  let sound = true;
  let bad = null;
  for (const file of files) {
    const city = readCity(file);
    const book = city.loans;
    if (!book || !book.list.length) {
      continue;
    }
    withLoans.push(path.basename(file, '.sc3') + ' ' + book.list.length);
    const amounts = book.list.reduce((sum, loan) => sum + loan.amount, 0);
    for (const loan of book.list) {
      if (
        loan.total !== loan.monthly * 120 ||
        loan.owed + loan.paid !== loan.total ||
        loan.monthly !== loan.amount / 100 ||
        loan.month < 1 ||
        loan.month > 12
      ) {
        sound = false;
        bad = [path.basename(file), loan];
      }
    }
    if (amounts !== book.borrowed) {
      sound = false;
      bad = [path.basename(file), amounts, book.borrowed];
    }
  }
  check(
    withLoans.length === 4 && withLoans.every((w) => w.endsWith(' 10')),
    'four of the game’s cities keep loans, ten each',
    withLoans,
  );
  check(sound, 'each saved loan’s sums agree: total, owed and paid, borrowed', bad);
  const london = readCity(named('London'));
  const loan = london.loans.list[0];
  check(
    loan.month === 11 &&
      loan.year === 2000 &&
      loan.amount === 25000 &&
      london.loans.year === 10000 &&
      london.loans.months.join() === '2500,2500,2500,2500,0,0,0,0,0,0,2500,2500',
    'London: ten loans of $25,000 from November 1990, $10,000 paid this year, $2,500 in each month since',
    [loan, london.loans.year, london.loans.months],
  );
  const same = london.serialize();
  check(
    same.length === london.raw.length && same.every((v, i) => v === london.raw[i]),
    'London written with its loans unchanged is the same bytes',
  );
  london.loans.list.pop();
  london.loans.borrowed -= 25000;
  const again = new City(london.toFile());
  check(
    again.raw.length === london.raw.length - 25 &&
      again.loans.list.length === 9 &&
      again.loans.borrowed === 225000 &&
      again.directory !== null &&
      again.funds === london.funds &&
      again.buildings.length === london.buildings.length &&
      JSON.stringify(again.taxRates) === JSON.stringify(london.taxRates),
    'with a loan less London is 25 bytes shorter and reads back whole, its list of records too',
    [again.raw.length - london.raw.length, again.loans && again.loans.list.length],
  );
}

// 2 and 3. the rules and the months, on Berlin (no loans)
const assets = loadAssets(root);
const city = readCity(named('Berlin'));
assets.use(city.sets);
const sim = new Sim(city, new Editor(city, assets), { invented: true, seed: 5 });
{
  const funds = city.funds;
  check(
    sim.loanLimit() === 250000 && sim.mayBorrow() && city.loans.list.length === 0,
    'Berlin keeps no loans; the limit is $250,000',
    [sim.loanLimit(), sim.mayBorrow()],
  );
  const refused = [0, 4999, 30000].map((amount) => sim.issueLoan(amount));
  check(
    refused.every((loan) => loan === null) && city.funds === funds,
    'nothing, under a step and over $25,000 are refused',
    refused,
  );
  const date = { ...sim.date };
  const first = sim.issueLoan(27500);
  check(
    first &&
      first.amount === 25000 &&
      first.monthly === 250 &&
      first.total === 30000 &&
      first.owed === 30000 &&
      first.paid === 0 &&
      first.month === date.m &&
      first.year === date.y + 10 &&
      city.funds === funds + 25000 &&
      sim.borrowed() === 25000,
    'a loan of $27,500 is $25,000 at $250 a month, $30,000 in all, maturing ten years on; the money is in the funds',
    first,
  );
  for (let k = 0; k < 9; k++) {
    sim.issueLoan(25000);
  }
  check(
    city.loans.list.length === 10 &&
      sim.borrowed() === 250000 &&
      !sim.mayBorrow() &&
      sim.issueLoan(5000) === null,
    'ten loans reach the limit: no more are given',
    [city.loans.list.length, sim.borrowed()],
  );
  // back to two loans, for the months
  city.loans.list.length = 2;
  city.loans.borrowed = 50000;
  check(
    sim.issueLoan(25000) && sim.borrowed() === 75000 && sim.issueLoan(5000).monthly === 50,
    'a loan of $5,000 pays $50 a month',
  );
  city.loans.list.length = 3;
  city.loans.borrowed = 75000;
  const before = sim.budget();
  const steps = [];
  for (let n = 0; n < 400 && steps.length < 2; n++) {
    if (sim.step().month) {
      steps.push({ ...sim.date });
    }
  }
  const month = steps[1].m === 1 ? 12 : steps[1].m - 1;
  check(
    city.loans.list.every((loan) => loan.paid === 500 && loan.owed === 29500) &&
      city.loans.months[month - 1] === 750 &&
      sim.books.loans >= 1500,
    'two months on, each loan has paid $500; the month’s $750 is in the record and the year’s books',
    [city.loans.list, city.loans.months, sim.books.loans],
  );
  const [soFar, year] = rowFigures(sim.budget(), 'loans');
  check(
    soFar === -sim.books.loans &&
      year === -(sim.books.loans + 750 * (12 - sim.books.months)) &&
      before.estimate.loans > 0,
    'the Budget’s Loans row: what was paid this year, and the year at $750 a month',
    [soFar, year, sim.books.months],
  );
  // a loan with one payment left is done at the next month, and the one after it is passed over
  city.loans.list[0].owed = 250;
  city.loans.list[0].paid = 29750;
  const [skippedBefore, lastBefore] = [city.loans.list[1].paid, city.loans.list[2].paid];
  for (let n = 0, months = 0; n < 400 && months < 1; n++) {
    if (sim.step().month) {
      months++;
    }
  }
  check(
    city.loans.list.length === 2 &&
      sim.borrowed() === 50000 &&
      city.loans.list[0].paid === skippedBefore &&
      city.loans.list[1].paid === lastBefore + 250,
    'a loan paid off is done and leaves what is borrowed; the next one pays nothing that month (the game’s loop)',
    [city.loans.list, sim.borrowed()],
  );
  const read = new City(city.toFile());
  check(
    JSON.stringify(read.loans) === JSON.stringify(city.loans),
    'saved and read back, the loans are as they were',
    read.loans,
  );
}

// 4. the Loans window's layout
{
  const table = loanTable(10);
  const bands = loanBands(10);
  check(
    loanColumn() === 88 &&
      [0, 1, 2, 3].map(loanColumnAt).join() === '4,92,180,268' &&
      table.join() === '6,73,348,181' &&
      bands.map((band) => band.join()).join(' ') === '7,74,346,35 7,146,346,35 7,218,346,35',
    'the columns, the table and its white bands as on the manual’s picture (page 91)',
    [table, bands],
  );
  const cells = loanCells(
    { month: 7, year: 2057, total: 30000, owed: 30000, paid: 0, monthly: 250 },
    budgetMoney,
  );
  check(
    cells.map(([text]) => text).join(' ') === '7/2057 $30,000 $30,000 $0' &&
      cells[2][1] === '#ff0000',
    'a row as the manual’s picture writes it: 7/2057, $30,000, $30,000 (owed, in red), $0',
    cells,
  );
  const lefts = loanCellsAt([[50, 40], [60], [], [20]]);
  check(
    lefts.join() === '23,106,224,302',
    'each column’s figures start where the widest is in the middle of it',
    lefts,
  );
  check(
    LOAN_AT.w === 360 && LOAN_AT.h === 400 && LOAN_AT.right - LOAN_AT.left === 352,
    'the window is 360 x 400',
  );
}

// 5. the Business Deals window
{
  const deals = [...sim.rewards.values()].filter((item) => item.deal);
  const casino = deals.find((item) => item.amount > 0);
  const standing = [
    { fam: casino.fam, id: casino.id },
    { fam: 1, id: 1 },
  ];
  const off = businessRows(deals, () => false, standing);
  const on = businessRows(deals, () => true, standing);
  check(
    off.rows.length === 1 &&
      off.total === 0 &&
      on.total === casino.amount &&
      businessMoney(on.total, budgetMoney) === '+$' + casino.amount.toLocaleString('en-US') &&
      businessMoney(0, budgetMoney) === '$0',
    'a deal building that stands is a row: its sum while at work, nothing while not, a plus before a sum',
    [off, on],
  );
  // the castle is a deal building of the planner's list alone: the game's window lists the Budget
  // adviser's four deals (SIMADV 0x10006383), in that list's order, and never the castle
  const castle = deals.find((item) => item.fam === 19999);
  const four = deals.filter((item) => item.offered).sort((a, b) => a.listed - b.listed);
  const allFour = businessRows(
    deals,
    () => true,
    [...deals].reverse().map((item) => ({ fam: item.fam, id: item.fam })),
  );
  check(
    castle &&
      !castle.offered &&
      four.map((item) => item.fam).join() === '19003,19004,19001,19002' &&
      allFour.rows.map((row) => row.fam).join() === '19003,19004,19001,19002',
    'the castle is no row; the four deals in the Budget adviser’s order (Casino, Prison, Toxic, MegaMall)',
    [castle, allFour.rows],
  );
  const moscow = readCity(named('Moscow'));
  assets.use(moscow.sets);
  const msim = new Sim(moscow, new Editor(moscow, assets), { invented: true, seed: 5 });
  const mdeals = [...msim.rewards.values()].filter((item) => item.deal);
  const rows = businessRows(
    mdeals,
    (item) => msim.dealPays(item),
    moscow.buildings.filter((b) => msim.standing(b.fam)),
  );
  check(
    rows.rows.length === 2 && rows.total === msim.businessIncome() && rows.total > 0,
    'Moscow: two deal buildings at work, their total the month’s business income',
    [rows, msim.businessIncome()],
  );
  check(
    placeOf(0).join() === '0,0' &&
      placeOf(6).join() === '2,0' &&
      placeOf(2).join() === '0,2' &&
      placeOf(5).join() === '1,2',
    'the code’s places of words: 0 top left, 6 top right, 2 bottom left, 5 bottom middle',
  );
  check(
    plateButton(BUSINESS_AT.askPlate, 36, 24).join() === '90,160' &&
      plateButton(BUSINESS_AT.tickPlate, 42, 32).join() === '272,156' &&
      BUSINESS_AT.tickPlate[0] + BUSINESS_AT.plate[0] <= BUSINESS_AT.w &&
      BUSINESS_AT.tickPlate[1] + BUSINESS_AT.plate[1] <= BUSINESS_AT.h,
    'the question mark and the tick in the middle of their plates, inside the window',
  );
}

// the words
{
  const table = parseTextTable(
    new Uint8Array(fs.readFileSync(path.join(root, 'Apps/Res/Text/ENGLISH/SC3StringsWindow.IXF'))),
  );
  const missing = Object.entries({ ...LOAN_OWN_WORDS, ...BUSINESS_OWN_WORDS }).filter(
    ([number, words]) => table.get(+number) !== words,
  );
  check(
    missing.length === 0,
    'every word of the two windows is the game’s own, by its number',
    missing,
  );
}
console.log(failures ? failures + ' failed' : 'all passed');
process.exit(failures ? 1 : 0);
