// Where things go in the game's Building Replacement Manager (Customize Your City), which the
// Select button of New City Options and City Options opens, and what it shows.  Every place is
// read from SIMUI.DLL: the window and its plates from the builder 0x1001c95c, the texts and the
// filters' pictures from 0x1001bf97, the places from 0x1001d283, the strip of buildings from its
// class (0x10018d4a, its inner row 0x100186e5).  docs/systems/CUSTOMIZE-NOTES.md says what was
// read and what is an estimate.  Nothing here touches the page.
import { gameNumber, parseIni } from '../../formats/settings.js';

// The window's texts (SEStringsUI, group 0x41f2625), by their numbers.
export const MANAGER_TEXT = {
  title: 0x135,
  replace: 0x130,
  revert: 0x131,
  size: 0x133,
  importSet: 0x134,
  clearSet: 0x136,
  filters: 0x137,
  count: 0x138,
  editList: 0x12e,
  // the Import Set window's title (the game's city file window, opened by 0x1001bdc3)
  importTitle: 0x140,
  // Clear Set's question (0x1001b5e2): its title and words
  clearTitle: 0x2bf,
  clearQuestion: 0x141,
};

// The picture of the frame over the strip (SYS.IXF 0xda096ce5, 123 x 328): the upper box the
// list's choice is drawn in, the arrows, and the frame round the strip's current building.
const FRAME_LEFT = 0x123;
const FRAME_RIGHT = FRAME_LEFT + 123;
// The frame's lower box, see-through, where the strip's current picture shows: 100 x 100 from
// (12, 202) of the picture.
const FRAME_BOX = { x: 12, y: 202 };

// The window (0x27b x 0x1de) and its parts, in its own pixels; rectangles are [x, y, w, h].
export const MANAGER_AT = {
  w: 0x27b,
  h: 0x1de,
  // the plate along the bottom the tick stands on: 0x27 up from the bottom, 0x23 high
  foot: 0x23,
  // the two plates of the frame (+0x54, style 0xf): behind the strip and its filters, and behind
  // the chosen building's words
  plates: [
    [0x10, 0xe4, 0x277 - 0x10, 0x1ab - 0xe4],
    [0x13d, 0x2c, 0x277 - 0x13d, 0xa6 - 0x2c],
  ],
  frame: { x: FRAME_LEFT, y: 0x28, file: 'sys', number: 0xda096ce5, w: 123, h: 328 },
  // the list of user-made buildings of the size chosen
  list: [0x10, 0x28, 0x114 - 0x10, 0xab - 0x28],
  // Edit List: (0x124 - its width) / 2 across, 0xaf down
  editListMiddle2: 0x124,
  editListY: 0xaf,
  // the list's choice, 100 x 100 in the upper box
  upper: { x: 0x130, y: 0x34, w: 100, h: 100 },
  // its words: from one right of the frame's picture to 0x273
  info: [FRAME_RIGHT + 1, 0x30, 0x273 - FRAME_RIGHT - 1, 0x80 - 0x30],
  // Replace (SYS.IXF 0x9a096c66, four states of 36 x 21) and Revert (0xba096c8e, 38 x 23)
  replaceArrow: { x: 0x133, y: 0xd5, number: 0x9a096c66, w: 36, h: 21 },
  revertArrow: { x: 0x16a, y: 0xa1, number: 0xba096c8e, w: 38, h: 23 },
  // their words: "Replace" ends at 0x13e, 0xc2 down; "Revert" at (0x18b, 0xbb)
  replaceWordsRight: 0x13e,
  replaceWordsY: 0xc2,
  revertWords: [0x18b, 0xbb],
  // "Size:" and the size, in the middle under the frame's lower box, 0x158 down
  sizeLeft: FRAME_LEFT,
  sizeRight: FRAME_RIGHT,
  sizeY: 0x158,
  // the strip: 0x267 wide at (0x10, 0xe4); how tall it is follows from its parts (SET_STRIP)
  strip: { x: 0x10, y: 0xe4, w: 0x267 },
  // "Filters:" 0x14 in, 4 above the frame's bottom; the count right after it; the two rows of
  // filters under them, the sizes 4 right of the kinds
  filtersX: 0x14,
  filtersUp: 4,
  filterGap: 4,
  // Import Set and Clear Set: as wide as the wider, their right edges at 0x273, set one above the
  // other between the frame's bottom and 0x1a7 with even gaps
  buttonsRight: 0x273,
  buttonsBottom: 0x1a5,
  buttonsRoom: 0x1a7,
  // the tick: 0x277 less its width from the left, (0x391 - its height) / 2 down
  tickRight: 0x277,
  tickMiddle2: 0x391,
};

// The strip of buildings (0x10018d4a): a dark panel with the row of pictures sunk into it, and a
// light one at its right for the four arrows.  The pictures are 100 x 100, 4 apart; the current
// one stands under the frame's lower box (0x110 in from the row's left, by the class's figures).  The panels' colours are
// the class's own (+0xc8 on).
export const SET_STRIP = {
  // the row's room inside the panel: 14 at the sides, 13 above and below
  side: 0xe,
  edge: 0xd,
  cell: 100,
  gap: 4,
  current: 0x110,
  // the arrows' column: as wide as the widest arrow and 4 more; the arrows 2 in and 2 down from
  // the middle of the column's height less theirs
  arrowsMore: 4,
  arrows: [
    // one to the left, four to the left, four to the right, one to the right (0x590818e,
    // 0x590818f, 0x5908190, 0x5908191: SYS.IXF pictures of four states, 42 x 32)
    { name: 'back1', number: 0xba096c28, step: -1 },
    { name: 'back4', number: 0xfa096c3d, step: -4 },
    { name: 'on4', number: 0xba096cd6, step: 4 },
    { name: 'on1', number: 0xba096cb6, step: 1 },
  ],
  arrowW: 42,
  arrowH: 32,
  // a held arrow steps again no sooner than this (0x10019451: 300 ms since the last)
  repeatMs: 300,
  // the dark panel: its outer edge light (top, left) and dark, its inner edge, its fill; the
  // sunk edge round the row; the light panel of the arrows
  dark: ['rgb(50,55,125)', 'rgb(132,132,180)', 'rgb(38,41,94)', 'rgb(91,95,151)', 'rgb(64,64,128)'],
  light: [
    'rgb(78,91,161)',
    'rgb(160,174,255)',
    'rgb(109,126,224)',
    'rgb(138,156,255)',
    'rgb(124,144,255)',
  ],
};

// The strip's size and the places of its parts, in the window's pixels.
export function stripPlaces(at = MANAGER_AT.strip) {
  const column = SET_STRIP.arrowW + SET_STRIP.arrowsMore;
  const arrowsHigh = SET_STRIP.arrows.length * SET_STRIP.arrowH + SET_STRIP.arrowsMore;
  // as tall as the row and its edges or the arrows, whichever is taller (0x1001911c): the arrows
  const h = Math.max(2 * SET_STRIP.edge + SET_STRIP.cell, arrowsHigh);
  const row = {
    x: at.x + SET_STRIP.side,
    y: at.y + SET_STRIP.edge,
    w: at.w - 2 * SET_STRIP.side - column,
    h: h - 2 * SET_STRIP.edge,
  };
  const arrowsTop = at.y + ((h - arrowsHigh) >> 1) + 2;
  // the current picture fills the frame's see-through lower box (FRAME_BOX); the class's own
  // figures (0x110 into a row 14 in, half the row's spare height down) put it at (302, 244), one
  // to the left of and two below the box: which of the two the game draws was not settled, and the
  // port draws it in the box
  return {
    x: at.x,
    y: at.y,
    w: at.w,
    h,
    column: { x: at.x + at.w - column, y: at.y, w: column, h },
    row,
    cellY: MANAGER_AT.frame.y + FRAME_BOX.y,
    currentX: MANAGER_AT.frame.x + FRAME_BOX.x,
    arrows: SET_STRIP.arrows.map((arrow, i) => ({
      ...arrow,
      x: at.x + at.w - column + 2,
      y: arrowsTop + i * SET_STRIP.arrowH,
    })),
  };
}

// Where the picture of entry `index` stands across, with the row scrolled `scroll` pixels (the
// current entry k is at its place when scroll is k * (cell + gap)).  `places` is stripPlaces'.
export const cellX = (places, index, scroll) =>
  places.currentX - scroll + index * (SET_STRIP.cell + SET_STRIP.gap);

// The scroll that brings entry `index` to its place.
export const scrollOf = (index) => index * (SET_STRIP.cell + SET_STRIP.gap);

// One step of the strip's scrolling toward where it should be (0x10018b30): half the way, or the
// last pixel.
export function scrollStep(scroll, target) {
  const left = target - scroll;
  if (left === 0) {
    return scroll;
  }
  return left > 1 || left < -1 ? scroll + Math.trunc(left / 2) : target;
}

// The five kinds of building the first row of filters picks (SYS.IXF pictures of four states,
// 36 x 36: a house, a shop, a factory, a present, a hall): the game's numbers 0x65902b52 on.
export const KIND_FILTERS = [0xda096c77, 0x5a096bba, 0x9a096c11, 0x7a096c9f, 0x1a096c4f];
// The five lot sizes, 1 x 1 to 5 x 5: 0x65902b58 on.
export const SIZE_FILTERS = [0xfa096af4, 0x9a096b35, 0x7a096b55, 0xda096b70, 0x7a096b86];
export const FILTER_SIDE = 36;

export const SET_KIND = { homes: 0, shops: 1, industry: 2, rewards: 3, others: 4 };

// What a building's kind number makes it, as the window sorts (0x1001bad8): under Residential
// (3000), Commercial (5000) or Industrial (8000) of the game's tree of kinds; else a reward when
// its kind is under one of the [REWARD_BUILDINGS] of Advisor-CityPlanner.ini (SIMINIT.DLL
// 0x10005995, the list read by 0x10005eed); else the rest.  `parents` is the tree (child ->
// parent), `rewards` the reward kinds.
export function buildingKind(fam, parents, rewards) {
  const under = (kind) => {
    for (let k = fam, steps = 0; k && steps < 12; k = parents.get(k), steps++) {
      if (k === kind) {
        return true;
      }
    }
    return false;
  };
  if (under(3000)) {
    return SET_KIND.homes;
  }
  if (under(5000)) {
    return SET_KIND.shops;
  }
  if (under(8000)) {
    return SET_KIND.industry;
  }
  return [...rewards].some(under) ? SET_KIND.rewards : SET_KIND.others;
}

// The game's tree of kinds (CitySim.ini [AgentTypeHierarchy]) and its reward kinds.
export function kindsOf(assets) {
  const parents = new Map();
  const tree = parseIni(assets.ini.get('citysim.ini') || []).AgentTypeHierarchy;
  for (const [child, parent] of tree || []) {
    if (+child && +parent) {
      parents.set(+child, +parent);
    }
  }
  const rewards = new Set();
  const plan = parseIni(assets.ini.get('advisor-cityplanner.ini') || []).REWARD_BUILDINGS;
  for (const key of (plan && plan.keys()) || []) {
    const kind = gameNumber(key);
    if (kind) {
      rewards.add(kind);
    }
  }
  return { parents, rewards };
}

// The buildings the window offers: every kind on the game's list that the game's files have
// (0x1001c3a8 walks the game's buildings and keeps those on the list), in the list's order (the
// game walks its store of buildings, whose order was not read: an estimate), as [{ id, type, lot,
// kind, table }], `table` the key of the building's own pictures.
export function replaceableEntries(assets, kinds = kindsOf(assets)) {
  const out = [];
  for (const [id, listed] of assets.replaceableList()) {
    const own = assets.ownOccupant(listed.group, id);
    if (!own) {
      continue;
    }
    const size = own.get(0x66);
    const fam = own.get(0x65);
    const table = own.get(0x67);
    out.push({
      id,
      type: listed.type,
      lot: size ? Math.max(size[0] || 1, size[2] || 1) : 1,
      kind: buildingKind(fam ? fam[0] : 0, kinds.parents, kinds.rewards),
      table: table ? table[0] : null,
    });
  }
  return out;
}

// The entries the filters let through (0x1001bd46): of the kind and the lot size chosen.
export const filteredEntries = (entries, kind, size) =>
  entries.filter((entry) => entry.kind === kind && entry.lot === size);

// The count under the strip: the game's words with %x% the entries shown and %y% all of them
// (0x1001cf45).
export const setCountWords = (text, shown, all) =>
  text.replace('%x%', String(shown)).replace('%y%', String(all));

// The window's choices, kept from one opening to the next while the page is open (the game keeps
// them in a record of the interface, 0x1001b9f3, and reads them back in 0x1001b85e): the kind and
// size filters, the list's building and the strip's.  At first homes, 1 x 1, the first of each.
export const MANAGER_KEPT = { kind: SET_KIND.homes, size: 1, chosen: null, current: null };
