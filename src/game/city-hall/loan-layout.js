// The game's Loans window, as data: where everything goes, its words and colours, and how a loan
// is written.  The window is SIMMISC.DLL's 0x10024367 (laid out by 0x10024661, its figures by
// 0x10025ed6); the places are worked from the code's own sums over the window's inner box, and
// checked against the manual's picture of the window (printed page 91, at 1:1).  Pure data and
// sums: loan-window.js builds the window from it.  docs/ui/LOANS-NOTES.md says what was measured.

// The window's size: 360 x 400 in the game's English (0x100499f0), with no strip and no X.
export const LOAN_AT = {
  w: 360,
  h: 400,
  // the inner box the code lays everything in, its right and bottom edges the first pixels past it
  // (the manual's picture has the four columns 88 wide from x 4 and the tick's plate from 310,358)
  left: 4,
  right: 356,
  bottom: 396,
  // the columns' headings: a label each, a column wide, the words in its middle, the tallest one
  // ending 3 above the first row
  headTop: 39,
  // the rows: one a loan, 18 tall (a label's height) from 74, as many as the most loans
  rowsTop: 74,
  row: 18,
  // what the labels add round their words: 2 above them, 4 to the height in all
  labelPad: 2,
  // the table round the rows: 2 in from the box, a pixel above the rows; inside it a white band
  // over every other pair of rows (the code's bands are the table's height over half the rows)
  tableIn: 2,
  bandIn: 3,
  // under the table: what is borrowed and the limit, each label ending at the third column and its
  // sum at the fourth, a label's height apart, 2 below the table
  sumsDown: 2,
  // the financial adviser's question mark, in the middle of the first column a row and 2 below the
  // table, on its plate 2 round it; its words under it, wrapped to the column
  askDown: 2,
  plateRound: 2,
  // the tick, 2 in from the box's right and 4 up from its bottom, on its plate
  tickIn: 2,
  tickUp: 4,
  // the new loan: the field with its arrows a column wide from half a column into the second, 26
  // above the tick's top and 24 tall; the words "New Loan:" over it, 2 above; the plate behind the
  // two middle columns from 2 above those words to 2 above the box's bottom
  fieldAbove: 26,
  fieldTall: 24,
  wordsAbove: 2,
  // inside the field's control: the two arrows (12 x 9, 3 apart, a pixel down) and the white box of
  // the figure after them (the manual's picture: arrows at 136 and the box from 152 to 223)
  arrowsDown: 1,
  arrowsGap: 3,
  boxFrom: 16,
  boxWide: 72,
  figureIn: 4,
};

// The width of a column: the inner box in four.
export const loanColumn = () => Math.trunc((LOAN_AT.right - LOAN_AT.left + 1) / 4);

// The left edge of column k (0 to 3).
export const loanColumnAt = (k) => LOAN_AT.left + k * loanColumn();

// The top of row k (0 to the most loans less one).
export const loanRowTop = (k) => LOAN_AT.rowsTop + k * LOAN_AT.row;

// The table round the rows: [x, y, w, h] for `rows` rows (the code's box from 2 in, a pixel above
// the rows, to 2 in from the right and the rows' end).
export function loanTable(rows) {
  const { left, right, tableIn, rowsTop, row } = LOAN_AT;
  return [left + tableIn, rowsTop - 1, right - left - 2 * tableIn, rows * row + 1];
}

// The white bands in the table: [x, y, w, h] for each, every other pair of rows from the first
// (the code's boxes run from 3 in to 3 in from the right, and to a pixel short of the next pair).
export function loanBands(rows) {
  const { left, right, bandIn, rowsTop, row } = LOAN_AT;
  const step = Math.trunc((rows * row) / Math.max(1, Math.trunc(rows / 2)));
  const out = [];
  for (let y = rowsTop; y <= rowsTop + rows * row - step; y += 2 * step) {
    out.push([left + bandIn, y, right - left - 2 * bandIn, step - 1]);
  }
  return out;
}

// The window's words (SC3StringsWindow): its title, the columns' headings, the sums under the
// table, the adviser's words and those of the new loan.
export const LOAN_TABLE = 'sc3stringswindow';

export const LOAN_TEXT = {
  title: 0x236,
  heads: [0x1b3, 0x1b4, 0x1b5, 0x1b6],
  borrowed: 0x1b7,
  limit: 0x1b8,
  consult: 0x1b9,
  newLoan: 0x23b,
  atLimit: 0x23d,
  accept: 0x27f,
};

// Our own words where the folder read has none of the window's texts.
export const LOAN_OWN_WORDS = {
  [LOAN_TEXT.title]: 'Loans',
  [LOAN_TEXT.heads[0]]: 'Maturity Date Mo/Yr',
  [LOAN_TEXT.heads[1]]: 'Total',
  [LOAN_TEXT.heads[2]]: 'Amount Owed',
  [LOAN_TEXT.heads[3]]: 'Amount Paid',
  [LOAN_TEXT.borrowed]: 'Borrowed:',
  [LOAN_TEXT.limit]: 'Borrowing Limit:',
  [LOAN_TEXT.consult]: 'Consult Financial Advisor',
  [LOAN_TEXT.newLoan]: 'New Loan:',
  [LOAN_TEXT.atLimit]: '10 Loan Limit',
  [LOAN_TEXT.accept]: 'Accept Loan',
};

// Every word in the font of slot 0xf, MAIN9.
export const LOAN_FONT = 'main9';

// The colours the builder makes (0x10024684 on): the navy of the headings, the dates, the totals
// and the words; red for what is still owed (and what is borrowed, when anything is); black for
// what has been paid, a limit reached and the figure in the field.
export const LOAN_COLOUR = {
  navy: '#1f206f',
  owed: '#ff0000',
  black: '#000000',
  band: '#ffffff',
  field: '#ffffff',
};

// What each column of a loan's row says, and in which colour: its month and year of maturity,
// what is paid in all, what is owed and what has been paid.
export function loanCells(loan, money) {
  return [
    [loan.month + '/' + loan.year, LOAN_COLOUR.navy],
    [money(loan.total), LOAN_COLOUR.navy],
    [money(loan.owed), LOAN_COLOUR.owed],
    [money(loan.paid), LOAN_COLOUR.black],
  ];
}

// Where each column's figures start: the code finds the widest figure of the column and puts every
// one at the column's left plus half of what that leaves (so the column's figures stand in its
// middle, each from the same left edge).  `widths[k]` lists the widths of column k's figures.
export function loanCellsAt(widths) {
  const w = loanColumn();
  return widths.map((list, k) => {
    const widest = list.reduce((most, n) => Math.max(most, n), 0);
    return loanColumnAt(k) + Math.trunc((w - widest) / 2);
  });
}

// The window first opens in the middle of the screen, as the game puts it (0x10024568), then where
// it was left.
export const loanOpensAt = (deskW, deskH) => [
  Math.max(0, Math.trunc((deskW - LOAN_AT.w) / 2)),
  Math.max(0, Math.trunc((deskH - LOAN_AT.h) / 2)),
];
