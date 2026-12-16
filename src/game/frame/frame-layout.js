// Where the pieces of the frame round the city go for a screen of any size, counted in the game's
// pixels from the screen's edges: the toolbar column down the right edge, the small map and the
// demand meter in the bottom right corner, the information bar along the bottom.  Every number is
// measured: docs/ui/FRAME-NOTES.md says on what.  Nothing here touches the browser, so the
// checks lay the frame out in Node (checks/checkframe.mjs).
//
// The game has three sets of pieces: one for a screen 640 wide, one for 800, one for 1024 and up.
// A browser's window can be any size, so the column goes by the screen's height and the bar by
// its width, each taking the largest set that fits.
import { UI_FILE } from '../../gameui/art.js';

export const COLUMN_W = 96;

export const MAP_W = 160;

export const MAP_H = 164;

export const METER_W = 41;

export const METER_H = 88;

// The nine root buttons by the number MenuItem.INI gives them (1 Landscape, 2 Zone,
// 3 Transportation, 4 Utilities, 5 Civic, 6 Meet, 7 Adjust & Review, 8 Settings, 9 Emergency).
// On the screen Emergency comes between Civic and Meet.
export const ROOTS = 9;

// A root button's own picture: 56 x 32, x 33 of the column.
export const TAB = { x: 33, w: 56, h: 32 };

// A button of an open menu: 36 x 36 at the column's left edge, its four states side by side.
export const MENU_BUTTON = { x: 0, w: 36, h: 36 };

// Tops 36 apart.
const tops = (first, count) => Array.from({ length: count }, (unused, i) => first + 36 * i);

// One set of the column's pictures: the file its pictures are in, the column picture's number and
// height (and how many of its rows are solid), where each root button is in it, where each root's
// open menu goes over it and where the menu's buttons are in the menu's picture.  Lists are by
// root number less one; root 6 opens nothing.
const TALL = {
  file: UI_FILE.frame,
  column: 0x0000ffff,
  h: 417,
  solid: 417,
  tab: [3, 39, 75, 111, 147, 291, 327, 363, 219],
  menu: [0, 11, 11, 11, 11, null, 118, 118, 119],
  buttons: [
    tops(21, 6),
    tops(10, 8),
    tops(10, 7),
    tops(10, 6),
    tops(10, 7),
    [],
    tops(11, 7),
    [10, 46, 83, 119, 155, 191, 227],
    tops(10, 6),
  ],
};

const SHORT = {
  file: UI_FILE.frame640,
  column: 0x0000ffff,
  h: 334,
  solid: 328,
  tab: [3, 39, 75, 111, 147, 219, 255, 291, 183],
  menu: [0, 11, 11, 11, 11, null, 45, 0, 83],
  buttons: [
    tops(21, 6),
    tops(10, 8),
    tops(10, 7),
    tops(10, 6),
    tops(10, 7),
    [],
    tops(12, 7),
    tops(57, 7),
    tops(10, 6),
  ],
};

// The pictures that fill the column out above and below the buttons.
const TOP_PIECE = { file: UI_FILE.bar1024, number: 0x0000fffd, h: 97 };

const FILLER = { file: UI_FILE.bar1024, number: 0x0000fffc, h: 32 };

// The piece that ends the column over the small map on a tall screen: 96 high, its last 6 rows
// see-through.
const FOOT = { file: UI_FILE.bar1024, number: 0x0000fffe, h: 96, solid: 90 };

// The same for a screen 600 high: 25 high, its last 6 rows see-through.
const SMALL_FOOT = { file: UI_FILE.frame, number: 0x0000fffe, h: 25, solid: 19 };

// The three information bars.  Each: the screen's least width for it, its height, its left
// piece (which has the fields, pause, play, the lights and the Query button drawn in) and that
// piece's width; the ticker's black; the four fields as [left, right, top of the capitals]; and
// where the lit pictures go.  All in the bar's own pixels.
const BARS = [
  {
    from: 1024,
    h: 64,
    file: UI_FILE.bar1024,
    w: 824,
    ticker: [8, 5, 697, 17],
    name: [6, 369, 31],
    pop: [370, 482, 31],
    funds: [483, 635, 31],
    date: [636, 707, 31],
    pause: [712, 9],
    play: [735, 9],
    lights: [713, 29],
    query: [773, 9],
  },
  {
    from: 800,
    h: 56,
    file: UI_FILE.bar800,
    w: 600,
    ticker: [8, 6, 473, 17],
    name: [6, 145, 32],
    pop: [146, 258, 32],
    funds: [259, 411, 32],
    date: [412, 483, 32],
    pause: [488, 9],
    play: [511, 9],
    lights: [489, 29],
    query: [549, 9],
  },
  {
    from: 0,
    h: 64,
    file: UI_FILE.frame640,
    w: 440,
    ticker: [8, 6, 332, 17],
    // the name has the row under the other three to itself
    name: [6, 343, 52],
    pop: [6, 118, 31],
    funds: [119, 271, 31],
    date: [272, 343, 31],
    pause: [348, 14],
    play: [371, 14],
    lights: [349, 34],
    query: [399, 14],
  },
];

// The left piece's number in each bar's file, and the 16 x 64 piece that is repeated to its right.
export const BAR_PIECE = 0x82790741;

export const BAR_FILL = { file: UI_FILE.frame, number: 0x82790742, w: 16, h: 64 };

// Lays the frame out for a screen W x H.  Returns:
//   column   { x, y, w, h, set, top, pieces }: the toolbar's rectangle (down to the small map),
//            its set of pictures, where the column picture's top is, and the pictures to draw
//            from top to bottom, each { file, number, y, rows } (rows: how many of its rows,
//            from its first)
//   map      { x, y, w, h }: the small map's panel
//   meter    { x, y, w, h }: the demand meter's panel
//   bar      { x, y, w, h, kind, fills }: the information bar, its set of measures and the x of
//            each repeated piece
//   city     { x, y, w, h }: what is left for the city
export function frameLayout(W, H) {
  const mapY = H - MAP_H;
  const pieces = [];
  let set = SHORT;
  let top = 0;
  // where the column's own pictures end and the filling begins
  let end;
  let foot = SMALL_FOOT;
  if (mapY + 6 >= TOP_PIECE.h + TALL.h + FOOT.h) {
    // 768 high and up: the top piece, the column, filling, the foot
    set = TALL;
    top = TOP_PIECE.h;
    foot = FOOT;
    pieces.push({ file: TOP_PIECE.file, number: TOP_PIECE.number, y: 0, rows: TOP_PIECE.h });
    end = top + TALL.h;
  } else if (mapY + 6 >= TALL.h + SMALL_FOOT.h) {
    // 600 high and up: the column from the top, filling, the small foot
    set = TALL;
    end = TALL.h;
  } else {
    end = SHORT.solid;
  }
  pieces.push({ file: set.file, number: set.column, y: top, rows: end - top });
  // the foot's solid rows end where the small map's panel begins; where there is no room for it
  // the filling runs down to the panel
  const footY = mapY - foot.solid;
  const fillTo = footY >= end ? footY : mapY;
  for (let y = end; y < fillTo; y += FILLER.h) {
    pieces.push({
      file: FILLER.file,
      number: FILLER.number,
      y,
      rows: Math.min(FILLER.h, fillTo - y),
    });
  }
  if (footY >= end) {
    pieces.push({ file: foot.file, number: foot.number, y: footY, rows: foot.h });
  }
  const kind = BARS.find((bar) => W >= bar.from);
  const barW = Math.max(0, W - MAP_W - METER_W);
  const fills = [];
  for (let x = barW - BAR_FILL.w; x > kind.w - BAR_FILL.w; x -= BAR_FILL.w) {
    fills.push(x);
  }
  return {
    column: { x: W - COLUMN_W, y: 0, w: COLUMN_W, h: Math.max(0, mapY), set, top, pieces },
    map: { x: W - MAP_W, y: mapY, w: MAP_W, h: MAP_H },
    meter: { x: W - MAP_W - METER_W, y: H - METER_H, w: METER_W, h: METER_H },
    bar: { x: 0, y: H - kind.h, w: barW, h: kind.h, kind, fills },
    city: { x: 0, y: 0, w: Math.max(0, W - COLUMN_W), h: Math.max(0, H - kind.h) },
  };
}
