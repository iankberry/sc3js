// Exercises land value, the three tax rates and demand (sim/growth/land-value.js,
// sim/growth/demand.js, sim/growth.js) without a browser.  docs/systems/TAX-NOTES.md says what each
// part rests on.
//  1. The settings: the value at a city's centre by population, what each tax rate does to demand
//     by the size of the city, the split of jobs between commerce and industry by the size of the
//     city, the residents a job brings, the floor under the average land value and the chances of
//     a rebuild.
//  2. The tax formula against the longplay's four budget windows: with the income they show, the
//     formula must give an average land value a town can have.
//  3. The game's own cities.  A saved city keeps the game's land value map and a history of its
//     average.  For each city:
//      - land value under every occupied home, shop and factory is compared with the game's map
//        (one figure for each 2 x 2 tiles), kind by kind;
//      - the city's average land value is compared with the latest figure of the game's history;
//      - industry's share of the jobs is compared with the game's EconomicPhases at the city's
//        population;
//      - the month's tax must be the formula's, and every rate must sit between 0 and the most.
//  4. A town of the game's (Farmsville), run for two years: its demand bars must stand where the
//     longplay's do (residential a third to a half up, commerce near the line, industry above)
//     and move no more than the game's valves let them in a month.  No tax adds to demand, the
//     top rate takes it away, and the bar answers at the end of the month.  A city near its
//     balance (Madison) with homes at the top rate: the bar falls a step a month below nothing
//     and no new homes are started.  (The game's valves themselves are checkdemand.mjs.)
//  5. A starter town, whose map the layer has not been over: empty zoned land is worth 0 and too
//     cheap to build on until the pass comes by, and after a year no square is 0.  Then, grown for
//     a year, it is given parks and a police station among its homes:
//     land value must rise there, and within two years cottages must have been rebuilt as the
//     better houses the game lists for the new value, on the same land, with nothing out of place.
//  6. The layer's pass: a day's squares are the next of the game's 16 sweeps and are written as
//     they work out; land just zoned keeps the map's figure until the pass comes round; the
//     city's average moves only when a round ends, and the tax is worked out from it; the map and
//     where the pass stands are saved with the city.
// usage: node checks/checkvalue.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
import { City } from '../src/city/city.js';
import { Editor } from '../src/edit/editor.js';
import {
  ABANDONED,
  OCCUPIED,
  RCI,
  TAX_MOST,
  TAX_RATE,
  TAX_SCALE,
  VALVE_MOST,
  VALVE_STEP,
  WORKERS,
  kindOfFam,
} from '../src/sim/rules.js';
import { WHY } from '../src/sim/growth/developer.js';
import { VALUE_SWEEPS } from '../src/sim/growth/land-value.js';
import { Sim } from '../src/sim/sim.js';
import { atPopulation } from '../src/sim/tuning.js';
import { loadAssets } from './render-node.mjs';
import { cityFiles, must } from './kit.mjs';
const root = process.argv[2] || GAME;
const assets = loadAssets(root);
const files = cityFiles(path.join(root, 'Cities'), /\.(sc3|st3|snr)$/i);
const near = (a, b, by) => Math.abs(a - b) <= by;
const open = (f) => {
  const city = new City(new Uint8Array(fs.readFileSync(f)));
  assets.use(city.sets);
  return city;
};
const corr = (a, b) => {
  const n = a.length;
  const ma = a.reduce((s, v) => s + v, 0) / n;
  const mb = b.reduce((s, v) => s + v, 0) / n;
  let x = 0;
  let y = 0;
  let z = 0;
  for (let i = 0; i < n; i++) {
    x += (a[i] - ma) * (b[i] - mb);
    y += (a[i] - ma) ** 2;
    z += (b[i] - mb) ** 2;
  }
  return y && z ? x / Math.sqrt(y * z) : 0;
};
const mean = (list) => list.reduce((s, v) => s + v, 0) / (list.length || 1);
const occupied = (city, kind) =>
  city.buildings.filter(
    (building) => kindOfFam(building.fam) === kind && (building.st & 255) === OCCUPIED,
  );

// ----- 1. the settings -----
const first = files.find((f) => /farmsville/i.test(f));
must(first, 'Farmsville.sc3 was not found under ' + root);
{
  const city = open(first);
  const sim = new Sim(city, new Editor(city, assets), { invented: true, seed: 1 });
  must(sim.ready, "the game's settings (Apps/Sys/SYS.PAK) were not found under " + root);
  const { land, taxEffect, world, tax, developer } = sim.tuning;
  must(
    land.base.r === 45 &&
      land.base.c === 45 &&
      land.base.i === 10 &&
      land.centre.r.length === 22 &&
      atPopulation(land.centre.r, 0, 'value') === 45 &&
      atPopulation(land.centre.r, 1000000, 'value') === 150 &&
      atPopulation(land.centre.c, 1000000, 'value') === 205 &&
      atPopulation(land.centre.i, 5000000, 'value') === 122 &&
      near(atPopulation(land.centre.r, 57500, 'value'), 55, 1e-9),
    "the value at a city's centre by population: " + JSON.stringify(land.centre.r.slice(0, 3)),
  );
  must(
    land.water === 50 && land.by.get(300).r === 5 && land.by.get(16000).c === 3,
    'what water, a tree and a road add to land value',
  );
  must(
    taxEffect.length === 5 &&
      JSON.stringify(taxEffect[0]) === '{"pop":0,"even":9,"low":3000,"high":-7000}' &&
      JSON.stringify(taxEffect[4]) === '{"pop":320000,"even":5,"low":500,"high":-15000}',
    'what a tax rate does to demand: ' + JSON.stringify(taxEffect),
  );
  must(
    world.perJob === 2 &&
      world.outsideJobs === 150 &&
      world.phases.length === 16 &&
      world.phases[0].commerce === 10 &&
      world.phases[0].industry === 50 &&
      world.phases[15].pop === 1569000 &&
      world.phases[15].commerce === 40,
    'the economic phases: ' + JSON.stringify(world.phases[0]),
  );
  must(
    tax.leastValue === 35 && tax.r === 35 && tax.c === 45 && tax.i === 50,
    'the tax settings: ' + JSON.stringify(tax),
  );
  must(
    developer.r.richer === 30 &&
      developer.r.poorer === 30 &&
      developer.i.poorer === 10 &&
      developer.r.build === 75 &&
      developer.r.anarchy === 300,
    "the zone developers' figures: " + JSON.stringify(developer),
  );
  console.log(
    'settings | centre value for homes at 0, 100,000 and 1 million people',
    [0, 100000, 1000000].map((p) => atPopulation(land.centre.r, p, 'value')).join(', '),
    '| tax that leaves demand alone',
    taxEffect.map((row) => row.pop + ': ' + row.even + '%').join(', '),
    '| industry of every 100 jobs at 10,000, 300,000 and 2 million people',
    [10000, 300000, 2000000]
      .map((p) => {
        const c = atPopulation(world.phases, p, 'commerce');
        const i = atPopulation(world.phases, p, 'industry');
        return Math.round((100 * i) / (c + i));
      })
      .join(', '),
  );

  // ----- 2. the tax formula against the longplay's budget windows -----
  // [people, rate for homes / shops / industry, a year's tax from each or all three together]
  // A town of the first two sizes is taken to have 10 shop jobs and 50 industry jobs for every 100
  // residents, the game's first economic phase; the later windows give the three incomes apart,
  // and homes alone give the average.
  const all = (pop) => pop * (tax.r + 0.1 * tax.c + 0.5 * tax.i);
  // a year of the game's monthly tax is rate x units x average x transmogrifier / this
  const YEAR_UNITS = 100 / (12 * TAX_SCALE);
  const windows = [
    ['April 1902', (455 * YEAR_UNITS) / (all(2100) * 7)],
    ['November 1906', (2734 * YEAR_UNITS) / (all(12467) * 7)],
    ['March 1920', (6283 * YEAR_UNITS) / (38814 * tax.r * 7)],
    ['March 1934', (10608 * YEAR_UNITS) / (68292 * tax.r * 5)],
  ];
  must(
    windows.every(([, value]) => value >= tax.leastValue && value <= 100) &&
      windows[0][1] < windows[2][1] &&
      windows[2][1] < windows[3][1],
    "the longplay's budget windows give an impossible average land value: " +
      JSON.stringify(windows),
  );
  // the same windows give the jobs: industry's share of them must be near the phases'
  const jobs1920 = {
    c: (1125 * YEAR_UNITS) / (windows[2][1] * tax.c * 7),
    i: (5257 * YEAR_UNITS) / (windows[2][1] * tax.i * 7),
  };
  const share1920 = jobs1920.i / (jobs1920.c + jobs1920.i);
  const phase1920 =
    atPopulation(world.phases, 38814, 'industry') /
    (atPopulation(world.phases, 38814, 'industry') + atPopulation(world.phases, 38814, 'commerce'));
  must(
    near(share1920, phase1920, 0.05),
    "industry's share of the jobs in the longplay's 1920 budget: " +
      share1920.toFixed(2) +
      ' against ' +
      phase1920.toFixed(2),
  );
  console.log(
    "the longplay's budget windows | average land value by the formula:",
    windows.map(([when, value]) => when + ' ' + value.toFixed(0)).join(', '),
    "| industry's share of the jobs in 1920",
    share1920.toFixed(2),
    'the phases say',
    phase1920.toFixed(2),
  );
}

// ----- 3. the game's cities -----
const fit = { r: [], c: [], i: [] };
// zoned squares worked out afresh against the game's map: with this rebuild's crime, and with the
// crime the game saved
const squaresOwn = { same: 0, near: 0, off: 0, squares: 0 };
const squaresGame = { same: 0, near: 0, off: 0, squares: 0 };
const lines = [];
const averages = [];
const shares = [];
const seen = new Set();
const bad = [];
for (const f of files) {
  const name = path.basename(f);
  try {
    const city = open(f);
    const sim = new Sim(city, new Editor(city, assets), { invented: true, seed: 1 });
    const N = city.N;
    const H = N / 2;
    // the game's own map (a starter town's is empty: the layer has not gone over it yet)
    const game = city.valueAt >= 0 ? city.raw.subarray(city.valueAt, city.valueAt + H * H) : null;
    const cell = (x, y) => city.valueSquare(x, y);
    // the month's tax is the formula's
    const taxed = Math.max(sim.tuning.tax.leastValue, sim.average);
    const units = { r: 0, c: 0, i: 0 };
    const exactTax = (kind) =>
      (sim.taxRates[kind] / 100) *
      units[kind] *
      Math.floor(taxed) *
      sim.tuning.tax[kind] *
      TAX_SCALE;
    for (const kind of RCI) {
      for (const building of occupied(city, kind)) {
        units[kind] += sim.units(building, kind);
      }
      must(
        // whole dollars, under the straight sum by no more than the two cuts take off
        Number.isInteger(sim.monthly.tax[kind]) &&
          sim.monthly.tax[kind] <= exactTax(kind) &&
          sim.monthly.tax[kind] > exactTax(kind) - 1 - taxed * sim.tuning.tax[kind] * TAX_SCALE &&
          sim.taxRates[kind] >= 0 &&
          sim.taxRates[kind] <= TAX_MOST &&
          sim.taxRates[kind] ===
            (sim.keptTaxRates() || { [kind]: Math.min(TAX_RATE, sim.evenTax(sim.stats.pop)) })[
              kind
            ],
        'the tax on ' + kind + ' is not the formula, or its rate is off',
      );
      must(sim.demand[kind] >= -1 && sim.demand[kind] <= 1, 'demand out of bounds for ' + kind);
    }
    // every tile has a value, within bounds, and a square worked out afresh has one too
    for (let k = 0; k < N * N; k += 11) {
      const x = k % N;
      const y = (k / N) | 0;
      const v = sim.landValue('r', x, y);
      const fresh = sim.squareValue(x >> 1, y >> 1);
      // (0 where the pass has never been: a starter town's map, the tutorial's)
      must(
        v >= 0 && v <= 255 && Number.isInteger(v) && v === city.valueSquare(x >> 1, y >> 1),
        'a land value out of bounds, or not the map: ' + v,
      );
      must(fresh >= 1 && fresh <= 255 && fresh === Math.round(fresh), 'a square out of bounds');
    }
    // a file's pass stands on a square of one of its sweeps
    const state = city.valueState();
    must(
      state.phase < VALUE_SWEEPS.length &&
        state.x % 8 === VALUE_SWEEPS[state.phase][0] &&
        state.y % 8 === VALUE_SWEEPS[state.phase][1] &&
        state.x < N &&
        state.y < N,
      "where the file's land value pass stands: " + JSON.stringify(state),
    );
    if (!game || !game.some((v) => v > 0)) {
      continue;
    }
    // two scenarios are a city saved again with nothing moved: count each city once
    const key = N + ':' + city.buildings.length + ':' + sim.stats.pop;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    const row = [name.replace(/\.\w+$/, '')];
    // every square worked out afresh by the game's formula against the square the game saved,
    // kind by kind under the occupied buildings ...
    for (const kind of RCI) {
      const theirs = [];
      const ours = [];
      for (const building of occupied(city, kind)) {
        const value = cell(building.x >> 1, building.y >> 1);
        if (value) {
          theirs.push(value);
          ours.push(sim.squareValue(building.x >> 1, building.y >> 1));
        }
      }
      if (theirs.length >= 200) {
        const off = mean(theirs.map((v, i) => Math.abs(v - ours[i])));
        fit[kind].push({ off, corr: corr(theirs, ours) });
        row.push(kind + ' ' + off.toFixed(1) + '/' + corr(theirs, ours).toFixed(2));
      }
    }
    // ... and square by square over all zoned land, with this rebuild's own crime and with the
    // crime the game saved (a byte a square, the first plane of the object four before the land
    // value's), which shows the formula alone.  The game's map is a mosaic of 60 days: a square
    // was worked out when the pass last came by, from the city as it was then.
    const crimeObject = city.marks.indexOf(city.valueAt - 8) - 4;
    const crimeAt =
      city.marks[crimeObject + 1] - city.marks[crimeObject] - 8 > H * H + N * N
        ? city.marks[crimeObject] + 8
        : -1;
    const tally = (exact) => {
      let squares = 0;
      for (let sy = 0; sy < H; sy++) {
        for (let sx = 0; sx < H; sx++) {
          if (![0, 1, 2, 3].some((k) => city.zoneAt(sx * 2 + (k & 1), sy * 2 + (k >> 1)))) {
            continue;
          }
          const off = Math.abs(sim.squareValue(sx, sy) - cell(sx, sy));
          squares++;
          exact.same += off === 0 ? 1 : 0;
          exact.near += off <= 2 ? 1 : 0;
          exact.off += off;
        }
      }
      exact.squares += squares;
      return squares;
    };
    // this rebuild's crime as its rule makes it today (the kept map a city opens with is the
    // game's own, crime-pass.js)
    const own = { same: 0, near: 0, off: 0, squares: 0 };
    sim.lv.crime = sim.serviceSettings.ok ? sim.services().crime : null;
    tally(own);
    sim.lv.crime = null;
    for (const k in own) {
      squaresOwn[k] += own[k];
    }
    if (crimeAt >= 0) {
      const crime = new Uint8Array(N * N);
      for (let y = 0; y < N; y++) {
        for (let x = 0; x < N; x++) {
          crime[y * N + x] = city.raw[crimeAt + (H - 1 - (x >> 1)) * H + (y >> 1)];
        }
      }
      sim.lv.crime = crime;
      const theirs = { same: 0, near: 0, off: 0, squares: 0 };
      tally(theirs);
      sim.lv.crime = null;
      for (const k in theirs) {
        squaresGame[k] += theirs[k];
      }
      row.push('squares the same ' + Math.round((100 * theirs.same) / theirs.squares) + '%');
    }
    // the city's average: what a round of the layer would make it today against the byte the
    // game kept from its last whole round, which is what its tax is worked out from
    if (sim.stats.pop > 5000) {
      const ours = sim.averageValue();
      must(sim.average === state.average, "the city's average is not the file's");
      averages.push({ name, theirs: state.average, ours });
      row.push('average ' + ours + ' (' + state.average + ')');
    }
    // industry's share of the jobs in shops and industry
    let shopJobs = 0;
    let industryJobs = 0;
    for (const building of occupied(city, 'c')) {
      shopJobs += sim.valve(building, WORKERS, 1) * (building.w || 1) * (building.d || 1);
    }
    for (const building of occupied(city, 'i')) {
      industryJobs += sim.valve(building, WORKERS, 1) * (building.w || 1) * (building.d || 1);
    }
    if (sim.stats.pop > 5000 && shopJobs + industryJobs > 0) {
      const share = industryJobs / (shopJobs + industryJobs);
      const perResident = (shopJobs + industryJobs) / sim.stats.pop;
      shares.push({ name, share, phase: 1 - sim.demand.shops, perResident });
      row.push(
        'industry ' +
          Math.round(share * 100) +
          '% (' +
          Math.round(100 - sim.demand.shops * 100) +
          ')',
      );
    }
    lines.push(row.join(' '));
  } catch (error) {
    bad.push(name + ': ' + error.message);
  }
}
must(!bad.length, 'cities that failed: ' + bad.join('; '));
must(
  fit.r.length >= 15 && fit.c.length >= 10 && fit.i.length >= 12,
  'too few cities with a land value map: ' + [fit.r.length, fit.c.length, fit.i.length],
);
const offBy = (kind) => mean(fit[kind].map((c) => c.off));
const corrOf = (kind) => mean(fit[kind].map((c) => c.corr));
must(
  offBy('r') < 16 && corrOf('r') > 0.85 && fit.r.filter((c) => c.corr > 0.8).length >= 15,
  "land value at the homes is too far from the game's: off by " +
    offBy('r').toFixed(1) +
    ', correlation ' +
    corrOf('r').toFixed(2),
);
must(
  offBy('c') < 26 && corrOf('c') > 0.8 && offBy('i') < 10 && corrOf('i') > 0.6,
  "land value at shops or industry is too far from the game's: " +
    [offBy('c'), corrOf('c'), offBy('i'), corrOf('i')].map((v) => v.toFixed(2)),
);
const averageOff = mean(averages.map((a) => Math.abs(a.ours - a.theirs)));
must(
  averages.length >= 15 &&
    averageOff < 5 &&
    averages.filter((a) => Math.abs(a.ours - a.theirs) <= 3).length >= averages.length * 0.6,
  "the cities' average land value is too far from the one the game kept: " +
    averageOff.toFixed(1) +
    ' ' +
    averages.map((a) => a.name.slice(0, 12) + ' ' + a.ours + '/' + a.theirs),
);
const share = (part, of) => (100 * part) / of;
must(
  squaresGame.squares > 100000 &&
    share(squaresGame.same, squaresGame.squares) > 44 &&
    share(squaresGame.near, squaresGame.squares) > 70 &&
    squaresGame.off / squaresGame.squares < 4,
  "with the game's own crime too few squares are the game's: " + JSON.stringify(squaresGame),
);
must(
  share(squaresOwn.same, squaresOwn.squares) > 30 && squaresOwn.off / squaresOwn.squares < 5,
  "too few squares are the game's: " + JSON.stringify(squaresOwn),
);
const shareOff = mean(shares.map((s) => Math.abs(s.share - s.phase)));
const perResident = shares.map((s) => s.perResident).sort((a, b) => a - b);
must(
  shares.length >= 15 && shareOff < 0.05 && shares.every((s) => Math.abs(s.share - s.phase) < 0.1),
  "industry's share of the jobs is too far from the game's phases: " + shareOff.toFixed(3),
);
console.log(
  lines.length +
    " cities with the game's own land value map | off by / correlation, kind by kind; the average (the game's); industry's share of the jobs (the phases'):\n  " +
    lines.join('\n  '),
);
console.log(
  'land value, mean over the cities | homes off by',
  offBy('r').toFixed(1),
  'correlation',
  corrOf('r').toFixed(2),
  '| shops',
  offBy('c').toFixed(1),
  corrOf('c').toFixed(2),
  '| industry',
  offBy('i').toFixed(1),
  corrOf('i').toFixed(2),
  "| zoned squares the same as the game's",
  share(squaresGame.same, squaresGame.squares).toFixed(1) + '%',
  'within 2',
  share(squaresGame.near, squaresGame.squares).toFixed(1) + '%',
  "with the game's crime (" + squaresGame.squares + ' squares),',
  share(squaresOwn.same, squaresOwn.squares).toFixed(1) + '%',
  'with ours | city average off by',
  averageOff.toFixed(1),
  "| industry's share off by",
  (shareOff * 100).toFixed(1),
  'points | shop and industry jobs a resident, least, middle, most:',
  [0, perResident.length >> 1, perResident.length - 1]
    .map((i) => perResident[i].toFixed(2))
    .join(', '),
);

// ----- 4. a town of the game's: where the bars stand, and what a tax rate does -----
{
  const city = open(first);
  const editor = new Editor(city, assets);
  const sim = new Sim(city, editor, { invented: true, seed: 7 });
  const bars = () => RCI.map((kind) => sim.bars[kind]);
  const step = (2 * VALVE_MOST * VALVE_STEP) / 100 / VALVE_MOST;
  let moved = 0;
  let months = 0;
  let before = bars();
  // each bar's average over the second year
  const second = [0, 0, 0];
  const run = (days) => {
    for (let day = 0; day < days; day++) {
      if (sim.step().month) {
        const now = bars();
        // a bar moves a step at most, or drops to nothing (the game's valves, demand.js)
        moved = Math.max(moved, ...now.map((v, i) => (v === 0 ? 0 : Math.abs(v - before[i]))));
        before = now;
        months++;
        if (months > 12) {
          now.forEach((v, i) => (second[i] += v / 12));
        }
      }
    }
  };
  run(730);
  const still = bars();
  const quiet = moved;
  must(
    months === 24 && moved <= step + 1e-9,
    'a bar moved ' + moved.toFixed(3) + ' in a month, more than the valves allow',
  );
  // The longplay's town in balance: residential a third to a half of the way up, commerce near
  // the line, industry above it, taken over the second year (the zone developers build a pass's
  // worth at a time, so the bars swing from month to month).  Farmsville has no free land for
  // industry or shops, which grow only by rebuilding.  With the corner rule filling its blocks by
  // its own chance the rebuilt medium shops and homes are buildings rather than fillers, and
  // commerce stands near the line as in the longplay; industry's second year stands at -0.01 to
  // 0.27 over five seeds, so a hair below the line is let through.
  must(
    second[0] > 0.25 &&
      second[0] < 0.65 &&
      second[1] > -0.3 &&
      second[1] < 0.7 &&
      second[2] > -0.05,
    'the bars of a town in balance should stand as the longplay has them: ' +
      second.map((v) => v.toFixed(2)),
  );
  // tax
  must(
    !sim.setTax('x', 5) && sim.setTax('r', 99) && sim.taxRates.r === TAX_MOST,
    'a tax rate is kept between 0 and ' + TAX_MOST,
  );
  must(sim.setTax('r', -3) && sim.taxRates.r === 0 && sim.monthly.tax.r === 0, 'no tax at 0%');
  const pullFree = sim.demand.tax.r;
  const targetFree = sim.demand.target.r;
  sim.setTax('r', sim.evenTax(sim.stats.pop));
  const pullEven = sim.demand.tax.r;
  const targetEven = sim.demand.target.r;
  sim.setTax('r', TAX_RATE);
  const taxBefore = sim.monthly.tax.r;
  must(
    pullEven >= 0 &&
      pullEven < 40 &&
      pullFree > 300 &&
      (targetFree > targetEven || targetEven === VALVE_MOST - 20 * sim.demand.now.r.cap),
    'no tax should add to demand for homes, the even rate next to nothing: ' +
      [pullFree, pullEven, targetFree, targetEven],
  );
  const barBefore = sim.bars.r;
  sim.setTax('r', TAX_MOST);
  must(
    // whole dollars at each step of the game's sum, so within a few dollars of a straight line
    near(sim.monthly.tax.r, (taxBefore * TAX_MOST) / TAX_RATE, 4) &&
      sim.demand.tax.r < -1000 &&
      sim.bars.r === barBefore,
    'the top rate should bring more tax and take demand away, the bar moving with the month: ' +
      [sim.demand.tax.r, sim.bars.r, barBefore],
  );
  console.log(
    'Farmsville, two years | bars over the second year',
    second.map((v) => v.toFixed(2)).join(' '),
    'and at its end',
    still.map((v) => v.toFixed(2)).join(' '),
    '| most a bar moved in a month',
    quiet.toFixed(3),
    '| what the tax adds to demand for homes at 0%, ' +
      sim.evenTax(sim.stats.pop) +
      '% and ' +
      TAX_MOST +
      '%:',
    [pullFree, pullEven, sim.demand.tax.r].join(', '),
  );
}
// A city near its balance (Madison): at the top rate for homes their valve heads below nothing,
// the bar follows a step a month, and once it is down no new homes are started.
{
  const city = open(files.find((f) => path.basename(f).startsWith('Madison')));
  const sim = new Sim(city, new Editor(city, assets), { invented: true, seed: 7 });
  sim.setTax('r', TAX_MOST);
  const steps = [sim.bars.r];
  let late = 0;
  const homes = () => city.buildings.filter((b) => kindOfFam(b.fam) === 'r').length;
  let homesThen = 0;
  for (let months = 0; months < 12;) {
    if (sim.step().month) {
      months++;
      steps.push(sim.bars.r);
      if (months === 8) {
        homesThen = homes();
        late = sim.stats.coming.r;
      }
    }
  }
  const step = (2 * VALVE_STEP) / 100;
  must(
    sim.demand.target.r < 0 &&
      Math.abs(sim.valves.r.value - sim.demand.target.r) <= step * VALVE_MOST &&
      steps.every((v, i) => !i || v === 0 || Math.abs(v - steps[i - 1]) <= step + 1e-9) &&
      steps[12] < steps[0] - 3 * step &&
      homes() <= homesThen,
    'homes taxed at the top rate should stop being built as their bar falls: ' +
      steps.map((v) => v.toFixed(2)) +
      ' homes ' +
      [homesThen, homes(), late],
  );
  console.log(
    'Madison, homes at ' + TAX_MOST + '% for a year | the bar month by month',
    steps.map((v) => v.toFixed(2)).join(' '),
    '| where it heads',
    (sim.demand.target.r / VALVE_MOST).toFixed(2),
  );
}

// ----- 5. a starter town: land value rises and the homes are rebuilt for it -----
{
  const f =
    files.find((file) => /suburbia\.st3$/i.test(file)) || files.find((x) => /\.st3$/i.test(x));
  const city = open(f);
  const editor = new Editor(city, assets);
  editor.free = true;
  const sim = new Sim(city, editor, { invented: true, seed: 3 });
  const N = city.N;
  // the town's map is empty (the layer has not been over it): land value is 0 to all who ask, and
  // empty zoned land with power, a road and demand (put in for the look) is too cheap for every
  // class until the pass comes by (0x1001d720; 0x1002908a)
  const valves = ['r', 'c', 'i'].map((kind) => [kind, sim.valves[kind].value]);
  for (const [kind] of valves) {
    sim.valves[kind].value = 1000;
  }
  const unvisited = [];
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const k = y * N + x;
      const dev = sim.developerOf(city.zoneAt(x, y));
      if (
        dev &&
        !sim.buildingOn(k) &&
        !editor.pieceIndex[k] &&
        sim.powered[k] &&
        sim.roadDist[k] <= sim.developerReach(dev.kind) &&
        !sim.radioactive(x, y)
      ) {
        unvisited.push([
          x,
          y,
          sim.landValue(dev.kind, x, y),
          sim.zoneTile(x, y, { moved: 0, built: 0 }),
        ]);
      }
    }
  }
  for (const [kind, value] of valves) {
    sim.valves[kind].value = value;
  }
  must(
    unvisited.length > 0 && unvisited.every(([, , v, why]) => v === 0 && why === WHY.tooCheap),
    'empty zoned land the pass has not been to: worth 0 and too cheap: ' +
      JSON.stringify(unvisited.slice(0, 4)),
  );
  for (let day = 0; day < 365; day++) {
    sim.step();
  }
  let unseen = 0;
  for (let sy = 0; sy < N >> 1; sy++) {
    for (let sx = 0; sx < N >> 1; sx++) {
      unseen += city.valueSquare(sx, sy) ? 0 : 1;
    }
  }
  must(!unseen, 'a year on, the pass has been everywhere: ' + unseen + ' squares still 0');
  const homes = occupied(city, 'r');
  must(homes.length > 40, 'the town did not grow: ' + homes.length + ' homes');
  const steps = (building) => sim.tuning.zones.get(city.zoneAt(building.x, building.y));
  const rangeOf = (building) => (steps(building) || []).find((s) => s.fam === building.fam);
  // the home with the most homes around it
  const close = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) <= 12;
  const crowd = homes.map((home) => homes.filter((other) => close(home, other)).length);
  const { x: cx, y: cy } = homes[crowd.indexOf(Math.max(...crowd))];
  const around = () =>
    occupied(city, 'r').filter((b) => Math.max(Math.abs(b.x - cx), Math.abs(b.y - cy)) <= 12);
  const before = around();
  // (land as it stands today: the game's map follows within 60 days)
  const value0 = mean(before.map((b) => sim.squareValue(b.x >> 1, b.y >> 1)));
  const poor0 = before.filter((b) => b.fam === 3100).length;
  const better0 = before.filter((b) => b.fam === 3300 || b.fam === 3500).length;
  // parks and a police station on the free ground nearest the middle of the homes
  const item = (fam) => editor.catalogue().find((i) => i.fam === fam);
  const place = (fam, count) => {
    const it = item(fam);
    must(it, 'nothing of kind ' + fam + ' in the catalogue');
    let done = 0;
    for (let r = 0; r < 30 && done < count; r++) {
      for (let y = cy - r; y <= cy + r && done < count; y++) {
        for (let x = cx - r; x <= cx + r && done < count; x++) {
          if (
            Math.max(Math.abs(x - cx), Math.abs(y - cy)) === r &&
            editor.inside(x, y) &&
            !editor.whyNotBuild(it, x, y) &&
            !editor.build(it, x, y)
          ) {
            done++;
          }
        }
      }
    }
    must(done === count, 'no room for ' + count + ' of ' + it.name);
  };
  place(13130, 1);
  place(14312, 6);
  sim.survey();
  sim.month(false);
  // the crime layer works a fortieth of the map a day (crime-pass.js); here a whole round at once
  sim.crimeRound();
  const parts = {};
  const value1 = mean(before.map((b) => sim.squareValue(b.x >> 1, b.y >> 1)));
  sim.tileValue('r', before[0].x, before[0].y, parts);
  // (how far it rises depends on where the town stood after its year: 62 to 77 with the fillers'
  // ordinary records, 68 to 80 with the holiday records the game uses, HOLIDAY-NOTES.md; the less
  // room above, the less it rises: seeds 1 to 5 rise by 7 to 22, with industry's picker drawing
  // as the game's does)
  must(
    value1 > value0 + 6 && parts.base === 45 && parts.near !== undefined && parts.crime >= 0,
    'parks and police should raise land value among the homes: ' +
      value0.toFixed(1) +
      ' to ' +
      value1.toFixed(1),
  );
  let rebuilt = 0;
  for (let day = 0; day < 730; day++) {
    rebuilt += sim.step().rebuilt;
  }
  const after = around();
  const better1 = after.filter((b) => b.fam === 3300 || b.fam === 3500).length;
  // (cottages counted where homes stood before: the town goes on growing onto cheaper land at the
  // edge: its homes there doubled in these two years)
  const stood = new Set();
  for (const b of before) {
    for (let j = 0; j < (b.d || 1); j++) {
      for (let i = 0; i < (b.w || 1); i++) {
        stood.add((b.y + j) * N + b.x + i);
      }
    }
  }
  const poor1 = after.filter((b) => b.fam === 3100 && stood.has(b.y * N + b.x)).length;
  must(
    rebuilt > 0 && better1 > better0 + 5 && poor1 <= poor0,
    'homes on dearer land should be rebuilt as better houses (and no more cottages): ' +
      [poor0, better0, poor1, better1, rebuilt],
  );
  // nothing occupied stands on land worth less than half what its class is built for (the game
  // abandons it the next time it looks: sim/growth/developer.js (d)), on its own zone, overlapping
  // nothing
  const used = new Uint8Array(N * N);
  let outside = 0;
  let judged = 0;
  for (const building of city.buildings) {
    const kind = kindOfFam(building.fam);
    for (let j = 0; j < (building.d || 1); j++) {
      for (let i = 0; i < (building.w || 1); i++) {
        const k = (building.y + j) * N + building.x + i;
        must(!used[k], 'two buildings on one tile after a rebuild');
        used[k] = 1;
      }
    }
    const state = building.st & 255;
    if (!kind || (state !== OCCUPIED && state !== ABANDONED)) {
      continue;
    }
    const range = rangeOf(building);
    must(range, 'a building of kind ' + building.fam + ' on a zone that does not list it');
    if (state === OCCUPIED && !assets.isFiller(building.id)) {
      const value = sim.landValue(kind, building.x, building.y);
      judged++;
      if (value < range.from >> 1) {
        outside++;
      }
    }
  }
  must(
    outside <= judged * 0.1,
    outside + ' of ' + judged + ' buildings still stand on land worth under half their class',
  );
  console.log(
    path.basename(f),
    '| land value among the homes',
    value0.toFixed(0),
    'to',
    value1.toFixed(0),
    'with a police station and six parks | cottages',
    poor0 + ' to ' + poor1,
    '| better houses',
    better0 + ' to ' + better1,
    '| pieces rebuilt in two years',
    rebuilt,
    '| buildings on land worth under half their class',
    outside + ' of ' + judged,
  );
}

// ----- 6. the layer's pass: a sixtieth of the map a day, in the game's order -----
{
  const city = open(first);
  const editor = new Editor(city, assets);
  const sim = new Sim(city, editor, { invented: true, seed: 3 });
  const N = city.N;
  const H = N / 2;
  const share = sim.valueShare();
  must(share === Math.trunc((N * N) / 240), 'the squares of a day: ' + share);
  // one day by itself: the squares of the sweep the file's pass stood in, each fourth one along x
  // and then along y, each written as it works out today
  const from = city.valueState();
  const due = [];
  for (let k = 0, at = { ...from }; k < share; k++) {
    due.push([at.x >> 1, at.y >> 1, sim.squareValue(at.x >> 1, at.y >> 1)]);
    at.x += 8;
    if (at.x >= N) {
      at.x = VALUE_SWEEPS[at.phase][0];
      at.y += 8;
      if (at.y >= N) {
        at.phase = (at.phase + 1) % VALUE_SWEEPS.length;
        [at.x, at.y] = VALUE_SWEEPS[at.phase];
      }
    }
  }
  const untouched = [];
  for (let sy = 0; sy < H; sy++) {
    for (let sx = 0; sx < H; sx++) {
      untouched.push(city.valueSquare(sx, sy));
    }
  }
  sim.valueDay();
  const written = new Set(due.map(([sx, sy]) => sy * H + sx));
  must(written.size === share, 'a square had two turns in a day');
  must(
    due.every(([sx, sy, value]) => city.valueSquare(sx, sy) === value),
    "the day's squares are not what they work out to",
  );
  for (let sy = 0; sy < H; sy++) {
    for (let sx = 0; sx < H; sx++) {
      must(
        written.has(sy * H + sx) || city.valueSquare(sx, sy) === untouched[sy * H + sx],
        'a square was written out of its turn',
      );
    }
  }
  // land just zoned is worth what it was as empty country until the pass comes round: the
  // game's developers read the map, so new zones begin with the cheapest houses
  let lot = null;
  for (let y = 8; y < N - 8 && !lot; y += 4) {
    for (let x = 8; x < N - 8 && !lot; x += 4) {
      const tiles = editor.rectTiles(x, y, x + 3, y + 3);
      if (
        tiles.every(([tx, ty]) => !city.zoneAt(tx, ty) && !editor.buildingAt(tx, ty)) &&
        city.valueSquare(x >> 1, y >> 1) <= 4 &&
        editor.zone(tiles, 1) === 16
      ) {
        lot = { x, y };
      }
    }
  }
  must(lot, 'no empty country to zone');
  const asCountry = sim.landValue('r', lot.x, lot.y);
  const asHomes = sim.squareValue(lot.x >> 1, lot.y >> 1);
  must(
    asCountry <= 4 && asHomes > 20,
    'land just zoned: the map says ' + asCountry + ', worked out afresh it is ' + asHomes,
  );
  // 60 days on every square has had its turn, and the round's end left the city's average, the
  // tax's figure, in the file
  let rounds = 0;
  let before = city.valueState();
  const averageBefore = sim.average;
  must(averageBefore === before.average && averageBefore > 0, "the file's average is the tax's");
  for (let day = 0; day < 61; day++) {
    sim.step();
    const now = city.valueState();
    if (now.phase < before.phase) {
      rounds++;
      must(
        sim.average === now.average &&
          now.average === Math.min(255, Math.trunc(Math.max(0, now.lastSum) / before.count)) &&
          now.count < share * 4 + 1,
        "the round's end: " + JSON.stringify(now),
      );
    } else if (sim.average !== before.average) {
      must(false, 'the average moved before the round ended');
    }
    before = now;
  }
  must(rounds === 1, 'rounds in 61 days: ' + rounds);
  must(
    sim.landValue('r', lot.x, lot.y) > 20,
    'the new zone after a round: ' + sim.landValue('r', lot.x, lot.y),
  );
  const taxed = Math.max(sim.tuning.tax.leastValue, sim.average);
  sim.month(false);
  let residents = 0;
  for (const building of occupied(city, 'r')) {
    residents += sim.units(building, 'r');
  }
  must(
    sim.monthly.tax.r ===
      Math.trunc(
        Math.trunc((sim.taxRates.r * residents) / 100) * taxed * sim.tuning.tax.r * TAX_SCALE,
      ),
    "the month's tax is not worked out from the last round's average",
  );
  // saved and read back: the map and where the pass stands
  const again = new City(city.toFile());
  must(
    JSON.stringify(again.valueState()) === JSON.stringify(city.valueState()),
    'where the pass stands was not saved',
  );
  for (let sy = 0; sy < H; sy++) {
    for (let sx = 0; sx < H; sx++) {
      must(again.valueSquare(sx, sy) === city.valueSquare(sx, sy), 'the map was not saved');
    }
  }
  console.log(
    "the layer's pass |",
    share,
    'squares a day in the order of the 16 sweeps | land just zoned',
    asCountry,
    'on the map,',
    asHomes,
    'worked out afresh,',
    sim.landValue('r', lot.x, lot.y),
    "after a round | the city's average",
    averageBefore,
    'to',
    sim.average,
    "at the round's end | saved and read back: ok",
  );
}
console.log('checkvalue: all passed');
