// The scenario windows as the game draws them, as data with no page in it: where each part goes,
// which pictures and words each uses.  scenario-window.js builds the windows from these;
// docs/systems/SCENARIO-NOTES.md, "The windows", says where each figure comes from: the builders
// in SCENARIO.DLL (sizes, plates, pictures and most places) and a speedrun of every scenario,
// which shows each window at 1024 x 768 scaled to 960 x 720 (the rest of the places).

// The game's words for the windows, of SEStringsUI.
export const SCENARIO_TABLE = 'sestringsui';

// The greeting and Scenario Status: one window, two headings (SCENARIO.DLL 0x100036a1, 474 x 432).
//  - the strip down the left ends at 13 (its plate is 4 to 14, kind 5), the plate along the bottom
//    is 34 tall (394 to 427), the face's plate is 349 to 470 across and 34 to 212 down;
//  - "Greetings Mayor:" (or "Scenario Status:") in the title's font at 18 across, then (the
//    greeting only) the mayor's name in a field from the heading's end to 341, 50 letters at most;
//  - the words on their paper from 18 to 341 across, from 70 (56 in Scenario Status, which has no
//    field) to 210 down;
//  - the face (92 x 115) at (362, 53) in its sunken line, the presenter's name centred under it;
//  - "Scenario Goals:" at (18, 220), and the goals' list from 18 to 470 across and 244 to 385 down,
//    each goal with its sign (unmet: DLG 0x252a754f, 32 x 29; met: the SimCity mark, DLG
//    0xe50ed85a, 38 x 33, its words greyed), a scroll bar where they do not all fit;
//  - the tick at (422, 394).
export const BRIEF_AT = {
  w: 474,
  h: 432,
  strip: 13,
  foot: 34,
  plates: [[349, 34, 121, 178]],
  headingX: 18,
  // where the heading's capitals stand, in the greeting and in Scenario Status (film)
  headingCapitals: { greeting: 46, status: 41 },
  field: { right: 341, y: 44, h: 17, most: 50, gap: 4 },
  paper: { x: 18, w: 323, greeting: [70, 140], status: [56, 154] },
  words: { inset: 6, capitals: 6, line: 14, room: 4 },
  face: [362, 53, 92, 115],
  name: { middle: 409, capitals: 187 },
  goalsHeading: [18, 228],
  goals: [18, 244, 452, 141],
  tick: [422, 394],
};

// A goal in the list: its sign 3 in from the list's left at the goal's top, its words from 38 in,
// their first capitals 11 below the goal's top, cut to lines short of the scroll bar; a goal is as
// tall as its lines and 12 more, or its sign and 6, whichever is taller; the first starts 4 down
// (film: Frankfurtfest, A Better Betterfeld, Fall of the Wall).
export const GOAL_ROW = {
  signX: 3,
  wordsX: 38,
  capitals: 11,
  line: 14,
  gap: 12,
  signRoom: 6,
  top: 4,
  bar: 16,
  room: 6,
};

// The goals' signs, in the dialogs' file (DLG.IXF): a goal not met and a goal met.
export const GOAL_SIGNS = {
  open: { number: 0x252a754f, w: 32, h: 29 },
  met: { number: 0xe50ed85a, w: 38, h: 33 },
};

// A pop-up message (SCENARIO.DLL 0x10001859, 391 x 237): the title is who presents it (an
// adviser's title, or a stock presenter's name); the strip ends at 15 (4 to 16); the plate along
// the bottom from 197 (15 to 387 across, as the builder lays it, to the window's edge here); the
// face's plate 265 to 387 across and 34 to 190 down; the words' paper from (23, 41) to (258, 190);
// the yellow sign (SYS 0x42e55fd5, 29 x 29) in it, the words right of the sign; the face (92 x 115)
// and the name under it; the tick.
export const POPUP_AT = {
  w: 391,
  h: 237,
  strip: 15,
  foot: 36,
  plates: [[265, 34, 122, 156]],
  paper: [23, 41, 235, 149],
  sign: [33, 57],
  // the words' box (the builder's 190 x 143 at (66, 44)), the words 8 in and their capitals 6 down
  words: { box: [66, 44, 190, 143], inset: 8, capitals: 6, line: 14, room: 8 },
  face: [280, 40, 92, 115],
  name: { middle: 326, capitals: 167 },
};

// The yellow sign of a pop-up message, in the window kit's file (SYS.IXF).
export const POPUP_SIGN = { number: 0x42e55fd5, w: 29, h: 29 };

// The results (SCENARIO.DLL 0x100044c7, 445 x 398, no X): the scenario's name as the title; the
// face's plate 320 to 441 across and 34 to 188 down; the strip to 12; "Scenario Completed!" and
// "Results for Mayor ..." over the ranks' list (17 to 315 across, 80 to 190 down), the rank reached
// marked by the SimCity mark (DLG 0xe50ed85a) and the others greyed; the results' words on their
// paper (15 to 441, 202 to 292); a band (294 to 303), the three boxes of the ways on, parted by two
// more (146 to 155, 287 to 296), and a band along the bottom (383 to 392); in each box its words
// centred, and the round SimCity button (DLG 0xc5171c41, 73 x 34 a state) under them.
export const RESULTS_AT = {
  w: 445,
  h: 398,
  strip: 12,
  plates: [
    [320, 34, 121, 154],
    [4, 294, 437, 9],
    [146, 294, 9, 98],
    [287, 294, 9, 98],
    [4, 383, 437, 11],
  ],
  completed: [18, 40],
  ranksPaper: [15, 54, 300, 136],
  results: [19, 62],
  // the ranks from 85 down: the SimCity mark 3 in at the reached rank's top, every rank's words
  // 44 in with their capitals 11 below its top; the reached rank takes 29, the others 19
  ranks: { x: 17, y: 85, signX: 3, wordsX: 44, capitals: 11, line: 19, reachedLine: 29 },
  paper: [15, 200, 426, 92],
  words: { inset: 4, capitals: 6, line: 14, room: 10 },
  face: [334, 34, 92, 115],
  name: { middle: 380, capitals: 163 },
  boxes: [
    [14, 302, 131, 80],
    [156, 302, 130, 80],
    [297, 302, 143, 80],
  ],
  boxWords: { capitals: 316, line: 14, room: 24 },
  button: { y: 343 },
};

// The fonts of the windows' words (chosen by laying the page over the film).
export const SCENARIO_FONT = {
  heading: 'title12',
  words: 'main9',
  goal: 'main9',
  name: 'main9',
  rank: 'main9',
  box: 'main9',
};

// The round SimCity button of the results, in the dialogs' file.
export const RESULTS_BUTTON = { number: 0xc5171c41, w: 73, h: 34 };

// The goals laid out in a list `w` wide: for each goal its top, its lines and its height, and the
// height of them all.  `wrap(text, width)` cuts words into lines.
export function goalRows(goals, w, wrap, scrolls = false) {
  const width = w - GOAL_ROW.wordsX - GOAL_ROW.room - (scrolls ? GOAL_ROW.bar : 0);
  let top = GOAL_ROW.top;
  const rows = goals.map((goal) => {
    const lines = wrap(goal.words, width);
    const sign = goal.met ? GOAL_SIGNS.met : GOAL_SIGNS.open;
    const h = Math.max(lines.length * GOAL_ROW.line + GOAL_ROW.gap, sign.h + GOAL_ROW.signRoom);
    const row = { top, lines, h, met: goal.met };
    top += h;
    return row;
  });
  return { rows, h: top };
}

// The ways on of the results, in their boxes' order.
export const RESULTS_WAYS = ['replay', 'another', 'menu'];

// How many goals, from the last, fit whole in a list `h` tall (what the scroll bar can show at
// its end).
export function goalsThatFit(rows, h) {
  let fit = 0;
  let room = h - GOAL_ROW.top;
  for (let i = rows.length - 1; i >= 0 && rows[i].h <= room; i--) {
    room -= rows[i].h;
    fit++;
  }
  return Math.max(1, fit);
}

// The words' colours, as on film (sampled through the recording's compression, so near):
// the windows' words on paper in black; headings, names and a goal or rank still to win in navy;
// a goal met and the ranks not reached greyed; the Load Scenario's author in its grey.
export const SCENARIO_INK = {
  paper: '#000000',
  heading: '#313363',
  name: '#1a227a',
  goal: '#1b174e',
  done: '#9595a6',
  author: '#717198',
};

// A stock presenter (a message's presenter that is not an adviser): the presenter's number is the
// petitioners' face of that number (0xff00 + n in the advisers' file: Malcolm Landgraab is 13 and
// Vinnie 19 by both lists); the names are SEStringsUI 0x13 on, one for each of 2 to 17, and 0x23
// for 19 (face 18, a neighbour's mayor, has no name of its own).  SCENARIO.DLL 0x100032fe reads
// them from the game's own list of people, which was not found: this is the best fit of the two.
const STOCK_PRESENTER = {
  firstName: 0x13,
  first: 2,
  last: 17,
  lastFace: 19,
  lastName: 0x23,
};

// A stock presenter's name number in SEStringsUI, or 0 where there is none.
export function stockName(presenter) {
  const { firstName, first, last, lastFace, lastName } = STOCK_PRESENTER;
  if (presenter >= first && presenter <= last) {
    return firstName + presenter - first;
  }
  return presenter === lastFace ? lastName : 0;
}

// An adviser's face in a mood (SCENARIO.DLL 0x10003174): a mood of 0 is the plain one, 3.
export const scenarioMood = (mood) => (mood >= 1 && mood <= 5 ? mood : 3);
