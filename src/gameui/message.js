// A message box as the game draws it: a sign, some words on their paper and one or more pill
// buttons on a plate along the bottom, which must be answered before anything else.  Measured on
// the game's Exit question (docs/ui/OPENING-SCREENS-NOTES.md, "Messages, and Exit"): the box 288 by
// 139, no strip down its left side; the paper from 4 to 283 across and 39 to 91 down; the sign 12
// in; one line of words 58 down, its middle 161 across; the buttons 98 wide and 10 apart, 38 above
// the bottom. What a message with more words or more buttons looks like is not on film: the paper
// grows by a line's height for each further line and the box by as much as further buttons need, an
// estimate.
import { Control, Label, PILL_WIDE, Paper, PictureButton, PillButton } from './controls.js';
import { GameWindow } from './desk.js';
import { PIECES } from './pieces.js';

// The sign's frames in its picture.
export const SIGN = { error: 0, warning: 1, note: 2, question: 3 };

// One of the four signs.
class Sign extends Control {
  constructor(x, y, which) {
    super('sign', x, y, PIECES.sign.w, PIECES.sign.h);
    this.which = which;
  }
  draw(g, paint) {
    paint.piece(g, 'sign', this.which, this.x, this.y);
  }
}

// The box as measured: its width, the paper's top and its height with one line of words, where
// the words' part of the paper begins (the sign is left of it), the widest a line of words may
// be, the plate along the bottom and the room between two buttons.
const MESSAGE_BOX = {
  w: 288,
  paperTop: 39,
  paperH: 53,
  wordsFrom: 34,
  wordsWide: 222,
  foot: 35,
  gap: 10,
};

const MESSAGE_LINE = 14;

// Opens a message box on a desk.  `buttons` is a list of words; `answer(index)` is called with the
// button pressed, or with -1 when the box is shut by its X or Esc.  `tick` in place of buttons puts
// the game's tick alone at the bottom right, 6 in from the side as the Engineer's Report has it
// (SIMNTWRK.DLL 0x10006727, its style 2: at 0xfa less the tick's width, 0x77 down a box 0x9d
// high, so 38 above its bottom as the buttons are); it answers 0.  The box goes in the middle of
// `room` ({ x, y, w, h } in the desk's pixels: the city's part of the screen while the frame is
// up, as the game puts it), or of the whole desk.  Returns the window.
export function messageBox(
  desk,
  { title, text, sign = SIGN.note, buttons = [], tick = false, answer, room = null },
) {
  const paint = desk.paint;
  const lines = paint.wrap('main9', text, MESSAGE_BOX.wordsWide);
  const pills = buttons.map((word) => new PillButton(0, 0, word, null, PILL_WIDE).measure(paint));
  const all = pills.reduce((sum, pill) => sum + pill.w, 0) + MESSAGE_BOX.gap * (pills.length - 1);
  const w = Math.max(MESSAGE_BOX.w, all + 82);
  const paperH = MESSAGE_BOX.paperH + MESSAGE_LINE * (lines.length - 1);
  const h = MESSAGE_BOX.paperTop + paperH + 47;
  let answered = false;
  const reply = (index) => {
    if (!answered) {
      answered = true;
      if (answer) {
        answer(index);
      }
    }
  };
  const box = new GameWindow({
    name: 'message',
    w,
    h,
    title,
    modal: true,
    strip: false,
    foot: MESSAGE_BOX.foot,
    close: () => reply(-1),
  });
  box.add(new Paper(4, MESSAGE_BOX.paperTop, w - 8, paperH), 'paper');
  box.add(
    new Sign(12, MESSAGE_BOX.paperTop + Math.floor((paperH - PIECES.sign.h) / 2), sign),
    'sign',
  );
  const top = MESSAGE_BOX.paperTop + Math.floor((paperH - MESSAGE_LINE * lines.length) / 2);
  lines.forEach((line, index) => {
    const x = Math.round((w + MESSAGE_BOX.wordsFrom - paint.width('main9', line)) / 2);
    box.add(
      new Label(x, top + index * MESSAGE_LINE, line),
      index ? 'words' + (index + 1) : 'words',
    );
  });
  let x = Math.round((w - all) / 2) + 1;
  pills.forEach((pill, index) => {
    pill.x = x;
    pill.y = h - 38;
    pill.click = () => {
      reply(index);
      box.shut();
    };
    x += pill.w + MESSAGE_BOX.gap;
    box.add(pill, 'answer' + index);
  });
  if (tick) {
    box.add(
      new PictureButton(w - 6 - PIECES.ok.w, h - 38, 'ok', () => {
        reply(0);
        box.shut();
      }),
      'ok',
    );
  }
  const within = room || { x: 0, y: 0, w: desk.w, h: desk.h };
  return desk.open(
    box,
    within.x + Math.floor((within.w - w) / 2),
    within.y + Math.floor((within.h - h) / 2),
  );
}
