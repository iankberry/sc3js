// The Neighbors window's measures, words and rows (SIMUI.DLL 0x100518dc and the twelve builders
// it calls).  Every place is the code's own, in the window's pixels; the map of the land round the
// city is region-map.js.  Pure: no page, no window.  docs/ui/NEIGHBORS-NOTES.md says what was
// read and what is an estimate.

import { commodityOf, sells } from '../../sim/city-hall/neighbors.js';

export const NEIGHBOR_AT = {
  // the code's box from 50,50 to 422,495; an X, no strip
  w: 372,
  h: 445,
  // the blue plate round the City field and the Discuss Deal button (0x10051c53)
  plate: [
    [10, 325],
    [10, 435],
    [362, 435],
    [362, 300],
    [232, 300],
    [232, 350],
    [352, 350],
    [352, 395],
    [20, 395],
    [20, 350],
    [120, 350],
    [120, 325],
  ],
  // the compass (Maps picture 0xd, 60 x 60) and its letters, 3 in from its edges (0x10051df5)
  compass: { x: 20, y: 50, size: 60, picture: 0xd, letterIn: 3 },
  // "Nat'l Pop" and the figure under it (0x1005278e)
  nationalPop: [240, 50, 120, 60],
  // the map's two rings (0x10052ed2): the outer from 30,39 to 336,345, the inner a pixel in, and
  // the land inside them
  ring: [30, 39, 306, 306],
  land: [31, 40, 302, 302],
  // the names and populations (0x100532c3): each box 100 wide, the name two lines, the
  // population one under it; by where the neighbour lies on screen, the city in the middle
  label: {
    topLeft: [82, 113],
    topRight: [182, 113],
    bottomLeft: [82, 213],
    bottomRight: [182, 213],
    middle: [132, 173],
  },
  labelWide: 100,
  // the deals' small pictures (0x10053b30): centred on x, from y down, 12 apart
  icons: {
    topLeft: [130, 153],
    topRight: [230, 153],
    bottomLeft: [130, 253],
    bottomRight: [230, 253],
  },
  iconWide: 12,
  // the arrow pointing to a neighbour across the water (SIMUI 0x10055267, Maps pictures): only for a
  // neighbour whose land byte is 0, at a fixed place by its side of the map
  arrows: {
    topLeft: [110, 125, 0x28],
    topRight: [238, 125, 0x2b],
    bottomLeft: [110, 245, 0x29],
    bottomRight: [238, 245, 0x23],
  },
  // the outline round each neighbour's land (0x1005487b): a box of 94 from these corners
  outline: {
    topLeft: [86, 96],
    topRight: [184, 96],
    bottomLeft: [86, 194],
    bottomRight: [184, 194],
  },
  outlineBox: 94,
  // "City:" and the field with the chosen neighbour's name (0x100524ce), 25 characters at most
  cityLabel: [15, 305, 95, 20],
  cityField: [18, 329, 98, 17],
  cityMost: 25,
  // the list's headings (0x100529ce)
  heads: [
    [30, 344, 120, 41],
    [150, 344, 100, 41],
    [250, 344, 91, 41],
  ],
  // the list of the chosen neighbour's deals (0x10054e20): rows of 14, the cells where the
  // manual's picture has them (x 33, 180, 267 in the window); the scroll bar takes the right side
  list: [30, 380, 311, 60],
  listRow: 14,
  listCells: [3, 150, 237],
  // the widest each cell may be before it is cut with "..." (the deal's words at 145)
  listCuts: [145, 0, 0],
  // "Discuss Deal:" and its button (Maps picture 0x26, four states of 38 x 33) (0x10053519)
  discussLabel: [237, 302, 88, 46],
  discuss: [322, 310],
  discussPicture: 0x26,
  discussWide: 38,
  discussTall: 33,
  labelPad: 2,
};

// The eight points of an outline's diamond in its box, flat at each tip (0x1005487b): from
// 45 to 48 along each side of 93.
export const OUTLINE_POINTS = [
  [0, 45],
  [0, 48],
  [45, 93],
  [48, 93],
  [93, 48],
  [93, 45],
  [48, 0],
  [45, 0],
];

// The places of words in their boxes, by the code's number: column * 3 + row (business-layout.js
// placeOf).
export const NEIGHBOR_PLACE = {
  heads: 4,
  names: 4,
  city: 1,
  discuss: 1,
  nationalPop: 0,
};

export const NEIGHBOR_TABLE = 'sc3stringswindow';

export const NEIGHBOR_TEXT = {
  title: 0x117,
  heads: [0x13d, 0x29b, 0x13e],
  nationalPop: 0x165,
  city: 0x29a,
  discuss: 0x29c,
  // the compass's letters: N, W, E, S
  letters: [0x11d, 0x11e, 0x11f, 0x120],
  // what each kind of deal does, in the game's words (0 buys power ... 5 takes garbage in)
  kinds: [0x143, 0x140, 0x144, 0x141, 0x142, 0x145],
  // the rate's unit, by what is traded: power, water, garbage
  units: [0x298, 0x296, 0x297],
};

// English words where the game's tables cannot be read.
export const NEIGHBOR_OWN_WORDS = {
  [0x117]: 'Neighbors Map',
  [0x13d]: 'Current Deals:',
  [0x29b]: 'Rate:',
  [0x13e]: 'Monthly Contribution:',
  [0x165]: "Nat'l Pop",
  [0x29a]: 'City:',
  [0x29c]: 'Discuss Deal:',
  [0x11d]: 'N',
  [0x11e]: 'W',
  [0x11f]: 'E',
  [0x120]: 'S',
  [0x140]: 'Buys your power',
  [0x141]: 'Buys your water',
  [0x142]: 'Takes your garbage',
  [0x143]: 'Sells you power',
  [0x144]: 'Sells you water',
  [0x145]: 'Gives you garbage',
  [0x296]: '/1000 m³',
  [0x297]: '/100 Tons',
  [0x298]: '/1000 MW-h',
};

export const NEIGHBOR_FONT = 'main9';
export const NEIGHBOR_LETTER_FONT = 'title9';

export const NEIGHBOR_COLOUR = {
  // headings, "City:", "Discuss Deal:", the national population
  label: '#797db5',
  names: '#ffffff',
  plate: '#7c90ff',
  plateEdge: '#a8b4ff',
  // the compass's letters and their shadow
  letter: '#d6daff',
  letterShadow: '#7c90ff',
  // the rings: lit on the sides that face right, the plate's blue on those that face left
  ringLit: '#f4f4f4',
  ringShade: '#7c90ff',
  chosen: '#6892f7',
  unchosen: '#8c9cc6',
  list: '#dadeff',
  listText: '#000000',
  field: '#ffffff',
  fieldEdge: '#000000',
};

// The four places round the middle, in the game's order of them (0x100532c3's ids 69 to 6c).
export const SPOTS = ['topLeft', 'topRight', 'bottomLeft', 'bottomRight'];

// Where neighbour n lies on screen at the view's turn: its edge of the city (x = 0, y = 0,
// x = last, y = last) seen from the view.  `side(n)` gives 'top right', 'top left',
// 'bottom left' or 'bottom right', as ui/neighbor-window.js works it out from the view.
export const spotOfSide = (side) =>
  ({
    'top right': 'topRight',
    'top left': 'topLeft',
    'bottom left': 'bottomLeft',
    'bottom right': 'bottomRight',
  })[side];

// The compass's letters by place (0 top, 1 left, 2 bottom, 3 right) for the game's turn of the
// view (0x10052106 on): N at the turn's place, W the next, S the next, E the last.
export function compassLetters(gameTurn) {
  const out = [];
  out[gameTurn & 3] = NEIGHBOR_TEXT.letters[0];
  out[(gameTurn + 1) & 3] = NEIGHBOR_TEXT.letters[1];
  out[(gameTurn + 2) & 3] = NEIGHBOR_TEXT.letters[3];
  out[(gameTurn + 3) & 3] = NEIGHBOR_TEXT.letters[2];
  return out;
}

// The places of the compass's letters in its box: top, left, bottom, right (the code's numbers
// 3, 1, 5, 7).
export const LETTER_PLACES = [3, 1, 5, 7];

// Which small picture a deal shows (0x10053b30): power for kinds 0 and 1, water for 2 and 3,
// garbage for 4 and 5.
export const DEAL_PICTURES = [0x27, 0x22, 0x24];

// Where the click at (x, y) of the window falls on the map: one of SPOTS, 'middle' for the city,
// or null (the corners, and off the land).  The game splits the land into a grid of three by
// three turned on its point (0x100546bd).
export function spotAt(x, y) {
  const [lx, ly, lw] = NEIGHBOR_AT.land;
  const half = lw / 2;
  const cx = lx + half;
  // along the two edges of the diamond, 0 to 1
  const a = (x - cx + (y - ly)) / lw;
  const b = (cx - x + (y - ly)) / lw;
  if (a < 0 || b < 0 || a >= 1 || b >= 1) {
    return null;
  }
  const i = Math.floor(a * 3);
  const j = Math.floor(b * 3);
  if (i === 1 && j === 1) {
    return 'middle';
  }
  // i runs down to the right, j down to the left
  if (i === 1 && j === 0) {
    return 'topRight';
  }
  if (i === 0 && j === 1) {
    return 'topLeft';
  }
  if (i === 2 && j === 1) {
    return 'bottomRight';
  }
  if (i === 1 && j === 2) {
    return 'bottomLeft';
  }
  return null;
}

// A deal's row: what it does, its rate and what it brings in (or costs) a month.  `money` writes
// a sum as the Budget does ('$1,234', '-$1,234'); `words(number)` reads the game's table.
// `monthly` is what the deal brings in a month, less than nothing for a deal that costs.
export function dealCells(deal, monthly, money, words) {
  return [
    words(NEIGHBOR_TEXT.kinds[deal.kind]),
    money(deal.rate) + words(NEIGHBOR_TEXT.units[commodityOf(deal.kind)]),
    money(monthly),
  ];
}

// What a deal brings in a month: its sum for what the city sells or takes in, less than nothing
// for what it buys or sends away (`cost`, what the sim's books say the deal costs now).
export const dealMonthly = (deal, cost) =>
  sells(deal.kind) || deal.kind === 5 ? deal.monthly : -cost;

// A population as the window writes it: the figure with commas.
export const popWords = (pop) => Math.max(0, Math.round(pop)).toLocaleString('en-US');

// Where the window first opens: the code's own place, 50,50, kept inside the screen.
export const neighborOpensAt = (deskW, deskH) => [
  Math.max(0, Math.min(50, deskW - NEIGHBOR_AT.w)),
  Math.max(0, Math.min(50, deskH - NEIGHBOR_AT.h)),
];
