// The game's Business Deals window, as data: where everything goes and its words.  The window is
// SIMUI.DLL's class 0x62fa5742 (made at 0x1001de1a, laid out by 0x1001e01f, its list filled by
// 0x1001e569), which the Budget window's Income face opens.  Every place is the code's own, in
// the window's pixels; no film or picture of the window was found (the manual has none).  Pure
// data and sums: business-window.js builds the window from it.  docs/ui/LOANS-NOTES.md says
// what was read and what is an estimate.

// 328 x 196 (the code's box from 40,40 to 368,236), with no strip and no X.  Labels are boxes
// [x, y, w, h] with the place of their words in the box: the code's number for it is the column
// (0 left, 1 middle, 2 right) times three and the row (0 top, 1 middle, 2 bottom).
export const BUSINESS_AT = {
  w: 328,
  h: 196,
  // "Current Business Deals:" at the left of the box and "Monthly Contribution:" at its right
  heads: [7, 41, 314, 18],
  // the list: the box from 7,59 to 321,127, a row a line of the font, the words 3 in from its sides
  list: [7, 59, 314, 68],
  listIn: 3,
  // the month's total, at the right of the box under the list
  total: [7, 127, 314, 28],
  // "Finance Briefing:" at the bottom left of its box, left of the question mark's plate
  briefing: [22, 155, 64, 34],
  // the question mark's plate and the tick's, 44 x 34 each, the button in the middle of the plate's
  // inside (0x1001ecbb)
  askPlate: [86, 155],
  tickPlate: [271, 155],
  plate: [44, 34],
  // what the game's text controls add round their words
  labelPad: 2,
};

// The place of a label's words in its box by the code's number for it: [column, row], each 0, 1
// or 2 (left, middle, right; top, middle, bottom).
export const placeOf = (code) => [Math.trunc(code / 3), code % 3];

// The words' places the code gives (0x1001e43d on).
export const BUSINESS_PLACE = { current: 0, monthly: 6, total: 6, briefing: 2 };

// Where a plate's button goes: in the middle of the plate's inside, a pixel in from its line.
export const plateButton = ([x, y], w, h) => [
  x + 1 + Math.trunc((BUSINESS_AT.plate[0] - 2 - w) / 2),
  y + 1 + Math.trunc((BUSINESS_AT.plate[1] - 2 - h) / 2),
];

// The window's words (SC3StringsWindow).
export const BUSINESS_TABLE = 'sc3stringswindow';

export const BUSINESS_TEXT = {
  title: 0x1fe,
  current: 0x1d0,
  monthly: 0x13e,
  total: 0x239,
  briefing: 0x23a,
};

export const BUSINESS_OWN_WORDS = {
  [BUSINESS_TEXT.title]: 'Business Deals',
  [BUSINESS_TEXT.current]: 'Current Business Deals:',
  [BUSINESS_TEXT.monthly]: 'Monthly Contribution:',
  [BUSINESS_TEXT.total]: 'Total Monthly Contribution:',
  [BUSINESS_TEXT.briefing]: 'Finance Briefing:',
};

// Every word in the font of slot 0xf, MAIN9.
export const BUSINESS_FONT = 'main9';

// A monthly sum as the list and the total write it: the game's money, with a plus before a sum
// above nothing (0x1001e7a4).
export const businessMoney = (amount, money) => (amount > 0 ? '+' : '') + money(amount);

// The rows of the list, as SIMADV.DLL 0x10006383 hands them to the window: one for each deal of the
// Budget adviser's list (the four of BUSINESS_DEALS2, in its order: never the castle, which is a
// deal building of the planner's list alone) whose building stands, with what it brings in a month
// (nothing while it is not at work); and their total.  `deals` are the simulation's deals
// ({ fam, amount, offered, listed }), `pays(item)` whether one is at work, `standing` the city's
// buildings that stand.
export function businessRows(deals, pays, standing) {
  const rows = [];
  const listed = deals
    .filter((item) => item.offered)
    .sort((a, b) => (a.listed || 0) - (b.listed || 0));
  for (const item of listed) {
    for (const building of standing) {
      if (building.fam === item.fam) {
        rows.push({ fam: item.fam, id: building.id, amount: pays(item) ? item.amount : 0 });
      }
    }
  }
  return { rows, total: rows.reduce((sum, row) => sum + row.amount, 0) };
}
