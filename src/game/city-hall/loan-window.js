// The game's Loans window: the loans out, each with the month and year it matures, what is paid
// in all, what is still owed and what has been paid; what is borrowed and the limit; the financial
// adviser's question mark; and the new loan, a figure in steps of $5,000 with its two arrows and
// Accept Loan.  It opens from the Budget window's Loans button and must be answered before the
// Budget can be used again.  The loans and their rules are the simulation's
// (sim/city-hall/loans.js); where things go is loan-layout.js, and docs/ui/LOANS-NOTES.md says what
// was read and what is an estimate.
import { clock } from '../../app/clock.js';
import { state } from '../../app/state.js';
import { Control, Label, PictureButton, PillButton, StripButton } from '../../gameui/controls.js';
import { GameWindow } from '../../gameui/desk.js';
import { plate } from '../../gameui/paint.js';
import { PIECES } from '../../gameui/pieces.js';
import { UI_FILE } from '../../gameui/art.js';
import { LOAN_STEP } from '../../sim/city-hall/loans.js';
import { adviserHelp } from '../advisers/adviser-window.js';
import {
  ARROWS_WIDE,
  ARROW_TALL,
  BUDGET_PICTURES,
  BUTTON_TALL,
  BUTTON_WIDE,
  budgetMoney,
} from './budget-layout.js';
import {
  LOAN_AT,
  LOAN_COLOUR,
  LOAN_FONT,
  LOAN_OWN_WORDS,
  LOAN_TABLE,
  LOAN_TEXT,
  loanBands,
  loanCells,
  loanCellsAt,
  loanColumn,
  loanColumnAt,
  loanOpensAt,
  loanRowTop,
  loanTable,
} from './loan-layout.js';
import { ui } from '../screen.js';

// The adviser's page of help on loans (SC3StringsAdvisorHelp), which the question mark sends
// (0x10025e34).
const LOAN_HELP = 0xbbe;

// The window while it is up: the figure in the field (the game starts it at $5,000 each time,
// 0x1002594f), where it was left, and what to do when it is put away.
const loanNow = { win: null, amount: LOAN_STEP, at: null, closed: null };

const loanWords = (art, number) => art.text(LOAN_TABLE, number) || LOAN_OWN_WORDS[number] || '';

// Everything that does not answer the pointer: the table with its white bands, the plate of the new
// loan and the plates under the question mark and the tick.
class LoanSheet extends Control {
  constructor(rows, askPlate, tickPlate, newPlate) {
    super('sheet', 0, 0, 0, 0);
    Object.assign(this, { rows, askPlate, tickPlate, newPlate });
  }
  draw(g, paint) {
    paint.sunk(g, ...loanTable(this.rows));
    g.fillStyle = LOAN_COLOUR.band;
    for (const band of loanBands(this.rows)) {
      g.fillRect(...band);
    }
    plate(g, ...this.newPlate);
    plate(g, ...this.askPlate);
    plate(g, ...this.tickPlate);
  }
}

// The new loan's figure: the two arrows of the game's picture (up and down, as the Budget's tax
// rates have) and the white box with the figure at its right.  An arrow steps the figure by a
// loan's step, from one step to the largest loan.
class LoanField extends Control {
  constructor(x, y, top, change) {
    super('field', x, y, loanColumn(), LOAN_AT.fieldTall);
    this.top = top;
    this.change = change;
    this.live = true;
    this.grip = null;
  }
  arrowAt(px, py) {
    const { arrowsDown, arrowsGap } = LOAN_AT;
    if (px < this.x || px >= this.x + ARROWS_WIDE) {
      return null;
    }
    const upY = this.y + arrowsDown;
    const downY = upY + ARROW_TALL + arrowsGap;
    if (py >= upY && py < upY + ARROW_TALL) {
      return 'up';
    }
    if (py >= downY && py < downY + ARROW_TALL) {
      return 'down';
    }
    return null;
  }
  disabledArrow(which) {
    return which === 'up' ? loanNow.amount >= this.top : loanNow.amount <= LOAN_STEP;
  }
  draw(g, paint, look) {
    const { arrowsDown, arrowsGap, boxFrom, boxWide, figureIn, labelPad } = LOAN_AT;
    const image = paint.image(UI_FILE.gonzo, BUDGET_PICTURES.arrows);
    ['up', 'down'].forEach((which, k) => {
      const held = look.held && look.hot && this.grip === which;
      const frame = this.disabledArrow(which) ? 0 : held ? 2 : 1;
      if (image) {
        g.drawImage(
          image,
          frame * ARROWS_WIDE,
          k * ARROW_TALL,
          ARROWS_WIDE,
          ARROW_TALL,
          this.x,
          this.y + arrowsDown + k * (ARROW_TALL + arrowsGap),
          ARROWS_WIDE,
          ARROW_TALL,
        );
      }
    });
    const bx = this.x + boxFrom;
    g.fillStyle = LOAN_COLOUR.field;
    g.fillRect(bx, this.y, boxWide, this.h);
    const text = String(loanNow.amount);
    const tx = bx + boxWide - figureIn - paint.width(LOAN_FONT, text);
    const ty = this.y + Math.trunc((this.h - paint.line(LOAN_FONT)) / 2);
    paint.text(g, LOAN_FONT, text, tx, ty + labelPad - 2, LOAN_COLOUR.black);
  }
  press(x, y) {
    this.grip = this.arrowAt(x, y);
  }
  release(x, y, inside) {
    const which = this.grip;
    this.grip = null;
    if (!inside || !which || which !== this.arrowAt(x, y) || this.disabledArrow(which)) {
      return;
    }
    const next = loanNow.amount + (which === 'up' ? LOAN_STEP : -LOAN_STEP);
    loanNow.amount = Math.max(LOAN_STEP, Math.min(this.top, next));
    this.change();
  }
  get words() {
    return String(loanNow.amount);
  }
  get value() {
    return String(loanNow.amount);
  }
}

// A label as the game's text controls lay their words: `box` its left, top and width, the words 2
// in from its edges, at its left, its right or in its middle, wrapped to it where `wrap` is set.
// Returns the labels made, one a line, and the box's height.
function loanLabels(paint, text, box, colour, align = 'left', wrap = false) {
  const [x, y, w] = box;
  const pad = LOAN_AT.labelPad;
  const inner = w ? w - 2 * pad : paint.width(LOAN_FONT, text);
  const lines = wrap ? paint.wrap(LOAN_FONT, text, inner) : [text];
  const line = paint.line(LOAN_FONT);
  const labels = lines.map((words, k) => {
    const wide = paint.width(LOAN_FONT, words);
    const left =
      align === 'right'
        ? x + pad + inner - wide
        : align === 'centre'
          ? x + pad + Math.trunc((inner - wide) / 2)
          : x + pad;
    return new Label(left, y + pad + k * line, words, LOAN_FONT, colour);
  });
  return { labels, h: lines.length * line + 2 * pad };
}

// Lays the window out afresh from the loans as they stand.
function loanFill(win) {
  const desk = ui.desk;
  const sim = state.sim;
  const paint = desk.paint;
  const art = paint.art;
  const at = LOAN_AT;
  const book = sim.loanBook();
  const loans = book ? book.list : [];
  const rows = sim.tuning.loans.most;
  const column = loanColumn();
  const add = (labels, name) =>
    labels.forEach((label, k) => win.add(label, name + (labels.length > 1 ? k + 1 : '')));
  win.clear();
  // the places that follow from the rows: the table's end, the tick, the field
  const tableEnd = at.rowsTop + rows * at.row + 1;
  const tick = PIECES.ok;
  const tickX = at.right - tick.w - at.tickIn;
  const tickY = at.bottom - tick.h - at.tickUp;
  const round = at.plateRound;
  const askX = at.left + Math.trunc((column - BUTTON_WIDE) / 2);
  const askY = tableEnd + at.row + at.askDown;
  const fieldX = at.left + Math.trunc((3 * column) / 2);
  const fieldY = tickY - at.fieldAbove;
  const wordsY = fieldY - at.wordsAbove - (paint.line(LOAN_FONT) + 2 * at.labelPad);
  win.add(
    new LoanSheet(
      rows,
      [askX - round, askY - round, BUTTON_WIDE + 2 * round, BUTTON_TALL + 2 * round],
      [tickX - round, tickY - round, tick.w + 2 * round, tick.h + 2 * round],
      [loanColumnAt(1), wordsY - 2, 2 * column, at.bottom - 2 - (wordsY - 2)],
    ),
    'sheet',
  );
  // the columns' headings, each in the middle of its column
  LOAN_TEXT.heads.forEach((number, k) => {
    const { labels } = loanLabels(
      paint,
      loanWords(art, number),
      [loanColumnAt(k), at.headTop, column],
      LOAN_COLOUR.navy,
      'centre',
      true,
    );
    add(labels, 'head' + k);
  });
  // the loans, a row each: every column's figures from the same left edge, in its middle
  const cells = loans.map((loan) => loanCells(loan, budgetMoney));
  const pad = at.labelPad;
  const lefts = loanCellsAt(
    [0, 1, 2, 3].map((k) => cells.map((row) => paint.width(LOAN_FONT, row[k][0]) + 2 * pad)),
  );
  cells.forEach((row, index) => {
    row.forEach(([text, colour], k) => {
      win.add(
        new Label(lefts[k] + pad, loanRowTop(index) + pad, text, LOAN_FONT, colour),
        'loan-' + index + '-' + k,
      );
    });
  });
  // what is borrowed and the limit: the words ending at the third column, the sums at the fourth
  const borrowed = book ? book.borrowed : 0;
  const sums = [
    ['borrowed', LOAN_TEXT.borrowed, borrowed, borrowed > 0 ? LOAN_COLOUR.owed : LOAN_COLOUR.black],
    ['limit', LOAN_TEXT.limit, sim.loanLimit(), LOAN_COLOUR.navy],
  ];
  sums.forEach(([key, number, sum, colour], k) => {
    const y = tableEnd + at.sumsDown + k * at.row;
    const text = loanWords(art, number);
    const wide = paint.width(LOAN_FONT, text) + 2 * pad;
    add(loanLabels(paint, text, [loanColumnAt(2) - wide, y, wide], LOAN_COLOUR.navy).labels, key);
    const figure = budgetMoney(sum);
    const figureW = paint.width(LOAN_FONT, figure) + 2 * pad;
    add(
      loanLabels(paint, figure, [loanColumnAt(3) - figureW, y, figureW], colour).labels,
      key + 'Sum',
    );
  });
  // the financial adviser's question mark and its words under it
  const ask = { file: UI_FILE.sys, number: BUDGET_PICTURES.ask, w: BUTTON_WIDE, h: BUTTON_TALL };
  win.add(new StripButton(askX, askY, ask, () => adviserHelp(desk, LOAN_HELP)), 'ask');
  const consult = loanLabels(
    paint,
    loanWords(art, LOAN_TEXT.consult),
    [askX + Math.trunc(BUTTON_WIDE / 2) - Math.trunc(column / 2), askY + BUTTON_TALL, column],
    LOAN_COLOUR.navy,
    'centre',
    true,
  );
  add(consult.labels, 'consult');
  // the new loan: its words over the field, the field (or, at the limit, the words that say so in
  // its place) and Accept Loan in the middle of the plate, level with the tick
  const may = sim.mayBorrow();
  const newWords = loanWords(art, LOAN_TEXT.newLoan);
  const newW = paint.width(LOAN_FONT, newWords) + 2 * pad;
  add(
    loanLabels(
      paint,
      newWords,
      [loanColumnAt(2) - Math.trunc(newW / 2), wordsY, newW],
      LOAN_COLOUR.navy,
    ).labels,
    'newLoan',
  );
  loanNow.amount = Math.max(LOAN_STEP, Math.min(sim.tuning.loans.top, loanNow.amount));
  const field = win.add(
    new LoanField(fieldX, fieldY, sim.tuning.loans.top, () => loanFill(win)),
    'amount',
  );
  field.hidden = !may;
  if (!may) {
    add(
      loanLabels(
        paint,
        loanWords(art, LOAN_TEXT.atLimit),
        [fieldX, fieldY, column],
        LOAN_COLOUR.black,
        'centre',
      ).labels,
      'atLimit',
    );
  }
  const accept = new PillButton(0, tickY, loanWords(art, LOAN_TEXT.accept), () => {
    if (sim.issueLoan(loanNow.amount)) {
      state.unsaved = true;
      loanFill(win);
    }
  }).measure(paint);
  accept.x = loanColumnAt(2) - Math.trunc(accept.w / 2);
  // a loan that would take what is borrowed over the limit is refused by the simulation, as the
  // game's IssueBond refuses it, with the button live
  accept.disabled = !may;
  win.add(accept, 'accept');
  // the tick sounds as a window's X (SIMMISC.DLL 0x10025dee: button 0x20 is event 21)
  win.add(new PictureButton(tickX, tickY, 'ok', () => win.shut()), 'ok').sound = 'close';
  desk.touch();
}

// Opens the Loans window, or lays the open one out afresh.  `closed` is called when it is put
// away (the Budget window behind it lays its figures out again).  Returns the window, or null
// where there is no running city.
export function openLoans(closed = null) {
  const desk = ui.desk;
  const sim = state.sim;
  if (!desk || !sim || !sim.ready || !state.city) {
    return null;
  }
  const before = desk.find('loans');
  if (closed || !before) {
    // a second opening keeps what the first asked for on closing unless it asks for something
    loanNow.closed = closed;
  }
  if (before) {
    loanFill(before);
    return before;
  }
  loanNow.amount = LOAN_STEP;
  const win = new GameWindow({
    name: 'loans',
    w: LOAN_AT.w,
    h: LOAN_AT.h,
    title: loanWords(desk.paint.art, LOAN_TEXT.title),
    modal: true,
    strip: false,
    shuts: false,
    close: () => {
      loanNow.at = [win.x, win.y];
      loanNow.win = null;
      const then = loanNow.closed;
      loanNow.closed = null;
      if (then) {
        then();
      }
    },
  });
  loanNow.win = win;
  loanFill(win);
  const at = loanNow.at || loanOpensAt(desk.w, desk.h);
  return desk.open(win, at[0], at[1]);
}

// Whether a loan may be taken out in the running city: the Budget's Loans button is grey where
// its file keeps no loans.
export const loansKept = () => !!(state.sim && state.sim.ready && state.sim.loanBook());

// Has the clock wait while the window is up, as it waits behind the Budget it opens from.
export function wireLoans() {
  const waitedBefore = clock.waits;
  clock.waits = () => !!(waitedBefore && waitedBefore()) || !!(ui.desk && ui.desk.find('loans'));
}
