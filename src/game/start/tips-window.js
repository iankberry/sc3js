// The game's tips window, "The Llama Suggests . . .": one of its tips of the day on the llama's
// paper after a city opens, with Next Tip and "Show tips at startup".  As on film
// (docs/ui/OPENING-SCREENS-NOTES.md, "The tips window"): 307 by 274 in the middle of the screen, no
// X. The tick box is the game's own setting; this page keeps it with its settings
// (app/settings.js).
import { setSetting, settings } from '../../app/settings.js';
import { Control, Label, Paper, RoundButton, TickBox } from '../../gameui/controls.js';
import { GameWindow } from '../../gameui/desk.js';
import { PIECES } from '../../gameui/pieces.js';

// The tips' table (SC3StringsTOD): the tips are its texts 1 to 0x3a, then the window's own words.
const TIPS_TABLE = 'sc3stringstod';

const TIPS = { first: 1, last: 0x3a, title: 0x3b, next: 0x3c, show: 0x3d };

// The window as measured.  The tip's lines are no wider than `wide` (an estimate: the film's tip
// has lines up to 222 wide) and stand in the middle of the paper's height.
const TIPS_AT = {
  w: 307,
  h: 274,
  foot: 36,
  paper: [20, 39, 281, 171],
  llama: [96, 53],
  words: 37,
  wide: 246,
  line: 14,
  show: [24, 218],
  next: [16, 235, 82],
  ok: [257, 235],
};

// The llama on its paper.
class Llama extends Control {
  constructor(x, y) {
    super('llama', x, y, PIECES.llama.w, PIECES.llama.h);
  }
  draw(g, paint) {
    paint.piece(g, 'llama', 0, this.x, this.y);
  }
}

// The numbers of the tips the folder's table has.
export function tipNumbers(art) {
  const found = [];
  for (let number = TIPS.first; number <= TIPS.last; number++) {
    if (art.text(TIPS_TABLE, number)) {
      found.push(number);
    }
  }
  return found;
}

// Opens the tips window on a desk with one tip, picked by `pick` (a number from 0 up to 1, the
// page's dice).  Returns the window, or null where the folder's copy has no tips (one kept in the
// browser before the page read them).
export function openTips(desk, pick = Math.random()) {
  const art = desk.paint.art;
  const tips = tipNumbers(art);
  if (!tips.length) {
    return null;
  }
  const win = new GameWindow({
    name: 'tips',
    w: TIPS_AT.w,
    h: TIPS_AT.h,
    title: art.text(TIPS_TABLE, TIPS.title),
    modal: true,
    foot: TIPS_AT.foot,
    shuts: false,
    tick: true,
    tickAt: TIPS_AT.ok,
  });
  let at = Math.min(tips.length - 1, Math.floor(pick * tips.length));
  const fill = () => {
    win.clear();
    win.add(new Paper(...TIPS_AT.paper), 'paper');
    win.add(new Llama(...TIPS_AT.llama), 'llama');
    const lines = desk.paint.wrap('main9', art.text(TIPS_TABLE, tips[at]), TIPS_AT.wide);
    const top = TIPS_AT.paper[1] + Math.floor((TIPS_AT.paper[3] - lines.length * TIPS_AT.line) / 2);
    lines.forEach((line, index) => {
      win.add(new Label(TIPS_AT.words, top + index * TIPS_AT.line, line), 'tip' + (index + 1));
    });
    win.add(
      new TickBox(...TIPS_AT.show, art.text(TIPS_TABLE, TIPS.show), settings.tips, (on) => {
        setSetting('tips', on);
      }),
      'show',
    );
    win.add(
      new RoundButton(...TIPS_AT.next, art.text(TIPS_TABLE, TIPS.next), () => {
        at = (at + 1) % tips.length;
        fill();
      }),
      'next',
    );
    // which tip is on show, for the tests
    win.shown = tips[at];
    desk.touch();
  };
  fill();
  return desk.open(win, Math.floor((desk.w - TIPS_AT.w) / 2), Math.floor((desk.h - TIPS_AT.h) / 2));
}
