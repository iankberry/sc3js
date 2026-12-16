// The game's Budget window without a browser (game/city-hall/budget-layout.js;
// docs/ui/BUDGET-NOTES.md).
//  1. The layout: every part inside the window; the rows inside the table's plate, the names in
//     their hole and the figure fields in theirs; every button, slider, arrow and rate field in
//     the gap between them or in the column at the right, none on another; the foot's fields and
//     words, the financial adviser's plate and the tick inside the window.
//  2. The slider as SIMUI lays it out (0x1001b184): the knob 2 in at nothing and 2 short of the
//     end at the most; at 100 and 120 percent where the film has it (Longplay #1, part 1 and
//     part 13); the marker at 100 percent where the film has it; a knob dragged to where a
//     funding puts it reads a funding that puts it there again.
//  3. The words: every text the window shows is in the game's table of window words, the three
//     help pages and their titles in the advisers' help tables; the rows are the departments the
//     simulation pays and the kinds of zone it taxes, with the slots their advisers file under.
//  4. The figures on a running city: money written as the game writes it; each face's rows add
//     up to the foot's income or expense, for the year so far and the whole year; the cash flows
//     and the end of year funds follow from them; a funding and a tax rate set through the sim
//     are what the window's books then say.
// usage: node checks/checkbudget.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { City } from '../src/city/city.js';
import { Editor } from '../src/edit/editor.js';
import { parseTextTable } from '../src/formats/text-table.js';
import {
  ARROWS_WIDE,
  ARROW_TALL,
  BUDGET_AT,
  BUDGET_DEPARTMENTS,
  BUDGET_ROWS,
  BUDGET_TAXES,
  BUDGET_TEXT,
  BUTTON_TALL,
  BUTTON_WIDE,
  FOOT_LINES,
  KNOB_TALL,
  KNOB_WIDE,
  budgetMoney,
  budgetOpensAt,
  figuresKey,
  footFigures,
  knobFunding,
  knobLeft,
  monthWords,
  rowFigures,
  rowTop,
} from '../src/game/city-hall/budget-layout.js';
import { TAX_MOST, RCI } from '../src/sim/rules.js';
import { DEPARTMENTS } from '../src/sim/services/services.js';
import { Sim, expense, income } from '../src/sim/sim.js';
import { loadAssets } from './render-node.mjs';
import { checker } from './kit.mjs';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
const root = process.argv[2] || GAME;
let failures = 0;
const check = checker('columns', () => failures++);
// a box [x, y, w, h] wholly inside another
const inside = (a, b) =>
  a[0] >= b[0] && a[1] >= b[1] && a[0] + a[2] <= b[0] + b[2] && a[1] + a[3] <= b[1] + b[3];
const overlap = (a, b) =>
  a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3];

// ----- 1. the layout -----
const A = BUDGET_AT;
const whole = [0, 0, A.w, A.h];
const [namesHole, figuresHole] = A.holes;
check(
  [A.dateBox, A.table, ...A.holes, ...A.foot, A.financePlate, A.tickPlate].every((box) =>
    inside(box, whole),
  ) && A.holes.every((hole) => inside(hole, A.table)),
  'the date box, the table and its holes, the foot, the two plates inside the window; the holes in the table',
);
const [rowsTop, pitch, count] = A.rows;
check(
  Object.values(BUDGET_ROWS).every((rows) => rows.length === count) &&
    rowsTop === namesHole[1] &&
    rowTop(count - 1) + pitch <= namesHole[1] + namesHole[3] + 1,
  'eleven rows a face, from the top of the holes to their foot',
  [rowsTop, rowTop(count - 1) + pitch, namesHole],
);
const gap = [
  namesHole[0] + namesHole[2],
  A.table[1],
  figuresHole[0] - namesHole[0] - namesHole[2],
  A.table[3],
];
const problems = [];
for (const [face, rows] of Object.entries(BUDGET_ROWS)) {
  rows.forEach((row, index) => {
    if (!row) {
      return;
    }
    const top = rowTop(index);
    const parts = [];
    for (const column of [0, 1]) {
      const field = [
        A.figures.left[column],
        top + A.figures.down,
        A.figures.wide[column],
        A.figures.tall,
      ];
      if (!inside(field, figuresHole)) {
        problems.push([face, row.key, 'field', column]);
      }
      parts.push(field);
    }
    if (row.opens) {
      parts.push([A.opens[0], top + A.opens[1], BUTTON_WIDE, BUTTON_TALL]);
    }
    if (row.slider) {
      parts.push([A.slider.left, top + A.slider.knobDown, A.slider.wide, KNOB_TALL]);
    }
    if (row.tax) {
      parts.push([A.arrows[0], top + A.arrows[1], ARROWS_WIDE, A.arrowsDownBelow + ARROW_TALL]);
      parts.push([A.rate[0], top + A.rate[1], A.rate[2], A.rate[3]]);
    }
    for (const part of parts.slice(2)) {
      if (!inside(part, gap)) {
        problems.push([face, row.key, 'not in the gap', part]);
      }
    }
    if (row.help || row.asks) {
      const ask = [A.ask[0], top + A.ask[1], BUTTON_WIDE, BUTTON_TALL];
      if (!inside(ask, whole) || ask[0] < figuresHole[0] + figuresHole[2]) {
        problems.push([face, row.key, 'question mark', ask]);
      }
      parts.push(ask);
    }
    for (let a = 0; a < parts.length; a++) {
      for (let b = a + 1; b < parts.length; b++) {
        if (overlap(parts[a], parts[b])) {
          problems.push([face, row.key, 'overlap', parts[a], parts[b]]);
        }
      }
    }
  });
}
check(
  problems.length === 0,
  'each row’s fields in the figures’ hole, its buttons, slider, arrows and rate field in the gap, its question mark at the right, none on another',
  problems,
);
check(
  A.foot.every((box) => box[0] > A.footWordsEnd && inside(box, whole)) &&
    FOOT_LINES.length === A.foot.length &&
    A.footDown.length === A.foot.length &&
    inside([A.financeAsk[0], A.financeAsk[1], BUTTON_WIDE, BUTTON_TALL], A.financePlate) &&
    inside([A.tick[0], A.tick[1], 36, 31], A.tickPlate) &&
    !overlap(A.financePlate, A.foot[3]) &&
    !A.foot.some((box) => overlap(box, A.tickPlate)),
  'the foot’s words end before its fields; the financial adviser’s question mark on its plate and the tick on its own',
);
check(
  budgetOpensAt(1920, 1080).join() === '662,268' &&
    budgetOpensAt(1280, 720).every((v, i) => v >= 0 && v + [A.w, A.h][i] <= [1280, 720][i]) &&
    budgetOpensAt(400, 300).join() === '0,0',
  'the window opens where the film has it at 1920 x 1080, inside smaller screens',
  [budgetOpensAt(1920, 1080), budgetOpensAt(1280, 720), budgetOpensAt(400, 300)],
);

// ----- 2. the slider -----
const S = A.slider;
let steady = true;
for (let pct = 0; pct <= S.most; pct++) {
  const x = knobLeft(pct);
  if (knobLeft(knobFunding(x)) !== x) {
    steady = false;
  }
}
check(
  knobLeft(0) === S.left + 2 &&
    knobLeft(S.most) + KNOB_WIDE === S.left + S.wide - 2 &&
    knobLeft(100) === 230 &&
    knobLeft(120) === 246 &&
    knobLeft(100) + (KNOB_WIDE - S.markWide) / 2 === 235 &&
    knobLeft(-5) === knobLeft(0) &&
    knobLeft(150) === knobLeft(S.most),
  'the knob from 2 in to 2 short of the end; at 100 percent 80 in from the groove (film, 1906), at 120 at 246 (film, 2002), the marker at 235',
  [knobLeft(0), knobLeft(S.most), knobLeft(100), knobLeft(120)],
);
check(steady, 'a knob put where a funding puts it reads a funding that puts it there again');

// ----- 3. the words -----
const textDir = path.join(root, 'Apps', 'Res', 'Text', 'ENGLISH');
const table = (name) => {
  const file = fs.readdirSync(textDir).find((f) => f.toLowerCase() === name.toLowerCase());
  return file
    ? parseTextTable(new Uint8Array(fs.readFileSync(path.join(textDir, file))))
    : new Map();
};
const words = table('SC3StringsWindow.IXF');
const help = table('SC3StringsAdvisorHelp.IXF');
const helpTitles = table('SC3StringsAdvisorHelpTitles.IXF');
const missing = Object.entries(BUDGET_TEXT).filter(([, n]) => !(words.get(n) || '').trim());
check(
  missing.length === 0 && words.get(BUDGET_TEXT.title) === 'Budget',
  'every text of the window is in SC3StringsWindow, its title "Budget"',
  missing,
);
check(
  /%s/.test(words.get(BUDGET_TEXT.yearBudget)) &&
    words.get(BUDGET_TEXT.toDateIncome) === 'Year to Date Income',
  'the year’s budget has a place for the year; the Income face’s heading is “Year to Date Income” as on film',
  [words.get(BUDGET_TEXT.yearBudget), words.get(BUDGET_TEXT.toDateIncome)],
);
const pages = [
  ...new Set(
    Object.values(BUDGET_ROWS)
      .flat()
      .filter((row) => row && row.help)
      .map((row) => row.help),
  ),
];
check(
  pages.length === 3 &&
    pages.every((n) => (help.get(n) || '').length > 40 && (helpTitles.get(n) || '').trim()),
  'the three help pages (neighbour deals, business deals, loans) and their titles are in the advisers’ help tables',
  pages.map((n) => [n, (helpTitles.get(n) || '').trim()]),
);
check(
  BUDGET_DEPARTMENTS.map(([d]) => d)
    .sort()
    .join() ===
    DEPARTMENTS.map(([d]) => d)
      .sort()
      .join() &&
    BUDGET_TAXES.map(([k]) => k).join() === RCI.join() &&
    new Set([...BUDGET_DEPARTMENTS, ...BUDGET_TAXES].map(([, slot]) => slot)).size === 9,
  'a slider for each department the simulation pays, arrows for each kind of zone it taxes, nine slots',
);
const adviserCode = ['advisers.js', 'adviser-looks.js']
  .map((file) =>
    fs.readFileSync(fileURLToPath(new URL('../src/sim/advisers/' + file, import.meta.url)), 'utf8'),
  )
  .join('\n');
const unfiled = [...BUDGET_DEPARTMENTS, ...BUDGET_TAXES].filter(
  ([, slot]) => !adviserCode.toLowerCase().includes('0x' + slot.toString(16)),
);
check(
  unfiled.length === 0,
  'the slots are ones the advisers file topics under (sim/advisers/advisers.js, sim/advisers/adviser-looks.js)',
  unfiled,
);
check(
  monthWords({ y: 2002, m: 12 }) === 'December 2002' &&
    monthWords({ y: 1906, m: 11 }) === 'November 1906',
  'the month as on film: “December 2002”, “November 1906”',
);

// ----- 4. the figures -----
check(
  budgetMoney(-17129) === '-$17,129' &&
    budgetMoney(0) === '$0' &&
    budgetMoney(-0.4) === '$0' &&
    budgetMoney(1234567.6) === '$1,234,568',
  'money as the game writes it: the simoleon (the fonts’ $), a minus before it and commas',
);
const assets = loadAssets(root);
const cityFile = (word) => {
  const dir = path.join(root, 'Cities');
  const found = [];
  const walk = (d) => {
    for (const f of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, f.name);
      if (f.isDirectory()) {
        walk(p);
      } else if (f.name.startsWith(word) && /\.sc3$/i.test(f.name)) {
        found.push(p);
      }
    }
  };
  walk(dir);
  return found[0];
};
const file = cityFile('Berlin');
const city = new City(new Uint8Array(fs.readFileSync(file)));
assets.use(city.sets);
const sim = new Sim(city, new Editor(city, assets), { invented: true, seed: 5 });
for (let n = 0, months = 0; n < 400 && months < 3; n++) {
  if (sim.step().month) {
    months++;
  }
}
const sum = (face, column) =>
  BUDGET_ROWS[face].reduce(
    (total, row) => total + (row ? rowFigures(books(), figuresKey(face, row.key))[column] : 0),
    0,
  );
const books = () => sim.budget();
const foot = () => footFigures(books(), city.funds, income, expense);
const close = (a, b) => Math.abs(a - b) < 0.5;
{
  const f = foot();
  check(
    close(sum('income', 0), f.incomeToDate) &&
      close(sum('income', 1), f.incomeEstimate) &&
      close(sum('expenditures', 0), f.expenseToDate) &&
      close(sum('expenditures', 1), f.expenseEstimate) &&
      f.incomeEstimate > 0 &&
      f.expenseEstimate < 0,
    'Berlin after three months: each face’s rows add up to the foot’s income and expense, for the year so far and the whole year',
    [
      sum('income', 0),
      f.incomeToDate,
      sum('income', 1),
      f.incomeEstimate,
      sum('expenditures', 0),
      f.expenseToDate,
      sum('expenditures', 1),
      f.expenseEstimate,
    ],
  );
  check(
    close(f.flowToDate, f.incomeToDate + f.expenseToDate) &&
      Math.abs(f.flowEstimate - (f.incomeEstimate + f.expenseEstimate)) <= 1 &&
      f.endFunds === f.funds + f.flowEstimate,
    'the cash flows are income less expense; the end of year funds are the funds and the year’s cash flow (film: 492,255 + 44,453 = 536,708)',
    f,
  );
}
{
  const before = books().estimate.spend.education;
  sim.setFunding('education', 120);
  sim.setTax('r', TAX_MOST);
  const after = books();
  check(
    after.funding.education === 120 && after.taxRates.r === TAX_MOST,
    'a funding and a tax rate set through the sim are what the books then say',
    [after.funding.education, after.taxRates.r, before],
  );
}
console.log(failures ? failures + ' failed' : 'all passed');
process.exit(failures ? 1 : 0);
