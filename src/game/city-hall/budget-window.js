// The game's Budget window: two faces, Expenditures and Income, each a list of rows with the
// year so far and the whole year, the departments' sliders on one and the tax rates on the other,
// and the same foot on both with the year's income, expense, cash flow and funds.  What it shows
// is the simulation's books (sim/sim.js budget()); where things are is budget-layout.js, and
// docs/ui/BUDGET-NOTES.md says what was read in the game and what is an estimate.
import { clock } from '../../app/clock.js';
import { state } from '../../app/state.js';
import { Control, Label, PictureButton, StripButton } from '../../gameui/controls.js';
import { GameWindow } from '../../gameui/desk.js';
import { COLOUR, plate } from '../../gameui/paint.js';
import { PIECES } from '../../gameui/pieces.js';
import { UI_FILE } from '../../gameui/art.js';
import { expense, income } from '../../sim/sim.js';
import { TAX_MOST } from '../../sim/rules.js';
import { adviserHelp, openAdviser } from '../advisers/adviser-window.js';
import { openDiscuss } from '../advisers/discuss-window.js';
import { openBusiness } from './business-window.js';
import { loansKept, openLoans } from './loan-window.js';
import {
  ARROWS_WIDE,
  ARROW_TALL,
  BUDGET_AT,
  BUDGET_COLOUR,
  BUDGET_COMMAND,
  BUDGET_FONT,
  BUDGET_PICTURES,
  BUDGET_ROWS,
  BUDGET_TABLE,
  BUDGET_TEXT,
  BUTTON_TALL,
  BUTTON_WIDE,
  FOOT_LINES,
  KNOB_TALL,
  KNOB_WIDE,
  BUDGET_NEIGHBORS,
  BUDGET_ORDINANCES,
  budgetMoney,
  budgetOpensAt,
  figuresKey,
  footFigures,
  knobFunding,
  knobLeft,
  monthWords,
  rowFigures,
  rowTop,
} from './budget-layout.js';
import { ui } from '../screen.js';
import { actFor, onCommand, runCommand } from '../frame/tools.js';
import { adviceNews } from '../news/ticker.js';

// The window while it is up: which face it shows and where it was left, for the next opening in
// this visit (the game keeps its place in its preferences; an estimate that the face is kept).
const budgetNow = { win: null, face: 'expenditures', at: null };

// Lays the game's clouds into a box of the window, from the window's own corner as the body is.
function budgetClouds(g, paint, x, y, w, h) {
  const body = PIECES.body;
  const image = paint.image(body.file, body.number);
  if (!image) {
    return;
  }
  for (let ty = Math.floor(y / body.h) * body.h; ty < y + h; ty += body.h) {
    for (let tx = Math.floor(x / body.w) * body.w; tx < x + w; tx += body.w) {
      const left = Math.max(x, tx);
      const top = Math.max(y, ty);
      const right = Math.min(x + w, tx + body.w);
      const bottom = Math.min(y + h, ty + body.h);
      if (right > left && bottom > top) {
        g.drawImage(
          image,
          left - tx,
          top - ty,
          right - left,
          bottom - top,
          left,
          top,
          right - left,
          bottom - top,
        );
      }
    }
  }
}

// A field the figures are written in: white, a grey line along its top and left, a light one
// along its bottom and right.
function budgetField(g, x, y, w, h) {
  g.fillStyle = BUDGET_COLOUR.field;
  g.fillRect(x, y, w, h);
  g.fillStyle = BUDGET_COLOUR.fieldDark;
  g.fillRect(x, y, w, 1);
  g.fillRect(x, y, 1, h);
  g.fillStyle = BUDGET_COLOUR.fieldLight;
  g.fillRect(x, y + h - 1, w, 1);
  g.fillRect(x + w - 1, y, 1, h);
}

// Everything of the window that does not answer the pointer: the box with the year, the blue
// plate of the rows with its holes, the white rows of names, the figures' fields, the foot's
// fields and the plates under the two buttons at the bottom.
class BudgetSheet extends Control {
  constructor(face) {
    super('sheet', 0, 0, 0, 0);
    this.face = face;
  }
  draw(g, paint) {
    const at = BUDGET_AT;
    // the box with the year's budget and the month: a dark line along its top and left, white
    // along its bottom and right, the clouds inside
    const [bx, by, bw, bh] = at.dateBox;
    g.fillStyle = BUDGET_COLOUR.fieldDark;
    g.fillRect(bx, by, bw, 1);
    g.fillRect(bx, by, 1, bh);
    g.fillStyle = BUDGET_COLOUR.white;
    g.fillRect(bx, by + bh - 1, bw, 1);
    g.fillRect(bx + bw - 1, by, 1, bh);
    // the rows' plate and its holes, each with the plate's lighter line round it
    plate(g, ...at.table);
    for (const [x, y, w, h] of at.holes) {
      g.fillStyle = COLOUR.plateLine;
      g.fillRect(x - 1, y - 1, w + 2, h + 2);
      budgetClouds(g, paint, x, y, w, h);
    }
    const [namesX, namesW] = at.namesBox;
    const [, pitch, count] = at.rows;
    g.fillStyle = BUDGET_COLOUR.white;
    for (let row = 1; row < count; row += 2) {
      g.fillRect(namesX, rowTop(row), namesW, pitch);
    }
    const rows = BUDGET_ROWS[this.face];
    const { left, wide, down, tall } = at.figures;
    rows.forEach((row, index) => {
      if (row) {
        for (const column of [0, 1]) {
          budgetField(g, left[column], rowTop(index) + down, wide[column], tall);
        }
      }
      if (row && row.tax) {
        const [rx, ry, rw, rh] = at.rate;
        budgetField(g, rx, rowTop(index) + ry, rw, rh);
      }
    });
    for (const box of at.foot) {
      budgetField(g, ...box);
    }
    plate(g, ...at.financePlate);
    plate(g, ...at.tickPlate);
  }
}

// A department's slider: a dark groove with a light line under it, the light marker at the
// funding the department asks for (100 percent, which the game's sliders are counted against),
// and the knob with its percent sign, from 0 to 120 percent.  `change(pct)` hears every move.
class FundingSlider extends Control {
  constructor(y, value, change) {
    const { left, wide, markDown, markTall } = BUDGET_AT.slider;
    super('slider', left, y + markDown, wide, markTall);
    this.row = y;
    this.value = value;
    this.change = change;
    this.live = true;
    this.grab = 0;
  }
  draw(g, paint, look) {
    const s = BUDGET_AT.slider;
    g.fillStyle = s.mark;
    g.fillRect(
      knobLeft(100) + Math.round((KNOB_WIDE - s.markWide) / 2),
      this.row + s.markDown,
      s.markWide,
      s.markTall,
    );
    // the groove as on film: a navy line, a black one with a navy end, a white one a pixel on
    const end = s.left + s.wide - 1;
    g.fillStyle = '#0a1e89';
    g.fillRect(s.left, this.row + s.groove, end - s.left, 2);
    g.fillStyle = '#000000';
    g.fillRect(s.left + 1, this.row + s.groove + 1, end - s.left - 1, 1);
    g.fillStyle = '#ffffff';
    g.fillRect(s.left + 1, this.row + s.groove + 2, end - s.left, 1);
    const frame = this.disabled ? 0 : look.held ? 2 : look.hot ? 3 : 1;
    const image = paint.image(UI_FILE.gonzo, BUDGET_PICTURES.knob);
    if (image) {
      g.drawImage(
        image,
        frame * KNOB_WIDE,
        0,
        KNOB_WIDE,
        KNOB_TALL,
        knobLeft(this.value),
        this.row + s.knobDown,
        KNOB_WIDE,
        KNOB_TALL,
      );
    }
  }
  press(x) {
    const knob = knobLeft(this.value);
    // a press on the knob holds it where it was taken; elsewhere the knob jumps under the pointer
    this.grab = x >= knob && x < knob + KNOB_WIDE ? x - knob : KNOB_WIDE / 2;
    this.drag(x);
  }
  drag(x) {
    const value = knobFunding(x - this.grab);
    if (value !== this.value && !this.disabled) {
      this.value = value;
      if (this.change) {
        this.change(value);
      }
    }
  }
}

// One of the two buttons that turn the window to a face: the game's pill of Gonzo (54 by 31, its
// left end 26 wide, a column repeated and its right end 27 wide), as wide as its words and the
// pad, the words centred and 5 down.
class FacePill extends Control {
  constructor(x, y, text, click) {
    super('pill', x, y, 54, 31);
    this.text = text;
    this.click = click;
    this.live = true;
  }
  measure(paint) {
    this.w = Math.max(54, paint.width(BUDGET_FONT.pill, this.text) + BUDGET_AT.pillPad);
    return this;
  }
  draw(g, paint, look) {
    // the face on show keeps its pill pressed, as on film
    const down = !this.disabled && (this.chosen || (look.held && look.hot));
    const frame = this.disabled ? 0 : down ? 2 : look.hot ? 3 : 1;
    const image = paint.image(UI_FILE.gonzo, BUDGET_PICTURES.pill);
    const { x, y, w, h } = this;
    if (image) {
      const from = frame * 54;
      g.drawImage(image, from, 0, 26, h, x, y, 26, h);
      g.drawImage(image, from + 26, 0, 1, h, x + 26, y, w - 53, h);
      g.drawImage(image, from + 27, 0, 27, h, x + w - 27, y, 27, h);
    }
    // the words centred, and still when the pill is pressed (the face on show, on film)
    const textX = Math.floor((w - paint.width(BUDGET_FONT.pill, this.text)) / 2);
    paint.text(g, BUDGET_FONT.pill, this.text, x + textX, y + BUDGET_AT.pillText[1], COLOUR.text);
  }
  release(x, y, inside) {
    if (inside && this.click) {
      this.click();
    }
  }
  get words() {
    return this.text;
  }
}

// One of a tax rate's two arrows: the top half of the game's picture for up, the bottom half for
// down, in the game's four states.
class TaxArrow extends Control {
  constructor(x, y, up, click) {
    super('arrow', x, y, ARROWS_WIDE, ARROW_TALL);
    this.up = up;
    this.click = click;
    this.live = true;
  }
  draw(g, paint, look) {
    const frame = this.disabled ? 0 : look.held && look.hot ? 2 : look.hot ? 3 : 1;
    const image = paint.image(UI_FILE.gonzo, BUDGET_PICTURES.arrows);
    if (image) {
      const fromY = this.up ? 0 : ARROW_TALL;
      g.drawImage(
        image,
        frame * ARROWS_WIDE,
        fromY,
        ARROWS_WIDE,
        ARROW_TALL,
        this.x,
        this.y,
        ARROWS_WIDE,
        ARROW_TALL,
      );
    }
  }
  release(x, y, inside) {
    if (inside && this.click && !this.disabled) {
      this.click();
    }
  }
}

// The adviser who has filed a word on the budget under a number (the slot of a topic,
// sim/advisers/advisers.js), and that word: { who, advice }, or null.
function budgetAdvice(sim, slot) {
  const topics = (sim && sim.topics) || {};
  for (const who of Object.keys(topics)) {
    const found = (topics[who] || []).find((topic) => topic.slot === slot);
    if (found) {
      return { who, advice: found.advice };
    }
  }
  return null;
}

// Opens an adviser on a word, which is then read, as a click on its headline does.
function budgetMeet(desk, word) {
  if (!word) {
    return;
  }
  openAdviser(desk, word.who, word.advice);
  if (state.sim && state.sim.readTopic) {
    adviceNews(state.sim.readTopic(word.who, word.advice));
  }
}

// Opens the financial adviser on one of the game's pages of help: what the question marks of the
// neighbours' deals, the loans and the business deals do in the game (SIMMISC 0x10020cc9,
// 0x10023d2a send the page's number to the advisers).  The page in the adviser's window is an
// estimate: no film shows it.
const budgetHelp = (desk, number) => adviserHelp(desk, number);

// Lays the window out afresh on a face, from what the simulation says now.
function budgetFill(win) {
  const desk = ui.desk;
  const sim = state.sim;
  const paint = desk.paint;
  const art = paint.art;
  const at = BUDGET_AT;
  const face = budgetNow.face;
  const words = (key) => art.text(BUDGET_TABLE, BUDGET_TEXT[key]) || '';
  const capTo = (font, capitals) => capitals - paint.capTop(font);
  const centred = (font, text, middle, capitals, colour) =>
    new Label(
      middle - Math.floor(paint.width(font, text) / 2),
      capTo(font, capitals),
      text,
      font,
      colour,
    );
  const books = sim.budget();
  win.clear();
  win.add(new BudgetSheet(face), 'sheet');
  // the two faces' buttons
  const [pillX, pillY] = at.pill;
  const spend = new FacePill(pillX, pillY, words('expenditures'), () =>
    budgetTurn(win, 'expenditures'),
  ).measure(paint);
  spend.chosen = face === 'expenditures';
  win.add(spend, 'expenditures');
  win.add(
    new FacePill(pillX + spend.w + at.pillGap, pillY, words('income'), () =>
      budgetTurn(win, 'income'),
    ).measure(paint),
    'income',
  ).chosen = face === 'income';
  // the box with the year's budget and the month, and the columns' headings
  const head = BUDGET_FONT.head;
  const faint = BUDGET_COLOUR.faint;
  const [dateX, dateCapitals] = at.dateWords;
  const year = (words('yearBudget') || '%s').replace('%s', String(sim.date.y));
  win.add(new Label(dateX, capTo(head, dateCapitals), year, head, faint), 'year');
  win.add(
    new Label(dateX, capTo(head, dateCapitals + at.headLine), monthWords(sim.date), head, faint),
    'month',
  );
  const heads = at.heads;
  const twoLines = (key, middle, name) => {
    const text = words(key);
    // the game's headings of two words to a line: the last word goes under the rest
    const cut = text.lastIndexOf(' ');
    const lines =
      cut > 0 && (key === 'yearEnd' || key.startsWith('toDate') || key === 'meetAdvisor')
        ? [text.slice(0, cut), text.slice(cut + 1)]
        : [text];
    lines.forEach((line, index) =>
      win.add(
        centred(head, line, middle, heads.top + index * at.headLine, faint),
        name + (index + 1),
      ),
    );
  };
  twoLines('adjust', heads.adjust, 'adjust');
  twoLines(face === 'income' ? 'toDateIncome' : 'toDateExpense', heads.toDate, 'toDate');
  twoLines('yearEnd', heads.yearEnd, 'yearEnd');
  twoLines('meetAdvisor', heads.meet, 'meet');
  // the rows
  const row9 = BUDGET_FONT.row;
  const figure9 = BUDGET_FONT.figure;
  const { left, wide, down } = at.figures;
  BUDGET_ROWS[face].forEach((row, index) => {
    if (!row) {
      return;
    }
    const top = rowTop(index);
    win.add(
      new Label(
        at.name[0],
        capTo(row9, top + at.name[1]),
        words(row.key),
        row9,
        BUDGET_COLOUR.navy,
      ),
      'name-' + row.key,
    );
    rowFigures(books, figuresKey(face, row.key)).forEach((value, column) => {
      const text = budgetMoney(value);
      win.add(
        new Label(
          left[column],
          capTo(figure9, top + down + at.figureDown),
          text,
          figure9,
          value < 0 ? BUDGET_COLOUR.out : BUDGET_COLOUR.figure,
          wide[column] - at.figureIn,
          'right',
        ),
        'figure-' + row.key + '-' + column,
      );
    });
    if (row.opens) {
      const strip = {
        file: UI_FILE.gonzo,
        number: BUDGET_PICTURES[row.opens],
        w: BUTTON_WIDE,
        h: BUTTON_TALL,
      };
      const command =
        row.opens === 'ordinances'
          ? BUDGET_ORDINANCES
          : row.opens === 'deals'
            ? BUDGET_NEIGHBORS
            : 0;
      // the Loans window is the Budget's own (0x34 makes it, SIMMISC 0x10024367): it opens over
      // the Budget, which lays its figures out again when it is put away
      const opens =
        row.opens === 'loans'
          ? () => openLoans(() => openBudget())
          : row.opens === 'business'
            ? () => openBusiness(() => openBudget())
            : () => runCommand(command, 0);
      const button = win.add(
        new StripButton(at.opens[0], top + at.opens[1], strip, opens),
        'opens-' + row.key,
      );
      // the windows these open: the ordinances' and the neighbours' where the page has them, the
      // loans' where the city's file keeps loans, the business deals' always
      button.disabled =
        row.opens === 'loans'
          ? !loansKept()
          : row.opens === 'business'
            ? false
            : !command || !actFor({ sends: command, param: 0 });
    }
    const ask = { file: UI_FILE.sys, number: BUDGET_PICTURES.ask, w: BUTTON_WIDE, h: BUTTON_TALL };
    if (row.help) {
      win.add(
        new StripButton(at.ask[0], top + at.ask[1], ask, () => budgetHelp(desk, row.help)),
        'ask-' + row.key,
      );
    }
    if (row.asks) {
      const word = budgetAdvice(sim, row.asks);
      const button = win.add(
        new StripButton(at.ask[0], top + at.ask[1], ask, () => budgetMeet(desk, word)),
        'ask-' + row.key,
      );
      button.disabled = !word;
    }
    if (row.slider) {
      win.add(
        new FundingSlider(top, books.funding[row.slider], (pct) => {
          sim.setFunding(row.slider, pct);
          budgetRefresh(win);
        }),
        'slider-' + row.key,
      );
    }
    if (row.tax) {
      const rate = books.taxRates[row.tax];
      const [ax, ay] = at.arrows;
      // a step from the rate the simulation has when pressed, which another window may have set
      const set = (by) => {
        sim.setTax(row.tax, Math.max(0, Math.min(TAX_MOST, sim.taxRates[row.tax] + by)));
        budgetRefresh(win);
      };
      const up = win.add(new TaxArrow(ax, top + ay, true, () => set(1)), 'up-' + row.key);
      const downArrow = win.add(
        new TaxArrow(ax, top + ay + at.arrowsDownBelow, false, () => set(-1)),
        'down-' + row.key,
      );
      up.disabled = rate >= TAX_MOST;
      downArrow.disabled = rate <= 0;
      const [rx, ry, rw] = at.rate;
      win.add(
        new Label(
          rx,
          capTo(row9, top + ry + at.rateDown),
          String(rate),
          row9,
          COLOUR.text,
          rw - at.figureIn - 2,
          'right',
        ),
        'rate-' + row.key,
      );
    }
  });
  // the foot
  const figures = footFigures(
    books,
    state.city.funds === null ? 0 : state.city.funds,
    income,
    expense,
  );
  at.foot.forEach(([fx, fy, fw], box) => {
    FOOT_LINES[box].forEach(([key, column, red], line) => {
      const capitals = fy + at.footDown[box] + line * at.footLine;
      const text = words(key);
      win.add(
        new Label(
          at.footWordsEnd - paint.width(row9, text),
          capTo(row9, capitals),
          text,
          row9,
          red ? BUDGET_COLOUR.out : BUDGET_COLOUR.navy,
        ),
        'words-' + key,
      );
      const value = figures[key];
      const end = column ? fx + fw : left[0] + wide[0];
      win.add(
        new Label(
          fx,
          capTo(figure9, capitals),
          budgetMoney(value),
          figure9,
          value < 0 ? BUDGET_COLOUR.out : BUDGET_COLOUR.figure,
          end - fx - (column ? 0 : at.figureIn),
          'right',
        ),
        'foot-' + key,
      );
    });
  });
  // the financial adviser
  const [financeX, financeCapitals] = at.finance;
  const finance = words('meetFinance');
  const cut = finance.lastIndexOf(' ');
  [finance.slice(0, cut), finance.slice(cut + 1)].forEach((line, index) =>
    win.add(
      new Label(
        financeX,
        capTo(BUDGET_FONT.finance, financeCapitals + index * at.headLine),
        line,
        BUDGET_FONT.finance,
        faint,
      ),
      'finance' + (index + 1),
    ),
  );
  // the financial adviser's question mark opens their Discuss window on their news topics, as the
  // game's does (SIMMISC.DLL 0x1001e836: button 0x23 posts 0x724a82da with the adviser; SIMUI's
  // dispatcher sends it to 0x10003c19, the Discuss window on its first list)
  const ask = { file: UI_FILE.sys, number: BUDGET_PICTURES.ask, w: BUTTON_WIDE, h: BUTTON_TALL };
  win.add(
    new StripButton(...at.financeAsk, ask, () => openDiscuss(desk, 'finance', 'news')),
    'ask-finance',
  );
  // the tick sounds as a window's X (SIMMISC.DLL 0x1001e836: button 0x20 is event 21, the rest the
  // button's click)
  win.add(new PictureButton(...at.tick, 'ok', () => win.shut()), 'ok').sound = 'close';
  win.shows = face;
  desk.touch();
}

// Lays the figures out again after a slider or a rate has moved, keeping the control in hand.
function budgetRefresh(win) {
  const held = ui.desk.held;
  const name = held && held.name;
  budgetFill(win);
  if (name) {
    const same = win.controls.find((c) => c.name === name);
    if (same) {
      ui.desk.held = same;
    }
  }
}

// Shows the other face.
function budgetTurn(win, face) {
  budgetNow.face = face;
  budgetFill(win);
}

// Opens the Budget window, on the face it was last left on; the one open is laid out afresh.
// Returns the window, or null where there is no running city.
export function openBudget(face = budgetNow.face) {
  const desk = ui.desk;
  const sim = state.sim;
  if (!desk || !sim || !sim.ready || !state.city) {
    return null;
  }
  budgetNow.face = face;
  const before = desk.find('budget');
  if (before) {
    budgetFill(before);
    return before;
  }
  const win = new GameWindow({
    name: 'budget',
    w: BUDGET_AT.w,
    h: BUDGET_AT.h,
    title: desk.paint.art.text(BUDGET_TABLE, BUDGET_TEXT.title) || 'Budget',
    modal: true,
    shuts: false,
    close: () => {
      budgetNow.at = [win.x, win.y];
      budgetNow.win = null;
    },
  });
  budgetNow.win = win;
  budgetFill(win);
  const at = budgetNow.at || budgetOpensAt(desk.w, desk.h);
  return desk.open(win, at[0], at[1]);
}

// Has the toolbar's Budget button (and its key) open the window, and the clock wait while it is
// up, as the game's does (film: the date stands still behind it).
export function wireBudget() {
  const waitedBefore = clock.waits;
  clock.waits = () => !!(waitedBefore && waitedBefore()) || !!(ui.desk && ui.desk.find('budget'));
  onCommand(BUDGET_COMMAND, 0, () => openBudget());
}
