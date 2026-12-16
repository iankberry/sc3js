// The game's opening screens: the title picture and the main menu with its animated buttons,
// drawn for a screen of 800 by 600 and fitted to the window (opening-layout.js).  They are one
// piece of the desk that covers all of it, so the game's windows open over the menu as they do
// over the city, and the pointer reaches the buttons through the desk like everything else.
// While they are up no city is open: this module draws the screen itself, since the shared loop
// (app/draw.js) draws only a city.  docs/ui/OPENING-SCREENS-NOTES.md says what was measured and
// what is an estimate.
import { ctx, state } from '../../app/state.js';
import { parseIni } from '../../formats/settings.js';
import { UI_FILE } from '../../gameui/art.js';
import { Control } from '../../gameui/controls.js';
import { GameWindow } from '../../gameui/desk.js';
import { blankCanvas } from '../../gameui/paint.js';
import {
  CREDITS_FADE,
  CREDITS_LOGO,
  CREDITS_PACE,
  CREDITS_TABLE,
  CREDITS_TEXT,
  CREDIT_STYLE,
  creditRows,
  creditsPlace,
  creditsEnded,
  creditsRollOn,
  creditRowTop,
} from './credits-layout.js';
import { el } from '../elements.js';
import {
  MENU_BACKDROP,
  MENU_FRAME_MS,
  MENU_LABEL,
  MENU_LOGO,
  MENU_BUTTONS,
  MENU_SCREEN,
  MENU_SHEET,
  TITLE_PICTURE,
  placeOnDesk,
  wholeScale,
} from './opening-layout.js';
import { display, drawDesk, layDesk, ui } from '../screen.js';

// How long the title picture stays before the menu, in thousandths of a second: on film between
// 0.4 and 0.7 of a second.
const TITLE_SHOWN_MS = 600;

// The opening screens as they stand: which is up ('' none, 'title', 'menu', 'credits' after a
// click on the maker's sign, or 'left' after Exit: the title picture again, where the game would
// have closed), the desk's piece they are, the button under the pointer and since when, when the
// door was clicked, when the title went up, whether the loop that draws them is running, and the
// credits' rows and roll (credits-layout.js) while they are up.
export const opening = {
  stage: '',
  win: null,
  hot: null,
  hotSince: 0,
  door: 0,
  titleAt: 0,
  running: false,
  credits: null,
};

// What a click on each button does, by the button's name (file-commands.js fills it).
const menuDoes = new Map();

// Says what a click on one of the menu's buttons does.
export function onMenu(name, run) {
  menuDoes.set(name, run);
}

// One picture of a sheet of four across: drawn with its top left corner at (x, y).
function drawSheetFrame(g, image, spec, openingFrame, x, y) {
  if (image) {
    const fromX = (openingFrame % MENU_SHEET.across) * spec.w;
    const fromY = Math.floor(openingFrame / MENU_SHEET.across) * spec.h;
    g.drawImage(image, fromX, fromY, spec.w, spec.h, x, y, spec.w, spec.h);
  }
}

// A button of the menu: its picture, which moves while the pointer is on it, and its words.  Its
// rectangle holds both; the pointer is on it where the picture at rest is not see-through, or on
// the words.
class MenuButton extends Control {
  constructor(spec, text, click) {
    super('menubutton', 0, 0, 0, 0);
    this.spec = spec;
    this.text = text;
    this.click = click;
    this.live = true;
    this.frame = 0;
    // the sheet on show: the button's own, or the door's second one after the click
    this.sheet = spec.number;
    // where the picture and the words are inside the rectangle
    this.pictureAt = [0, 0];
    this.wordsAt = [0, 0];
    this.wordsSize = [0, 0];
  }
  // Puts the button where its picture's top left corner is at (x, y) of the desk's piece.
  layAt(x, y, paint) {
    const spec = this.spec;
    const wordsX = x + spec.label[0] - spec.x;
    const wordsY = y + spec.label[1] - spec.y;
    const wordsW = paint.width(MENU_LABEL.font, this.text) + 1;
    const wordsH = paint.line(MENU_LABEL.font) + 1;
    this.x = Math.min(x, wordsX);
    this.y = Math.min(y, wordsY);
    this.w = Math.max(x + spec.w, wordsX + wordsW) - this.x;
    this.h = Math.max(y + spec.h, wordsY + wordsH) - this.y;
    this.pictureAt = [x - this.x, y - this.y];
    this.wordsAt = [wordsX - this.x, wordsY - this.y];
    this.wordsSize = [wordsW, wordsH];
    this.art = paint.art.picture(UI_FILE.main, spec.number);
  }
  has(x, y) {
    if (!super.has(x, y)) {
      return false;
    }
    const inX = x - this.x;
    const inY = y - this.y;
    const [wordsX, wordsY] = this.wordsAt;
    if (
      inX >= wordsX &&
      inY >= wordsY &&
      inX < wordsX + this.wordsSize[0] &&
      inY < wordsY + this.wordsSize[1]
    ) {
      return true;
    }
    const px = inX - this.pictureAt[0];
    const py = inY - this.pictureAt[1];
    const art = this.art;
    return (
      !!art &&
      px >= 0 &&
      py >= 0 &&
      px < this.spec.w &&
      py < this.spec.h &&
      !!art.px[py * art.w + px]
    );
  }
  draw(g, paint, look) {
    const image = paint.image(UI_FILE.main, this.sheet);
    const [pictureX, pictureY] = this.pictureAt;
    drawSheetFrame(g, image, this.spec, this.frame, this.x + pictureX, this.y + pictureY);
    const x = this.x + this.wordsAt[0];
    const y = this.y + this.wordsAt[1];
    paint.text(g, MENU_LABEL.font, this.text, x + 1, y + 1, MENU_LABEL.shadow);
    paint.text(g, MENU_LABEL.font, this.text, x, y, look.hot ? MENU_LABEL.hot : MENU_LABEL.rest);
  }
  release(x, y, inside) {
    if (inside && this.click) {
      this.click();
    }
  }
  get words() {
    return this.text;
  }
  get value() {
    return this.frame;
  }
}

// The maker's sign: a click on it rolls the credits.
class MenuSign extends Control {
  constructor() {
    super('menusign', 0, 0, MENU_LOGO.w, MENU_LOGO.h);
    this.live = true;
  }
  release(x, y, inside) {
    if (inside) {
      showCredits();
    }
  }
  draw(g, paint) {
    drawSheetFrame(
      g,
      paint.image(UI_FILE.main, MENU_LOGO.number),
      MENU_LOGO,
      MENU_LOGO.rest,
      this.x,
      this.y,
    );
  }
}

// Puts the menu's buttons where they belong on the desk as it now is.
function layMenu() {
  const win = opening.win;
  const paint = ui.desk.paint;
  for (const control of win.controls) {
    if (control.layAt) {
      control.layAt(...placeOnDesk(win.w, win.h, control.spec), paint);
    } else if (control.kind === 'menusign') {
      [control.x, control.y] = placeOnDesk(win.w, win.h, MENU_LOGO);
    }
  }
}

// Draws the desk's piece: black, and on it the title picture or the menu's backdrop at the
// desk's own scale.
function paintOpening(g, paint) {
  const win = opening.win;
  g.fillStyle = '#000000';
  g.fillRect(0, 0, win.w, win.h);
  if (opening.stage === 'menu') {
    const [x, y] = placeOnDesk(win.w, win.h, { x: 0, y: 0, ...MENU_SCREEN });
    const image = paint.image(UI_FILE.main, MENU_BACKDROP);
    if (image) {
      g.drawImage(image, x, y);
    }
    return;
  }
  if (opening.stage === 'credits') {
    paintCredits(g, paint);
    return;
  }
  const image = paint.image(UI_FILE.main, TITLE_PICTURE.number);
  if (image) {
    const at = {
      x: (MENU_SCREEN.w - TITLE_PICTURE.w) / 2,
      y: (MENU_SCREEN.h - TITLE_PICTURE.h) / 2,
      w: TITLE_PICTURE.w,
      h: TITLE_PICTURE.h,
    };
    g.drawImage(image, ...placeOnDesk(win.w, win.h, at));
  }
}

// Sets the scale for the screen now up and lays the desk out again.
function fitOpening() {
  ui.fit = () => wholeScale(display.w, display.h);
  layDesk();
  if (opening.win) {
    ui.desk.keepInside(opening.win);
  }
  ui.desk.touch();
}

// Moves the buttons' pictures on, shows them only while nothing lies over the menu, and draws
// the screen when anything on it has changed.
function openingFrame(now) {
  if (!ui.opening || !ui.desk || !opening.win) {
    opening.running = false;
    return;
  }
  requestAnimationFrame(openingFrame);
  const desk = ui.desk;
  const win = opening.win;
  // a window over the menu takes its buttons, their words and the sign away, as on film
  const covered = opening.stage === 'menu' && desk.front !== win;
  const hot = !covered && desk.hot && desk.hot.spec ? desk.hot : null;
  if (hot !== opening.hot) {
    opening.hot = hot;
    opening.hotSince = now;
  }
  let changed = false;
  for (const control of win.controls) {
    if (control.hidden !== covered) {
      control.hidden = covered;
      changed = true;
    }
    if (!control.spec) {
      continue;
    }
    let shows =
      control === hot
        ? Math.floor((now - opening.hotSince) / MENU_FRAME_MS) % MENU_SHEET.frames
        : 0;
    let sheet = control.spec.number;
    if (control.spec.clicked && opening.door) {
      // the door opens once, then the click is acted on
      const step = Math.floor((now - opening.door) / MENU_FRAME_MS);
      sheet = control.spec.clicked;
      shows = Math.min(MENU_SHEET.frames - 1, step);
      if (step >= MENU_SHEET.frames) {
        opening.door = 0;
        const run = menuDoes.get(control.spec.name);
        if (run) {
          run();
        }
      }
    }
    if (shows !== control.frame || sheet !== control.sheet) {
      control.frame = shows;
      control.sheet = sheet;
      changed = true;
    }
  }
  if (opening.stage === 'credits' && opening.credits) {
    const credits = opening.credits;
    if (creditsRollOn(credits.roll, now, credits.perMinute) > 0) {
      changed = true;
    }
    const place = creditsPlace(MENU_SCREEN.w, MENU_SCREEN.h).column;
    if (creditsEnded(credits.rows.length, credits.roll.rolled, place.h, credits.line)) {
      backToMenu();
    }
  }
  if (changed) {
    desk.touch();
  }
  // a city being opened is drawn by the shared loop, the desk over it
  if (state.scene) {
    return;
  }
  if (state.dirty || desk.stale) {
    state.dirty = false;
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, display.w, display.h);
    drawDesk();
  }
}

// Whether the folder has what the opening screens are drawn from.
export function canOpen() {
  const art = ui.desk ? ui.desk.paint.art : null;
  return !!art && !!art.picture(UI_FILE.main, MENU_BACKDROP) && !!art.font(MENU_LABEL.font);
}

// A line of our own under the opening screens (what is being read; where the game would have
// closed), or none.
export function openingNote(text = '') {
  el('openingnote').textContent = text;
  el('openingnote').hidden = !text;
}

// Puts the desk's piece up if it is not, and shows one of the screens on it.
function showOpening(stage) {
  const desk = ui.desk;
  opening.stage = stage;
  if (stage !== 'credits') {
    opening.credits = null;
  }
  if (!opening.win || opening.win.desk !== desk || !desk.windows.includes(opening.win)) {
    const win = new GameWindow({
      name: 'opening',
      w: 1,
      h: 1,
      panel: true,
      place: (w, h) => {
        win.x = 0;
        win.y = 0;
        win.w = w;
        win.h = h;
        layMenu();
      },
      paintPanel: paintOpening,
    });
    opening.win = win;
    ui.opening = true;
    ui.fit = () => wholeScale(display.w, display.h);
    layDesk();
    desk.open(win);
  }
  const win = opening.win;
  win.controls = [];
  opening.hot = null;
  opening.door = 0;
  if (stage === 'menu') {
    const art = desk.paint.art;
    for (const spec of MENU_BUTTONS) {
      const text = art.text(spec.text[0], spec.text[1]);
      const button = new MenuButton(spec, text, () => {
        if (spec.clicked) {
          opening.door = performance.now();
        } else if (menuDoes.has(spec.name)) {
          menuDoes.get(spec.name)();
        }
      });
      // every menu button plays 13 (SC3U.exe 0x0043b51d)
      button.sound = 'tick';
      win.add(button, spec.name);
    }
    win.add(new MenuSign(), 'sign');
  }
  fitOpening();
  state.dirty = true;
  if (!opening.running) {
    opening.running = true;
    requestAnimationFrame(openingFrame);
  }
}

// Shows the title picture: while the game is read, and before the menu.
export function showTitle() {
  opening.titleAt = performance.now();
  showOpening('title');
}

// Shows the main menu, once the title picture has had its time.
export async function showMenu() {
  if (opening.stage !== 'title') {
    showTitle();
  }
  const left = TITLE_SHOWN_MS - (performance.now() - opening.titleAt);
  if (left > 0) {
    await new Promise((done) => setTimeout(done, left));
  }
  if (ui.opening && opening.stage === 'title') {
    openingNote();
    showOpening('menu');
  }
}

// The menu again straight away, without the title picture first.
function backToMenu() {
  opening.stage = 'title';
  opening.titleAt = 0;
  showMenu();
}

// The credits on the desk's piece: the logo, and the rows that are in the column, faded at its
// top and foot.  The column is drawn on a canvas of its own so that the fade takes only its rows.
function paintCredits(g, paint) {
  const win = opening.win;
  const credits = opening.credits;
  const place = creditsPlace(MENU_SCREEN.w, MENU_SCREEN.h);
  const logo = paint.image(UI_FILE.main, CREDITS_LOGO.number);
  if (logo) {
    const [x, y] = place.logo;
    g.drawImage(logo, ...placeOnDesk(win.w, win.h, { x, y, w: CREDITS_LOGO.w, h: CREDITS_LOGO.h }));
  }
  if (!credits) {
    return;
  }
  const column = place.column;
  if (!credits.canvas) {
    [credits.canvas, credits.g] = blankCanvas(column.w, column.h);
  }
  const c = credits.g;
  c.globalCompositeOperation = 'source-over';
  c.clearRect(0, 0, column.w, column.h);
  const font = CREDITS_TEXT.font;
  const drop = CREDITS_TEXT.drop;
  const words = (text, x, y) => {
    paint.text(c, font, text, x + drop, y + drop, CREDITS_TEXT.shadow);
    paint.text(c, font, text, x, y, CREDITS_TEXT.colour);
  };
  const first = Math.max(0, Math.floor((credits.roll.rolled - column.h - 20) / credits.line) - 1);
  for (let k = first; k < credits.rows.length; k++) {
    const y = creditRowTop(k, credits.roll.rolled, column.h, credits.line);
    if (y >= column.h) {
      break;
    }
    if (y + credits.line + drop < 0) {
      continue;
    }
    const row = credits.rows[k];
    if (row.style === CREDIT_STYLE.title) {
      words(row.left, Math.floor((column.w - paint.width(font, row.left)) / 2), y);
      continue;
    }
    if (row.left) {
      words(row.left, 0, y);
    }
    if (row.right) {
      words(row.right, column.w - paint.width(font, row.right), y);
    }
  }
  // the fade: nothing at the very edge, all of it 72 pixels in
  c.globalCompositeOperation = 'destination-in';
  const fade = c.createLinearGradient(0, 0, 0, column.h);
  const edge = Math.min(0.5, CREDITS_FADE / column.h);
  fade.addColorStop(0, 'rgba(0,0,0,0)');
  fade.addColorStop(edge, 'rgba(0,0,0,1)');
  fade.addColorStop(1 - edge, 'rgba(0,0,0,1)');
  fade.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = fade;
  c.fillRect(0, 0, column.w, column.h);
  c.globalCompositeOperation = 'source-over';
  g.drawImage(credits.canvas, ...placeOnDesk(win.w, win.h, column));
}

// Rolls the game's credits from the main menu: the rows from the text table, the pace from the
// settings file where the folder has it.  A click or Esc, or the end of the roll, leads back to
// the menu (the click and the key are ours: what the game's screen answers was not read).
function showCredits() {
  const desk = ui.desk;
  const art = desk.paint.art;
  const rows = creditRows((n) => art.text(CREDITS_TABLE, n));
  const tune = state.assets ? parseIni(state.assets.ini.get('sc3tune.ini') || []) : {};
  const rate = Number(
    tune.CreditsTunables && tune.CreditsTunables.get('ScrollRateInPixelsPerMinute'),
  );
  opening.credits = {
    rows,
    line: Math.max(1, desk.paint.line(CREDITS_TEXT.font)),
    perMinute: rate > 0 ? rate : CREDITS_PACE.perMinute,
    roll: { rolled: 0, since: performance.now() },
    canvas: null,
    g: null,
  };
  showOpening('credits');
  const back = new Control('hotspot', 0, 0, 100000, 100000);
  back.live = true;
  back.quiet = true;
  back.release = () => backToMenu();
  opening.win.add(back, 'back');
}

// Esc on the opening screens: the credits go back to the menu.  Returns whether it was taken.
export function openingEscape() {
  if (ui.opening && opening.stage === 'credits') {
    backToMenu();
    return true;
  }
  return false;
}

// Shows the title picture where the game would have closed, with a line of ours; a click there
// brings the menu back.
export function showLeft() {
  showOpening('left');
  const back = new Control('hotspot', 0, 0, 100000, 100000);
  back.live = true;
  back.quiet = true;
  back.release = () => {
    opening.stage = 'title';
    opening.titleAt = 0;
    showMenu();
  };
  opening.win.add(back, 'back');
  openingNote('The game would close here. Click anywhere to go back to its menu.');
}

// Takes the opening screens away: a city is about to be shown.
export function closeOpening() {
  const desk = ui.desk;
  if (opening.win && desk) {
    desk.close(opening.win);
  }
  opening.win = null;
  opening.stage = '';
  ui.opening = false;
  ui.fit = null;
  openingNote();
  layDesk();
  if (desk) {
    // the windows left open go to the middle of the screen at its new scale
    for (const win of desk.windows) {
      if (!win.panel) {
        win.x = Math.floor((desk.w - win.w) / 2);
        win.y = Math.floor((desk.h - win.h) / 2);
      }
    }
    desk.touch();
  }
  state.dirty = true;
}

// The opening screens again after a setting changed (the size of the interface).
export function openingAgain() {
  if (ui.opening && opening.win) {
    fitOpening();
    state.dirty = true;
  }
}
