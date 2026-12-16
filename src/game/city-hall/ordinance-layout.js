// Where everything is in the game's Ordinances window and what it lists, in what order and in what
// colour (docs/ui/ORDINANCES-NOTES.md).  The window is built by SIMUI.DLL 0x1000a5ec and laid out
// by 0x1000b185; its rows by 0x10001d6c.  The measures are from the recorded play-through
// (Longplay #1 parts 4, 11 and 21, where the window is 384 x 354 at the same place each time).
// Places are in the window's own pixels from its top left corner.  Nothing here touches the page:
// the checks read it in Node.

// The texts of the window, in SC3StringsWindow: its title, the two headings and the label of the
// total.
export const ORDINANCE_TEXT = { title: 0x76, name: 0x1c2, cost: 0x1c3, total: 0x1c4 };

// The advisers' names over their groups, in SC3StringsSim, by the number Ordinances.ini files an
// ordinance under (sim/city-hall/ordinances.js, ADVISERS, has the groups' order).
export const ADVISER_NAME = {
  0x022e288e: 0x51,
  0xc28d0f40: 0x53,
  0x828d0a2f: 0x55,
  0x828d04eb: 0x54,
  0xc28d0b6e: 0x57,
  0x028d0fc5: 0x56,
  0x628d0c45: 0x52,
};

// Everything is in MAIN9 but the ordinances' names, which are in SYSTEM9.
export const ORDINANCE_FONT = 'main9';

export const NAME_FONT = 'system9';

export const ORDINANCE_AT = {
  w: 384,
  h: 354,
  // the two headings: "Ordinance" at the left, the cost's heading ending where the costs' column
  // of the total does
  heading: [6, 41],
  headingRight: 351,
  // the sunken box the list is in (its dark line at the top and left, its light line at the
  // bottom and right), and what of it the list shows
  box: [4, 58, 376, 228],
  view: [5, 59, 374, 226],
  // the list's rows begin this far below the top of what it shows, and end as far above its
  // bottom when it is scrolled to the end
  pad: 4,
  // the rows' left edge and width: the advisers' bars run from here to 3 short of the scroll bar
  left: 8,
  wide: 349,
  // the scroll bar: its left edge, top and height, 4 inside what the list shows at the top and
  // the bottom and 3 inside it at the right
  bar: [360, 63, 218],
  // an adviser's bar, and an ordinance's row
  adviser: 26,
  row: 18,
  // in an adviser's bar: the name's place, and the round button with the question in a bubble,
  // a pixel inside the bar's top and its right line
  adviserText: [12, 6],
  bubble: [320, 1],
  // in an ordinance's row: the tick box, the name, and the right end of the cost
  tick: [8, 2],
  name: [23, 2],
  costRight: 356,
  // the total: the top of its line, and the gap between its label and the figure
  totalY: 288,
  totalGap: 7,
  // the tick, and the lighter line round the blue square it is drawn on, a pixel out from it
  ok: [333, 311],
  okLine: [332, 310, 44, 34],
};

// The scroll bar's pieces are squares of this size.
export const ORDINANCE_BAR = 16;

// The colours of a cost (SIMUI.DLL 0x10001f96): grey for an ordinance not in force, red for one in
// force that costs and black for one in force that costs nothing or brings money in.  The total is
// red when the ordinances cost and black when they do not (0x1000b4a4).
export const COST_COLOUR = { off: '#808080', cost: '#ff0000', paid: '#000000' };

export const costColour = (on, monthly) =>
  !on ? COST_COLOUR.off : monthly < 0 ? COST_COLOUR.cost : COST_COLOUR.paid;

export const totalColour = (total) => (total < 0 ? COST_COLOUR.cost : COST_COLOUR.paid);

// A sum of money as the window writes it: a minus for a cost, the money's sign (the "$" of the
// game's fonts is drawn as its simoleon sign) and the thousands set off with commas, as on film
// ("-$2,156"); no plus for an income.
export const ordinanceMoney = (amount) =>
  (amount < 0 ? '-' : '') + '$' + Math.abs(amount).toLocaleString('en-US');

// The list's rows for the ordinances on offer (sim.ordinances(): { key, id, text, adviser, on,
// monthly }), in the window's order: the advisers in the order `advisers` gives (each with its
// number and the rows under it), only those with an ordinance on offer; under each its
// ordinances by their numbers, smallest first, as the game keeps them (every group on film is in
// that order, which is neither Ordinances.ini's nor the alphabet's).  Each row is { kind:
// 'adviser', adviser } or { kind: 'law', law }, with `top`, its place from the top of the list's
// rows.
export function ordinanceRows(list, advisers) {
  const rows = [];
  let top = ORDINANCE_AT.pad;
  for (const [adviser] of advisers) {
    const laws = list
      .filter((law) => law.adviser === adviser)
      .sort((a, b) => (a.id >>> 0) - (b.id >>> 0));
    if (!laws.length) {
      continue;
    }
    rows.push({ kind: 'adviser', adviser, top });
    top += ORDINANCE_AT.adviser;
    for (const law of laws) {
      rows.push({ kind: 'law', law, top });
      top += ORDINANCE_AT.row;
    }
  }
  return rows;
}

// How tall the list's rows are with their margins above and below.
export function ordinanceHeight(rows) {
  if (!rows.length) {
    return 2 * ORDINANCE_AT.pad;
  }
  const last = rows[rows.length - 1];
  return (
    last.top +
    (last.kind === 'adviser' ? ORDINANCE_AT.adviser : ORDINANCE_AT.row) +
    ORDINANCE_AT.pad
  );
}

// How far the list can be scrolled, in pixels: the game's list moves by the pixel (on film it
// stands at 182 and 280 pixels down).
export const ordinanceMost = (rows) => Math.max(0, ordinanceHeight(rows) - ORDINANCE_AT.view[3]);

// The top of the scroll bar's thumb, in the window's pixels, with the list `top` pixels down of
// the `most` it can go: between the two arrows, rounded down (on film, 126 at 182 of 648 and 152
// at 280).
export function ordinanceThumb(top, most) {
  const [, y, tall] = ORDINANCE_AT.bar;
  const first = y + ORDINANCE_BAR;
  const room = tall - 3 * ORDINANCE_BAR;
  return first + (most > 0 ? Math.floor((room * Math.min(top, most)) / most) : 0);
}

// The row under a point of the window, with the list `top` pixels down: { row, index, part } with
// part 'tick' on an ordinance's tick box or name, 'bubble' on an adviser's button, '' elsewhere on
// a row; null off the rows.  `nameW(row)` is the width of an ordinance's name.
export function ordinanceHit(rows, top, x, y, nameW) {
  const [vx, vy, vw, vh] = ORDINANCE_AT.view;
  if (x < vx || y < vy || x >= vx + vw || y >= vy + vh) {
    return null;
  }
  const at = y - vy + top;
  for (let index = 0; index < rows.length; index++) {
    const row = rows[index];
    const tall = row.kind === 'adviser' ? ORDINANCE_AT.adviser : ORDINANCE_AT.row;
    if (at < row.top || at >= row.top + tall) {
      continue;
    }
    const inY = at - row.top;
    if (row.kind === 'adviser') {
      const [bx, by] = ORDINANCE_AT.bubble;
      const onBubble = x >= bx && x < bx + 36 && inY >= by && inY < by + 24;
      return { row, index, part: onBubble ? 'bubble' : '' };
    }
    const [tx] = ORDINANCE_AT.tick;
    const [nx] = ORDINANCE_AT.name;
    const onTick = x >= tx && x < nx + nameW(row);
    return { row, index, part: onTick ? 'tick' : '' };
  }
  return null;
}

// Where the window first opens on a desk of a size.  The game puts it where the player last left
// it (its preferences), and at (8, 8) when they have none (SIMUI.DLL 0x1000ad7d); on film it
// stands at (368, 25) of 1920 x 1080 every time.  At (8, 8) our own gear would cover its title, so
// here it first comes at the film's share of the room there is, at every size, as the building
// windows do: an estimate.
const ORDINANCE_FILM_AT = [368, 25];

export function ordinanceOpensAt(deskW, deskH) {
  const { w, h } = ORDINANCE_AT;
  const [x, y] = ORDINANCE_FILM_AT;
  return [
    Math.max(0, Math.round(((deskW - w) * x) / (1920 - w))),
    Math.max(0, Math.round(((deskH - h) * y) / (1080 - h))),
  ];
}
