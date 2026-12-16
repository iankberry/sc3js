// The city's history and the View Data window's Graphs and Charts pages without a browser
// (city/history.js, city/books.js, sim/history.js, game/data/graphs-layout.js,
// game/data/charts-layout.js; docs/ui/HISTORY-NOTES.md).
//  1. Every bundled city keeps all sixteen figures where the game saves them (a fixed figure's
//     scale is its own, no value above it; a self-scaling one at least its least) and its year's
//     books of power and garbage (the sums agree with the months).
//  2. Saving changes nothing that was read: a city read and saved untouched keeps its bytes (a
//     self-scaling figure's scale is worked out again on reading, but not written back unless the
//     figure changed), written and read again it has the same history and books, and a figure
//     changed before saving reads back changed.
//  3. A month on Berlin: every figure's month goes in front (the others move one on, the oldest
//     drops), the power ring moves a row with the plants' loads, the garbage month's row is the
//     month's garbage; a January adds the year (the months' mean, rounded down) and a year ending
//     in 0 the decade.
//  4. The rules of the graph: a self-scaling figure's scale (1.1 x the greatest, never below the
//     least), a value's height (10 at the scale, 167 at nothing), the labels' rows, the years
//     under the points, the tick boxes' places.
//  5. The charts: 20 bars, the bars' figures, the population's shares adding to the whole, the
//     pies' shares adding to one, black or white words by the game's rule.
//  6. Every word of both pages is the game's own, by its number.
// usage: node checks/checkhistory.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GARBAGE_COLUMNS, PLANT_COLUMN, columnSum, readBooks } from '../src/city/books.js';
import { City } from '../src/city/city.js';
import { KEPT, SERIES, autoScale, findHistory, readHistory } from '../src/city/history.js';
import { Editor } from '../src/edit/editor.js';
import { parseTextTable } from '../src/formats/text-table.js';
import {
  CHARTS,
  CHARTS_TITLE,
  CHART_WORDS,
  GARBAGE_SLICES,
  POWER_SLICES,
  chartBars,
  chartFigures,
  pieSlices,
  wordsOn,
} from '../src/game/data/charts-layout.js';
import {
  GRAPHS_TITLE,
  GRAPH_LOOK,
  GRAPH_RANGES,
  axisYears,
  labelRows,
  labelWords,
  tickPlaces,
  valueY,
} from '../src/game/data/graphs-layout.js';
import { Sim } from '../src/sim/sim.js';
import { loadAssets } from './render-node.mjs';
import { checker } from './kit.mjs';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
const root = process.argv[2] || GAME;
let failures = 0;
const check = checker('columns', () => failures++);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// A value as a figure lets it in: whole, not below 0, held to a fixed scale.
const admitted = (one, v) => Math.min(Math.max(0, Math.floor(v)), one.fixed || Infinity);

// ----- 1. every bundled city -----
const citiesDir = path.join(root, 'Cities');
const files = fs
  .readdirSync(citiesDir)
  .filter((f) => /\.sc3$/i.test(f))
  .sort();
const cities = new Map();
for (const file of files) {
  const city = new City(new Uint8Array(fs.readFileSync(path.join(citiesDir, file))));
  cities.set(file, city);
  const places = findHistory(city);
  const lost = SERIES.map((s) => s.key).filter((key) => places[key] < 0);
  check(lost.length === 0, `${file}: all 16 figures of its history found`, lost);
  const { places: books } = readBooks(city);
  check(
    books.power >= 0 && books.garbage >= 0,
    `${file}: its year's power and garbage books found, the sums agreeing with the months`,
    books,
  );
}

// ----- 2. saving -----
for (const [file, city] of cities) {
  const history = readHistory(city);
  const books = readBooks(city);
  city.history = history;
  city.chartBooks = books;
  const before = new City(new Uint8Array(fs.readFileSync(path.join(citiesDir, file)))).serialize();
  const bytes = city.serialize();
  const again = new City(city.toFile());
  const back = readHistory(again);
  const booksBack = readBooks(again);
  check(
    Buffer.from(bytes).equals(Buffer.from(before)) &&
      same(back.series, history.series) &&
      same(booksBack.books, books.books),
    `${file}: read and saved untouched, the same bytes; read again, the same history and books`,
  );
}
{
  const city = cities.get(files.find((f) => f.startsWith('Berlin')));
  const history = readHistory(city);
  history.series.funds.months[0] = 4321;
  history.series.water.months[3] = 17;
  const books = readBooks(city);
  books.books.power.ring[2][1] += 5;
  books.books.garbage.months[4][6] += 9;
  city.history = history;
  city.chartBooks = books;
  const again = new City(city.toFile());
  const back = readHistory(again);
  const booksBack = readBooks(again);
  check(
    back.series.funds.months[0] === 4321 &&
      back.series.water.months[3] === 17 &&
      booksBack.places.power >= 0 &&
      booksBack.places.garbage >= 0 &&
      same(booksBack.books, books.books),
    'Berlin: figures and books changed before saving read back changed, the sums written anew',
  );
}

// ----- 3. a month on Berlin -----
const assets = loadAssets(root);
{
  const file = files.find((f) => f.startsWith('Berlin'));
  const city = new City(new Uint8Array(fs.readFileSync(path.join(citiesDir, file))));
  assets.use(city.sets);
  const editor = new Editor(city, assets);
  const sim = new Sim(city, editor, { invented: true, seed: 3 });
  const before = JSON.parse(JSON.stringify(sim.history.series));
  const ringBefore = JSON.parse(JSON.stringify(sim.chartBooks.power));
  let figures = null;
  const historyMonth = sim.historyMonth.bind(sim);
  // the plants' loads by kind as the month turns
  const want = new Array(10).fill(0);
  sim.historyMonth = (date) => {
    for (const building of sim.output.keys()) {
      const column = PLANT_COLUMN.get(building.fam);
      if (column) {
        want[column] += sim.plantLoad(building);
      }
    }
    figures = historyMonth(date);
    return figures;
  };
  let turned = false;
  for (let n = 0; n < 400 && !turned; n++) {
    turned = !!sim.step().month;
  }
  check(!!figures, 'Berlin: the month turned and the history took its figures');
  const moved = [];
  for (const one of SERIES) {
    const now = sim.history.series[one.key];
    const was = before[one.key];
    const want = [admitted(one, figures[one.key]), ...was.months.slice(0, KEPT.months - 1)];
    if (!same(now.months, want) || !same(now.years, was.years)) {
      moved.push({ key: one.key, now: now.months.slice(0, 2), want: want.slice(0, 2) });
    }
  }
  check(
    moved.length === 0,
    'a month: each figure in front, the rest one on, the years kept',
    moved,
  );
  const fixedOk = SERIES.filter((s) => s.fixed).every(
    (s) => sim.history.series[s.key].scale === s.fixed,
  );
  const scaledOk = SERIES.filter((s) => !s.fixed).every(
    (s) => sim.history.series[s.key].scale >= s.least,
  );
  check(fixedOk && scaledOk, 'a month: fixed scales kept, the rest never below their least');
  // the power ring
  const power = sim.chartBooks.power;
  const row = power.ring[power.slot];
  const othersKept = power.ring.every((r, k) => k === power.slot || same(r, ringBefore.ring[k]));
  check(
    power.slot === (ringBefore.slot + 1) % 12 &&
      othersKept &&
      same(row.slice(1), want.slice(1)) &&
      row.slice(1).some((v) => v > 0),
    'a month: the power ring a row on, the plants by kind in it, the other rows kept',
    { slot: power.slot, row, want },
  );
  // the garbage month (its row is the month just ended: January 0)
  const date = sim.date;
  const month = date.m <= 1 ? 11 : date.m - 2;
  const garbageRow = sim.chartBooks.garbage.months[month];
  check(
    same(
      garbageRow,
      GARBAGE_COLUMNS.map((k) => Math.max(0, sim.trash[k] || 0)),
    ) && garbageRow[0] > 0,
    `a month: the garbage made, sent and put away in month ${month}'s row`,
    garbageRow,
  );
  // a January in a year ending in 0: the year and the decade
  const series = sim.history.series;
  sim.historyMonth({ d: 1, m: 1, y: 2070 });
  const wrong = [];
  for (const one of SERIES) {
    const kept = series[one.key];
    const year = Math.floor(kept.months.reduce((s, v) => s + v, 0) / kept.months.length);
    const decade = Math.floor(kept.years.reduce((s, v) => s + v, 0) / kept.years.length);
    if (kept.years[0] !== admitted(one, year)) {
      wrong.push({ key: one.key, year: kept.years[0], want: year });
    }
    if (kept.decades[0] !== admitted(one, decade)) {
      wrong.push({ key: one.key, decade: kept.decades[0], want: decade });
    }
  }
  check(
    wrong.length === 0,
    'a January of 2070: the year is the months mean, the decade the years',
    wrong,
  );

  // ----- 5. the charts -----
  const people = sim.population();
  const shares = chartBars('population', sim, people);
  const total = shares.reduce((s, v) => s + v, 0);
  check(
    CHARTS.filter((c) => c.top).every((c) => chartBars(c.key, sim, people).length === 20) &&
      Math.abs(total - 100) < 1,
    'bar charts: 20 bars of five ages; the population bars add up to the whole',
    { total },
  );
  const education = chartBars('education', sim, people);
  const health = chartBars('health', sim, people);
  check(
    education.every((v, i) => Number.isInteger(v) && v > 0 === shares[i] > 0) &&
      health.every((v) => v >= 0 && v <= 150),
    'bar charts: education and health whole numbers, a bar where there are people only',
    { education, health },
  );
  const [pop, share] = chartFigures('population', sim, people);
  check(
    pop === people && share === Math.round(sim.ageShare(20, 65) * 100),
    'Population chart: the total and the working ages share',
    { pop, share },
  );
  const [power2] = chartFigures('electricity', sim, people);
  const [tons] = chartFigures('garbage', sim, people);
  const ringTotal = sim.chartBooks.power.ring.flat().reduce((s, v) => s + v, 0);
  const made = columnSum(sim.chartBooks.garbage.months, 0);
  check(
    power2 === ringTotal && Math.abs(tons - made * 0.125) <= 0.5,
    'pie charts: the year power total, the year garbage in tons (an eighth of a unit)',
    { power2, ringTotal, tons, made },
  );
  for (const key of ['electricity', 'garbage']) {
    const slices = pieSlices(key, sim.chartBooks, sim.trash.lying);
    const sum = slices.reduce((s, v) => s + v.share, 0);
    check(
      slices.length > 0 && Math.abs(sum - 1) < 1e-9 && slices.every((s) => s.share > 0),
      `${key} pie: slices of something, adding up to the whole`,
      slices,
    );
  }
}

// ----- 4. the graph's rules -----
{
  const one = { months: [0, 1000], years: [], decades: [] };
  check(
    autoScale(one, 200) === 1100 &&
      autoScale({ months: [10], years: [], decades: [] }, 200) === 200 &&
      autoScale({ months: [], years: [], decades: [] }, 10) === 10,
    'self-scaling: 1.1 x the greatest, never below the least',
  );
  check(
    valueY(0, 100) === 167 && valueY(100, 100) === 10 && valueY(50, 100) === 89,
    "a value's height: 10 at the scale, 167 at nothing",
  );
  check(
    same(labelRows([50, 50, 50, 150]), [50, 40, 60, 150]) &&
      same(labelRows([5, 200]), [5, 200]) &&
      same(labelRows(new Array(12).fill(90)).slice(-1), [90]),
    'labels: their own row, else the nearest free one upward first, at most 5 rows away',
    [labelRows([50, 50, 50, 150]), labelRows(new Array(12).fill(90))],
  );
  const year = axisYears('year', { m: 3, y: 2010 });
  const ten = axisYears('tenYears', { m: 3, y: 2010 });
  const century = axisYears('century', { m: 3, y: 2010 });
  check(
    year.filter(Boolean).join() === '2009' &&
      year.indexOf('2009') === 9 &&
      same(ten, ['', '', '', '', '2005', '', '', '', '', '2010']) &&
      same(century, ['1920', '', '1940', '', '1960', '', '1980', '', '2000', '']),
    'years under the points: December of a year ago; years ending 0 or 5; decades of 20',
    { year, ten, century },
  );
  const places = tickPlaces();
  check(
    places.length === 16 && same(places[15], [1, 5]) && same(places[14], [2, 4]),
    'tick boxes: three to a row, the sixteenth alone in the middle column',
    places,
  );
  check(
    labelWords('City Size %s', 830145) === 'City Size 830,145' &&
      labelWords('Water %', 3) === 'Water %',
    'labels: the newest value with commas in place of %s; a plain name kept',
  );
  check(
    wordsOn('#ffff00') === '#000000' && wordsOn('#ff8000') === '#ffffff',
    'legend words black where red, green and blue add up to more than 384, else white',
  );
}

// ----- 6. words -----
{
  const dir = path.join(root, 'Apps/Res/Text/ENGLISH');
  const file = fs.readdirSync(dir).find((f) => /^sc3stringswindow\.ixf$/i.test(f));
  const table = parseTextTable(new Uint8Array(fs.readFileSync(path.join(dir, file))));
  const numbers = [
    GRAPHS_TITLE,
    CHARTS_TITLE,
    ...Object.values(GRAPH_LOOK).flatMap((l) => [l.name, l.label]),
    ...GRAPH_RANGES.map((r) => r.text),
    ...CHARTS.flatMap((c) => [c.radio, ...c.lines, c.axis || c.heading]),
    CHART_WORDS.across,
    CHART_WORDS.workforce,
    ...POWER_SLICES.map((s) => s.text),
    ...GARBAGE_SLICES.map((s) => s.text),
  ];
  const missing = numbers.filter((n) => !table.get(n));
  check(
    missing.length === 0,
    `all ${numbers.length} words of both pages are in SC3StringsWindow`,
    missing,
  );
}

console.log(failures ? `${failures} FAILED` : 'all ok');
process.exit(failures ? 1 : 0);
