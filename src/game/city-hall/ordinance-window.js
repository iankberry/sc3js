// The game's Ordinances window: every ordinance on offer under the adviser who files it, each with
// its tick box, its name and what it costs or brings in a month in today's city, and the month's
// total of those in force.  A click on a tick box (or on its name) passes or repeals the
// ordinance.  As in the game the clock runs on while it is up, and its figures follow the city
// day by day.  What it lists and where is ordinance-layout.js; docs/ui/ORDINANCES-NOTES.md says
// what was measured and what is an estimate.  The money and the effects are the simulation's
// (sim/city-hall/ordinances.js), the same the viewer's plain list shows.
import { setSetting, settings } from '../../app/settings.js';
import { page, state } from '../../app/state.js';
import { Control, Label } from '../../gameui/controls.js';
import { GameWindow } from '../../gameui/desk.js';
import { COLOUR, plate } from '../../gameui/paint.js';
import { BUTTON, SCROLL, TICK } from '../../gameui/pieces.js';
import { ADVISERS } from '../../sim/city-hall/ordinances.js';
import {
  ADVISER_NAME,
  NAME_FONT,
  ORDINANCE_AT,
  ORDINANCE_BAR,
  ORDINANCE_FONT,
  ORDINANCE_TEXT,
  costColour,
  ordinanceHit,
  ordinanceMost,
  ordinanceOpensAt,
  ordinanceMoney,
  ordinanceRows,
  ordinanceThumb,
  totalColour,
} from './ordinance-layout.js';
import { openDiscuss } from '../advisers/discuss-window.js';
import { ui } from '../screen.js';
import { onCommand } from '../frame/tools.js';

// What the toolbar's Ordinances button sends (MenuItem.INI 0x10008002, a posted message), which
// is also what the game's Ctrl+O sends (SIMSPR.DLL 0x10049be7), and the Budget window's
// Ordinances button.
const ORDINANCES_COMMAND = 0x724a82d7;

// The window's texts table.
const ORDINANCE_TABLE = 'sc3stringswindow';

// How far one press of an arrow, or one step of the wheel, moves the list: a row (an estimate; the
// list itself moves by the pixel).
const ORDINANCE_STEP = ORDINANCE_AT.row;

// Our own words where the folder read has none of the window's texts.
const ORDINANCE_OWN_WORDS = {
  [ORDINANCE_TEXT.title]: 'Ordinances',
  [ORDINANCE_TEXT.name]: 'Ordinance',
  [ORDINANCE_TEXT.cost]: 'Current Monthly Cost',
  [ORDINANCE_TEXT.total]: 'Monthly OrdinanceTotal',
};

const ordinanceWords = (art, number) =>
  art.text(ORDINANCE_TABLE, number) || ORDINANCE_OWN_WORDS[number] || '';

// An ordinance's name, and an adviser's, from the simulation's texts.
const ordinanceSimWords = (number) => {
  const texts = state.assets && state.assets.simText;
  return ((texts && texts.get(number)) || '').trim();
};

// The ordinances as the window shows them now: those on offer in the simulation that is running,
// or none.
const ordinancesOnOffer = () => (state.sim && state.sim.ready ? state.sim.ordinances() : []);

// The blue square the tick is drawn on, with its lighter line round it.
class OrdinanceOkSquare extends Control {
  constructor() {
    super('square', ...ORDINANCE_AT.okLine);
  }
  draw(g) {
    plate(g, this.x, this.y, this.w, this.h);
  }
}

// The total of the ordinances in force: the label and, a gap to its right, the figure, ending under
// the costs' heading.
class OrdinanceTotal extends Control {
  constructor(label) {
    super('total', 0, ORDINANCE_AT.totalY, ORDINANCE_AT.headingRight, 14);
    this.label = label;
    this.amount = 0;
  }
  draw(g, paint) {
    const figure = ordinanceMoney(this.amount);
    const right = ORDINANCE_AT.headingRight;
    const left = right - paint.width(ORDINANCE_FONT, figure);
    paint.text(g, ORDINANCE_FONT, figure, left, this.y, totalColour(this.amount));
    const labelX = left - ORDINANCE_AT.totalGap - paint.width(ORDINANCE_FONT, this.label);
    paint.text(g, ORDINANCE_FONT, this.label, labelX, this.y, COLOUR.text);
  }
  get words() {
    return this.label + ' ' + ordinanceMoney(this.amount);
  }
  get value() {
    return String(this.amount);
  }
}

// The list: the advisers' bars and the ordinances' rows in the sunken box, moved by the pixel,
// with the scroll bar inside the box's right side when there is more than shows.  `change(key,
// on)` is called when an ordinance's tick box is clicked, `ask(adviser)` when the question mark
// on an adviser's bar is.
class OrdinanceList extends Control {
  constructor(change, ask = null) {
    super('list', ...ORDINANCE_AT.box);
    this.change = change;
    this.ask = ask;
    this.live = true;
    this.rows = [];
    this.keys = '';
    this.top = 0;
    // what the pointer is pressed on: { index, part } of a row, or 'up', 'down', 'thumb'
    this.grip = null;
    this.gripAt = 0;
    // the row the pointer is over, for the tick box's lit frame, and the bar whose question mark
    // it is over
    this.over = null;
    this.overAsk = null;
    this.paint = null;
  }
  // Takes the ordinances on offer; the rows are laid out again only when which are on offer
  // changes, so that the list stays where it was scrolled to.
  fill(list) {
    const keys = list.map((law) => law.key + (law.on ? '+' : '-')).join(' ');
    const sameLaws = keys.replace(/[+-]/g, '') === this.keys.replace(/[+-]/g, '');
    this.keys = keys;
    if (sameLaws) {
      const byKey = new Map(list.map((law) => [law.key, law]));
      for (const row of this.rows) {
        if (row.kind === 'law') {
          row.law = byKey.get(row.law.key) || row.law;
        }
      }
      return;
    }
    this.rows = ordinanceRows(list, ADVISERS);
    this.scrollTo(this.top);
  }
  get most() {
    return ordinanceMost(this.rows);
  }
  get scrolls() {
    return this.most > 0;
  }
  scrollTo(top) {
    this.top = Math.max(0, Math.min(this.most, Math.round(top)));
  }
  nameW(row) {
    const text = ordinanceSimWords(row.law.text) || row.law.key;
    return this.paint ? this.paint.width(NAME_FONT, text) : 0;
  }
  draw(g, paint, look) {
    this.paint = paint;
    paint.sunk(g, this.x, this.y, this.w, this.h);
    const [vx, vy, vw, vh] = ORDINANCE_AT.view;
    g.save();
    g.beginPath();
    g.rect(vx, vy, vw, vh);
    g.clip();
    const held = look.held && this.grip && typeof this.grip === 'object' ? this.grip : null;
    this.rows.forEach((row, index) => {
      const y = vy + row.top - this.top;
      if (y >= vy + vh || y + ORDINANCE_AT.adviser <= vy) {
        return;
      }
      if (row.kind === 'adviser') {
        const pressed = !!held && held.index === index && held.part === 'bubble' && look.hot;
        this.drawAdviser(g, paint, row, y, pressed, !held && this.overAsk === index);
      } else {
        const pressed = !!held && held.index === index && held.part === 'tick' && look.hot;
        const lit = !held && this.over === index;
        this.drawLaw(g, paint, row, y, pressed, lit);
      }
    });
    g.restore();
    if (this.scrolls) {
      this.drawBar(g, paint, look);
    }
  }
  drawAdviser(g, paint, row, y, pressed = false, lit = false) {
    const { left, wide, adviser: tall } = ORDINANCE_AT;
    plate(g, left, y, wide, tall);
    const [tx, ty] = ORDINANCE_AT.adviserText;
    paint.text(
      g,
      ORDINANCE_FONT,
      ordinanceSimWords(ADVISER_NAME[row.adviser]),
      tx,
      y + ty,
      COLOUR.text,
    );
    // the question mark opens the adviser's Discuss window on their ordinance briefings
    const [bx, by] = ORDINANCE_AT.bubble;
    const frame = !this.ask
      ? BUTTON.disabled
      : pressed
        ? BUTTON.pressed
        : lit
          ? BUTTON.hover
          : BUTTON.normal;
    paint.piece(g, 'bubble', frame, bx, y + by);
  }
  drawLaw(g, paint, row, y, pressed, lit) {
    const { law } = row;
    const [tx, ty] = ORDINANCE_AT.tick;
    const frame = (pressed ? TICK.pressed : lit ? TICK.hover : TICK.plain) + (law.on ? 0 : 1);
    paint.piece(g, 'tick', frame, tx, y + ty);
    const [nx, ny] = ORDINANCE_AT.name;
    paint.text(g, NAME_FONT, ordinanceSimWords(law.text) || law.key, nx, y + ny, COLOUR.text);
    const cost = ordinanceMoney(law.monthly);
    const cx = ORDINANCE_AT.costRight - paint.width(ORDINANCE_FONT, cost);
    paint.text(g, ORDINANCE_FONT, cost, cx, y + ny, costColour(law.on, law.monthly));
  }
  drawBar(g, paint, look) {
    const [x, top, tall] = ORDINANCE_AT.bar;
    const bottom = top + tall - ORDINANCE_BAR;
    const held = look.held ? this.grip : null;
    for (let y = top + ORDINANCE_BAR; y < bottom; y += ORDINANCE_BAR) {
      const rest = Math.min(ORDINANCE_BAR, bottom - y);
      paint.part(g, 'scroll', SCROLL.track, 0, 0, ORDINANCE_BAR, rest, x, y);
    }
    paint.piece(g, 'scroll', held === 'up' ? SCROLL.upPressed : SCROLL.up, x, top);
    paint.piece(g, 'scroll', held === 'down' ? SCROLL.downPressed : SCROLL.down, x, bottom);
    paint.piece(g, 'scroll', SCROLL.thumb, x, ordinanceThumb(this.top, this.most));
  }
  onBar(x) {
    const [bx] = ORDINANCE_AT.bar;
    return this.scrolls && x >= bx && x < bx + ORDINANCE_BAR;
  }
  press(x, y) {
    this.grip = null;
    const [, top, tall] = ORDINANCE_AT.bar;
    if (this.onBar(x)) {
      if (y < top || y >= top + tall) {
        return;
      }
      const thumb = ordinanceThumb(this.top, this.most);
      if (y < top + ORDINANCE_BAR) {
        this.grip = 'up';
        this.scrollTo(this.top - ORDINANCE_STEP);
      } else if (y >= top + tall - ORDINANCE_BAR) {
        this.grip = 'down';
        this.scrollTo(this.top + ORDINANCE_STEP);
      } else if (y >= thumb && y < thumb + ORDINANCE_BAR) {
        this.grip = 'thumb';
        this.gripAt = y - thumb;
      } else {
        // a click on the track turns a page towards it (an estimate: a page is what shows)
        const pageH = ORDINANCE_AT.view[3];
        this.scrollTo(this.top + (y < thumb ? -pageH : pageH));
      }
      return;
    }
    const hit = ordinanceHit(this.rows, this.top, x, y, (row) => this.nameW(row));
    if (hit && (hit.part === 'tick' || (hit.part === 'bubble' && this.ask))) {
      this.grip = { index: hit.index, part: hit.part };
    }
  }
  hover(x, y) {
    const hit = this.onBar(x)
      ? null
      : ordinanceHit(this.rows, this.top, x, y, (row) => this.nameW(row));
    this.over = hit && hit.part === 'tick' ? hit.index : null;
    this.overAsk = hit && hit.part === 'bubble' ? hit.index : null;
  }
  drag(x, y) {
    if (this.grip !== 'thumb') {
      return;
    }
    const first = ordinanceThumb(0, this.most);
    const last = ordinanceThumb(this.most, this.most);
    const part = (y - this.gripAt - first) / Math.max(1, last - first);
    this.scrollTo(part * this.most);
  }
  release(x, y, inside) {
    const grip = this.grip;
    this.grip = null;
    if (!inside || !grip || typeof grip !== 'object') {
      return;
    }
    const hit = ordinanceHit(this.rows, this.top, x, y, (row) => this.nameW(row));
    if (hit && hit.index === grip.index && hit.part === grip.part) {
      if (grip.part === 'bubble') {
        this.ask(hit.row.adviser);
      } else {
        const { law } = hit.row;
        this.change(law.key, !law.on);
      }
    }
  }
  wheel(steps) {
    this.scrollTo(this.top + steps * ORDINANCE_STEP);
  }
  // For the tests: the rows as shown (an adviser's name, or an ordinance's name, a tick or not and
  // its cost), and the list's state.
  get words() {
    return this.rows
      .map((row) =>
        row.kind === 'adviser'
          ? '# ' + ordinanceSimWords(ADVISER_NAME[row.adviser])
          : (row.law.on ? '[x] ' : '[ ] ') +
            (ordinanceSimWords(row.law.text) || row.law.key) +
            ' ' +
            ordinanceMoney(row.law.monthly),
      )
      .join('\n');
  }
  get value() {
    return JSON.stringify({
      top: this.top,
      most: this.most,
      scrolls: this.scrolls,
      thumb: ordinanceThumb(this.top, this.most),
      rows: this.rows.map((row) =>
        row.kind === 'adviser'
          ? { adviser: row.adviser, top: row.top }
          : { key: row.law.key, top: row.top, on: row.law.on, monthly: row.law.monthly },
      ),
    });
  }
}

// The window that is open, and its parts that follow the city.
const openOrdinance = { win: null, list: null, total: null, sim: null };

// Fills the list and the total from the simulation as it stands, and has the window drawn again.
export function showOrdinances() {
  const { win, list, total } = openOrdinance;
  if (!win || !win.desk) {
    return;
  }
  if (openOrdinance.sim !== state.sim) {
    // another city: its own ordinances, from the top
    openOrdinance.sim = state.sim;
    list.keys = '';
    list.top = 0;
  }
  const laws = ordinancesOnOffer();
  list.fill(laws);
  total.amount = laws.reduce((sum, law) => sum + (law.on ? law.monthly : 0), 0);
  win.desk.touch();
}

// Passes or repeals an ordinance from the window; the city is then unsaved.
function passOrdinance(key, on) {
  const sim = state.sim;
  if (!sim || !sim.ready || !sim.setOrdinance(key, on)) {
    return;
  }
  state.unsaved = true;
  // the game's window sounds an ordinance's tick with the small click, passed or not (SIMUI.DLL
  // 0x1000162d: events 42 and 43)
  if (ui.desk && ui.desk.heard) {
    ui.desk.heard('small');
  }
  showOrdinances();
}

// The question mark on an adviser's bar: the game plays the button's click and opens the adviser's
// Discuss window on their ordinance briefings (SIMUI.DLL 0x10001761 posts 0x724a82d1 with the
// adviser and 3).  The Ordinances window stays up.
function askAdviser(adviser) {
  const desk = ui.desk;
  if (!desk) {
    return;
  }
  if (desk.heard) {
    desk.heard('click');
  }
  openDiscuss(desk, adviser, 'ordinances');
}

// Opens the window, or brings it to the front where it is open already.  Returns it, or null where
// there is no city.
export function openOrdinanceWindow() {
  const desk = ui.desk;
  if (!desk || !state.sim || !state.sim.ready) {
    return null;
  }
  const before = desk.find('ordinances');
  if (before) {
    desk.open(before, before.x, before.y);
    showOrdinances();
    return before;
  }
  const art = desk.paint.art;
  const win = new GameWindow({
    name: 'ordinances',
    w: ORDINANCE_AT.w,
    h: ORDINANCE_AT.h,
    title: ordinanceWords(art, ORDINANCE_TEXT.title),
    strip: false,
    shuts: false,
    tick: true,
    tickAt: ORDINANCE_AT.ok,
    // put away by the tick or Esc, its place is kept for the next time, as the game keeps it
    close: () => {
      setSetting('ordinanceAt', [Math.max(0, win.x), Math.max(0, win.y)]);
      openOrdinance.win = openOrdinance.list = openOrdinance.total = openOrdinance.sim = null;
    },
  });
  // the tick sounds as a window's X (SIMUI.DLL 0x1000b3d2: 0x62be6007 is event 41)
  win.tick.sound = 'close';
  // the blue square goes under the tick, which the window made first
  win.controls.unshift(new OrdinanceOkSquare());
  const [hx, hy] = ORDINANCE_AT.heading;
  win.add(new Label(hx, hy, ordinanceWords(art, ORDINANCE_TEXT.name), ORDINANCE_FONT), 'heading');
  const costHeading = ordinanceWords(art, ORDINANCE_TEXT.cost);
  const costW = desk.paint.width(ORDINANCE_FONT, costHeading);
  win.add(
    new Label(ORDINANCE_AT.headingRight - costW, hy, costHeading, ORDINANCE_FONT),
    'costHeading',
  );
  const list = win.add(new OrdinanceList(passOrdinance, askAdviser), 'list');
  const total = win.add(new OrdinanceTotal(ordinanceWords(art, ORDINANCE_TEXT.total)), 'total');
  Object.assign(openOrdinance, { win, list, total, sim: state.sim });
  const at = settings.ordinanceAt || ordinanceOpensAt(desk.w, desk.h);
  desk.open(win, at[0], at[1]);
  showOrdinances();
  return win;
}

// Has the toolbar's Ordinances button (and Ctrl+O) open the window, and its figures follow the
// city each day.  The clock is not held: on film the date runs on while the window is up.
export function wireOrdinances() {
  onCommand(ORDINANCES_COMMAND, 0, openOrdinanceWindow);
  const ranBefore = page.dayRan;
  page.dayRan = (...args) => {
    ranBefore(...args);
    if (openOrdinance.win) {
      showOrdinances();
    }
  };
}
