// Where things go in the game's Building Replacement window (Customize Your City), which the Query
// window's Replace opens, and what it shows.  Every place is read from SIMUI.DLL: the window and
// its plates from 0x10066989, the controls from 0x10066ec7, the texts from 0x100661e0, the
// pictures' boxes from 0x1005a806.  docs/systems/CUSTOMIZE-NOTES.md says what was read and what is
// an estimate.  Nothing here touches the page.
import { tablePictures } from '../frame/query-layout.js';

// The game's text table of the window (SEStringsUI, group 0x41f2625) and the numbers of its texts.
export const REPLACEMENT_TABLE = 'sestringsui';

export const REPLACEMENT_TEXT = {
  title: 0x12f,
  queried: 0x12d,
  editList: 0x12e,
  replace: 0x130,
  revert: 0x131,
  name: 0x139,
  architect: 0x132,
  size: 0x133,
};

// The window (0x242 x 0x19c) and the rest, in its own pixels.  The arrows' picture (0x9a096d34 in
// SYS.IXF, 128 x 328: the two picture frames and the arrows between them) stands at (238, 40), and
// most places are worked from its left edge (238) and its right (0x16b, the code's own figure for
// it).  Rectangles are [x, y, w, h]; the code's are corners, the right and bottom ones outside.
const ARROWS_LEFT = 0xee;

const ARROWS_RIGHT = 0x16b;

export const REPLACEMENT_AT = {
  w: 0x242,
  h: 0x19c,
  // the plates the window's frame is given (+0x54): the one along the bottom that the tick stands
  // on (style 5) and the two behind the upper and the lower pictures' words (style 0xf)
  foot: [4, 0x176, 0x23c - 4, 0x198 - 0x176],
  plates: [
    [0x15, 0xed, 0x23c - 0x15, 0x167 - 0xed],
    [0x121, 0x2c, 0x23c - 0x121, 0xa7 - 0x2c],
  ],
  arrows: { x: ARROWS_LEFT, y: 0x28, file: 'sys', number: 0x9a096d34, w: 128, h: 328 },
  // the list of user-made buildings: from (21, 40) to the arrows' left edge and 167 down
  list: [0x15, 0x28, ARROWS_LEFT - 1 - 0x15, 0xa7 - 0x28],
  // Edit List: in the middle of the room left of the arrows ((238 + 17 - its width) / 2), 4 under
  // the list
  editListDown: 4,
  // the two pictures, 100 x 100 in the arrows' frames
  upper: { x: ARROWS_LEFT + 0xd, y: 0x34, w: 100, h: 100 },
  lower: { x: ARROWS_LEFT + 0xd, y: 0xf2, w: 100, h: 100 },
  // the green arrow down (Replace: SYS.IXF 0x5a096d0d, four states of 36 x 21) and up (Revert:
  // 0xba096d24, 38 x 23)
  replaceArrow: { x: ARROWS_LEFT + 16, y: 0xd5, number: 0x5a096d0d, w: 36, h: 21 },
  revertArrow: { x: ARROWS_LEFT + 0x47, y: 0xa1, number: 0xba096d24, w: 38, h: 23 },
  // their words: "Replace" ends at 238 + 0x1b, 0xc2 down; "Revert" at (342, 187)
  replaceWordsRight: ARROWS_LEFT + 0x1b,
  replaceWordsY: 0xc2,
  revertWords: [ARROWS_LEFT + 104, 0xbb],
  // "Building Queried:", at the plate's corner in the game (0x15, 0xed); ours 4 in and 3 down
  // from it (ours: at the game's place the words stand against the plate's edges)
  queried: [0x15 + 4, 0xed + 3],
  // the boxes of the two pictures' words: Name, Architect and Size
  upperInfo: [ARROWS_RIGHT + 4, 0x30, 0x238 - ARROWS_RIGHT - 4, 0x79 - 0x30],
  lowerInfo: [ARROWS_RIGHT + 8, 0xf4, 0x238 - ARROWS_RIGHT - 8, 0x138 - 0xf4],
  // the tick: 0x23c less its width from the left, (0x30e - its height) / 2 down
  tickRight: 0x23c,
  tickMiddle2: 0x30e,
};

// The words in an information box: the labels 7 in and 5 down, a row every 14, the values in a
// second column (the code sets one at 0x4c; where it starts on a screenshot, 78 right of the
// labels, is an estimate of the font's).
export const INFO_TEXT = { x: 7, y: 5, pitch: 14, value: 78, right: 6 };

// A value's words in lines no wider than `room` (`width(text)` gives a text's width): broken
// between words, a word too long for a line alone broken where it reaches the edge.  Always one
// line at least.
export function wrapWords(text, room, width) {
  const lines = [];
  let line = '';
  for (const word of String(text).split(' ')) {
    const tried = line ? line + ' ' + word : word;
    if (width(tried) <= room) {
      line = tried;
      continue;
    }
    if (line) {
      lines.push(line);
    }
    line = word;
    while (line.length > 1 && width(line) > room) {
      let cut = line.length - 1;
      while (cut > 1 && width(line.slice(0, cut)) > room) {
        cut--;
      }
      lines.push(line.slice(0, cut));
      line = line.slice(cut);
    }
  }
  lines.push(line);
  return lines;
}

// The cream the pictures are drawn on (the colour on a screenshot of the window).
export const PICTURE_CREAM = '#ffffdb';

// The dog-ear on the picture of a building that is replaced (SYS.IXF 0x5a096cfb, 23 x 27), at the
// box's top right corner (0x1005a806: the box's right less its width, the box's top).
export const DOG_EAR = { number: 0x5a096cfb, w: 23, h: 27 };

// The window's title: "Building Replacement" and the size of the lot, run together as the game
// runs them (0x100661e0 appends the size to the text: "Building Replacement2x2" on a screenshot).
export const replacementTitle = (text, size) => text + lotWords(size);

// A lot's size in words, as the game writes it (0x10017404): "2x2".
export const lotWords = (size) => size + 'x' + size;

// The three rows of an information box for a building: [label number, value].  `one` is
// { name, architect, size } or null for an empty box (the code writes nothing in it).
export function replacementRows(one) {
  if (!one) {
    return [];
  }
  return [
    [REPLACEMENT_TEXT.name, one.name || ''],
    [REPLACEMENT_TEXT.architect, one.architect || ''],
    [REPLACEMENT_TEXT.size, lotWords(one.size)],
  ];
}

// Which picture of a table the 100 x 100 box shows: the largest of the five zooms that fits the box
// (0x1005a36d picks the zoom of the city's for the room it has), turned as the city is when not
// turned.  Returns { name, scale, w, h } or null.  `sized(name)` gives a picture's [w, h].
export function boxPicture(assets, tableKey, sized, box = REPLACEMENT_AT.upper) {
  const pictures = tablePictures(assets, tableKey);
  let smallest = null;
  for (let zoom = pictures.length - 1; zoom >= 0; zoom--) {
    const picture = pictures[zoom];
    const size = picture && sized(picture.name);
    if (!size) {
      continue;
    }
    const w = size[0] * picture.scale;
    const h = size[1] * picture.scale;
    if (w <= box.w && h <= box.h) {
      return { ...picture, w, h };
    }
    smallest = { ...picture, w, h };
  }
  return smallest;
}

// Where a picture of w x h stands in a box: in its middle (0x1005a806).
export const boxMiddle = (box, w, h) => [
  box.x + Math.trunc((box.w - w) / 2),
  box.y + Math.trunc((box.h - h) / 2),
];
