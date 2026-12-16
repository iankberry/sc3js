// Where things go on the Graphs page of the game's View Data window, the words and colours of its
// sixteen figures, and the game's rules for what the graph shows.  Pure: nothing here draws (the
// page is graphs-page.js).  docs/ui/HISTORY-NOTES.md says where each measure was read and which
// are estimates.
import { SERIES } from '../../city/history.js';

// The page's title: SC3StringsWindow 0x184 "Graphs" (SIMUI 0x1002deb1).
export const GRAPHS_TITLE = 0x184;

// Each figure's words and colour, set by the part of the simulation that keeps it (SIMMISC
// 0x10002340, 0x10006c60, 0x10026795; SIMRCI 0x1001cd3b, 0x100214e0; SIMECO 0x10005c82; SIMSERV
// 0x10006dbb; SIMUTIL 0x10003ef0, 0x1000d840; SimTransit 0x10004750):
//   name    the tick box's words (SC3StringsWindow)
//   label   the words at the line's end: a text with %s where the newest value goes, or the name
//           alone where the game gives the name (approval, land value, traffic, funds, power,
//           water)
//   colour  the line's and the label's colour (0xRRGGBB)
export const GRAPH_LOOK = {
  approval: { name: 0x1d2, label: 0x1d2, colour: 0xdf60a0 },
  pollution: { name: 0x167, label: 0x1d9, colour: 0x605030 },
  crime: { name: 0x169, label: 0x1d8, colour: 0xc00040 },
  residents: { name: 0x162, label: 0x1d4, colour: 0x009000 },
  education: { name: 0x16e, label: 0x28f, colour: 0xaf6050 },
  health: { name: 0x16d, label: 0x28e, colour: 0x20c060 },
  landValue: { name: 0x16f, label: 0x16f, colour: 0xc09030 },
  traffic: { name: 0x166, label: 0x166, colour: 0x8f708f },
  funds: { name: 0x283, label: 0x283, colour: 0x7060a0 },
  citySize: { name: 0x161, label: 0x1d6, colour: 0x306020 },
  commerce: { name: 0x163, label: 0x1da, colour: 0x1f40ff },
  industry: { name: 0x164, label: 0x1d3, colour: 0xe0a040 },
  unemployment: { name: 0x168, label: 0x1d5, colour: 0x0060a0 },
  nationalPop: { name: 0x165, label: 0x28c, colour: 0xa060a0 },
  power: { name: 0x16b, label: 0x16b, colour: 0xff6800 },
  water: { name: 0x16c, label: 0x16c, colour: 0x7e93d9 },
};

// The figures ticked when the page first opens: those whose number the game names (SIMUI
// 0x1002e425: funds, city size and power); after that the ticks are kept as they were left.
export const GRAPHS_TICKED = ['funds', 'citySize', 'power'];

// The three spans the radio buttons choose (SC3StringsWindow 0x170 to 0x172, SIMUI 0x1002e6cb)
// and the part of a figure each draws: the 12 months, the 10 years or the 10 decades.  The game
// starts on the first (SIMUI 0x1002ed75 reads 3, its own number for "1 Year", when nothing is
// chosen).
export const GRAPH_RANGES = [
  { key: 'year', text: 0x170, part: 'months' },
  { key: 'tenYears', text: 0x171, part: 'years' },
  { key: 'century', text: 0x172, part: 'decades' },
];

// The page inside the window, in the window's pixels.  The graph's own places (SIMUI) are counted
// from (38, 50), the graph control's top left less (6, 0): the control (6, 10) of the page's
// (38, 40), 356 x 189 (0x1002e544, 0x1002e630), its plot (1, 10) to (256, 167) of it (0x1002e60e).
//   - the end labels' strip from x 262 to 266 of the page (0x1002e19e) and the words at 266
//     (0x1002f177); the line's end 10 + 157 x (1 - value / scale) of the page (0x1002f0f9, the
//     float 157 at 0x100a4fb0), its label in the first free row of 10 at or above it (0x1002f7b4).
//   - the tick boxes three to a row in the figures' order, the last one alone moved to the middle
//     column (0x1002e0b8), 120 and 24 apart (0x1002e380), the first at (20, 210) of (38, 40); the
//     box drawn 2 down in its place (the game's screenshots).
// From the game's screenshots: the ten bands over the plot, the small light marks under it (no
// line along it), the years' place, the radio buttons' place and step.
export const GRAPHS_AT = {
  page: [38, 50],
  box: [44, 50, 356, 189],
  plot: { left: 45, right: 300, top: 60, axis: 217 },
  bands: 10,
  // where a value of 0 and a value at the scale lie, and the label rows
  valueTop: 10,
  valueSpan: 157,
  rows: 16,
  rowStep: 10,
  connector: [262, 266],
  labelX: 266,
  // the small marks under the plot: from 2 to 4 below its foot; the years' tops
  tick: [2, 4],
  yearsY: 223,
  ticks: { x: 58, y: 252, column: 120, row: 24 },
  radios: { x: 316, y: 381, step: 18 },
};

// The colours of the graph's own parts, the light blues of the game's screenshots (the manual
// prints in grey): the box, its bands, its etched edge, the line at the plot's right end, the
// marks under the plot and the years.
export const GRAPHS_COLOUR = {
  band: ['#e8e8fe', '#e0e0fc'],
  box: '#e0e0fc',
  edgeDark: '#9497bd',
  edgeLight: '#f7f4ff',
  end: '#adb1dc',
  tick: '#c0c4e0',
  years: '#a8a8c4',
};

// A colour as CSS.
export const cssColour = (rgb) => '#' + rgb.toString(16).padStart(6, '0');

// Where each tick box goes: [column, row] for each figure in order.
export function tickPlaces(count = SERIES.length) {
  const out = [];
  let column = 0;
  let row = 0;
  for (let i = 0; i < count; i++) {
    if (i === count - 1 && i % 3 === 0 && column === 0) {
      column = 1;
    }
    out.push([column, row]);
    column++;
    if (column > 2) {
      column = 0;
      row++;
    }
  }
  return out;
}

// A figure's points for a span, oldest first (the history keeps them newest first).
export function graphPoints(one, range) {
  const part = GRAPH_RANGES.find((r) => r.key === range).part;
  return one[part].slice().reverse();
}

// The newest value of a span: the one its label shows and its line ends on.
export function newestOf(one, range) {
  const part = GRAPH_RANGES.find((r) => r.key === range).part;
  return one[part][0];
}

// The height of a value on the page (y of the page): 10 at the scale, 167 at nothing.
export function valueY(value, scale) {
  return GRAPHS_AT.valueTop + Math.round((1 - value / scale) * GRAPHS_AT.valueSpan);
}

// The labels' rows (SIMUI 0x1002f7b4): each label takes the row of 10 its line ends in, or if that
// is taken the nearest free one at most 5 rows away, upward first; with none free (or a line ending
// outside the rows) it stays at its line's end.  `ends` are the lines' end heights in the order the
// figures are drawn; the result is each label's height on the page.
export function labelRows(ends) {
  const taken = new Array(GRAPHS_AT.rows).fill(false);
  const { valueTop, rowStep, rows } = GRAPHS_AT;
  return ends.map((y) => {
    if (y < valueTop || y > valueTop + rows * rowStep - 3) {
      return y;
    }
    const row = Math.floor((y - valueTop) / rowStep);
    let at = -1;
    if (!taken[row]) {
      at = row;
    } else {
      for (let k = 1; k < 6 && at < 0; k++) {
        if (row - k >= 0 && !taken[row - k]) {
          at = row - k;
        } else if (row + k < rows && !taken[row + k]) {
          at = row + k;
        }
      }
    }
    if (at < 0) {
      return y;
    }
    taken[at] = true;
    return valueTop + rowStep * at;
  });
}

// The years (or year) under the points, by the span and the date (SIMUI 0x1002ed75, drawn under
// a point; the rest are blank):
//   1 Year     the 12 months from this month a year ago; "YYYY" under December's point
//   10 Years   the 10 years before this one; under year Y, Y + 1 where Y + 1 ends in 0 or 5
//   100 Years  the 10 decades before this one; under the decade from Y, Y + 10 where that is a
//              multiple of 20
export function axisYears(range, date) {
  const out = [];
  if (range === 'year') {
    let month = date.m;
    let year = date.y - 1;
    for (let i = 0; i < 12; i++) {
      out.push(month === 12 ? String(year) : '');
      month++;
      if (month === 13) {
        month = 1;
        year++;
      }
    }
    return out;
  }
  const step = range === 'tenYears' ? 1 : 10;
  let year = date.y - 10 * step;
  for (let i = 0; i < 10; i++) {
    const shown = step === 1 ? year % 5 === 4 : year % 20 === 10;
    out.push(shown ? String(year + step) : '');
    year += step;
  }
  return out;
}

// A whole number with commas between its thousands, as the game writes its figures.
export function withCommas(value) {
  const sign = value < 0 ? '-' : '';
  return sign + String(Math.abs(Math.trunc(value))).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

// The words at a line's end: the label's text with the newest value where it has %s (the game
// writes the label again each month: SIMMISC 0x1002891b).
export function labelWords(text, value) {
  return text.includes('%s') ? text.replace('%s', withCommas(value)).replace('%%', '%') : text;
}
