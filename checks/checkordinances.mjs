// Exercises the ordinances (sim/city-hall/ordinances.js) without a browser.
//  1. The settings: the game's 42 ordinances are read with the figures the notes quote, each has a
//     name in the game's SC3StringsSim.IXF and one of its seven advisers, and the amounts of their
//     effects are the settings files' own.
//  2. The game's files.  Every city, scenario, starter town and terrain keeps the table where the
//     notes say, with the same 42 ordinances; one in force is always on offer; the six the game
//     offers from the start are on offer everywhere; in all but three cities no ordinance with a
//     year is on offer before that year has passed.  The traffic the game saved bears the
//     ordinances out: in every city but Seoul (and its scenario) no road tile shows more than 255
//     times the monthly share its ordinances leave (153 in a city with all of them, 191 with
//     none, 204 with tourist promotion), and most cities with busy roads stand exactly at it.
//  3. The money.  The game's rule gives every figure of the Ordinances window in the recorded
//     play-through (docs/video/longplay-01/part-05.md, 14:04): the window was scrolled over six weeks
//     in a town of 92,000 growing to 92,500.
//  4. A town with ordinances.  One not on offer cannot be passed.  Passed, each changes what the
//     notes say it does and nothing else: money on the month's books and in the year's balance,
//     crime on every tile, what the roads keep of their traffic, how far a building may be from
//     its road, the use and the fares of mass transit, power and water used, pollution, what the
//     zones want, the chances of clean industry and farms, education, life expectancy, land
//     value and what the roads cost.  Repealed, everything is as before.  Saved and read again,
//     the file holds the same ordinances.
//  5. Coming on offer.  In a new town the ordinances with a year come on offer after it, in the
//     file's order, one at a time and on about one month in ten; those that wait for something
//     in the city (a police station, bus stops) come once it is there.
// usage: node checks/checkordinances.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
import { dayOf } from '../src/city/calendar.js';
import { City } from '../src/city/city.js';
import { Editor } from '../src/edit/editor.js';
import { ADVISERS, ordaining, readOrdinances } from '../src/sim/city-hall/ordinances.js';
import { Sim, expense, income } from '../src/sim/sim.js';
import {
  HIGHWAY_TILE,
  ROAD_TILE,
  STATION_TILE,
  readTraffic,
} from '../src/sim/transport/traffic.js';
import { loadAssets } from './render-node.mjs';
import { cityFiles, must } from './kit.mjs';
const root = process.argv[2] || GAME;
const assets = loadAssets(root);
const files = cityFiles(path.join(root, 'Cities'));
const near = (a, b, by) => Math.abs(a - b) <= by;
const open = (f) => {
  const city = new City(new Uint8Array(fs.readFileSync(f)));
  assets.use(city.sets);
  return city;
};
const pick = (word) => files.find((p) => path.basename(p).startsWith(word));

// ----- 1. the settings -----
const settings = readOrdinances(assets);
const byKey = new Map(settings.list.map((law) => [law.key, law]));
must(settings.ok && settings.list.length === 42, 'expected 42 ordinances: ' + settings.list.length);
must(new Set(settings.list.map((law) => law.key)).size === 42, 'two ordinances share a name');
must(assets.simText.size > 100, "the game's SC3StringsSim.IXF was not found under " + root);
const advisers = new Set(ADVISERS.map((a) => a[0]));
for (const law of settings.list) {
  must(
    (assets.simText.get(law.text) || '').trim().length > 3,
    'no name for ordinance ' + law.key + ' (text ' + law.text + ')',
  );
  must(advisers.has(law.adviser), law.key + ' has an adviser the window does not list');
}
const quoted = (key, year, figure, pays) => {
  const law = byKey.get(key);
  must(
    law && law.year === year && law.figure === figure && law.pays === pays,
    key + ' is not as the notes quote it: ' + JSON.stringify(law),
  );
};
quoted('curfew', 9999, 8000, 'cost');
quoted('gambling', 0, 1050, 'income');
quoted('quake', 9999, 900, 'buildings');
quoted('stairs', 1930, 8593, 'cost');
quoted('subsidy', 9999, 1000, 'free');
quoted('corps', 1915, 3011, 'cost');
quoted('smoking', 1990, 1645, 'cost');
must(
  byKey.get('curfew').plus === 13130 &&
    byKey.get('reading').plus === 14130 &&
    byKey.get('presort').plus === 12851,
  'the three ordinances that cost more with each station, library or recycling centre',
);
must(
  settings.triggers.homeless === 10 &&
    settings.triggers.quakeBuildings === 300 &&
    settings.triggers.touristShops === 25 &&
    settings.triggers.aerospaceYear === 1960,
  'the triggers are not the ones the notes quote: ' + JSON.stringify(settings.triggers),
);
must(
  settings.crime.gambling === 80 &&
    settings.crime.watch === -16 &&
    settings.power.savePower === 10 &&
    settings.water.meters === 5 &&
    settings.air.cleanAir === 10 &&
    settings.foul.lawns === 8 &&
    settings.industry.saveWater === 3 &&
    settings.wants.tourists.c === 150 &&
    settings.wants.wasteTax.i === -85 &&
    settings.farm.lawns === -10 &&
    settings.farm.market === 10 &&
    settings.clean.jobFair === 5 &&
    settings.dirty.polluterFee === 4 &&
    settings.schooling.reading.join() === '200,4,16,100' &&
    settings.health.clinics === 500 &&
    settings.landValue.shelters === 5 &&
    settings.roads.tires === 10,
  'the effects are not the ones the notes quote',
);
const trafficLaws = readTraffic(assets).laws;
must(
  trafficLaws.parking === 2 &&
    trafficLaws.altDays === 10 &&
    trafficLaws.carpool === 5 &&
    trafficLaws.guards === 2 &&
    trafficLaws.tourists === 5 &&
    trafficLaws.shuttle === 1 &&
    trafficLaws.subsidyUse === 20 &&
    trafficLaws.subsidyFares === 35,
  "the ordinances' traffic settings are not the ones the notes quote",
);
console.log(
  'ordinances',
  settings.list.length,
  '| from the start',
  settings.list.filter((law) => law.year === 0).length,
  '| by year',
  settings.list.filter((law) => law.year > 0 && law.year < 9999).length,
  '| by what the city has',
  settings.list.filter((law) => law.year === 9999).length,
  '| bring money in',
  settings.list.filter((law) => law.pays === 'income').length,
  '| cost nothing',
  settings.list.filter((law) => law.pays === 'free').length,
);

// ----- 2. the game's files -----
const ids = new Map(settings.list.map((law) => [law.id, law]));
let inForce = 0;
let withSome = 0;
let atCeiling = 0;
let busy = 0;
const ceilings = new Map();
const early = new Set();
const over = [];
const bad = [];
for (const f of files) {
  const name = path.basename(f);
  try {
    const city = open(f);
    const table = city.ordinanceTable();
    must(table && table.length === 42, 'no table of 42 ordinances');
    must(
      table.every((entry) => ids.has(entry.id)) && new Set(table.map((e) => e.id)).size === 42,
      "the table's ordinances are not the settings file's",
    );
    const year = city.day === null ? null : new Sim(city, new Editor(city, assets)).date.y;
    let some = false;
    for (const entry of table) {
      const law = ids.get(entry.id);
      const on = city.raw[entry.at] === 1;
      const offered = city.raw[entry.at + 1] === 1;
      must(!on || offered, law.key + ' is in force and not on offer');
      must(law.year !== 0 || offered, law.key + ' is not on offer');
      if (on) {
        inForce++;
        some = true;
      }
      // most cities hold no ordinance with a year before that year has passed (three were
      // given an earlier date after they were built: Seoul and two scenarios)
      if (year !== null && !/\.sct$/i.test(f) && law.year !== 9999 && offered && law.year > year) {
        early.add(name);
      }
    }
    if (some) {
      withSome++;
    }
    // the traffic the game saved against the share the ordinances leave
    const planes = city.trafficPlanes();
    if (planes && year !== null && !/\.sct$/i.test(f)) {
      const sim = new Sim(city, new Editor(city, assets), { invented: true, seed: 1 });
      const keeps = sim.trafficSettings.keeps;
      const flags = sim.network().flags;
      const N = city.N;
      let roadMost = 0;
      let highwayMost = 0;
      for (let y = 0; y < N; y++) {
        for (let x = 0; x < N; x++) {
          const k = y * N + x;
          if (flags[k] & ROAD_TILE && !(flags[k] & STATION_TILE)) {
            roadMost = Math.max(roadMost, sim.trafficAt(x, y, 0));
          }
          if (flags[k] & HIGHWAY_TILE) {
            highwayMost = Math.max(highwayMost, sim.trafficAt(x, y, 1));
          }
        }
      }
      const roadCeiling = Math.trunc((255 * keeps.road) / 100);
      const highwayCeiling = Math.trunc((255 * keeps.highway) / 100);
      // Seoul and its scenario show 198 on a road, which is 255 x 0.78: parking fines, which
      // are in force there, and tourist promotion, which is on offer and not in force.  It looks
      // as if tourist promotion was repealed in the month the city was saved in.
      if (roadMost > roadCeiling || highwayMost > highwayCeiling) {
        over.push(name.replace(/\.\w+$/, '') + ' ' + roadMost + '/' + roadCeiling);
        continue;
      }
      if (roadMost >= 150) {
        busy++;
        if (roadMost === roadCeiling) {
          atCeiling++;
        }
        ceilings.set(roadCeiling, (ceilings.get(roadCeiling) || 0) + 1);
      }
    }
  } catch (e) {
    bad.push(name + ': ' + e.message);
  }
}
console.log(
  'files',
  files.length,
  '| with ordinances in force',
  withSome,
  '(' + inForce + ' in all) | cities whose busiest road is at 150 or more',
  busy,
  'of them exactly at the ceiling their ordinances give',
  atCeiling,
  '| ceilings met',
  JSON.stringify([...ceilings].sort((a, b) => a[0] - b[0])),
  '| over their ceiling',
  JSON.stringify(over),
  '| cities offered an ordinance before its year',
  early.size,
  '| bad',
  JSON.stringify(bad),
);
must(!bad.length, 'files that do not keep their ordinances as the notes say');
must(early.size <= 3, 'too many cities are offered ordinances before their year');
must(over.length <= 2, 'too many cities show more traffic than their ordinances allow');
must(
  withSome >= 15 && busy >= 5 && atCeiling >= 0.75 * busy,
  'the saved traffic and the ordinances',
);

// ----- 3. the money -----
// the game's Ordinances window in the recorded play-through, top to bottom
const WINDOW = [
  [92000, 'stairs', -11],
  [92000, 'meters', -6],
  [92000, 'sports', -7],
  [92000, 'reading', -12],
  [92000, 'curfew', -17],
  [92000, 'guards', -46],
  [92500, 'tires', -3],
  [92500, 'shelters', -13],
  [92500, 'tourists', -27],
  [92500, 'market', 0],
  [92500, 'corps', -31],
  [92500, 'quake', -5],
  [92500, 'cleanIndustry', -37],
  [92500, 'parking', 59],
  [92500, 'shuttle', -74],
  [92500, 'subsidy', 0],
  [92500, 'gambling', 88],
];
for (const [pop, key, shown] of WINDOW) {
  // five police stations, no library, about 4,000 buildings
  const town = { laws: byKey, stats: { pop, built: 4000, fams: new Map([[13130, 5]]) } };
  const got = ordaining.lawMoney.call(town, key);
  must(got === shown, key + ' comes to ' + got + ' a month, the game showed ' + shown);
}
console.log("the recorded Ordinances window's", WINDOW.length, 'figures come out to the dollar');

// ----- 4. a town with ordinances -----
const T = { file: pick('Farmsville') };
T.city = open(T.file);
T.editor = new Editor(T.city, assets);
T.sim = new Sim(T.city, T.editor, { invented: true, seed: 7 });
const sim = T.sim;
must(sim.ready && sim.stats.pop > 20000, 'Farmsville did not open as a town');
must(!sim.enacted('gambling') && sim.laws.get('gambling').offered, 'gambling should be on offer');
must(
  !sim.laws.get('savePower').offered && sim.setOrdinance('savePower', true) === false,
  'an ordinance not on offer was passed',
);
must(!sim.enacted('savePower'), 'an ordinance not on offer is in force');
// everything on offer, so that each can be tried in this town of 1904
for (const law of sim.laws.values()) {
  law.offered = true;
}
const snapshot = () => {
  const N = sim.N;
  const maps = sim.services();
  let crime = 0;
  for (let k = 0; k < N * N; k++) {
    crime += maps.crime[k];
  }
  const home = sim.city.buildings.find((b) => b.fam >= 3000 && b.fam < 4000 && (b.st & 255) === 1);
  return {
    crime: crime / N / N,
    crimeAtHome: maps.crime[home.y * N + home.x],
    keeps: { ...sim.trafficSettings.keeps },
    reach: sim.trafficSettings.reach.r,
    transit: sim.trafficSettings.transitChance,
    fare: sim.trafficSettings.fare.bus,
    used: sim.stats.used,
    water: sim.stats.water.wanted,
    // what the city's sources and traffic add to its air in a month (air-pollution.js)
    smoke: sim.airMade().reduce((sum, v) => sum + v, 0),
    // what the city's sources add to its water in a month (water-pollution.js)
    dirt: sim.foulMonth(false).made,
    wantC: sim.demand.now.c.demand,
    wantI: sim.demand.now.i.demand,
    lastC: sim.valves.c.demand,
    lastI: sim.valves.i.demand,
    chances: sim.industryChances(),
    eq: sim.lawSchooling(10),
    adult: sim.lawSchooling(40),
    life: sim.lawHealth(),
    value: sim.squareValue(home.x >> 1, home.y >> 1),
    roads: sim.monthly.spend.roads,
    money: { ...sim.monthly.ordinances },
  };
};
const plain = snapshot();
// less air than before, but not by more than the percentage (and a whole number a square)
const squares = (sim.N / 2) ** 2;
const airLess = (a, b, percent) =>
  b.smoke < a.smoke && b.smoke >= (a.smoke * (100 - percent)) / 100 - squares;
must(
  plain.keeps.road === 75 && plain.reach === 4 && plain.transit === 60 && !plain.money.cost,
  'the town does not start without ordinances: ' + JSON.stringify(plain),
);
const pop = sim.stats.pop;
// what changes with each ordinance, as [ordinance, what must hold of (before, after)]
const tried = [];
const TRY = [
  [
    'gambling',
    (a, b) =>
      b.money.income === Math.floor(pop / 1050) && near(b.crimeAtHome - a.crimeAtHome, 20, 0.01),
  ],
  ['watch', (a, b) => b.money.cost === Math.floor(pop / 18613) + 1 && b.crime < a.crime],
  ['parking', (a, b) => b.keeps.road === 73 && b.keeps.highway === 75 && b.keeps.rail === 75],
  ['altDays', (a, b) => b.keeps.road === 65 && b.keeps.highway === 65 && b.keeps.rail === 75],
  ['carpool', (a, b) => b.keeps.road === 70 && b.keeps.highway === 70],
  ['guards', (a, b) => b.keeps.road === 77 && b.keeps.highway === 75 && b.life > a.life],
  [
    'tourists',
    (a, b) =>
      b.keeps.road === 80 &&
      b.keeps.rail === 80 &&
      b.wantC - a.wantC === Math.round(a.lastC * 0.15) &&
      b.wantI - a.wantI === Math.round(a.lastI * -0.015) &&
      b.chances.clean === a.chances.clean + 3,
  ],
  ['shuttle', (a, b) => b.reach === 5],
  ['subsidy', (a, b) => b.transit === 80 && near(b.fare, a.fare * 0.35, 1e-9) && !b.money.cost],
  [
    'savePower',
    (a, b) =>
      near(b.used, a.used * 0.9, 1) && b.wantI - a.wantI === Math.trunc((3 * a.lastI) / -100),
  ],
  ['stairs', (a, b) => near(b.used, a.used * 0.95, 1)],
  [
    'saveWater',
    (a, b) =>
      near(b.water, a.water * 0.9, 1) && b.wantI - a.wantI === Math.trunc((3 * a.lastI) / -100),
  ],
  ['meters', (a, b) => near(b.water, a.water * 0.95, 1)],
  // the air ordinances take their share off the sources, not off the traffic, a whole number a
  // square: so somewhat less than their percentage of the whole
  ['cleanAir', (a, b) => airLess(a, b, 10) && b.chances.dirty === a.chances.dirty - 3],
  ['leaves', (a, b) => airLess(a, b, 2)],
  ['smog', (a, b) => airLess(a, b, 10)],
  [
    'polluterFee',
    (a, b) =>
      airLess(a, b, 10) &&
      near(b.dirt / a.dirt, 0.9, 0.002) &&
      b.money.income === Math.floor(pop / 42659),
  ],
  ['corps', (a, b) => near(b.dirt / a.dirt, 0.93, 0.002)],
  ['lawns', (a, b) => near(b.dirt / a.dirt, 0.92, 0.002) && b.chances.farm === a.chances.farm - 10],
  ['market', (a, b) => b.chances.farm === a.chances.farm + 10 && !b.money.cost],
  [
    'wasteTax',
    (a, b) =>
      b.wantC - a.wantC === Math.round(a.lastC * -0.02) &&
      b.wantI - a.wantI === Math.round(a.lastI * -0.085),
  ],
  [
    'jobFair',
    (a, b) => b.chances.clean === a.chances.clean + 5 && b.chances.dirty === a.chances.dirty,
  ],
  [
    'cleanIndustry',
    (a, b) => b.chances.clean === a.chances.clean + 2 && b.chances.dirty === a.chances.dirty - 2,
  ],
  ['reading', (a, b) => near(b.eq - a.eq, 0.02, 1e-9) && near(b.adult - a.adult, 0.01, 1e-9)],
  ['sports', (a, b) => near(b.eq - a.eq, 0.004, 1e-9) && b.adult === a.adult && b.crime < a.crime],
  ['clinics', (a, b) => near(b.life - a.life, 0.05, 1e-9)],
  ['shelters', (a, b) => near(b.value, a.value * 1.05, 1)],
  ['tires', (a, b) => near(b.roads, a.roads * 0.9, 1e-6)],
];
for (const [key, holds] of TRY) {
  must(sim.setOrdinance(key, true) && sim.enacted(key), key + ' could not be passed');
  const with_ = snapshot();
  must(
    holds(plain, with_),
    key + ' does not do what the notes say: ' + JSON.stringify([plain, with_]),
  );
  must(sim.setOrdinance(key, false) && !sim.enacted(key), key + ' could not be repealed');
  const after = snapshot();
  must(
    JSON.stringify(after) === JSON.stringify(plain),
    'repealing ' + key + ' does not leave the town as it was',
  );
  tried.push(key);
}
// the clean industry the schools and the years allow (the game's settings)
{
  const day = sim.day;
  const eq = [...sim.ages.eq];
  const at = (year, level) => {
    sim.day = dayOf(year, 6, 1);
    sim.ages.eq.fill(level);
    return sim.industryChances().clean;
  };
  must(
    at(1900, 150) === 1 && at(2000, 150) === 34 && at(2000, 98) === 20 && at(2000, 85) === 0,
    'the share of clean industry by year and education',
  );
  must(at(2150, 85) === 1 && at(2200, 150) === 100 && at(2300, 124) === 60, 'and after 2100');
  sim.day = day;
  sim.ages.eq.set(eq);
}
// the month's end on the roads: a tile at 200 keeps the share its kind of tile keeps
{
  const flags = sim.network().flags;
  const road = flags.findIndex((f) => f & ROAD_TILE && !(f & (STATION_TILE | HIGHWAY_TILE)));
  const jam = sim.jam;
  const before = [jam.today[0][road], jam.shown[0][road], jam.today[2][road], jam.shown[2][road]];
  const month = (key) => {
    if (key) {
      sim.setOrdinance(key, true);
    }
    jam.today[0][road] = 200;
    jam.today[2][road] = 200;
    const tally = sim.tripTally;
    const last = sim.lastTally;
    const riders = [sim.riders, sim.ridersNow];
    sim.trafficMonth();
    sim.tripTally = tally;
    sim.lastTally = last;
    [sim.riders, sim.ridersNow] = riders;
    if (key) {
      sim.setOrdinance(key, false);
    }
    return [jam.shown[0][road], jam.shown[2][road]];
  };
  must(month().join() === '150,150', 'a road keeps three quarters without ordinances');
  must(month('altDays').join() === '130,150', 'alternate day driving: roads keep 65 in 100');
  must(month('tourists').join() === '160,160', 'tourist promotion: everything keeps 80 in 100');
  [jam.today[0][road], jam.shown[0][road], jam.today[2][road], jam.shown[2][road]] = before;
  sim.keepTraffic();
}
// a year with two ordinances: their money is in the year's balance, to the dollar
{
  sim.setOrdinance('gambling', true);
  sim.setOrdinance('reading', true);
  let paid = null;
  let books = null;
  let months = 0;
  let sumIn = 0;
  let sumOut = 0;
  for (let n = 0; n < 800 && paid === null; n++) {
    const out = sim.step();
    if (out.month) {
      months++;
    }
    if (out.year) {
      paid = out.paid;
      books = sim.lastYear.books;
    } else if (out.month) {
      sumIn += sim.monthly.ordinances.income;
      sumOut += sim.monthly.ordinances.cost;
    }
  }
  must(paid !== null && books, 'no year ended');
  must(
    books.ordinances.income > 0 &&
      books.ordinances.cost > 0 &&
      paid === Math.round(income(books) - expense(books)),
    "the year's balance does not hold the ordinances: " + JSON.stringify(books.ordinances),
  );
  must(
    books.ordinances.income % 1 === 0 && books.ordinances.cost % 1 === 0,
    'ordinances are paid in whole dollars',
  );
  T.year = [months, books.ordinances.income, books.ordinances.cost, sumIn, sumOut];
}
// saved and read again
{
  const again = new City(T.city.toFile());
  assets.use(again.sets);
  const sim2 = new Sim(again, new Editor(again, assets), { invented: true, seed: 7 });
  for (const law of sim.laws.values()) {
    const other = sim2.laws.get(law.key);
    must(
      other.on === law.on && other.offered === law.offered,
      law.key + ' is not saved with the city',
    );
  }
  must(sim2.enacted('gambling') && sim2.enacted('reading') && !sim2.enacted('watch'), 'saved ones');
  must(
    near(sim2.lawCrime(), 20, 1e-9),
    'the saved gambling ordinance adds no crime when read again',
  );
}
console.log(
  'Farmsville: ordinances tried one by one',
  tried.length,
  '| a year with gambling and pro-reading: income',
  T.year[1],
  'cost',
  T.year[2],
);

// ----- 5. coming on offer -----
{
  const f = pick('Capitol City');
  const city = open(f);
  const sim = new Sim(city, new Editor(city, assets), { invented: true, seed: 3 });
  const offered = () => [...sim.laws.values()].filter((law) => law.offered).map((law) => law.key);
  must(
    offered().join() === 'gambling,reading,sports,parking,guards,market',
    'a new town in 1900 is offered ' + offered().join(),
  );
  // 1935: the ordinances of 1915 and 1930 are due, those of 1940 and later are not
  sim.day = dayOf(1935, 3, 1);
  const order = [];
  let calls = 0;
  while (calls < 400 && order.length < 4) {
    calls++;
    const key = sim.offerLaw();
    if (key) {
      order.push(key);
    }
  }
  must(
    order.join() === 'stairs,corps,cleanIndustry,meters',
    'by 1935 these came on offer, in this order: ' + order.join(),
  );
  for (let n = 0; n < 200; n++) {
    must(sim.offerLaw() === null, 'an ordinance came on offer before its time');
  }
  must(calls >= 12 && calls <= 120, 'four ordinances took ' + calls + ' months to come on offer');
  // what the city has: a police station for the curfew, more than two bus stops for the shuttle
  // and subsidized transit
  const curfew = sim.laws.get('curfew');
  const shuttle = sim.laws.get('shuttle');
  const subsidy = sim.laws.get('subsidy');
  const had = [sim.lawDue(curfew), sim.lawDue(shuttle), sim.lawDue(subsidy)];
  sim.stats.fams.set(13130, 1);
  sim.stats.fams.set(12210, 3);
  must(
    !had[0] &&
      !had[1] &&
      !had[2] &&
      sim.lawDue(curfew) &&
      sim.lawDue(shuttle) &&
      sim.lawDue(subsidy),
    'the curfew, the shuttle and subsidized transit wait for a police station and bus stops',
  );
  const aerospace = sim.laws.get('aerospace');
  sim.stats.fams.set(12310, 1);
  must(!sim.lawDue(aerospace), 'the aerospace incentive before 1960');
  sim.day = dayOf(1961, 1, 2);
  must(sim.lawDue(aerospace), 'the aerospace incentive with an airport after 1960');
  console.log(
    'a new town: on offer in 1900',
    6,
    '| by 1935',
    order.join(' '),
    'after',
    calls,
    'monthly looks',
  );
}
console.log('ordinances: all checks passed');
