// The budget's sums of money after a city is opened (gap piece 7; city/budget-sums.js,
// docs/ui/BUDGET-NOTES.md):
//  1. In every saved city the record reads whole: each row's year so far is what its months ended
//     this year add up to, as the game keeps them (January in the first slot), and the year so far
//     of income and of expense is the game's sum of the rows.
//  2. A city opened shows the year so far it was saved with: the Budget's books are the file's
//     year sums, over the months ended this year, so the year's estimate takes the month under way
//     and those after it, as the game's does.
//  3. A month's turn puts the month just ended in its slot and keeps every row's year with the
//     books; a city saved and opened again shows the same year so far; the year's end puts the
//     years at nothing and keeps December's slot; the departments' cost of this month is kept.
// usage: node checks/checkbudgetsums.mjs [game folder]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { dateOf } from '../src/city/calendar.js';
import { City } from '../src/city/city.js';
import { Editor } from '../src/edit/editor.js';
import { RCI } from '../src/sim/rules.js';
import { DEPARTMENTS } from '../src/sim/services/services.js';
import { Sim, expense, income } from '../src/sim/sim.js';
import { loadAssets } from './render-node.mjs';
import { checker, cityFiles } from './kit.mjs';

const GAME = fileURLToPath(new URL('../game', import.meta.url));
const root = process.argv[2] || GAME;
let failures = 0;
const check = checker('columns', () => failures++);
const files = cityFiles(path.join(root, 'Cities'), /\.sc3$/i);
const readCity = (file) => new City(new Uint8Array(fs.readFileSync(file)));
const assets = loadAssets(root);
const simOf = (city) => {
  assets.use(city.sets);
  return new Sim(city, new Editor(city, assets), { invented: true, seed: 5 });
};
const name = (file) => path.basename(file);
// every row of the record, by a name
const rowsOf = (sums) => [
  ...RCI.map((k) => ['tax ' + k, sums.tax[k]]),
  ...DEPARTMENTS.map(([dept]) => [dept, sums.spend[dept]]),
  ['ordinance cost', sums.ordinanceCost],
  ['ordinance income', sums.ordinanceIncome],
  ['relief', sums.relief],
  ['fares', sums.fares],
  ['deals cost', sums.dealsCost],
  ['deals income', sums.dealsIncome],
  ['business', sums.business],
];

// ----- 1. the record of every saved city -----
const bad = [];
let read = 0;
let rows = 0;
for (const file of files) {
  const city = readCity(file);
  const sums = city.budgetSums;
  if (!sums) {
    bad.push(name(file) + ': no sums');
    continue;
  }
  read++;
  const ended = dateOf(city.day).m - 1;
  for (const [what, row] of rowsOf(sums)) {
    const sum = row.months.slice(0, ended).reduce((a, b) => a + b, 0);
    if (sum !== row.year) {
      bad.push(name(file) + ' ' + what + ': year ' + row.year + ' months ' + sum);
    } else if (row.year) {
      rows++;
    }
  }
}
check(
  bad.length === 0 && read === files.length && rows > 50,
  'every saved city’s rows: the year so far is the months ended this year, January first',
  bad,
);

// ----- 2. a city opened shows its year so far -----
const opened = [];
let shown = 0;
for (const file of files) {
  const city = readCity(file);
  const sums = city.budgetSums;
  const sim = simOf(city);
  const b = sim.budget();
  const t = b.toDate;
  const want = {
    months: dateOf(city.day).m - 1,
    income:
      RCI.reduce((a, k) => a + sums.tax[k].year, 0) +
      sums.fares.year +
      sums.ordinanceIncome.year +
      sums.dealsIncome.year +
      sums.business.year +
      sums.relief.year,
    expense:
      DEPARTMENTS.reduce((a, [dept]) => a + sums.spend[dept].year, 0) +
      sums.ordinanceCost.year +
      sums.dealsCost.year +
      city.loans.year,
  };
  const got = { months: t.months, income: Math.round(income(t)), expense: Math.round(expense(t)) };
  const estimateLeft = 12 - t.months;
  const taxEstimate = t.tax.r + sim.monthly.tax.r * estimateLeft;
  if (
    JSON.stringify(got) !== JSON.stringify(want) ||
    Math.abs(b.estimate.tax.r - taxEstimate) > 1e-6
  ) {
    opened.push(name(file) + ' ' + JSON.stringify({ got, want }));
  } else if (want.income || want.expense) {
    shown++;
  }
}
check(
  opened.length === 0 && shown >= files.length - 3,
  'a city opened: the Budget’s year so far is the file’s, over the months ended, the estimate taking the month under way and those after it',
  opened,
);

// ----- 3. kept as the months turn, saved and opened again -----
const london = files.find((f) => name(f).startsWith('London'));
const city = readCity(london);
const sim = simOf(city);
const sums = city.budgetSums;
const slotOf = (m) => (m === 1 ? 12 : m - 1) - 1;
let turned = null;
for (let n = 0; n < 40 && !turned; n++) {
  if (sim.step().month) {
    turned = sim.date;
  }
}
const slot = slotOf(turned.m);
const books = sim.books;
const kept =
  RCI.every(
    (k) =>
      sums.tax[k].year === Math.round(books.tax[k]) &&
      sums.tax[k].months[slot] === Math.round(sim.monthly.tax[k]),
  ) &&
  DEPARTMENTS.every(
    ([dept]) =>
      sums.spend[dept].year === Math.round(books.spend[dept]) &&
      sums.now[dept] === Math.round(sim.monthly.spend[dept]),
  ) &&
  sums.fares.year === Math.round(books.fares) &&
  sums.ordinanceCost.year === Math.round(books.ordinances.cost) &&
  sums.dealsCost.year === Math.round(books.deals.cost) &&
  books.months === turned.m - 1;
const again = simOf(new City(city.toFile()));
const before = sim.budget().toDate;
const after = again.budget().toDate;
const same =
  after.months === before.months &&
  Math.abs(income(after) - income(before)) < 20 &&
  Math.abs(expense(after) - expense(before)) < 20;
// on to the year's end
let newYear = false;
for (let n = 0; n < 400 && !newYear; n++) {
  const out = sim.step();
  newYear = !!out.year;
}
const zeroed = rowsOf(sums).every(([, row]) => row.year === 0);
const december = sums.tax.r.months[11] !== 0;
check(
  kept && same && newYear && zeroed && december,
  'a month’s turn keeps the slot just ended and every year with the books; saved and opened again, the same year so far; the year’s end puts the years at nothing and keeps December',
  { slot, kept, same, newYear, zeroed, december, before: income(before), after: income(after) },
);

console.log('saved cities', read, '| rows with a year so far', rows, '| shown', shown);
console.log(failures ? failures + ' FAILED' : 'all passed');
process.exit(failures ? 1 : 0);
