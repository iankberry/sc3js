// An adviser's Discuss window, which the round question marks on the Ordinances window's adviser
// bars open, and the pages of the game's help it leads to: pure measures and lists, no drawing
// (discuss-window.js draws).  docs/ui/ADVISER-DISCUSS-NOTES.md says where each figure comes from:
// the window's builder in SIMUI.DLL (0x10005602 lays it out, 0x384 by 0x162 like the adviser's
// window), the lists the advisers keep in SIMADV.DLL, and the game's manual (pages 60 and 61).  No
// recording shows this window.

import { ADVISER_AT } from './adviser-layout.js';

// The window, in its own pixels (the builder's rectangles, their right and bottom edges outside):
//  - "Discuss:" (SC3StringsWindow 0x75, MAIN9) at (7, 44); the drop-down from 3 right of its words
//    to 256, 43 down, 17 tall (its sunken plate 0x62be5df6);
//  - the list (0x62be5df5, MAIN9) from (7, 67) to (255, 346);
//  - the face on its plate as in the adviser's window (the same plate, face and name), and nothing
//    at the top right.
export const DISCUSS_AT = {
  w: ADVISER_AT.w,
  h: ADVISER_AT.h,
  label: [7, 44],
  combo: { gap: 3, right: 256, y: 43, h: 17 },
  list: [7, 67, 248, 279],
};

// The drop-down's three rows (SC3StringsWindow) and the list each shows: the adviser's topics of
// news, their briefings, their ordinance briefings.  The window is opened on one of them: the
// Ordinances window's question marks open it on the third.
export const DISCUSS_MODES = [
  { key: 'news', words: 0x258 },
  { key: 'briefings', words: 0x1bf },
  { key: 'ordinances', words: 0x76 },
];

export const DISCUSS_LABEL = 0x75;

// The page of help an adviser's briefing shows: its title and its words, by the briefing's number
// (both tables have every number the lists below hold).
export const HELP_TABLE = { title: 'sc3stringsadvisorhelptitles', text: 'sc3stringsadvisorhelp' };

// The message window's title over a page of an adviser's briefings and of their ordinance
// briefings (SC3StringsWindow; the adviser's getters at +0x28 and +0x20): "Financial Briefings",
// "HEA Ordinances"...
export const PAGE_TITLE = {
  finance: { briefings: 0x2c3, ordinances: 0x2bc },
  transportation: { briefings: 0x2c4, ordinances: 0x2bd },
  planner: { briefings: 0x2c5, ordinances: 0x2be },
  environment: { briefings: 0x2c6, ordinances: 0x2bf },
  safety: { briefings: 0x2c7, ordinances: 0x2c0 },
  health: { briefings: 0x2c8, ordinances: 0x2c1 },
  utilities: { briefings: 0x2c9, ordinances: 0x2c2 },
};

// The adviser's name over their Discuss window: SC3StringsSim, as the Ordinances window's bars
// (the adviser's getter at +0x18).  It is the long name: "Health, Education and Aura Advisor".
export const DISCUSS_TITLE = {
  utilities: 0x51,
  finance: 0x52,
  health: 0x53,
  environment: 0x54,
  safety: 0x55,
  transportation: 0x56,
  planner: 0x57,
};

// Every adviser's briefings, which each adds to their list as the city starts (SIMADV.DLL
// 0x1001d95a, from each adviser's start): the same pages every time, in this order.
const ranks = (first, last) => Array.from({ length: last - first + 1 }, (_, k) => first + k);

export const BRIEFINGS = {
  finance: ranks(0xbb8, 0xbc0),
  planner: ranks(0x3e9, 0x3ed),
  health: ranks(0xfa0, 0xfa5),
  environment: ranks(0x7d0, 0x7d7),
  safety: ranks(0x1388, 0x1391),
  transportation: [0x1770, 0x1772, 0x1773, 0x1774, 0x177a],
  utilities: ranks(0x1b59, 0x1b64),
};

// The City Planner's page on the starter town being played, after their own five (SIMADV.DLL
// 0x100093c2): by the town's number in its file (STARTER_TOWN_ENTRY), 1 to 10.
export const STARTER_BRIEFING = [
  0, 0x2715, 0x2719, 0x2716, 0x2713, 0x2718, 0x2714, 0x2712, 0x2717, 0x2711, 0x271a,
];

// The entry of a city file whose first number is the starter town's number (Capitol City 1,
// Riverfront 2 ... Transitville 10; 0 in every other file), and the kind a starter town's file is
// (its kind entry, formats/city-preview.js).
const STARTER_TOWN_ENTRY = 0x835ad1d1;

const STARTER_KIND = 5;

// The starter town a city file is, 1 to 10, or 0: `ixf` the file's archive (formats/ixf.js).
export function starterTown(ixf, kindEntry) {
  if (!ixf) {
    return 0;
  }
  const first = (type) => {
    const entry = ixf.entries.find((one) => one.type === type);
    if (!entry || entry.length < 4) {
      return 0;
    }
    const bytes = ixf.get(entry);
    return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(0, true);
  };
  if (first(kindEntry) !== STARTER_KIND) {
    return 0;
  }
  const town = first(STARTER_TOWN_ENTRY);
  return town >= 1 && town < STARTER_BRIEFING.length ? town : 0;
}

// An adviser's briefings for a city: their own, and the planner's page on the starter town.
export function briefingsFor(who, town = 0) {
  const own = BRIEFINGS[who] || [];
  return who === 'planner' && STARTER_BRIEFING[town] ? [...own, STARTER_BRIEFING[town]] : own;
}

// The face's mood over the Discuss window: the average of the moods of the adviser's topics not
// yet read, rounded down, and the plain face where there are none (SIMADV.DLL 0x100018a5).
export function discussMood(moods, plain) {
  if (!moods.length) {
    return plain;
  }
  return Math.floor(moods.reduce((sum, mood) => sum + mood, 0) / moods.length);
}

// Where the Discuss window first opens on a desk of a size: the game opens it where the player
// last left it (its preferences) and at (8, 8) while nothing is kept; here it first comes in the
// middle of the screen, as the adviser's window does (an estimate), then where it was left.
export function discussOpensAt(deskW, deskH) {
  const { w, h } = DISCUSS_AT;
  return [Math.max(0, Math.round((deskW - w) / 2)), Math.max(0, Math.round((deskH - h) / 2))];
}

// A page of help in the message window:
//  - the words' paper as the adviser's (7, 39 to 255, 346), and the words laid out as there; a
//    page longer than the paper scrolls, by a line at a time, with the bar inside the paper's
//    right side (from 240 to 255: as the petitioner's words, the same kind of box) and the lines
//    cut 16 narrower;
//  - over an ordinance briefing, the blue plate 0x62be5007 at (269, 76), 100 by 66, with "Review
//    Ordinances" (SC3StringsWindow 0x1c1, MAIN9) centred on it 4 down, and the Budget's book
//    (42DEC7D2 #9, 36 by 24) centred under the words, its bottom at 138 (the builder's 0x8a).
export const PAGE_AT = {
  bar: 16,
  plate: [269, 76, 100, 66],
  review: 0x1c1,
  reviewDown: 4,
  book: { number: 0x09, w: 36, h: 24, bottom: 138 },
};

// The lines of a page: [{ text, font, x, capitals }] as adviserLines lays them out (the heading
// in MAIN10, the message in MAIN9), but every line, however many: those below the paper scroll
// into sight.  `wide` is how wide a line may be.
export function pageLines(heading, message, wrap, wide = ADVISER_AT.wide) {
  const { line, headingLine } = ADVISER_AT;
  const [headingX, headingCapitals] = ADVISER_AT.heading;
  const [messageX, below] = ADVISER_AT.message;
  const out = wrap('main10', heading, wide).map((text, index) => ({
    text,
    font: 'main10',
    x: headingX,
    capitals: headingCapitals + index * headingLine,
  }));
  const first = (out.length ? out[out.length - 1].capitals : headingCapitals - below) + below;
  wrap('main9', message, wide).forEach((text, index) => {
    out.push({ text, font: 'main9', x: messageX, capitals: first + index * line });
  });
  return out;
}

// How many lines a page scrolls by at the most, so that its last line's cell (its capitals 3
// below its top) ends inside the paper.
export function pageMost(lines, paper = ADVISER_AT.paper) {
  const { line } = ADVISER_AT;
  const bottom = paper[1] + paper[3] - 1;
  const last = lines.length ? lines[lines.length - 1].capitals - 3 + line : 0;
  return Math.max(0, Math.ceil((last - bottom) / line));
}
