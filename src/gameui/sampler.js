// A window with one of everything the kit has, for looking at the kit and for its tests.  It is
// not one of the game's windows; its words are the game's own where the game has them (by number,
// from the tables the art library holds) and plain names of fonts and controls elsewhere.
import {
  DropDown,
  Label,
  ListBox,
  PictureButton,
  PillButton,
  Plate,
  Radio,
  Slider,
  TickBox,
} from './controls.js';
import { GameWindow } from './desk.js';
import { SIGN, messageBox } from './message.js';
import { COLOUR } from './paint.js';

// The six fonts of the game's windows, with the line each is used for.
const FONTS = ['main9', 'main10', 'system9', 'title9', 'title12', 'serif17'];

// The texts the sampler borrows: Cancel, Yes and No of the game's message boxes
// (SC3StringsMessage) and Replace (SEStringsUI).
const WORD = { cancel: 0x07, yes: 0x1b, no: 0x1c, replace: 0x12c };

// Opens the sampler on a desk and returns its window.
export function openSampler(desk) {
  const art = desk.paint.art;
  const say = (number) => art.text('sc3stringsmessage', number) || '?';
  const sampler = new GameWindow({ name: 'sampler', w: 470, h: 430, title: 'The kit', tick: true });
  let y = 44;
  for (const font of FONTS) {
    sampler.add(
      new Label(22, y, font.toUpperCase() + '  0123456789', font).measure(desk.paint),
      font,
    );
    y += desk.paint.line(font) + 4;
  }
  // buttons with words: as it comes, and switched off
  const replace = art.text('sestringsui', WORD.replace) || 'Replace';
  const news = sampler.add(new Label(22, 222, '', 'main9', COLOUR.faint, 200), 'news');
  const tell = (text) => {
    news.text = text;
    news.lines = null;
  };
  sampler.add(new PillButton(22, 184, replace, () => tell('pill pressed')), 'pill');
  const off = sampler.add(new PillButton(104, 184, replace, null), 'pill-off');
  off.disabled = true;
  sampler.add(
    new PictureButton(196, 185, 'ok', () => tell('picture button pressed')),
    'picture-button',
  );
  // a tick box, three radio buttons, a slider
  sampler.add(new TickBox(22, 244, 'Tick box', true, (on) => tell('tick ' + on)), 'tick');
  const dim = sampler.add(new TickBox(22, 262, 'Tick box, off', false, null), 'tick-off');
  dim.disabled = true;
  const set = { value: 1, change: (value) => tell('radio ' + value) };
  [0, 1, 2].forEach((value) => {
    sampler.add(
      new Radio(22, 286 + 16 * value, 'Radio ' + (value + 1), set, value),
      'radio' + value,
    );
  });
  sampler.add(new Plate(18, 340, 160, 28), 'plate');
  sampler.add(new Slider(22, 344, 152, 0, 10, 3, (value) => tell('slider ' + value)), 'slider');
  // a list long enough to scroll, and a drop-down
  const rows = [];
  for (let i = 1; i <= 24; i++) {
    rows.push('Row ' + i);
  }
  sampler.add(
    new ListBox(250, 44, 196, 9 * 18 + 2, rows, 2, (index) => tell('row ' + (index + 1))),
    'list',
  );
  sampler.add(
    new DropDown(250, 222, 196, ['Choice 1', 'Choice 2', 'Choice 3', 'Choice 4'], 1, (index) =>
      tell('choice ' + index),
    ),
    'dropdown',
  );
  sampler.add(
    new PillButton(250, 330, 'Message', () =>
      messageBox(desk, {
        title: 'The kit',
        text: 'A message box, with one of the four signs and the answers the game gives.',
        sign: SIGN.question,
        buttons: [say(WORD.yes), say(WORD.no), say(WORD.cancel)],
        answer: (index) => tell('answer ' + index),
      }),
    ),
    'message',
  );
  return desk.open(sampler);
}
