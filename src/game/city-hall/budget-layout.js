// The game's Budget window as data and rules, with no page in it, so the checks read it in Node.
// The window is built by code in SIMMISC.DLL: the frame, the two pill buttons and the foot by
// 0x1001be4c, the Expenditures face by 0x1001eb9d and the Income face by 0x10021b3d; their
// buttons send the numbers 0x1001e836, 0x10020cc9 and 0x10023d2a answer.  The places below were
// measured on Longplay #1 (part 13 at 5:13 and 5:16, 1920 by 1080, the window at (662, 268)), each
// a whole game pixel; docs/ui/BUDGET-NOTES.md says what was read where and what is an estimate.
// Places are in the window's own pixels from its top left corner; a box is [x, y, w, h].

// The window's texts: SC3StringsWindow (group 0x029541f4 in the code), and the help that three of
// its question marks open, SC3StringsAdvisorHelp with its title in SC3StringsAdvisorHelpTitles.
export const BUDGET_TABLE = 'sc3stringswindow';

export const BUDGET_HELP = {
  text: 'sc3stringsadvisorhelp',
  title: 'sc3stringsadvisorhelptitles',
};

export const BUDGET_TEXT = {
  title: 0x89,
  expenditures: 0x86,
  income: 0x87,
  yearBudget: 0x8a,
  adjust: 0x8b,
  toDateExpense: 0x8c,
  // the Income face's heading is the foot's "Year to Date Income" (SIMMISC 0x10021d77 asks for
  // 0x99, as the film shows), not the table's "Yr. To Date Income" (0xa7, which no code asks for)
  toDateIncome: 0x99,
  yearEnd: 0x8d,
  meetAdvisor: 0x8e,
  meetFinance: 0x238,
  ordinances: 0x8f,
  deals: 0x90,
  loans: 0x236,
  business: 0xa2,
  fares: 0x288,
  relief: 0x1af,
  education: 0x96,
  health: 0x95,
  fire: 0x94,
  roads: 0x1ad,
  police: 0x92,
  transit: 0x27e,
  r: 0xa3,
  c: 0xa4,
  i: 0xa5,
  incomeToDate: 0x99,
  incomeEstimate: 0x9a,
  expenseToDate: 0x9b,
  expenseEstimate: 0x9c,
  flowToDate: 0x9d,
  flowEstimate: 0x9e,
  funds: 0x9f,
  endFunds: 0xa0,
};

// What the toolbar's Budget button sends (MenuItem.INI 0x10008001, a command, parameter 0), and
// what its Ordinances and Neighbors buttons send, which the window's own buttons stand for.
export const BUDGET_COMMAND = 0x025ddc4a;

export const BUDGET_ORDINANCES = 0x724a82d7;

export const BUDGET_NEIGHBORS = 0x630288e9;

// The pictures: the buttons that open another window (42DEC7D2_GonzoCtrls, by number: the
// ordinances' book 9, the neighbours' diamonds 8, the loans' notes 0x13, the business deals'
// handshake 0x14), the question mark (SYS 0x82d6f678), the knob of a department's slider (Gonzo
// 0x1c, "%"), the tax rate's arrows (Gonzo 0xb) and the two pill buttons of the faces (Gonzo 1,
// 54 by 31, not the kit's pill of SYS: SIMMISC 0x1001dfbc asks Gonzo for it).  Each holds the game's four states side by
// side.
export const BUDGET_PICTURES = {
  pill: 0x01,
  ordinances: 0x09,
  deals: 0x08,
  loans: 0x13,
  business: 0x14,
  ask: 0x82d6f678,
  knob: 0x1c,
  arrows: 0x0b,
};

// The department each slider pays and the number its adviser files its word on the budget under
// (sim/advisers/advisers.js: the slot of the topic), in the window's order; then the three tax
// rates and the number of the valve each is (SIMMISC 0x10023d2a sends it with its question mark).
export const BUDGET_DEPARTMENTS = [
  ['education', 0xa2a4947c],
  ['health', 0xe2a49484],
  ['fire', 0x22a498d1],
  ['roads', 0xc2a499ba],
  ['police', 0x42a498c9],
  ['transit', 0xe2a499be],
];

export const BUDGET_TAXES = [
  ['r', 0x82a493a5],
  ['c', 0x42a493c2],
  ['i', 0x2a493dd],
];

// The rows of each face, eleven to a face, top to bottom; null for an empty row.  A row is
// { key, text, opens, help, slider, tax, asks }: `opens` the picture of its button that opens
// another window, `help` the number of the help its question mark opens, `slider` a department,
// `tax` a kind of zone; `asks` the slot of the topic its question mark shows.
export const BUDGET_ROWS = {
  expenditures: [
    { key: 'ordinances', opens: 'ordinances' },
    { key: 'deals', opens: 'deals', help: 0xbbc },
    { key: 'loans', opens: 'loans', help: 0xbbe },
    null,
    ...BUDGET_DEPARTMENTS.map(([dept, slot]) => ({ key: dept, slider: dept, asks: slot })),
    null,
  ],
  income: [
    { key: 'ordinances', opens: 'ordinances' },
    { key: 'deals', opens: 'deals', help: 0xbbc },
    { key: 'business', opens: 'business', help: 0xbbd },
    { key: 'fares' },
    { key: 'relief' },
    null,
    ...BUDGET_TAXES.map(([kind, slot]) => ({ key: kind, tax: kind, asks: slot })),
    null,
    null,
  ],
};

// The window and its parts.
//   pill        the Expenditures button's place; Income follows it `pillGap` to the right; a pill is
//               as wide as its words and `pillPad` (film: 110 and 76 for words of 81 and 45, so
//               the pad is 29 or 31; ours 30, a pixel out each way), its words `pillText[1]` down
//   dateBox     the box with the year's budget and the month, its words at `dateWords`, two
//               lines `headLine` apart
//   heads       the middle of each column the headings are centred over, and their first line
//   table       the blue plate the rows stand on, and the holes in it where the clouds show
//               through: the names, the figures and a column at the right (where the list's
//               scroll bar would go)
//   rows        the first row's top, the rows' pitch and how many there are; every other row
//               of names is white
//   name        where a row's name begins, and its capitals below the row's top
//   figures     the two fields of a row: their left edges, widths, top below the row's and
//               height; a figure ends `figureIn` short of its field's right and its capitals
//               are `figureDown` below the field's top
//   opens       the button that opens a window, by the row's top; `ask` the question mark
//   slider      the slider from `left`, `wide` wide, its groove `groove` below the row; the knob
//               `knobDown` below the row, from 0 to `most` percent; the light marker at 100
//               percent, `markWide` wide, `markDown` below the row and `markTall` tall
//   arrows      the tax rate's arrows: the up one at the place, the down one `downBelow` lower;
//               the rate's field
//   foot        the foot's fields, one for each pair of lines, and where the words end
//   finance     the words "Meet Financial Advisor:" and the plate its question mark stands on
//   tickPlate   the plate the tick stands on, and the tick
export const BUDGET_AT = {
  w: 500,
  h: 480,
  pill: [176, 4],
  pillGap: 7,
  pillPad: 30,
  pillText: [0, 6],
  dateBox: [16, 39, 127, 35],
  dateWords: [20, 45],
  headLine: 14,
  heads: { adjust: 208, toDate: 310, yearEnd: 390, meet: 456, top: 45 },
  table: [4, 75, 489, 269],
  holes: [
    [12, 83, 132, 253],
    [272, 83, 160, 253],
    [480, 83, 13, 253],
  ],
  rows: [83, 23, 11],
  namesBox: [12, 132],
  name: [18, 8],
  figures: { left: [275, 353], wide: [76, 78], down: 4, tall: 18 },
  figureIn: 2,
  figureDown: 4,
  opens: [190, 2],
  ask: [438, 2],
  slider: {
    left: 150,
    wide: 116,
    groove: 12,
    knobDown: 6,
    most: 120,
    markWide: 8,
    markDown: 2,
    markTall: 24,
    mark: '#a0b6ff',
  },
  arrows: [190, 3],
  arrowsDownBelow: 11,
  rate: [206, 2, 20, 23],
  rateDown: 6,
  foot: [
    [275, 346, 154, 31],
    [275, 378, 154, 31],
    [275, 410, 154, 31],
    [275, 441, 154, 17],
    [275, 459, 154, 17],
  ],
  footWordsEnd: 269,
  footLine: 14,
  footDown: [2, 2, 2, 3, 3],
  finance: [17, 413],
  financePlate: [4, 446, 64, 30],
  financeAsk: [31, 450],
  tickPlate: [434, 441, 59, 35],
  tick: [450, 442],
};

// The window's colours, which the builder makes itself (SIMMISC 0x1001be4c, its first four
// calls): the headings' faint violet, the rows' navy, the figures' black and the red of a sum
// that is paid out.  A field is white, with a grey line along its top and left and a light one
// along its bottom and right (film).
export const BUDGET_COLOUR = {
  faint: '#7f78b0',
  navy: '#1f206f',
  figure: '#000000',
  out: '#ff0000',
  field: '#ffffff',
  fieldDark: '#8c8cd0',
  fieldLight: '#ececff',
  white: '#ffffff',
};

// The fonts: the headings, the rows and the figures in SYSTEM9 (as sc3kre's grab of the window
// reads the rows; the headings' widths on film are SYSTEM9's), the financial adviser's words in
// MAIN9 (its width and height on film are MAIN9's), the pill buttons' in TITLE9.
export const BUDGET_FONT = {
  head: 'system9',
  row: 'system9',
  figure: 'system9',
  finance: 'main9',
  pill: 'title9',
};

// The top of a row.
export const rowTop = (index) => BUDGET_AT.rows[0] + index * BUDGET_AT.rows[1];

// Where a slider's knob begins for a funding (0 to `most` percent), as SIMUI's slider lays it out
// (0x1001b184): 2 in, then the funding's share of the slider's width less 4 and the knob,
// rounded down.  The light marker is laid the same way at 100 percent and centred under the knob.
const knobRun = () => BUDGET_AT.slider.wide - 4 - KNOB_WIDE;

export function knobLeft(pct) {
  const { left, most } = BUDGET_AT.slider;
  return left + 2 + Math.trunc((Math.max(0, Math.min(most, pct)) * knobRun()) / most);
}

// The funding a knob's left edge stands for: the least that puts the knob there.
export function knobFunding(x) {
  const { left, most } = BUDGET_AT.slider;
  return Math.max(0, Math.min(most, Math.ceil(((x - left - 2) * most) / knobRun())));
}

// One state of the slider's knob, the arrows and a picture button with a question mark or a book.
export const KNOB_WIDE = 18;

export const KNOB_TALL = 15;

export const ARROWS_WIDE = 12;

export const ARROW_TALL = 9;

export const BUTTON_WIDE = 36;

export const BUTTON_TALL = 24;

// Money as the game writes it: the simoleon sign after a minus, and commas.  The sign is the
// dollar's byte: the game's fonts draw '$' (0x24) as the simoleon, and that glyph, wider than its
// ink, leaves the gap after it the film shows ("-§ 17,129"); their '§' (0xa7) is another letter.
export const budgetMoney = (amount) => {
  const n = Math.round(amount) || 0;
  return (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('en-US');
};

// What each row of a face shows from the books the simulation keeps (sim/sim.js budget()):
// [the year so far, the whole year], money paid out as a negative sum.  Disaster relief's year
// end figure is the relief paid this month only, as the game's (sim/sim.js budget()).
export function rowFigures(books, key) {
  const pair = (pick) => [pick(books.toDate), pick(books.estimate)];
  switch (key) {
    case 'ordinances.out':
      return pair((b) => -b.ordinances.cost);
    case 'ordinances.in':
      return pair((b) => b.ordinances.income);
    case 'deals.out':
      return pair((b) => -b.deals.cost);
    case 'deals.in':
      return pair((b) => b.deals.income);
    case 'business':
      return pair((b) => b.business);
    case 'fares':
      return pair((b) => b.fares);
    case 'r':
    case 'c':
    case 'i':
      return pair((b) => b.tax[key]);
    case 'loans':
      return pair((b) => -(b.loans || 0));
    case 'relief':
      return pair((b) => b.relief || 0);
    default:
      return pair((b) => -(b.spend[key] || 0));
  }
}

// The key of a row's figures on a face: the ordinances and the deals with neighbours have a row on
// each face, what they cost on one and what they bring in on the other.
export const figuresKey = (face, key) =>
  key === 'ordinances' || key === 'deals' ? key + (face === 'income' ? '.in' : '.out') : key;

// The foot's figures, the same on both faces: income, expense and the cash flow, each for the year
// so far and the whole year, the funds now and at the year's end.  `income` and `expense` are the
// sums of the books (sim/sim.js).
export function footFigures(books, funds, income, expense) {
  const inSoFar = income(books.toDate);
  const inYear = income(books.estimate);
  const outSoFar = expense(books.toDate);
  const outYear = expense(books.estimate);
  return {
    incomeToDate: inSoFar,
    incomeEstimate: inYear,
    expenseToDate: -outSoFar,
    expenseEstimate: -outYear,
    flowToDate: inSoFar - outSoFar,
    flowEstimate: books.cashFlow,
    funds,
    endFunds: books.endFunds === null ? funds : books.endFunds,
  };
}

// The foot's lines: [the label's text, the figure, which column it is in (0 the year so far, 1
// the whole year), whether the label is red], by field.
export const FOOT_LINES = [
  [
    ['incomeToDate', 0, false],
    ['incomeEstimate', 1, false],
  ],
  [
    ['expenseToDate', 0, true],
    ['expenseEstimate', 1, true],
  ],
  [
    ['flowToDate', 0, false],
    ['flowEstimate', 1, false],
  ],
  [['funds', 1, false]],
  [['endFunds', 1, false]],
];

// The month the window's box names, as the game writes it ("December 2002"): the month's name in
// English (an estimate: the game asks Windows for it).
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export const monthWords = (date) => MONTHS[(date.m - 1 + 12) % 12] + ' ' + date.y;

// Where the window opens on a screen of a size: on film (1920 by 1080) at (662, 268), the same
// share of the room left over at any other size (an estimate), and never off the screen.
export function budgetOpensAt(deskW, deskH) {
  const share = (room, film, wide) => Math.max(0, Math.round((room - wide) * film));
  return [
    share(deskW, 662 / (1920 - BUDGET_AT.w), BUDGET_AT.w),
    share(deskH, 268 / (1080 - BUDGET_AT.h), BUDGET_AT.h),
  ];
}
