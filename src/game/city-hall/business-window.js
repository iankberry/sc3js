// The game's Business Deals window: the buildings of the business deals that stand in the city,
// each with what it brings in a month, and the month's total; the financial adviser's page of help
// on business deals behind the question mark; and the tick.  The Budget window's Income face opens
// it, and it must be answered before the Budget can be used again.  What it lists is the
// simulation's (sim/city-hall/rewards.js: dealPays); where things go is business-layout.js, and
// docs/ui/LOANS-NOTES.md says what was read and what is an estimate.
import { state } from '../../app/state.js';
import { Control, Label, PictureButton, StripButton } from '../../gameui/controls.js';
import { GameWindow } from '../../gameui/desk.js';
import { COLOUR, plate } from '../../gameui/paint.js';
import { PIECES } from '../../gameui/pieces.js';
import { UI_FILE } from '../../gameui/art.js';
import { adviserHelp } from '../advisers/adviser-window.js';
import { BUDGET_PICTURES, BUTTON_TALL, BUTTON_WIDE, budgetMoney } from './budget-layout.js';
import {
  BUSINESS_AT,
  BUSINESS_FONT,
  BUSINESS_OWN_WORDS,
  BUSINESS_PLACE,
  BUSINESS_TABLE,
  BUSINESS_TEXT,
  businessMoney,
  businessRows,
  placeOf,
  plateButton,
} from './business-layout.js';
import { ui } from '../screen.js';

// The adviser's page of help on business deals, which the question mark sends (0x1001efba).
const BUSINESS_HELP = 0xbbd;

// Where the window was left, and what to do when it is put away.
const businessNow = { at: null, closed: null };

const businessWords = (art, number) =>
  art.text(BUSINESS_TABLE, number) || BUSINESS_OWN_WORDS[number] || '';

// A building's name as the game shows it (assets.buildingName).
const businessName = (id) => (state.assets ? state.assets.buildingName(0x57e, id) : '');

// The rows and the total as the city stands.
export function businessNowRows() {
  const sim = state.sim;
  if (!sim || !sim.ready || !sim.rewards) {
    return { rows: [], total: 0 };
  }
  const deals = [...sim.rewards.values()].filter((item) => item.deal);
  const standing = state.city.buildings.filter((building) => sim.standing(building.fam));
  return businessRows(deals, (item) => sim.dealPays(item), standing);
}

// The list: its sunken box, and a row for each deal, the building's name at the left and its
// monthly sum at the right.
class BusinessList extends Control {
  constructor(rows) {
    super('list', ...BUSINESS_AT.list);
    this.rows = rows;
  }
  draw(g, paint) {
    const { x, y, w, h } = this;
    paint.sunk(g, x, y, w, h);
    const line = paint.line(BUSINESS_FONT);
    const into = BUSINESS_AT.listIn;
    g.save();
    g.beginPath();
    g.rect(x + 1, y + 1, w - 2, h - 2);
    g.clip();
    this.rows.forEach((row, k) => {
      const top = y + into + k * line;
      const name = businessName(row.id);
      paint.text(g, BUSINESS_FONT, name, x + into, top, COLOUR.text);
      const sum = businessMoney(row.amount, budgetMoney);
      const sumX = x + w - into - paint.width(BUSINESS_FONT, sum);
      paint.text(g, BUSINESS_FONT, sum, sumX, top, COLOUR.text);
    });
    g.restore();
  }
  get words() {
    return this.rows
      .map((row) => businessName(row.id) + ' ' + businessMoney(row.amount, budgetMoney))
      .join('\n');
  }
  get value() {
    return JSON.stringify(this.rows);
  }
}

// The two plates under the question mark and the tick.
class BusinessPlates extends Control {
  constructor() {
    super('plates', 0, 0, 0, 0);
  }
  draw(g) {
    const [w, h] = BUSINESS_AT.plate;
    for (const [x, y] of [BUSINESS_AT.askPlate, BUSINESS_AT.tickPlate]) {
      plate(g, x, y, w, h);
    }
  }
}

// A label as the game's text controls lay their words: in the box [x, y, w, h], 2 in from its
// edges, wrapped to it, placed by the code's number (BUSINESS_PLACE).  Returns a label a line.
function businessLabels(paint, text, [x, y, w, h], code) {
  const pad = BUSINESS_AT.labelPad;
  const inner = w - 2 * pad;
  const lines = paint.wrap(BUSINESS_FONT, text, inner);
  const line = paint.line(BUSINESS_FONT);
  const [column, row] = placeOf(code);
  const tall = lines.length * line;
  const top = y + pad + Math.trunc(((h - 2 * pad - tall) * row) / 2);
  return lines.map((words, k) => {
    const wide = paint.width(BUSINESS_FONT, words);
    const left = x + pad + Math.trunc(((inner - wide) * column) / 2);
    return new Label(left, top + k * line, words, BUSINESS_FONT, COLOUR.text);
  });
}

// Lays the window out afresh from the city as it stands.
function businessFill(win) {
  const desk = ui.desk;
  const paint = desk.paint;
  const art = paint.art;
  const at = BUSINESS_AT;
  const add = (labels, name) =>
    labels.forEach((label, k) => win.add(label, name + (labels.length > 1 ? k + 1 : '')));
  win.clear();
  win.add(new BusinessPlates(), 'plates');
  const { rows, total } = businessNowRows();
  add(
    businessLabels(
      paint,
      businessWords(art, BUSINESS_TEXT.current),
      at.heads,
      BUSINESS_PLACE.current,
    ),
    'current',
  );
  add(
    businessLabels(
      paint,
      businessWords(art, BUSINESS_TEXT.monthly),
      at.heads,
      BUSINESS_PLACE.monthly,
    ),
    'monthly',
  );
  win.add(new BusinessList(rows), 'list');
  const totalWords =
    businessWords(art, BUSINESS_TEXT.total) + ' ' + businessMoney(total, budgetMoney);
  add(businessLabels(paint, totalWords, at.total, BUSINESS_PLACE.total), 'total');
  add(
    businessLabels(
      paint,
      businessWords(art, BUSINESS_TEXT.briefing),
      at.briefing,
      BUSINESS_PLACE.briefing,
    ),
    'briefing',
  );
  const ask = { file: UI_FILE.sys, number: BUDGET_PICTURES.ask, w: BUTTON_WIDE, h: BUTTON_TALL };
  win.add(
    new StripButton(...plateButton(at.askPlate, BUTTON_WIDE, BUTTON_TALL), ask, () =>
      adviserHelp(desk, BUSINESS_HELP),
    ),
    'ask',
  );
  const tick = PIECES.ok;
  // the tick sounds as the X (SIMUI.DLL 0x1001df3a: 0x62fa59f1 is event 35, the question mark
  // 0x22fa718e the button's click)
  win.add(
    new PictureButton(...plateButton(at.tickPlate, tick.w, tick.h), 'ok', () => win.shut()),
    'ok',
  ).sound = 'close';
  desk.touch();
}

// Opens the Business Deals window, or lays the open one out afresh.  `closed` is called when it
// is put away.  Returns the window, or null where there is no running city.
export function openBusiness(closed = null) {
  const desk = ui.desk;
  const sim = state.sim;
  if (!desk || !sim || !sim.ready || !state.city) {
    return null;
  }
  const before = desk.find('business');
  if (closed || !before) {
    // a second opening keeps what the first asked for on closing unless it asks for something
    businessNow.closed = closed;
  }
  if (before) {
    businessFill(before);
    return before;
  }
  const win = new GameWindow({
    name: 'business',
    w: BUSINESS_AT.w,
    h: BUSINESS_AT.h,
    title: businessWords(desk.paint.art, BUSINESS_TEXT.title),
    modal: true,
    strip: false,
    shuts: false,
    close: () => {
      businessNow.at = [win.x, win.y];
      const then = businessNow.closed;
      businessNow.closed = null;
      if (then) {
        then();
      }
    },
  });
  businessFill(win);
  // the game puts it in the middle of the screen (0x1001f007), then where it was left
  const at = businessNow.at || [
    Math.trunc((desk.w - BUSINESS_AT.w) / 2),
    Math.trunc((desk.h - BUSINESS_AT.h) / 2),
  ];
  return desk.open(win, Math.max(0, at[0]), Math.max(0, at[1]));
}
