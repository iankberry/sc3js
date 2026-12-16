// Checks inventions (sim/advisers/inventions.js) without a browser
// (docs/systems/INVENTION-NOTES.md).
//  1. The settings: the three advisers' lists with the game's years, in the order they look.
//  2. Opening a city: everything whose year has come is there, nothing later is (Farmsville, 1904;
//     the tutorial, 1950; Roadless Paradise, 2000).
//  3. The month's look: one thing at most from each adviser, the first due on its list, on a draw
//     of 10 in 100, so that over many cities a thing comes about ten months after its year begins.
//  4. The tools: a building, the airport's zone, the subway (tube and stations), the highway and
// its
//     on-ramps are refused, with the reason, until invented, and allowed after.
//  5. The nuclear plant is taken off while the Nuclear Free Zone is in force, as the game's menu
//     leaves it out.
//  6. A run of the clock: Farmsville taken from December 1909 has the subway within two years.
//  7. inventAll (the page's ?invented): everything at once.
//  8. The starter towns open in the year their file keeps (seven in 1900, Suburbia in 1950,
//     Riverfront and Transitville in 2000), so nothing that stands in one is ahead of its year:
//     Riverfront's wind and solar plants can be built again.  A saved one keeps its date.
//  9. Every city and scenario opens on the date its simulator's record keeps, which is the date
//     its Load window record shows (Berlin 2/9/2067, Seoul 1/3/1999, Frankfurt 10/13/2054), with
//     what that year has invented; a file with a later day in the clock's lists than in the
//     record (one saved with the date in the lists alone) opens on that day.
// usage: node checks/checkinventions.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
import { dateOf, dayOf } from '../src/city/calendar.js';
import { City } from '../src/city/city.js';
import { monthAndDay, readPreview } from '../src/formats/city-preview.js';
import { Editor } from '../src/edit/editor.js';
import { INVENT_CHANCE, readInventions } from '../src/sim/advisers/inventions.js';
import { Sim } from '../src/sim/sim.js';
import { loadAssets } from './render-node.mjs';
import { cityFiles } from './kit.mjs';
const root = process.argv[2] || GAME;
const assets = loadAssets(root);
const files = cityFiles(path.join(root, 'Cities'), /\.(sc3|st3|snr)$/i);
files.sort();
let failed = 0;
const check = (ok, what) => {
  console.log((ok ? 'ok   ' : 'FAIL ') + what);
  if (!ok) {
    failed++;
  }
};
const open = (word, opts = {}) => {
  const f = files.find((p) => path.basename(p).startsWith(word));
  const city = new City(new Uint8Array(fs.readFileSync(f)));
  assets.use(city.sets);
  const editor = new Editor(city, assets);
  editor.free = true;
  const sim = new Sim(city, editor, { seed: 7, ...opts });
  return { city, editor, sim };
};

// 1. the settings
const read = readInventions(assets);
const [utilities, environment, transport] = read.advisers;
const years = (list) => list.map((item) => item.kinds[0] + ':' + item.year).join(' ');
check(read.ok, 'the three advisers have their lists');
check(
  years(utilities) ===
    '12111:0 12112:0 12113:1955 12115:1965 12118:1980 12117:1990 12114:2020 12116:2050 ' +
      '12810:0 12840:0 12820:1935 12830:1960',
  'Utilities: the power plants, then the water buildings, with their years: ' + years(utilities),
);
check(
  years(environment) === '12851:1970 12852:1920 12853:2000',
  'Environment: recycling 1970, incinerator 1920, Waste to Energy 2000: ' + years(environment),
);
check(
  transport.map((item) => item.name + ':' + item.year).join(' ') ===
    'Subway:1910 Bus Stop:1920 Airport:1930 Highway:1940',
  'Transportation: subway 1910, bus stop 1920, airport 1930, highway 1940',
);

// 2. opening a city
const farm = open('Farmsville');
check(farm.sim.date.y === 1904, 'Farmsville opens in 1904');
const fy = (what) => farm.sim.whyNotInvented(what);
check(
  !fy(12111) && !fy(12112) && !fy(12810) && !fy(12840),
  'coal, oil, pumps and towers from 1900',
);
check(
  !!fy(12113) && !!fy(12820) && !!fy(12852) && !!fy('subway') && !!fy(12210),
  'no gas plant, treatment plant, incinerator, subway or bus stop in 1904',
);
check(/1955 at the earliest/.test(fy(12113)), 'the reason names the year: ' + fy(12113));
const tut = open('TUTORIAL');
check(tut.sim.date.y === 1950, 'the tutorial opens in 1950');
const ty = (what) => tut.sim.whyNotInvented(what);
check(
  [12820, 12852, 12210, 12360, 12361, 'subway', 'zone:14', 'highway'].every((w) => !ty(w)),
  '1950: the treatment plant, incinerator, bus stop, subway, airport and highway are there',
);
check(!!ty(12113) && !!ty(12830) && !!ty(12115), '1950: no gas, desalinization or nuclear plant');
const late = open('Roadless');
check(late.sim.date.y === 2000, 'Roadless Paradise opens in 2000');
const ly = (what) => late.sim.whyNotInvented(what);
check(!ly(12853) && !ly(12117) && !ly(12118), '2000: Waste to Energy, solar and wind are there');
check(!!ly(12114) && !!ly(12116), '2000: no microwave or fusion plant');

// 3. the month's look
{
  const { sim } = open('Farmsville', { seed: 11 });
  sim.day = dayOf(1971, 1, 1);
  let most = 0;
  let order = true;
  for (let month = 0; month < 600; month++) {
    const before = sim.inventionList().filter((item) => item.available).length;
    const came = sim.inventionMonth();
    const after = sim.inventionList().filter((item) => item.available).length;
    most = Math.max(most, came.length);
    order = order && after - before === came.length;
    // the utilities adviser takes its list in order: the power plants before the water buildings
    if (came.some((item) => item.section === 'WATER_BUILDINGS')) {
      order =
        order &&
        sim.inventions.advisers[0]
          .filter((item) => item.section === 'POWER_BUILDINGS' && item.year <= 1971)
          .every((item) => item.available);
    }
  }
  check(most <= 3 && order, 'at most one a month from each adviser, power plants first');
  check(
    sim
      .inventionList()
      .filter((item) => item.year <= 1971)
      .every((item) => item.available),
    'after 50 years at 1971 everything due by 1971 has come',
  );
  check(!!sim.whyNotInvented(12118), 'nothing of a later year comes early (wind, 1980)');
  // how long the subway takes from 1 January 1910, over many draws
  const waits = [];
  for (let seed = 1; seed <= 400; seed++) {
    const s = open('Farmsville', { seed }).sim;
    s.day = dayOf(1910, 1, 1);
    let months = 0;
    while (s.whyNotInvented('subway') && months < 400) {
      s.inventionMonth();
      months++;
    }
    waits.push(months);
  }
  const mean = waits.reduce((a, b) => a + b, 0) / waits.length;
  check(
    INVENT_CHANCE === 10 && mean > 8 && mean < 12,
    'the subway comes ' + mean.toFixed(1) + ' months into 1910 on average (10 at 10 in 100)',
  );
}

// 4. the tools
{
  const { city, editor, sim } = open('Farmsville');
  const item = (fam) => editor.catalogue().find((it) => it.fam === fam);
  const N = city.N;
  let spot = null;
  for (let y = 4; y < N - 8 && !spot; y++) {
    for (let x = 4; x < N - 8 && !spot; x++) {
      if (!editor.whyNotBuild(item(12111), x, y)) {
        spot = [x, y];
      }
    }
  }
  check(!!spot, 'a place for a coal plant in Farmsville');
  const [x, y] = spot;
  const gasWhy = editor.whyNotBuild(item(12113), x, y);
  check(/invented/.test(gasWhy || ''), 'a gas plant is refused in 1904: ' + gasWhy);
  check(/invented/.test(editor.whyNotBuild(item(12360), x, y) || ''), 'a subway station too');
  check(/invented/.test(editor.whyNotBuild(item(12210), x, y) || ''), 'and a bus stop');
  const zoneTiles = editor.rectTiles(x, y, x + 2, y + 2);
  check(editor.zone(zoneTiles, 14) === 0, 'the airport zone lays nothing in 1904');
  check(editor.zone(zoneTiles, 1) > 0, 'a residential zone still does');
  editor.undo();
  const line = editor.lineTiles(x, y, x + 6, y).tiles;
  const tube = editor.planLine(editor.lines.subway, line, true);
  check(!tube.ok && /invented/.test(tube.why), 'the subway is refused: ' + tube.why);
  const highway = editor.highwayLine(x, y, x + 8, y);
  const hw = editor.planHighway(highway);
  check(!hw.ok && /invented/.test(hw.why), 'the highway is refused: ' + hw.why);
  const ramp = editor.planRamp(x, y);
  check(!ramp.ok && /invented/.test(ramp.why), 'and an on-ramp: ' + ramp.why);
  // the year comes and the adviser's draw falls right
  sim.day = dayOf(1960, 6, 1);
  let months = 0;
  while ([12113, 'subway', 'zone:14', 'highway', 12210].some((w) => sim.whyNotInvented(w))) {
    sim.inventionMonth();
    if (++months > 1200) {
      break;
    }
  }
  check(months < 1200, 'by 1960 the advisers have the gas plant, subway, airport, highway, bus');
  check(!editor.whyNotBuild(item(12113), x, y), 'the gas plant may then be built');
  check(editor.zone(zoneTiles, 14) > 0, 'and the airport zone laid');
  check(editor.planLine(editor.lines.subway, line, true).ok, 'and the subway');
  check(!/invented/.test(editor.planHighway(highway).why || ''), 'and the highway');
}

// 5. the Nuclear Free Zone
{
  const { sim } = open('Roadless');
  check(!sim.whyNotInvented(12115), 'the nuclear plant is there in 2000');
  sim.laws.get('nuclearFree').offered = true;
  sim.setOrdinance('nuclearFree', true);
  const why = sim.whyNotInvented(12115);
  check(/Nuclear Free Zone/.test(why || ''), 'not while the Nuclear Free Zone is in force: ' + why);
  sim.setOrdinance('nuclearFree', false);
  check(!sim.whyNotInvented(12115), 'and back once it is repealed');
}

// 6. a run of the clock
{
  const { sim } = open('Farmsville', { seed: 3 });
  sim.day = dayOf(1909, 12, 1);
  let came = null;
  for (let day = 0; day < 365 * 3 && !came; day++) {
    const out = sim.step();
    if (out.invented && out.invented.some((item) => item.name === 'Subway')) {
      came = sim.date;
    }
  }
  check(
    !!came && came.y >= 1910 && came.y <= 1912,
    'the clock brings the subway' + (came ? ' on ' + came.m + '/' + came.d + '/' + came.y : ''),
  );
}

// 7. inventAll
{
  const { sim } = open('Farmsville', { invented: true });
  check(
    sim.inventionList().every((item) => item.available) && !sim.whyNotInvented(12116),
    'opts.invented: everything, fusion included, in 1904',
  );
}

// 8. the starter towns
{
  const towns = files.filter((p) => /\.st3$/i.test(p)).sort();
  const yearOf = {};
  const early = [];
  for (const f of towns) {
    const name = path.basename(f).replace(/\.st3$/i, '');
    const { city, sim } = open(name);
    yearOf[name] = sim.date.y;
    const kinds = new Set(city.buildings.map((b) => b.fam));
    for (const kind of kinds) {
      if (sim.whyNotInvented(kind)) {
        early.push(name + ' ' + kind);
      }
    }
  }
  const in1950 = Object.keys(yearOf).filter((name) => yearOf[name] === 1950);
  const in2000 = Object.keys(yearOf).filter((name) => yearOf[name] === 2000);
  check(
    towns.length === 10 &&
      in1950.join() === 'Suburbia' &&
      in2000.join() === 'Riverfront,Transitville' &&
      Object.values(yearOf).filter((y) => y === 1900).length === 7,
    'the starter towns open in their own years: 1950 ' + in1950.join() + ', 2000 ' + in2000.join(),
  );
  check(
    early.length === 0,
    'nothing standing in a starter town is ahead of its year ' + early.join(),
  );
  const { city, sim } = open('Riverfront');
  const wind = city.buildings.filter((b) => b.fam === 12118).length;
  check(
    sim.date.y === 2000 && sim.date.m === 1 && sim.date.d === 1 && wind > 0,
    'Riverfront opens on 1/1/2000 with ' + wind + ' wind power plants standing',
  );
  check(
    !sim.whyNotInvented(12118) && !sim.whyNotInvented(12117) && !sim.whyNotInvented(12115),
    'and wind, solar and nuclear power are on its menu',
  );
  check(!!sim.whyNotInvented(12114), 'but not the microwave plant (2020)');
  for (let day = 0; day < 400; day++) {
    sim.step();
  }
  const again = new City(city.toFile());
  check(
    again.day === sim.day && sim.date.y === 2001,
    'saved and read again it is still ' + sim.date.m + '/' + sim.date.d + '/' + sim.date.y,
  );
}

// 9. every city and scenario
{
  const wrong = [];
  let read = 0;
  for (const f of files.filter((p) => /\.(sc3|snr)$/i.test(p))) {
    const bytes = new Uint8Array(fs.readFileSync(f));
    const shown = readPreview(bytes).figures;
    const date = dateOf(new City(bytes).day);
    const [month, day] = monthAndDay(shown.day, shown.year);
    read++;
    if (date.y !== shown.year || date.m !== month || date.d !== day) {
      wrong.push(path.basename(f) + ' ' + date.m + '/' + date.d + '/' + date.y);
    }
  }
  check(
    read >= 28 && wrong.length === 0,
    read + ' cities and scenarios open on the date their Load window record shows ' + wrong.join(),
  );
  const on = (word) => {
    const { sim } = open(word);
    return sim.date.m + '/' + sim.date.d + '/' + sim.date.y;
  };
  check(
    on('Berlin') === '2/9/2067' &&
      on('Seoul, Korea') === '1/3/1999' &&
      on('Frankfurt') === '10/13/2054' &&
      on('Farmsville') === '5/16/1904' &&
      on('Separation') === '1/4/1990',
    'Berlin 2/9/2067, Seoul 1/3/1999, Frankfurt 10/13/2054, Farmsville 5/16/1904, Separation ' +
      'Anxiety 1/4/1990',
  );
  const seoul = open('Seoul, Korea').sim;
  check(
    [12113, 12115, 12118, 12117, 12820, 12830, 12851, 12852, 12210, 'subway', 'highway'].every(
      (what) => !seoul.whyNotInvented(what),
    ) &&
      !!seoul.whyNotInvented(12114) &&
      !!seoul.whyNotInvented(12853),
    'Seoul in 1999 has everything up to solar power, and not the microwave plant or Waste to Energy',
  );
  check(
    !open('Frankfurt').sim.whyNotInvented(12116) &&
      !open('Lord of the Locusts').sim.whyNotInvented(12113),
    'Frankfurt in 2054 has fusion power; Lord of the Locusts in 1955 the gas plant',
  );
  // a file saved with the date in the lists alone
  const { city, sim } = open('Berlin');
  const later = sim.day + 500;
  for (const at of city.dayAt) {
    city.view.setUint32(at, later, true);
  }
  check(
    city.dayAt.length === 3 && new City(city.toFile()).day === later,
    'a later day in the lists is taken as today',
  );
  const fresh = open('Berlin');
  for (let day = 0; day < 40; day++) {
    fresh.sim.step();
  }
  const again = new City(fresh.city.toFile());
  check(
    again.day === fresh.sim.day && dateOf(again.day).m === 3 && dateOf(again.day).d === 21,
    'Berlin run 40 days, saved and read again is on 3/21/2067',
  );
}

console.log(failed ? failed + ' FAILED' : 'all passed');
process.exit(failed ? 1 : 0);
