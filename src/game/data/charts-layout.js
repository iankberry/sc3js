// Where things go on the Charts page of the game's View Data window, its words and colours, and
// what each of its five charts shows.  Pure: nothing here draws (the page is charts-page.js).
// docs/ui/HISTORY-NOTES.md says where each measure was read and which are estimates.
import { GARBAGE_COLUMNS, columnSum } from '../../city/books.js';
import { withCommas } from './graphs-layout.js';

// The page's title: SC3StringsWindow 0x183 "Charts" (SIMUI 0x1001f19b).
export const CHARTS_TITLE = 0x183;

// The five charts in the order of their radio buttons (the manual's picture, p. 67), each with
// the game's own number for it (SIMUI 0x100245c7), its radio button's words and, for the bar
// charts, the words of its upright axis, the top and step of that axis (SIMUI 0x100212d4,
// 0x10022a13, 0x1002358b) and its two lines of words below.
export const CHARTS = [
  {
    key: 'education',
    code: 6,
    radio: 0x1dd,
    axis: 0x1e4,
    top: 150,
    step: 20,
    lines: [0x1e2, 0x1e3],
  },
  { key: 'health', code: 9, radio: 0x1e0, axis: 0x1e0, top: 100, step: 10, lines: [0x1f9, 0x1fa] },
  {
    key: 'population',
    code: 10,
    radio: 0x1e1,
    axis: 0x1e1,
    top: 15,
    step: 5,
    lines: [0x1fc, 0x1fd],
  },
  { key: 'electricity', code: 7, radio: 0x1de, heading: 0x28a, lines: [0x289] },
  { key: 'garbage', code: 8, radio: 0x1df, heading: 0x1f3, lines: [0x1f8] },
];

// The bar charts' words along the bottom: "Resident Age", "Workforce" over the working ages, and
// the ages 10 to 90 (the game's own "10" to "90", under the bars of 5-9, 15-19 ... 85-89).
export const CHART_WORDS = { across: 0x1e6, workforce: 0x1e5 };

// The pies' slices: the legend's words (SC3StringsWindow) and colours (SIMUI 0x1001f3df), in the
// order the game adds them (0x10021e4e, 0x1002248d).  The power ring's column for each kind of
// plant is city/books.js's; column 0 is what was sold to neighbours.
export const POWER_SLICES = [
  { column: 1, text: 0x1e8, colour: '#804040' },
  { column: 6, text: 0x1e9, colour: '#ff7e7e' },
  { column: 3, text: 0x1ea, colour: '#0080ff' },
  { column: 9, text: 0x1eb, colour: '#ff8000' },
  { column: 7, text: 0x1ec, colour: '#00ff00' },
  { column: 5, text: 0x1ed, colour: '#ffff00' },
  { column: 4, text: 0x1ee, colour: '#ff0000' },
  { column: 2, text: 0x1ef, colour: '#00ffff' },
  { column: 8, text: 0x1f0, colour: '#0000ff' },
  { column: 0, text: 0x1f1, colour: '#ff3ae6' },
];

export const GARBAGE_SLICES = [
  { columns: ['buried'], text: 0x1f4, colour: '#ff3ae6' },
  { columns: ['exported'], text: 0x1f1, colour: '#3affb0' },
  { columns: ['burned', 'toEnergy'], text: 0x1f5, colour: '#ff3a3a' },
  { columns: ['recycled'], text: 0x1f6, colour: '#3a47ff' },
  { streets: true, text: 0x1f7, colour: '#ffd93a' },
];

// The game's tons for its garbage figure (SIMECO 0x1000a870: 0.125 a unit).
const GARBAGE_TONS = 0.125;

// The working ages (SIMRCI 0x100251aa: 20 to 65).
export const WORKING_AGES = [20, 65];

// A bar too small to see is drawn this tall (SIMUI 0x10024039: 0.1948 of a percent).
const LEAST_BAR = Math.fround(0.19480519);

// The page in the window's pixels, from the game's own rects, counted from the page's (38, 40)
// (they fit screenshots of the game within a pixel; the manual's grey picture is a little off):
//   - the chart's box (14, 10), 356 x 189 (SIMUI 0x1002065f, 0x100206c3), its bar chart's plot
//     (93, 1) to (355, 155) of the box (0x1002161e): x 145 to 407, y 51 to 205, the 20 bars spread
//     across it;
//   - the two lines of words (10, 200) and (10, 216), 356 x 20 (0x1001f64a, 0x1001f66a), their
//     words 2 down in them (the manual's picture and the screenshots);
//   - the pie's heading (19, 13), 180 x 18 (0x1001f73d): one line, the words that fit 172 (the
//     screenshots: "Annually Averaged Electricity", 176 wide in MAIN9, goes to a second line that
//     the control does not show, so the words are kept 4 in from each side);
//   - the pie's legend from (20, 30), 167 wide, 14 tall for power's ten (controls 0xe to 0x17) and
//     23 for garbage's five (0x18 to 0x1c), each 2 below the last (0x100241bb);
//   - the pie's control (193, 50), 185 x 135 (0x100208c3); the pie itself measured on the
//     screenshots: 172 across, its top 80 tall and its side 26 deep, from (192, 51) of the page.
// The radio buttons' place and the axis's words' were measured on the manual's picture (the
// screenshots agree).
export const CHARTS_AT = {
  box: [52, 50, 356, 189],
  plot: { left: 145, right: 407, top: 51, bottom: 205 },
  barsAcross: [145, 407],
  bars: 20,
  barWide: 9,
  yLabelsRight: 141,
  agesY: 207,
  acrossY: 219,
  // the upright axis's words, turned to read upwards, their foot at y 199 and their lines at x
  axisWords: { foot: 199, x: [71, 85] },
  lines: [
    [48, 242, 356, 20],
    [48, 258, 356, 20],
  ],
  heading: [57, 53, 172],
  legend: { x: 58, y: 70, w: 167, h: { electricity: 14, garbage: 23 }, gap: 2, inset: 2 },
  pie: { x: 230, y: 91, w: 172, h: 80, depth: 26, words: 0.59 },
  radios: { x: 191, y: 308, step: 20 },
};

// The colours (SIMUI 0x1001f3df, 0x10021d06, 0x1002171a, 0x100217ab, 0x10021272): the bars, the
// axis's lines, the figures and words of the axes (and the first line of words below), and the
// working ages (their band, "Workforce" and the second line of words).  The box and its stripes
// are the light blues of the game's screenshots; the band is the working ages' colour laid a
// quarter over the stripes (as the screenshots show it).
export const CHARTS_COLOUR = {
  bar: '#00d28f',
  axis: '#adb1dc',
  first: '#353a80',
  second: '#d28d5f',
  workforce: '#d28d5f',
  workforceOver: 0.25,
  stripe: ['#e9e9fe', '#e0e0fc'],
  box: '#e0e0fc',
  edgeDark: '#9497bd',
  edgeLight: '#f7f4ff',
};

// Rounds as the game's figures do (to the nearest, a half to the even one).
const roundEven = (v) => {
  const r = Math.round(v);
  return Math.abs(v - Math.trunc(v)) === 0.5 && r % 2 !== 0 ? r - 1 : r;
};

// A bar chart's bars, from the residents by age (`sim` gives ageShare and ageMean): 20 of five
// years each, a band with no people 0 (SIMUI 0x10021d68).
export function chartBars(key, sim, people) {
  const out = [];
  for (let a = 0; a < 100; a += 5) {
    if (!people || !(sim.ageShare(a, a + 4) > 0)) {
      out.push(0);
    } else if (key === 'education') {
      out.push(roundEven(sim.ageMean('eq', a, a + 4)));
    } else if (key === 'health') {
      out.push(roundEven(sim.ageMean('life', a, a + 4)));
    } else {
      const v = Math.fround(sim.ageShare(a, a + 4) * 100);
      out.push(v > 0 && v < LEAST_BAR ? LEAST_BAR : v);
    }
  }
  return out;
}

// The values of a chart's lines of words (the %s of each).
export function chartFigures(key, sim, people) {
  const [w0, w1] = WORKING_AGES;
  const mean = (table, a, b) => (people ? roundEven(sim.ageMean(table, a, b)) : 0);
  if (key === 'education') {
    return [mean('eq', 0, 89), mean('eq', w0, w1)];
  }
  if (key === 'health') {
    return [mean('life', 0, 89), mean('life', w0, w1)];
  }
  if (key === 'population') {
    return [people, people ? roundEven(sim.ageShare(w0, w1) * 100) : 0];
  }
  if (key === 'electricity') {
    const ring = sim.chartBooks.power.ring;
    let total = 0;
    for (let k = 0; k < 10; k++) {
      total += columnSum(ring, k);
    }
    return [total];
  }
  const months = sim.chartBooks.garbage.months;
  return [roundEven(columnSum(months, GARBAGE_COLUMNS.indexOf('made')) * GARBAGE_TONS)];
}

// A pie's slices: [{ text, colour, share }] for those with a share (SIMUI 0x100240ea leaves out a
// slice of nothing).  `streets` is the garbage lying in the streets now.
export function pieSlices(key, books, streets) {
  if (key === 'electricity') {
    const ring = books.power.ring;
    const sums = POWER_SLICES.map((s) => columnSum(ring, s.column));
    const total = sums.reduce((a, b) => a + b, 0);
    return total > 0
      ? POWER_SLICES.map((s, i) => ({
          text: s.text,
          colour: s.colour,
          share: sums[i] / total,
        })).filter((s) => s.share > 0)
      : [];
  }
  const months = books.garbage.months;
  const sums = GARBAGE_SLICES.map((s) =>
    s.streets
      ? streets
      : s.columns.reduce((sum, c) => sum + columnSum(months, GARBAGE_COLUMNS.indexOf(c)), 0),
  );
  const total = sums.reduce((a, b) => a + b, 0);
  return total > 0
    ? GARBAGE_SLICES.map((s, i) => ({
        text: s.text,
        colour: s.colour,
        share: sums[i] / total,
      })).filter((s) => s.share > 0)
    : [];
}

// A line of words with its figure in place of %s (and %% as %).
export const chartLine = (text, value) => text.replace('%s', withCommas(value)).replace('%%', '%');

// Black or white words on a colour, as the game picks them (SIMUI 0x1002412f: black where the
// colour's red, green and blue add up to more than 384).
export function wordsOn(colour) {
  const v = parseInt(colour.slice(1), 16);
  return ((v >> 16) & 255) + ((v >> 8) & 255) + (v & 255) > 0x180 ? '#000000' : '#ffffff';
}
