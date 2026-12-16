// The opening screens as data: which pictures of MAIN.IXF they are made of, where each goes on the
// game's 800 by 600 screen, and how that screen is fitted to a window of another size.  Measured
// on the longplays and against the pictures themselves (docs/ui/OPENING-SCREENS-NOTES.md, "The main
// menu").  A plain module with no page in it, so the checks read it in Node.

// The screen the menu was drawn for.
export const MENU_SCREEN = { w: 800, h: 600 };

// The title picture: shown alone, in the middle of a black screen, before the menu.
export const TITLE_PICTURE = { number: 0x22721000, w: 640, h: 480 };

// The menu's backdrop, the whole screen.
export const MENU_BACKDROP = 0x22729921;

// How long each picture of a button's animation stays, in thousandths of a second: a button under
// the pointer went through its pictures one about every 6.6 frames of film at 60 a second.
export const MENU_FRAME_MS = 110;

// A button's sheet holds this many pictures: four across, two down.
export const MENU_SHEET = { across: 4, frames: 8 };

// The buttons.  Each: the picture's number, the size of one of its pictures, where its top left
// corner goes, where the first letter of its words goes (their cell's top left corner), and the
// words by table and number.  `name` is for the tests and for what the click does.
export const MENU_BUTTONS = [
  {
    name: 'new',
    number: 0x22729936,
    w: 281,
    h: 203,
    x: 111,
    y: 197,
    label: [170, 315],
    text: ['sc3stringsmenu', 1],
  },
  {
    name: 'load',
    number: 0x22729932,
    w: 273,
    h: 218,
    x: 413,
    y: 216,
    label: [513, 348],
    text: ['sc3stringsmenu', 2],
  },
  {
    name: 'starter',
    number: 0x22729937,
    w: 134,
    h: 99,
    x: 274,
    y: 133,
    label: [269, 172],
    text: ['sc3stringsmenu', 9],
  },
  {
    name: 'scenario',
    number: 0x22729938,
    w: 135,
    h: 138,
    x: 433,
    y: 70,
    label: [425, 144],
    text: ['sestringsui', 1],
  },
  {
    name: 'preferences',
    number: 0x22729934,
    w: 157,
    h: 135,
    x: 260,
    y: 373,
    label: [272, 413],
    text: ['sc3stringsmenu', 4],
  },
  {
    name: 'terrain',
    number: 0x22729935,
    w: 155,
    h: 122,
    x: 399,
    y: 391,
    label: [386, 443],
    text: ['sc3stringsmenu', 0x13],
  },
  {
    name: 'exit',
    number: 0x22729930,
    // the door has a second sheet, on which it opens: shown after the click (an estimate which
    // of the two is which)
    clicked: 0x22729931,
    w: 91,
    h: 94,
    x: 600,
    y: 427,
    label: [627, 496],
    text: ['sc3stringsmenu', 6],
  },
];

// The maker's sign at the bottom left: a sheet like a button's, at rest on its sixth picture.
export const MENU_LOGO = { number: 0x22729933, w: 102, h: 68, x: 90, y: 462, rest: 5 };

// The words on the buttons: the font, their colour at rest and under the pointer, and the shadow
// a pixel right of and below them.
export const MENU_LABEL = { font: 'serif17', rest: '#f2ce73', hot: '#fff763', shadow: '#000000' };

// The largest whole number of cells a pixel of the opening screens can be so that all 800 by 600
// of them fit a canvas of `w` by `h` cells; 1 where they do not fit at all.
export const wholeScale = (w, h) =>
  Math.max(1, Math.floor(Math.min(w / MENU_SCREEN.w, h / MENU_SCREEN.h)));

// Where a rectangle of the 800 by 600 screen goes on a desk of `deskW` by `deskH` game pixels:
// the screen in the middle of the desk.
export function placeOnDesk(deskW, deskH, rect) {
  return [
    Math.floor(deskW / 2 - MENU_SCREEN.w / 2 + rect.x),
    Math.floor(deskH / 2 - MENU_SCREEN.h / 2 + rect.y),
  ];
}
