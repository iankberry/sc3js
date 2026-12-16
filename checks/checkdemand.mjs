// The game's demand valves (sim/growth/demand.js) without a browser.
// docs/systems/DEMAND-VALVES-NOTES.md says what each part rests on.
//  1. The rules on their own: the game's table of what a tax rate adds (7% in a new town adds
//     133 of the bar's 2,000; between two rows the table overshoots, as the game's does), the
//     phases' weights (a falling weight rises between rows), a valve's monthly step and its drop
//     to nothing, its cap, and the economy's cycle started from the date.
//  2. The game's own cities.  Each keeps its valves: for homes, shops and industry what was
//     supplied and asked for last month, what the tax and the economy added, the cap and where
//     the bar stands.  Worked out from each city's buildings, the supplies and demands must be
//     the game's to a few in 100 in nearly every city; what water and power conservation took
//     from industry this month must be the game's to the unit; every saved bar must be on the
//     target its own figures give, or on the way to it; the tax rates read back from the valves
//     must give the game's tax figure; and the cap from fun must be the game's.  Trade and
//     freight (docs/systems/TRADE-FREIGHT-NOTES.md): what is offered must be the game's to the
//     unit in every city, what is asked for to the unit in the cities that stand as they did at
//     their last month's end and within 3 in 100 in most, and the caps of shops and industry
//     that come of them the game's.
//  3. Farmsville run for a month: what the valves hold is written into the file where the game
//     keeps it, and read back from the saved file the bars and the tax rates are the same.  A new
//     town's valves stand at nothing until the clock has run a month, then step toward their
//     targets.
//  4. The budget's record in the file: the tax rates and the departments' funding of every city,
//     the same rates as the valves tell of, kept through a save.
// usage: node checks/checkdemand.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
import { dayOf } from '../src/city/calendar.js';
import { City } from '../src/city/city.js';
import { Editor } from '../src/edit/editor.js';
import {
  CAPPED_BY,
  VALVE_OF,
  phaseWeights,
  valveCap,
  valveStep,
  valveTarget,
} from '../src/sim/growth/demand.js';
import { gameNumber } from '../src/formats/settings.js';
import { FREIGHT, RCI, TRADE, VALVE_MOST } from '../src/sim/rules.js';
import { Sim } from '../src/sim/sim.js';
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
const median = (list) => {
  const sorted = [...list].sort((a, b) => a - b);
  return sorted.length ? sorted[sorted.length >> 1] : 0;
};
const farmsville = files.find((f) => /farmsville/i.test(f));
must(farmsville, 'Farmsville.sc3 was not found under ' + root);

// ----- 1. the rules on their own -----
{
  const city = open(farmsville);
  const sim = new Sim(city, new Editor(city, assets), { invented: true, seed: 1 });
  must(sim.ready, "the game's settings (Apps/Sys/SYS.PAK) were not found under " + root);
  const points = (pop, rate) => Math.trunc(sim.taxTable(pop)[rate] * VALVE_MOST);
  must(
    points(0, 7) === 133 &&
      points(0, 9) === 0 &&
      points(0, 0) === 600 &&
      points(0, 22) === -1399 && // -0.7 held in single precision, cut toward nothing
      points(1000000, 5) === 0 &&
      points(1000000, 0) === 100,
    "the tax table should be the game's rows: " +
      [points(0, 7), points(0, 9), points(0, 0), points(0, 22), points(1000000, 0)],
  );
  // at 79,999 people the 40,000 row is moved by twice the difference to the 80,000 row
  const over = sim.taxTable(79999)[0];
  must(
    near(over, 0.2 + (0.1 - 0.2) * (79999 / 40000), 1e-6),
    'between two rows the tax table should overshoot as the game does: ' + over,
  );
  const phases = sim.tuning.world.phases;
  const w0 = phaseWeights(phases, 0);
  const under = phaseWeights(phases, 32999);
  const at = phaseWeights(phases, 33000);
  must(
    w0.commerce === 10 &&
      w0.industry === 50 &&
      under.industry === 59 &&
      at.industry === 40 &&
      phaseWeights(phases, 5000000).commerce === 40,
    "the phases' weights should be the game's: " + JSON.stringify([w0, under, at]),
  );
  must(
    valveStep(0, 1000) === 280 &&
      valveStep(1000, 1100) === 1100 &&
      valveStep(500, -300) === 0 &&
      valveStep(200, -300) === -80 &&
      valveStep(-600, 1000) === 0 &&
      valveStep(-200, 1000) === 80 &&
      valveStep(1500, -2000) === 0,
    "a valve's monthly step should be the game's",
  );
  must(
    valveTarget({ supply: 0, demand: 9000, tax: 0.1, economy: 0, cap: 0 }) === 2000 &&
      valveTarget({ supply: 1000, demand: 1500, tax: 0.0667, economy: -0.9, cap: 0 }) === -1166 &&
      valveTarget({ supply: 0, demand: 5000, tax: 0, economy: 0, cap: 40 }) === 1200 &&
      valveTarget({ supply: 5000, demand: 0, tax: -0.5, economy: 0, cap: 100 }) === -2000,
    "a valve's target should be the game's",
  );
  must(
    valveCap(25000, 0) === 0 && valveCap(100, 200) === 100 && valveCap(1000, 333) === 33,
    "a valve's cap should be the game's",
  );
  // the economy's cycle: 150 months, started from the date
  const steps = sim.tuning.world.cycle.get(3000);
  must(
    steps && steps.length === 15 && steps.reduce((s, x) => s + x.months, 0) === 150,
    "the economy's cycle should be the game's 15 steps of 150 months",
  );
  sim.day = dayOf(1900, 1, 1);
  sim.startCycle();
  const start = { ...sim.cycle.get(3000) };
  sim.day = dayOf(1953, 8, 1); // 643 months on, 43 into the cycle
  sim.startCycle();
  const crash = { ...sim.cycle.get(3000), economy: sim.economyOf(3000) };
  let months = 0;
  while (sim.economyOf(3000) < 0 && months < 10) {
    sim.cycleMonth();
    months++;
  }
  must(
    start.index === 0 &&
      start.wait === 27 &&
      crash.index === 3 &&
      crash.wait === 2 &&
      near(crash.economy, -0.9, 1e-6) &&
      months === 3,
    "the economy's cycle should start from the date and run each step a month long: " +
      JSON.stringify([start, crash, months]),
  );
  // the game's reader of numbers: hexadecimal for text that starts 0x or has a letter from a to f
  // anywhere in it, a remark included; so the last number of a line with a remark is not what it
  // seems, and a line without one is
  const read = [
    ['18   Low density, low-med land value', 24],
    ['130  HD, L-M LV', 304],
    ['11   Agriculture', 17],
    ['15    Courthouse', 21],
    ['1\tSmall Park', 1],
    ['22', 22],
    ['30000', 30000],
    ['-85', -85],
    ['0x62f6e7cf', 0x62f6e7cf],
    ['', 0],
  ];
  must(
    read.every(([text, n]) => gameNumber(text) === n),
    'gameNumber should read as the game does: ' +
      JSON.stringify(read.map(([text]) => gameNumber(text))),
  );
  const figure = (fam, id, which) => (sim.tuning.valves.get(fam)[id] || [])[which];
  const asked = [
    [5100, TRADE, 24],
    [5500, TRADE, 23],
    [5700, TRADE, 100],
    [6100, TRADE, 97],
    [6300, TRADE, 304],
    [6700, TRADE, 296],
    [8100, FREIGHT, 32],
    [8300, FREIGHT, 103],
    [8500, FREIGHT, 304],
    [8700, FREIGHT, 23],
    [8900, FREIGHT, 97],
    [9100, FREIGHT, 297],
    [9300, FREIGHT, 17],
    // homes' lines have no remark, and the numbers before the last are never touched
    [3100, 3001, 22],
    [4700, 3001, 142],
    // jobs are the last number of every civic building's line
    [13005, 7000, 21],
    [14170, 7000, 16],
    [13010, 7000, 5],
    [12350, 7000, 10],
  ];
  must(
    asked.every(([fam, id, n]) => figure(fam, id, 1) === n) &&
      figure(6300, 5000, 0) === 130 &&
      figure(12350, TRADE, 0) === 30000,
    'what each kind of building asks for should be read as the game reads it: ' +
      JSON.stringify(asked.map(([fam, id]) => figure(fam, id, 1))),
  );
  console.log(
    'the rules | a small shop asks for',
    figure(5100, TRADE, 1),
    'of trade a tile and a tall one',
    figure(6300, TRADE, 1),
    '(the file says 18 and 130); a courthouse has',
    figure(13005, 7000, 1),
    'jobs a tile',
  );
  console.log(
    'the rules | tax at 7% in a new town adds',
    points(0, 7),
    'points of 2,000; no tax',
    points(0, 0),
    '; 22%',
    points(0, 22),
    "| industry's weight under 33,000 people",
    under.industry,
    'at 33,000',
    at.industry,
    "| the economy's crash in August 1953",
    crash.economy,
    'for',
    months,
    'months',
  );
}

// ----- 2. the game's own cities -----
{
  const seen = new Set();
  const off = [];
  const lines = [];
  let cuts = 0;
  let cutsExact = 0;
  let values = 0;
  let onTarget = 0;
  let lagging = 0;
  let taxes = 0;
  let taxesExact = 0;
  let funCaps = 0;
  let funCapsNear = 0;
  // trade and freight: figures offered and asked for, how many are the game's to the unit, how
  // far off the asking is, and the caps of shops and industry
  const outside = { offered: 0, exact: 0, asked: 0, askedExact: 0, off: [], caps: 0, capsNear: 0 };
  const outsideLines = [];
  // the layer's map: the share of its tiles the buildings that stand give as the file keeps them
  const maps = [];
  for (const f of files) {
    const city = open(f);
    const kept = {};
    for (const id of [3000, 3001, 5000, 5001, 8000, 8001]) {
      kept[id] = city.valveAt(id);
    }
    // only cities whose valves have run a month, each once
    if (!kept[3000] || !kept[3000].supply) {
      continue;
    }
    const key = [3000, 5000, 8000].map((id) => kept[id].supply + '/' + kept[id].demand).join();
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    const name = path.basename(f).replace(/\.\w+$/, '');
    const sim = new Sim(city, new Editor(city, assets), { invented: true, seed: 1 });
    const flows = sim.valveFlows();
    {
      // the map of last month's buildings, a byte a tile: made again from the buildings that stand
      const theirs = city.valveMap();
      must(theirs && theirs === sim.densityMap, name + ": the valves' map is not the file's");
      const kept = theirs.slice();
      sim.densityMonth();
      let tiles = 0;
      let same = 0;
      for (let k = 0; k < kept.length; k++) {
        if (kept[k] || theirs[k]) {
          tiles++;
          same += kept[k] === theirs[k] ? 1 : 0;
        }
      }
      theirs.set(kept);
      maps.push(tiles ? same / tiles : 1);
    }
    const row = [name.slice(0, 22).padEnd(22)];
    for (const kind of RCI) {
      const valve = kept[VALVE_OF[kind]];
      // a month's figures from the buildings that stand, against last month's in the file
      for (const field of ['supply', 'demand']) {
        const theirs = valve[field];
        const ours = flows[kind][field];
        off.push({ name, kind, field, by: theirs ? Math.abs(ours - theirs) / theirs : 0 });
      }
      row.push(
        kind +
          ' ' +
          ((flows[kind].supply / Math.max(1, valve.supply) - 1) * 100).toFixed(1) +
          '% ' +
          ((flows[kind].demand / Math.max(1, valve.demand) - 1) * 100).toFixed(1) +
          '%',
      );
      // the saved bar: on the target its own figures give, or on the way
      const target = valveTarget(valve);
      values++;
      if (valve.value === target) {
        onTarget++;
      } else if (Math.abs(valve.value) % 280 === 0 || Math.abs(valve.value - target) <= 60) {
        // steps of 280 from nothing, or a cap that has moved a point or three since (20 each)
        lagging++;
      }
      // the tax rate read back gives the game's figure
      taxes++;
      if (near(sim.taxOf(kind), valve.tax, 0.001)) {
        taxesExact++;
      }
    }
    // industry: what conservation took this month, from last month's demand
    let cut = 0;
    for (const key in sim.ordSettings.industry) {
      if (sim.enacted(key)) {
        cut += Math.trunc((sim.ordSettings.industry[key] * kept[8000].demand) / -100);
      }
    }
    if (cut) {
      cuts++;
      if (kept[8000].asking === cut) {
        cutsExact++;
      }
    }
    // the cap from fun, which this rebuild counts as the game does
    const cap = valveCap(sim.stats.give[CAPPED_BY.r], sim.stats.ask[CAPPED_BY.r]);
    funCaps++;
    if (near(cap, kept[3000].cap, 3)) {
      funCapsNear++;
    }
    row.push('cap from fun ' + cap + ' (' + kept[3000].cap + ')');
    lines.push(row.join(' | '));
    // trade and freight, and the caps they put on shops and industry
    const outsideRow = [name.slice(0, 22).padEnd(22)];
    for (const kind of ['c', 'i']) {
      const id = CAPPED_BY[kind];
      const give = sim.stats.give[id];
      const ask = sim.stats.ask[id];
      outside.offered++;
      outside.exact += give === kept[id].supply ? 1 : 0;
      outside.asked++;
      outside.askedExact += ask === kept[id].demand ? 1 : 0;
      outside.off.push(Math.abs(ask - kept[id].demand) / Math.max(1, kept[id].demand));
      const ours = valveCap(give, ask);
      const theirs = kept[VALVE_OF[kind]].cap;
      outside.caps++;
      outside.capsNear += near(ours, theirs, 3) ? 1 : 0;
      outsideRow.push(
        (id === TRADE ? 'trade' : 'freight') +
          ' offered ' +
          give +
          (give === kept[id].supply ? ' =' : ' (' + kept[id].supply + ')') +
          ' asked ' +
          ask +
          (ask === kept[id].demand ? ' =' : ' (' + kept[id].demand + ')') +
          ' cap ' +
          ours +
          ' (' +
          theirs +
          ')',
      );
    }
    outsideLines.push(outsideRow.join(' | '));
  }
  const within = (share) => off.filter((o) => o.by <= share).length / off.length;
  const med = median(off.map((o) => o.by));
  must(seen.size >= 20, 'too few cities with valves that have run: ' + seen.size);
  must(
    med < 0.01 && within(0.03) >= 0.8 && within(0.2) >= 0.97,
    "the valves' supplies and demands should be the game's: middle " +
      (med * 100).toFixed(2) +
      '%, within 3% ' +
      (within(0.03) * 100).toFixed(0) +
      '%\n  ' +
      lines.join('\n  '),
  );
  must(
    cuts >= 8 && cutsExact === cuts,
    "what water and power conservation take from industry should be the game's: " +
      cutsExact +
      ' of ' +
      cuts,
  );
  must(
    onTarget >= values * 0.33 && onTarget + lagging >= values * 0.85,
    'the saved bars should stand on their targets or on the way: ' + [onTarget, lagging, values],
  );
  must(
    taxesExact >= taxes * 0.75,
    "the tax rates read back should give the game's tax figure: " + taxesExact + ' of ' + taxes,
  );
  must(
    funCapsNear >= funCaps * 0.75,
    "the cap from fun should be the game's: " + funCapsNear + ' of ' + funCaps,
  );
  // every city's map is the game's on nine tiles in ten (the rest were built on after the month's
  // end), and the middle city's on 98 in 100
  must(
    maps.length >= 20 && Math.min(...maps) >= 0.9 && median(maps) >= 0.98,
    "the valves' map made from the buildings should be the file's: " +
      [maps.length, Math.min(...maps).toFixed(3), median(maps).toFixed(3)],
  );
  console.log(
    "the valves' map | cities",
    maps.length,
    '| tiles as the file keeps them, least',
    (Math.min(...maps) * 100).toFixed(1) + '%, middle',
    (median(maps) * 100).toFixed(1) + '%',
  );
  const outsideMed = median(outside.off);
  const outsideWithin = outside.off.filter((by) => by <= 0.03).length;
  must(
    outside.exact === outside.offered,
    "the trade and freight on offer should be the game's to the unit in every city: " +
      outside.exact +
      ' of ' +
      outside.offered +
      '\n  ' +
      outsideLines.join('\n  '),
  );
  must(
    outside.askedExact >= 8 && outsideMed < 0.01 && outsideWithin >= outside.asked * 0.75,
    "the trade and freight asked for should be the game's: to the unit " +
      outside.askedExact +
      ', within 3% ' +
      outsideWithin +
      ' of ' +
      outside.asked +
      ', middle ' +
      (outsideMed * 100).toFixed(2) +
      '%\n  ' +
      outsideLines.join('\n  '),
  );
  must(
    outside.capsNear >= outside.caps * 0.8,
    "the caps of shops and industry should be the game's: " +
      outside.capsNear +
      ' of ' +
      outside.caps +
      '\n  ' +
      outsideLines.join('\n  '),
  );
  console.log(
    seen.size +
      " cities with valves | ours against the game's, supply and demand of homes, shops and industry:\n  " +
      lines.join('\n  '),
  );
  console.log(
    'the cities | supplies and demands off by',
    (med * 100).toFixed(2) + '% in the middle,',
    (within(0.03) * 100).toFixed(0) + '% within 3 in 100 | conservation cuts to the unit',
    cutsExact,
    'of',
    cuts,
    '| saved bars on their target',
    onTarget,
    'and on the way',
    lagging,
    'of',
    values,
    "| tax rates that give the game's figure",
    taxesExact,
    'of',
    taxes,
    '| caps from fun within 3',
    funCapsNear,
    'of',
    funCaps,
  );
  console.log(
    "trade and freight | ours, with the game's in brackets where it differs (= is to the unit):\n  " +
      outsideLines.join('\n  '),
  );
  console.log(
    'trade and freight | offered to the unit',
    outside.exact,
    'of',
    outside.offered,
    '| asked for to the unit',
    outside.askedExact,
    ', within 3 in 100',
    outsideWithin,
    'of',
    outside.asked,
    ', off by',
    (outsideMed * 100).toFixed(2) + '% in the middle | caps of shops and industry within 3',
    outside.capsNear,
    'of',
    outside.caps,
  );
}

// ----- 3. a month on, saved and read back; a new town -----
{
  const city = open(farmsville);
  const sim = new Sim(city, new Editor(city, assets), { invented: true, seed: 7 });
  const before = RCI.map((kind) => sim.valves[kind].value);
  let months = 0;
  while (months < 1) {
    if (sim.step().month) {
      months++;
    }
  }
  for (const kind of RCI) {
    const valve = sim.valves[kind];
    const kept = city.valveAt(VALVE_OF[kind]);
    must(
      kept.value === valve.value &&
        kept.supply === valve.supply &&
        kept.demand === valve.demand &&
        kept.cap === valve.cap &&
        Math.fround(valve.tax) === kept.tax,
      'the valve of ' + kind + ' should be written where the file keeps it',
    );
    must(
      Math.abs(valve.value - before[RCI.indexOf(kind)]) <= 280 || valve.value === 0,
      'a valve moved more than a step in a month',
    );
  }
  const again = new City(city.toFile());
  assets.use(again.sets);
  const sim2 = new Sim(again, new Editor(again, assets), { invented: true, seed: 7 });
  must(
    RCI.every((kind) => sim2.bars[kind] === sim.bars[kind]) &&
      RCI.every((kind) => sim2.taxRates[kind] === sim.taxRates[kind]),
    'read back from the saved file the bars and the tax rates should be the same: ' +
      JSON.stringify([sim.bars, sim2.bars, sim.taxRates, sim2.taxRates]),
  );
  console.log(
    'Farmsville a month on | bars',
    RCI.map((kind) => sim.bars[kind].toFixed(2)).join(' '),
    '| read back',
    RCI.map((kind) => sim2.bars[kind].toFixed(2)).join(' '),
    '| tax rates',
    JSON.stringify(sim2.taxRates),
  );
}
{
  const terrain =
    files.find((f) => /\.st3$/i.test(f) && /checkerboard/i.test(f)) ||
    files.find((f) => /\.st3$/i.test(f));
  const city = open(terrain);
  const sim = new Sim(city, new Editor(city, assets), { invented: true, seed: 3 });
  if (!city.valveAt(3000) || !city.valveAt(3000).supply) {
    const zero = RCI.every((kind) => sim.bars[kind] === 0 && sim.valves[kind].value === 0);
    const targets = RCI.map((kind) => sim.demand.target[kind]);
    let months = 0;
    while (months < 1) {
      if (sim.step().month) {
        months++;
      }
    }
    must(
      zero &&
        RCI.every(
          (kind, i) =>
            sim.valves[kind].value === Math.max(-280, Math.min(280, targets[i])) ||
            sim.valves[kind].value === Math.max(-280, Math.min(280, sim.demand.target[kind])),
        ),
      "a new town's valves should stand at nothing, then step toward their targets: " +
        JSON.stringify([targets, RCI.map((kind) => sim.valves[kind].value)]),
    );
    console.log(
      path.basename(terrain),
      '| valves at the start 0 0 0, a month on',
      RCI.map((kind) => sim.valves[kind].value).join(' '),
    );
  }
}
// ----- 4. the budget's record -----
// The file keeps the three tax rates and the six departments' funding (city.js taxRates,
// funding): every file of the game's has them, where the valves tell of rates they tell of the
// same ones, a city opens with them, and saved after a change of rate and of funding the file
// reads back with the change, to the game (the bytes) and to this page (the city opened).
{
  const DEPTS = ['education', 'health', 'fire', 'roads', 'police', 'transit'];
  let told = 0;
  for (const f of files) {
    const city = open(f);
    const rates = city.taxRates;
    const paid = city.funding;
    must(
      rates &&
        RCI.every((kind) => rates[kind] >= 0 && rates[kind] <= 20) &&
        paid &&
        DEPTS.every((dept) => paid[dept] >= 0 && paid[dept] <= 120),
      path.basename(f) + ' should keep its tax rates and its funding: ' + JSON.stringify(rates),
    );
    if (/\.sc3$/i.test(f)) {
      const sim = new Sim(city, new Editor(city, assets), { invented: true, seed: 7 });
      const kept = sim.keptTaxRates();
      if (kept) {
        told++;
        must(
          RCI.every((kind) => kept[kind] === rates[kind] && sim.taxRates[kind] === rates[kind]),
          path.basename(f) +
            ': the valves should tell of the rates the file keeps: ' +
            JSON.stringify([kept, rates]),
        );
      }
      must(
        DEPTS.every((dept) => sim.funding[dept] === paid[dept]),
        path.basename(f) + ' should open with the funding the file keeps',
      );
    }
  }
  const berlin = open(files.find((f) => /berlin/i.test(f)));
  must(
    JSON.stringify(berlin.taxRates) === '{"r":2,"c":3,"i":3}' &&
      DEPTS.map((dept) => berlin.funding[dept]).join(' ') === '113 113 109 112 103 120',
    'Berlin: taxes 2, 3, 3 and funding 113 113 109 112 103 120',
  );
  const city = open(farmsville);
  const sim = new Sim(city, new Editor(city, assets), { invented: true, seed: 7 });
  sim.setTax('c', 9);
  sim.setFunding('transit', 85);
  sim.saveTaxRates();
  city.funding = sim.funding;
  const again = new City(city.toFile());
  assets.use(again.sets);
  const sim2 = new Sim(again, new Editor(again, assets), { invented: true, seed: 7 });
  must(
    again.taxRates.c === 9 &&
      again.taxRates.r === sim.taxRates.r &&
      again.funding.transit === 85 &&
      sim2.taxRates.c === 9 &&
      sim2.funding.transit === 85,
    'saved after a change, the rate and the funding should be read back: ' +
      JSON.stringify([again.taxRates, again.funding, sim2.taxRates]),
  );
  // a save of this page from before it wrote the record: the valves tell of other rates than
  // the record, and the city opens at the valves'
  const old = open(farmsville);
  old.taxRates = { r: 7, c: 7, i: 7 };
  const sim3 = new Sim(old, new Editor(old, assets), { invented: true, seed: 7 });
  must(
    RCI.every((kind) => sim3.taxRates[kind] === sim3.keptTaxRates()[kind]) && sim3.taxRates.i === 5,
    "a file whose valves tell of other rates than its record should open at the valves'",
  );
  console.log(
    "the budget's record | files",
    files.length,
    '| cities whose valves tell of the same rates',
    told,
    '| Farmsville saved at',
    JSON.stringify(again.taxRates),
  );
}
console.log('checkdemand: all passed');
