// Scenarios without a browser (city/scenario.js, sim/scenario/scenario-script.js,
// sim/scenario/scenario.js; docs/systems/SCENARIO-NOTES.md).
//  1. Every scenario of Cities/Scenarios reads: its header (the text table, the main routine, the
//     presenter), as many commands in each routine as the routine says, its ticker lines, its
//     picture (a BMP 163 x 152) and its author; every command is one the interpreter knows, by
//     SC3ScenarioLayer.ini's numbers.
//  2. Every string the scripts name (goals, ranks, results, messages, headlines, the greeting's
//     words) is in the scenario's own table, and every headline has a ticker line.  (The three
//     strings the game's own tables lack are listed: KNOWN_MISSING.)
//  3. The interpreter on scripts of its own: If, If Else, And and Or (each stops at the first
//     answer), blocks, a command passed over is walked with nothing done, division by 0 gives -1,
//     percentages, the four repeating lists (daily, weekly by the day of the year, monthly, yearly),
//     the main routine's timeline in minutes, goals and ranks, the end, the variables in words, the
//     earthquake's strength in tenths held to 0..1, and the months since the start.
//  4. Each scenario runs headless from its file, with no player, until it ends or two years have
//     passed (six with SC3K_FULL=1, as `node run.mjs --release` sets): what it showed, the rank it
//     ended at, and the figures it started on (a report). Every scenario that ends in that time has a
//     rank; in a full run every scenario but the Transportation tutorial ends on its own (a player
//     builds what it waits for). Most scenarios run longer than two years, so a two-year run cuts them
//     short (ten of the thirteen), still running, and checks only that they know every command and showed
//     their goals.
//  5. Saving partway (city/scenario-state.js): each scenario is saved on its SAVE_DAY-th day as a
//     city file, which keeps the scenario's records and gains the state record; opened again, it
//     carries on with the script as it was (the variables, the lists, the place in the main
//     routine, the goals, ranks, words, presenter, mood and speed lock, the minute count and the
//     start), and runs on to its end from there.  Saved a second time, the record is replaced, not
//     added again.  The record itself on a state of its own: written and read back the same, and
//     the bytes in the game's order.
// usage: node checks/checkscenarios.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { City } from '../src/city/city.js';
import { keepAside } from '../src/app/save-aside.js';
import { readCommandNames, readScenario } from '../src/city/scenario.js';
import {
  STATE_ENTRY,
  packScenarioState,
  readScenarioState,
  unpackScenarioState,
} from '../src/city/scenario-state.js';
import { Editor } from '../src/edit/editor.js';
import { IXF } from '../src/formats/ixf.js';
import { readBmp } from '../src/formats/pointer.js';
import { parseTextTable } from '../src/formats/text-table.js';
import {
  MINUTES_A_DAY,
  SCRIPT_COMMANDS,
  ScenarioScript,
  putVariables,
} from '../src/sim/scenario/scenario-script.js';
import { Sim } from '../src/sim/sim.js';
import { loadAssets } from './render-node.mjs';
import { start } from './spread.mjs';
import { checker } from './kit.mjs';

const GAME = fileURLToPath(new URL('../game', import.meta.url));
const root = process.argv[2] || GAME;
const folder = path.join(root, 'Cities', 'Scenarios');
const files = fs
  .readdirSync(folder)
  .filter((f) => /\.snr$/i.test(f))
  .sort()
  .map((f) => path.join(folder, f));
const assets = loadAssets(root);

// A release run plays every scenario to its end (SC3K_FULL=1); everyday runs stop at two years.
const FULL = process.env.SC3K_FULL === '1';

// The longest a scenario is run for, in days.
const MOST_DAYS = (FULL ? 6 : 2) * 366;

// The day of a scenario's run it is saved on and opened again (part 5): past the first days, when
// the scripts have put up their goals and lists and are partway through their main routines.
const SAVE_DAY = 6;

// A state as plain text with its keys in order, to compare two.
const plain = (value) =>
  JSON.stringify(value, (k, v) =>
    v instanceof Int32Array
      ? Array.from(v)
      : v && typeof v === 'object' && !Array.isArray(v)
        ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)))
        : v,
  );

// The script's state as plain figures, to compare two.
const stateText = (script) => plain(script.saveState());

// How many state records a city file has.
const stateEntries = (ixf) =>
  ixf.entries.filter(
    (e) =>
      e.type === STATE_ENTRY.type &&
      e.group === STATE_ENTRY.group &&
      e.number === STATE_ENTRY.number,
  ).length;

// Saves a running scenario's city as a file and opens it again, the scenario carried on from the
// file's state record.  Returns { sim, same, kept, once, at, lists, date }.
function saveAndOpen(sim) {
  keepAside(sim.city, sim);
  const bytes = sim.city.toFile();
  const city = new City(bytes);
  assets.use(city.sets);
  const again = new Sim(city, new Editor(city, assets), { seed: 7 });
  const scenario = readScenario(city.ixf);
  const saved = readScenarioState(city.ixf);
  if (!scenario || !saved) {
    return { sim: null, kept: !!scenario, saved: !!saved };
  }
  again.resumeScenario(scenario, saved);
  // saved again: the record is replaced, not added a second time
  keepAside(city, again);
  const twice = new IXF(city.toFile());
  return {
    sim: again,
    same: stateText(sim.scenario) === stateText(again.scenario),
    sameDate: JSON.stringify(sim.date) === JSON.stringify(again.date),
    kept: true,
    saved: true,
    once: stateEntries(city.ixf) === 1 && stateEntries(twice) === 1,
    at: saved.at,
    lists: saved.lists.map((list) => list.length),
    goals: saved.goals.length,
    bytes: city.ixf.get(city.ixf.entries.find((e) => e.number === STATE_ENTRY.number)).length,
  };
}

// Runs one scenario from its file until it ends: what it showed, by kind, and how it ended.  On
// its SAVE_DAY-th day it is saved and opened again, and runs on from the file.
async function runOne(file) {
  const city = new City(new Uint8Array(fs.readFileSync(file)));
  assets.use(city.sets);
  let sim = new Sim(city, new Editor(city, assets), { seed: 5 });
  const first = sim.startScenario(readScenario(city.ixf));
  let script = sim.scenario;
  const w = script.world;
  const start = {
    date: { ...sim.date },
    pop: w.population(),
    crime: w.crime(),
    landValue: w.landValue(),
    aura: w.aura(),
    pollution: [0, 1, 2].map((k) => w.pollution(k)),
  };
  const shown = {};
  for (const event of first) {
    shown[event.kind] = (shown[event.kind] || 0) + 1;
  }
  let days = 0;
  let trip = null;
  for (; days < MOST_DAYS && !script.over; days++) {
    if (days === SAVE_DAY) {
      const { sim: again, ...seen } = saveAndOpen(sim);
      trip = seen;
      if (!again) {
        break;
      }
      sim = again;
      script = sim.scenario;
    }
    const out = sim.step();
    for (const event of out.scenario || []) {
      shown[event.kind] = (shown[event.kind] || 0) + 1;
    }
  }
  return {
    start,
    shown,
    days,
    trip,
    rank: script.over,
    goals: [...script.goals.values()].map((goal) => goal.met),
    ranks: script.ranks.size,
    unknown: [...script.unknown],
    months: script.monthsElapsed(),
  };
}

// (in a worker thread of checks/spread.mjs this never returns: the thread runs scenarios)
const work = await start(import.meta.url, files, runOne);

let failures = 0;
const check = checker('columns', () => failures++);

// ----- 1. reading -----
const names = readCommandNames(assets);
check(
  names.size === 75 && names.get(0) === 'Add' && names.get(74) === 'IsNeighborDealPresent',
  'SC3ScenarioLayer.ini names 75 commands, 0 to 74',
  names.size,
);
const textFolder = path.join(root, 'Apps', 'Res', 'Text', 'ENGLISH');
const tables = new Map();
for (const f of fs.readdirSync(textFolder)) {
  if (!/\.ixf$/i.test(f)) {
    continue;
  }
  const bytes = new Uint8Array(fs.readFileSync(path.join(textFolder, f)));
  const ixf = new IXF(bytes);
  if (ixf.entries.length) {
    tables.set(ixf.entries[0].type >>> 0, parseTextTable(bytes));
  }
}
const scenarios = files.map((file) => {
  const ixf = new IXF(new Uint8Array(fs.readFileSync(file)));
  return { file, ixf, scenario: readScenario(ixf) };
});
check(files.length === 13, 'thirteen scenarios in Cities/Scenarios', files.length);
// A scenario's picture as read, or null where it is no BMP.
const pictureOf = (bytes) => {
  try {
    return readBmp(bytes);
  } catch {
    return null;
  }
};
let commands = 0;
const used = new Set();
const unknown = new Set();
for (const { file, ixf, scenario } of scenarios) {
  const name = path.basename(file);
  const counted = ixf.entries
    .filter((e) => e.type === 0x23dfae8c)
    .every((e) => {
      const said = parseInt(new TextDecoder('latin1').decode(ixf.get(e)).split(/\r?\n/)[1], 10);
      return scenario.routines.get(e.group).length === said;
    });
  const picture = pictureOf(scenario.picture);
  check(
    scenario &&
      tables.has(scenario.table) &&
      scenario.routines.has(scenario.main) &&
      counted &&
      picture &&
      picture.w === 163 &&
      picture.h === 152 &&
      scenario.author.length > 0,
    name + ': header, routines (each its count), picture 163 x 152, author',
    [scenario && scenario.table.toString(16), counted, picture && [picture.w, picture.h]],
  );
  for (const list of scenario.routines.values()) {
    for (const command of list) {
      commands++;
      const known = names.get(command.op);
      used.add(known);
      if (!known || !SCRIPT_COMMANDS.has(known)) {
        unknown.add(known || command.op);
      }
    }
  }
}
check(
  unknown.size === 0 && used.size === 50 && commands === 5865,
  'all 5,865 commands are of 50 kinds, each one the interpreter knows',
  [[...unknown], used.size, commands],
);

// ----- 2. the strings the scripts name -----
// The strings the shipped scripts name that their own tables lack: Criminalville's results for
// rank 2, Frankfurtfest's for rank 5 (a rank it has no name for) and a message of the
// Transportation tutorial.  The port shows no words for them; what the game shows was not seen.
const KNOWN_MISSING = new Set([
  'Criminalville.SNR 3a47d7d3:130',
  'Frankfurtfest.SNR da47d878:108',
  'Tutorial on Transportation.SNR 3a47d82c:113',
]);
const NAMES_STRING = {
  AddGoal: [1, 2],
  AddRankInfo: [1, 2],
  SetResultsDlgText: [0, 1],
  PopUpMsg: [0, 1],
  ShowNewsticker: [0, 1],
  MakeDialogText: [0, 1],
};
for (const { file, scenario } of scenarios) {
  const missing = [];
  const noLine = [];
  for (const list of scenario.routines.values()) {
    for (const command of list) {
      const at = NAMES_STRING[names.get(command.op)];
      if (!at) {
        continue;
      }
      const table = command.args[at[0]].value >>> 0;
      const number = command.args[at[1]].value;
      const words = tables.get(table);
      const key = table.toString(16) + ':' + number;
      if ((!words || !words.get(number)) && !KNOWN_MISSING.has(path.basename(file) + ' ' + key)) {
        missing.push(key);
      }
      if (names.get(command.op) === 'ShowNewsticker' && !scenario.ticker.has(number)) {
        noLine.push(number);
      }
    }
  }
  check(
    missing.length === 0 && noLine.length === 0,
    path.basename(file) + ': every string its script names is in its table, every headline lined',
    [missing.slice(0, 5), noLine.slice(0, 5)],
  );
}

// ----- 3. the interpreter on scripts of its own -----
const NUMBER = new Map([...names].map(([n, name]) => [name, n]));
// A command: name, then its arguments (a string 'vN' for variable N).
const C = (name, ...args) => ({
  time: 0,
  op: NUMBER.get(name),
  args: args.map((a) =>
    typeof a === 'string' ? { isVar: true, value: +a.slice(1) } : { isVar: false, value: a },
  ),
});
const T = (time, command) => ({ ...command, time });
const fakeWorld = (over = {}) => ({
  onMap: () => true,
  population: () => 1234,
  crime: () => 40,
  landValue: () => 60,
  aura: () => -5,
  pollution: (k) => k * 10,
  funds: () => 5000,
  debt: () => 0,
  tax: () => 9,
  surplusPower: () => 0,
  surplusWater: () => 0,
  traffic: () => 0,
  unpowered: () => 2,
  unwatered: () => 3,
  countFamily: () => 7,
  countKind: () => 1,
  enacted: () => false,
  businessDeal: () => false,
  neighbourConnection: () => true,
  neighbourDeal: () => false,
  offerReward: () => {},
  offerBusinessDeal: () => {},
  businessDeals: () => {},
  neighbourDeals: () => {},
  disasters: () => {},
  fire: () => null,
  riot: () => null,
  quake: () => null,
  storm: () => null,
  ...over,
});
const scriptOf = (routines, world = fakeWorld(), start = { y: 2000, m: 1, d: 1 }) =>
  new ScenarioScript(
    { main: 1, routines: new Map(Object.entries(routines).map(([g, l]) => [+g, l])) },
    names,
    world,
    () => 0.5,
    start,
  );
{
  // If with And: the second test is not run once the first fails; the body is passed over
  let asked = 0;
  const s = scriptOf(
    {
      1: [
        C('If'),
        C('AndCondition'),
        C('GreaterThan', 1, 2),
        C('GetPopulation', 5),
        C('EndAnd'),
        C('BeginBlock'),
        C('SetVariable', 1, 11),
        C('SetVariable', 2, 22),
        C('EndBlock'),
        C('IfElse'),
        C('OrCondition'),
        C('Equal', 1, 1),
        C('GetLandValue', 6),
        C('EndOr'),
        C('SetVariable', 3, 33),
        C('SetVariable', 4, 44),
        C('Divide', 7, 10, 0),
        C('ComputePercentage', 8, 1, 4),
        C('Divide', 9, 'v8', 2),
      ],
    },
    fakeWorld({ population: () => (asked++, 1234), landValue: () => (asked++, 60) }),
  );
  s.begin();
  const v = s.vars;
  check(
    v[1] === 0 &&
      v[2] === 0 &&
      v[5] === 0 &&
      v[6] === 0 &&
      v[3] === 33 &&
      v[4] === 0 &&
      asked === 0 &&
      v[7] === -1 &&
      v[8] === 25 &&
      v[9] === 12,
    'If, If Else, And, Or stop at the first answer; a block passed over does nothing; / 0 is -1; %',
    Array.from(v.slice(0, 10)),
  );
}
{
  // the lists: a routine on each, counting its turns over a year from 1 January 2001
  const s = scriptOf(
    {
      1: [
        C('RepeatRegular', 0, 0x23dfae8c, 10),
        C('RepeatRegular', 1, 0x23dfae8c, 11),
        C('RepeatRegular', 2, 0x23dfae8c, 12),
        C('RepeatRegular', 3, 0x23dfae8c, 13),
        T(MINUTES_A_DAY * 3, C('SetVariable', 20, 3)),
        T(MINUTES_A_DAY * 3 - 1, C('Assign', 21, 'v20')),
        T(MINUTES_A_DAY * 40, C('GetMonthsElapsed', 22)),
      ],
      10: [C('Increment', 1)],
      11: [C('Increment', 2)],
      12: [C('Increment', 3)],
      13: [C('Increment', 4)],
    },
    fakeWorld(),
    { y: 2000, m: 12, d: 31 },
  );
  s.begin();
  let day = 0;
  const ydays = [];
  for (let m = 1; m <= 12; m++) {
    const length = new Date(Date.UTC(2001, m, 0)).getUTCDate();
    for (let d = 1; d <= length; d++) {
      day++;
      s.day({ y: 2001, m, d }, day);
      if (day === 3) {
        ydays.push(s.vars[20], s.vars[21]);
      }
    }
  }
  check(
    s.vars[1] === 365 &&
      s.vars[2] === 52 &&
      s.vars[3] === 12 &&
      s.vars[4] === 1 &&
      ydays[0] === 3 &&
      ydays[1] === 3 &&
      s.vars[22] === 2,
    'the lists: daily, weekly (the day of the year by 7), monthly, yearly; the timeline in minutes',
    [s.vars[1], s.vars[2], s.vars[3], s.vars[4], ydays, s.vars[22]],
  );
}
{
  // goals, ranks, the end, the words, the earthquake
  const quakes = [];
  const s = scriptOf(
    {
      1: [
        C('AddGoal', 1, 77, 100),
        C('AddGoal', 2, 77, 101),
        C('AddRankInfo', 1, 77, 110),
        C('MarkGoalStatus', 1, 1),
        C('If'),
        C('AllGoalsMet'),
        C('EndScenario', 1),
        C('If'),
        C('GoalStatusIs', 1, 1),
        C('MarkGoalStatus', 2, 1),
        C('StartEarthquake', 2, 1),
        C('StartEarthquake', 30, 0),
        C('SetVariable', 12, 456),
        C('If'),
        C('AllGoalsMet'),
        C('BeginBlock'),
        C('SetResultsDlgText', 77, 120, 1),
        C('EndScenario', 1),
        C('EndBlock'),
        C('SetVariable', 13, 1),
      ],
    },
    fakeWorld({ quake: (strength, warn) => quakes.push([strength, warn]) }),
  );
  s.begin();
  const events = s.takeEvents();
  check(
    s.over === 1 &&
      s.results.number === 120 &&
      s.mood === 1 &&
      s.vars[13] === 0 &&
      events.filter((e) => e.kind === 'goal').length === 2 &&
      events.some((e) => e.kind === 'end' && e.rank === 1) &&
      JSON.stringify(quakes) ===
        JSON.stringify([
          [0.2, true],
          [1, false],
        ]) &&
      putVariables('a %SCNVN 12% b', s.vars) === 'a 456 b',
    'goals met end the scenario at its rank and nothing runs after; a quake of 2 is 0.2, of 30 held to 1',
    [s.over, s.vars[13], quakes, events.map((e) => e.kind)],
  );
}

// ----- 4. each scenario from its file -----
const results = await work.results();
results.forEach((run, i) => {
  const name = path.basename(files[i], path.extname(files[i]));
  const ends = !/Transportation/.test(name);
  console.log(
    '     ',
    name.padEnd(30),
    'from ' + run.start.date.m + '/' + run.start.date.d + '/' + run.start.date.y,
    'pop ' + run.start.pop,
    'crime ' + run.start.crime,
    'land value ' + run.start.landValue,
    'aura ' + run.start.aura,
    'pollution ' + run.start.pollution.join('/'),
  );
  console.log(
    '     ',
    ''.padEnd(30),
    run.rank ? 'ended at rank ' + run.rank + ' of ' + run.ranks : 'still running',
    'after ' + run.days + ' days (' + run.months + ' months)',
    'goals ' + run.goals.join(''),
    JSON.stringify(run.shown),
  );
  const mustEnd = ends && (FULL || run.days < MOST_DAYS);
  check(
    run.unknown.length === 0 && (mustEnd ? run.rank > 0 : true) && run.goals.length > 0,
    name +
      (mustEnd
        ? ' runs to its end with no player'
        : FULL || !ends
          ? ' runs ' + MOST_DAYS / 366 + ' years waiting for a player'
          : ' runs ' + MOST_DAYS / 366 + ' years and is still going (SC3K_FULL=1 plays it out)'),
    run,
  );
});

// ----- 5. saving partway -----
results.forEach((run, i) => {
  const name = path.basename(files[i], path.extname(files[i]));
  const trip = run.trip;
  console.log(
    '     ',
    name.padEnd(30),
    trip
      ? 'saved on day ' +
          SAVE_DAY +
          ': record ' +
          trip.bytes +
          ' bytes, main routine at ' +
          trip.at +
          ', lists ' +
          trip.lists.join('/') +
          ', goals ' +
          trip.goals
      : 'ended before day ' + SAVE_DAY,
  );
  check(
    !!trip && trip.kept && trip.saved && trip.same && trip.sameDate && trip.once,
    name + ' saved on day ' + SAVE_DAY + ' and opened again carries on as it was, one record',
    trip,
  );
});
{
  // the record on a state of its own, every field set
  const vars = new Int32Array(512);
  vars[0] = -5;
  vars[511] = 0x7fffffff;
  const state = {
    minutes: 1440 * 37,
    start: { y: 2004, m: 3 },
    vars,
    lists: [[0x97], [], [0x98, 0x9a], [0x99]],
    at: 12,
    main: 0x92,
    presenter: { id: 0xff05, adviser: false },
    mood: 2,
    goals: [
      { goal: 1, table: 0x1234, number: 40, met: 1 },
      { goal: 2, table: 0x1234, number: 41, met: 0 },
    ],
    ranks: [{ rank: 1, table: 0x1234, number: 60 }],
    over: 0,
    results: null,
    dialog: { table: 0x1234, number: 7 },
    free: false,
  };
  const bytes = packScenarioState(state);
  const back = unpackScenarioState(bytes);
  const view = new DataView(bytes.buffer);
  const same = plain(back);
  const want = plain(state);
  // 12 + 2048 + lists (4 + 12, 4, 4 + 24, 4 + 12) + 4 + 4 + 12 + 12 + 4 + 2 x 13 + 8 + 12 + 24 + 1
  check(
    same === want &&
      bytes.length === 2231 &&
      view.getUint32(0, true) === 1440 * 37 &&
      view.getUint32(4, true) === 3 &&
      view.getUint32(8, true) === 2004 &&
      view.getInt32(12, true) === -5 &&
      view.getUint32(12 + 2048, true) === 1 &&
      view.getUint32(12 + 2048 + 4, true) === 0x23dfae5f &&
      view.getUint32(12 + 2048 + 12, true) === 0x97 &&
      bytes[bytes.length - 1] === 0 &&
      unpackScenarioState(bytes.subarray(0, bytes.length - 1)) === null,
    "the state record reads back as written, in the game's order (minutes, start, variables, lists of routine keys ...)",
    { length: bytes.length, back },
  );
}

console.log(failures ? failures + ' FAILED' : 'all passed');
process.exit(failures ? 1 : 0);
