// Exercises the clock, growth and the budget without a browser.
//  1. On an empty terrain it lays out a small town with the editor (roads, light zones, a coal
//     plant and a power line) and runs three years with a fixed seed.  It checks the pace against
//     the recorded play-through, that everything that grew stands on its own kind of zone with
//     power and a road in reach and overlaps nothing, that land is taken a lot at a time (a
//     rectangle no bigger than the game's developer allows, part buildings and part fillers), that
//     a building under construction is drawn with the game's timber frame and a filler with its
//     bare earth, that the yearly budget pays exactly its books into the funds, that a save reads
//     back as the same city on the same day, that cutting the power empties the town and that the
//     same seed gives the same town.  A second town with medium and dense zones, and water under
//     it, must grow bigger buildings.  (checks/checkwater.mjs has the town that waits for water
//     and is rebuilt when it comes.)
//  2. Every starter town runs for a year: all have power on every zoned tile and all grow.
//  3. Every other city runs for two months and must still save and read back.
// usage: node checks/checksim.mjs [game folder]   (default: game/ at the top of the repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
import { dayOf } from '../src/city/calendar.js';
import { City } from '../src/city/city.js';
import { Editor } from '../src/edit/editor.js';
import { HEAP } from '../src/edit/tables.js';
import { LANDFILL_ZONE } from '../src/sim/utilities/landfill.js';
import { AIRPORT, AIR_ZONE, SEAPORT, SEA_ZONE } from '../src/sim/transport/ports.js';
import { ABANDONED, BUILDING, OCCUPIED, kindOfFam, kindOfZone } from '../src/sim/rules.js';
import { Sim, expense, income } from '../src/sim/sim.js';
import { loadAssets } from './render-node.mjs';
import { same } from './compare.mjs';
import { start, sum } from './spread.mjs';
import { cityFiles, must } from './kit.mjs';
const root = process.argv[2] || GAME;
const assets = loadAssets(root);
const files = cityFiles(path.join(root, 'Cities'));
const open = (f) => {
  const city = new City(new Uint8Array(fs.readFileSync(f)));
  assets.use(city.sets);
  return city;
};
const state = (building) => building.st & 255;
const sig = (city) =>
  JSON.stringify(
    city.buildings.map((building) => [
      building.pos,
      building.flags,
      building.fam,
      building.id,
      building.st,
    ]),
  );
// everything that stands in the city must be sound: nothing overlapping, homes, shops and factories
// on their own zone, ports on theirs, heaps of garbage on the landfill
function sound(city, editor, sim, grown) {
  const N = city.N;
  const at = new Map();
  for (const b of city.buildings) {
    for (let j = 0; j < b.d; j++) {
      for (let i = 0; i < b.w; i++) {
        const k = (b.y + j) * N + b.x + i;
        must(!at.has(k), 'two buildings share the tile ' + (b.x + i) + ',' + (b.y + j));
        at.set(k, b);
        must(
          !editor.pieceIndex[k],
          'a building stands on a road, rail or power line at ' + (b.x + i) + ',' + (b.y + j),
        );
      }
    }
  }
  for (const building of grown) {
    // a heap of garbage: on a landfill tile that holds something (sim/utilities/garbage.js)
    if (building.fam === HEAP) {
      must(
        city.zoneAt(building.x, building.y) === LANDFILL_ZONE &&
          sim.heldAt(building.x, building.y) > 0,
        'a heap grew off the landfill at ' + building.x + ',' + building.y,
      );
      continue;
    }
    // a piece of an airport or a seaport: on its zone, or on the water beside a seaport
    // (checks/checkports.mjs checks them by the game's rules)
    if (building.fam === AIRPORT || building.fam === SEAPORT) {
      const zone = city.zoneAt(building.x, building.y);
      must(
        zone === (building.fam === AIRPORT ? AIR_ZONE : SEA_ZONE) ||
          (building.fam === SEAPORT && building.z === city.waterAt(building.x, building.y)),
        'a port piece grew off its zone at ' + building.x + ',' + building.y,
      );
      continue;
    }
    const kind = kindOfFam(building.fam);
    must(kind, 'something other than a home, shop, factory, port or heap grew: ' + building.fam);
    for (let j = 0; j < building.d; j++) {
      for (let i = 0; i < building.w; i++) {
        must(
          kindOfZone(city.zoneAt(building.x + i, building.y + j)) === kind,
          'a ' + kind + ' building grew off its zone at ' + building.x + ',' + building.y,
        );
      }
    }
    // (or it stands where its grid, short of power since, leaves the tiles dark:
    // sim/utilities/grids.js)
    const k = building.y * N + building.x;
    const grid = sim.grids && sim.grids[sim.gridAt[k]];
    must(
      sim.powered[k] || (grid && grid.short && k > grid.cut),
      'a building grew without power at ' + building.x + ',' + building.y,
    );
    must(
      sim.roadDist[building.y * N + building.x] <= sim.developerReach(kind),
      'a building grew too far from a road at ' + building.x + ',' + building.y,
    );
    must(
      assets.occupant(0x57e, building.id),
      'a building the game data does not describe grew: ' + building.id,
    );
  }
}
// ----- 2 and 3. the game's own cities -----
// What one of them gives. They are set going here, on the other cores (checks/spread.mjs),
// while this thread builds the new towns of part 1; their tallies are added up at the end.
const perFile = (file) => {
  const files = [file];
  let starters = 0;
  let others = 0;
  let zonedTiles = 0;
  let grewBy = 0;
  const bad = [];
  for (const f of files) {
    const name = path.basename(f);
    const starter = /\.st3$/i.test(f);
    try {
      const city = open(f);
      const editor = new Editor(city, assets);
      const sim = new Sim(city, editor, { invented: true, seed: 5 });
      const had = new Set(city.buildings);
      const pop0 = sim.stats.pop;
      const day0 = sim.day;
      const funds0 = city.funds;
      if (starter) {
        must(
          sim.land.dark === 0,
          sim.land.dark + ' of ' + sim.land.zoned + ' zoned tiles have no power',
        );
        must(!sim.needs().length, 'needs ' + sim.needs());
        zonedTiles += sim.land.zoned;
      }
      // a starter town a whole year (366 days: Riverfront and Transitville open in 2000, a leap
      // year, and the year's budget is paid at its turn)
      const days = starter ? 366 : 60;
      for (let n = 0; n < days; n++) {
        sim.step();
      }
      must(
        sim.day === day0 + days &&
          sim.stats.pop >= 0 &&
          isFinite(income(sim.monthly)) &&
          isFinite(expense(sim.monthly)),
        'the clock or the books went wrong',
      );
      sound(
        city,
        editor,
        sim,
        city.buildings.filter((b) => !had.has(b)),
      );
      const c2 = new City(city.toFile());
      must(
        sig(c2) === sig(city) && same(c2.serialize(), c2.raw) && c2.funds === city.funds,
        'the city reads back differently after the clock has run',
      );
      must(city.day === null ? c2.day === null : c2.day === sim.day, 'the date in the saved file');
      if (starter) {
        must(
          sim.stats.pop > pop0 + 500,
          'a starter town should grow in its first year: ' + pop0 + ' to ' + sim.stats.pop,
        );
        must(funds0 === null || city.funds !== funds0, 'a budget should have been paid');
        starters++;
        grewBy += sim.stats.pop - pop0;
      } else {
        others++;
      }
    } catch (e) {
      bad.push(name + ': ' + e.message);
    }
  }
  return { starters, others, zonedTiles, grewBy, bad };
};
const cities = await start(import.meta.url, files, perFile);
// ----- 1. a new town -----
function town(seed, codes) {
  const f =
    files.find((p) => /\.sct$/i.test(p) && /Bonn/.test(p)) || files.find((p) => /\.sct$/i.test(p));
  must(f, 'no terrain file under ' + root);
  const c = open(f);
  const editor = new Editor(c, assets);
  const N = editor.N;
  must(editor.ready && editor.priced, 'tiling tables or price list missing under ' + root);
  const free = (x, y) =>
    editor.inside(x, y) &&
    !editor.wet(x, y) &&
    !editor.buildingAt(x, y) &&
    !editor.pieceAt(x, y) &&
    new Set(editor.corners(x, y)).size === 1;
  let X = -1;
  let Y = -1;
  const K = 36;
  find: for (let y = 2; y < N - K - 2; y += 3) {
    for (let x = 2; x < N - K - 2; x += 3) {
      let ok = true;
      for (let j = -1; j <= K && ok; j++) {
        for (let i = -1; i <= K && ok; i++) {
          ok = free(x + i, y + j);
        }
      }
      if (ok) {
        X = x;
        Y = y;
        break find;
      }
    }
  }
  must(X >= 0, 'no level ground for a town in ' + path.basename(f));
  const lay = (k, x0, y0, x1, y1) => {
    const l = editor.lineTiles(x0, y0, x1, y1);
    must(editor.layNet(k, l.tiles, l.alongX).ok, k + ' refused');
  };
  const zone = (x0, y0, x1, y1, code) =>
    editor.zone(editor.rectTiles(X + x0, Y + y0, X + x1, Y + y1), code);
  c.day = dayOf(1900, 1, 2);
  const sim0 = new Sim(c, editor, { invented: true, seed });
  must(sim0.ready, "the game's settings (Apps/Sys/SYS.PAK) were not found under " + root);
  must(
    same(sim0.needs(), ['City Needs Zones', 'City Needs Power', 'City Needs Roads']),
    'an empty terrain should need zones, power and roads, got ' + sim0.needs(),
  );
  for (let i = 0; i <= 28; i += 7) {
    lay('road', X + i, Y, X + i, Y + 28);
    lay('road', X, Y + i, X + 28, Y + i);
  }
  [
    [1, 1, 1],
    [8, 1, 1],
    [15, 1, 1],
    [22, 1, 1],
    [1, 8, 1],
    [8, 8, 5],
    [15, 8, 1],
    [22, 8, 1],
    [1, 15, 1],
    [8, 15, 1],
    [15, 15, 5],
    [22, 15, 9],
    [1, 22, 1],
    [8, 22, 1],
    [15, 22, 9],
    [22, 22, 9],
  ].forEach(([x, y, code], i) => zone(x, y, x + 5, y + 5, codes ? codes[i] : code));
  sim0.survey();
  must(
    same(sim0.needs(), ['City Needs Power']),
    'a town with roads and zones should need only power, got ' + sim0.needs(),
  );
  must(
    editor.build(
      editor.catalogue().find((i) => i.fam === 12111),
      X + 30,
      Y + 22,
    ) === null,
    'coal plant refused',
  );
  lay('power', X + 29, Y + 24, X + 28, Y + 24);
  sim0.survey();
  must(
    !sim0.needs().length && sim0.land.dark === 0 && sim0.land.far === 0 && sim0.free.r.length > 300,
    'with the plant wired to one corner every zoned tile should have power and a road in reach: ' +
      JSON.stringify(sim0.land),
  );
  return { c, editor, X, Y, sim: sim0, file: f };
}
const T = town(11);
const { c: city, editor, sim } = T;
const funds0 = city.funds;
const log = {};
let first = null;
let paid = 0;
let years = 0;
let sawLot = false;
let sawFill = false;
let lots = 0;
let biggest = 0;
// how many lots the developers began today (two begun side by side make one group of new pieces)
let lotsToday = 0;
const developLot = sim.developLot;
sim.developLot = function (...args) {
  lotsToday++;
  return developLot.apply(this, args);
};
const named = (b) => {
  const occupant = assets.occupant(0x57e, assets.shownAs(b));
  return occupant ? occupant.get(0x64)[0] + ' (' + assets.shownAs(b) + ')' : 'nothing';
};
for (let n = 0; n < 1095; n++) {
  const fundsBefore = city.funds;
  const before = new Set(city.buildings);
  lotsToday = 0;
  const r = sim.step();
  const d = sim.date;
  const ds = d.m + '/' + d.d + '/' + d.y;
  if (r.started) {
    // what started today came as lots: light zones build 3 x 3 at most (the block rule's largest
    // side), so no connected group of new pieces is wider; a cell the rule skips (out of a road's
    // reach, or nothing fits) is left, so a lot need not be a full rectangle
    const fresh = city.buildings.filter((b) => !before.has(b));
    const N = editor.N;
    const at = new Map();
    // (a piece whose corner comes later in the day's walk may be finished the day it is begun, as
    // in the game: sim/growth/developer.js; and a filler begun early in the walk may be taken down
    // again by a later lot the same day, since a lot may take in fillers whatever their state)
    must(
      fresh.length <= r.started &&
        fresh.length > 0 &&
        fresh.every((b) => state(b) === BUILDING || state(b) === OCCUPIED),
      'pieces started today should all be under construction',
    );
    for (const b of fresh) {
      for (let j = 0; j < b.d; j++) {
        for (let i = 0; i < b.w; i++) {
          at.set((b.y + j) * N + b.x + i, b);
        }
      }
    }
    const seen = new Set();
    for (const k0 of at.keys()) {
      if (seen.has(k0)) {
        continue;
      }
      const q = [k0];
      seen.add(k0);
      let x0 = 1e9;
      let x1 = -1;
      let y0 = 1e9;
      let y1 = -1;
      let n = 0;
      while (q.length) {
        const k = q.pop();
        const x = k % N;
        const y = (k - x) / N;
        n++;
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          const k2 = (y + dy) * N + x + dx;
          if (
            at.has(k2) &&
            !seen.has(k2) &&
            kindOfFam(at.get(k2).fam) === kindOfFam(at.get(k0).fam)
          ) {
            seen.add(k2);
            q.push(k2);
          }
        }
      }
      lots++;
      biggest = Math.max(biggest, n);
      if (fresh.length === n && lotsToday === 1) {
        must(
          x1 - x0 < 3 && y1 - y0 < 3,
          'a lot in a light zone should fit in 3 x 3, got ' +
            (x1 - x0 + 1) +
            ' x ' +
            (y1 - y0 + 1) +
            ' with ' +
            n +
            ' tiles',
        );
      }
    }
  }
  if (r.started && !first) {
    first = sim.day - dayOf(1900, 1, 2);
  }
  // the figure the game shows, counted on the first of the month
  if (['3/13/1900', '4/7/1900', '5/1/1900', '1/1/1901', '1/1/1902', '1/1/1903'].includes(ds)) {
    log[ds] = sim.shown;
  }
  must(
    d.d !== 1 || sim.shown === sim.valves.r.supply,
    "the population shown should be the residents valve's month, counted afresh on the first",
  );
  if (!sawLot) {
    const lot = city.buildings.find(
      (building) =>
        state(building) === BUILDING &&
        kindOfFam(building.fam) === 'r' &&
        !assets.isFiller(building.id),
    );
    if (lot) {
      sawLot = true;
      must(
        assets.shownAs(lot) === 136,
        "a small home under construction should be drawn as the game's timber frame (136), got " +
          named(lot),
      );
      must(
        assets.shownAs({ ...lot, st: 1 }) === lot.id,
        'a finished building should be drawn as itself',
      );
    }
  }
  if (!sawFill) {
    const lot = city.buildings.find(
      (b) => state(b) === BUILDING && assets.isFiller(b.id) && b.w === 1,
    );
    if (lot) {
      sawFill = true;
      must(
        assets.shownAs(lot) === 9026,
        "a filler under construction should be drawn as the game's bare earth (9026), got " +
          named(lot),
      );
      must(
        assets.shownAs({ ...lot, st: 1 }) === lot.id,
        'a finished filler should be drawn as itself',
      );
    }
  }
  if (r.year) {
    years++;
    must(
      city.funds - fundsBefore === r.paid,
      'on 1 January the funds should change by the cash flow ' +
        r.paid +
        ', changed by ' +
        (city.funds - fundsBefore),
    );
    must(
      sim.lastYear.books.months === 12 &&
        r.paid === Math.round(income(sim.lastYear.books) - expense(sim.lastYear.books)),
      "months in the year's books: " + sim.lastYear.books.months,
    );
    paid += r.paid;
  } else {
    must(city.funds === fundsBefore, 'the funds changed on a day that is not 1 January');
  }
  if (n === 60 || n === 400) {
    sound(
      city,
      editor,
      sim,
      city.buildings.filter((building) => kindOfFam(building.fam)),
    );
    const c2 = new City(city.toFile());
    must(
      sig(c2) === sig(city) &&
        c2.day === city.day &&
        c2.funds === city.funds &&
        same(c2.serialize(), c2.raw),
      'the city saved on day ' + n + ' reads back differently',
    );
    const s2 = new Sim(c2, new Editor(c2, assets), { invented: true, seed: 1 });
    must(
      s2.stats.pop === sim.stats.pop &&
        s2.stats.building === sim.stats.building &&
        s2.day === sim.day,
      'the saved city has other people or lots',
    );
  }
}
must(
  first >= 28 && first <= 40,
  'the first lots should start about a month in, started after ' + first + ' days',
);
// The video's town was smaller than this one and its first valves are not known; growth here runs
// a few weeks ahead of it, then gains about as much a month (docs/systems/ZONE-DEVELOPER-NOTES.md).
must(
  log['3/13/1900'] >= 20 && log['3/13/1900'] <= 500,
  "population shown on 3/13/1900 should be near the video's 95, is " + log['3/13/1900'],
);
must(
  log['4/7/1900'] >= 200 && log['4/7/1900'] <= 1400,
  "population shown on 4/7/1900 should be near the video's 389, is " + log['4/7/1900'],
);
must(
  sawLot && sawFill && lots > 30 && biggest > 3,
  'land should be taken a lot at a time: ' + lots + ' lots, the biggest of ' + biggest + ' tiles',
);
{
  let pop = 0;
  let fillers = 0;
  let homes = 0;
  for (const building of city.buildings) {
    if (kindOfFam(building.fam) !== 'r') {
      continue;
    }
    if (assets.isFiller(building.id)) {
      fillers++;
    } else {
      homes++;
    }
    if (state(building) === 1) {
      pop += sim.tuning.valves.get(building.fam)[3000][0] * building.w * building.d;
    }
  }
  must(
    pop === sim.stats.pop,
    "the population should be the game's residents a tile over every occupied home and filler: " +
      pop +
      ' against ' +
      sim.stats.pop,
  );
  must(
    homes / (homes + fillers) > 0.25 && homes / (homes + fillers) < 0.45,
    'about a third of a light residential zone should be homes, the rest fillers: ' +
      homes +
      ' homes, ' +
      fillers +
      ' fillers',
  );
}
// The town's industry fills first, and after that the homes stop where the game's valves put
// them: two residents for every job, and a little over for what the tax rate adds.  (Industry
// wanted comes to about half a full bar, a little either side by the day's draws.)
{
  const room = sim.demand.now.r.demand;
  must(
    log['1/1/1903'] > 5000 &&
      !sim.free.i.length &&
      sim.demand.i > 0.4 &&
      Math.abs(sim.stats.pop - room) < 0.05 * room &&
      Math.abs(sim.demand.r) < 0.15,
    'after three years the town should hold the people its jobs allow, and want industry: ' +
      JSON.stringify(log) +
      ' room for ' +
      Math.round(room) +
      ' residents, homes wanted ' +
      sim.demand.r.toFixed(2) +
      ', industry wanted ' +
      sim.demand.i.toFixed(2),
  );
}
must(
  years === 3 && city.funds === funds0 + paid && paid > 0,
  'three budgets should have been paid: ' + years + ', ' + paid,
);
must(!editor.undoStack.length, 'the undo history should be dropped once time has passed');
const rate = (income(sim.monthly) * 12) / sim.stats.pop;
must(
  rate > 0.12 && rate < 0.4,
  "tax a person a year should be near the video's $0.22, is " + rate.toFixed(3),
);
must(
  sim.stats.used > 0 && sim.stats.used < sim.stats.capacity,
  'power used ' + sim.stats.used + ' of ' + sim.stats.capacity,
);
const kinds = {};
for (const building of city.buildings) {
  const k = kindOfFam(building.fam);
  if (k) {
    kinds[k] = (kinds[k] || 0) + 1;
  }
}
must(
  kinds.r > 200 && kinds.c > 20 && kinds.i > 40,
  'homes, shops and factories: ' + JSON.stringify(kinds),
);
// the same seed gives the same town; another seed another
{
  const run = (seed) => {
    const t = town(seed);
    for (let n = 0; n < 200; n++) {
      t.sim.step();
    }
    return sig(t.c);
  };
  const a = run(11);
  const b = run(11);
  const d = run(12);
  must(a === b, 'the same seed should give the same town');
  must(a !== d, 'another seed should give another town');
}
// cut the power: the plant goes, and each pass every home, shop and factory without it is
// abandoned by the game's NoServicePercentage (homes 15 in 100, shops 35, industry 30, divided by
// the lot's side); nothing new starts and nothing under construction is finished.  Put it back and
// they fill again.
{
  const plant = city.buildings.find((building) => building.fam === 12111);
  const n0 = city.buildings.length;
  const pop0 = sim.stats.pop;
  const begun = new Set(city.buildings.filter((b) => state(b) === BUILDING));
  editor.free = true;
  must(
    editor.bulldoze([[plant.x, plant.y]]) >= 1 && city.buildings.length === n0 - 1,
    'bulldozing the plant',
  );
  const dark = [];
  for (let n = 0; n < 365; n++) {
    sim.step();
    if (n === 94) {
      dark.push(sim.stats.pop);
      must(
        sim.needs()[0] === 'City Needs Power' &&
          sim.stats.pop > 0.35 * pop0 &&
          sim.stats.pop < 0.85 * pop0 &&
          city.buildings.length === n0 - 1 &&
          city.buildings.every((b) => state(b) !== BUILDING || begun.has(b)),
        'three passes without power should empty part of the town and start nothing: pop ' +
          sim.stats.pop +
          ' of ' +
          pop0,
      );
    }
  }
  dark.push(sim.stats.pop);
  must(
    sim.stats.pop < 0.25 * pop0 && city.buildings.length === n0 - 1,
    'a year without power should leave the town mostly abandoned: pop ' + sim.stats.pop,
  );
  const lot = city.buildings.find((b) => state(b) === ABANDONED);
  const occupant = assets.occupant(0x57e, assets.shownAs(lot));
  must(
    occupant && /abandon/i.test(occupant.get(0x64)[0]),
    "an abandoned building should be drawn with the game's abandoned artwork, got " +
      (occupant && occupant.get(0x64)[0]),
  );
  must(
    editor.build(
      editor.catalogue().find((i) => i.fam === 12111),
      plant.x,
      plant.y,
    ) === null,
    'putting the plant back',
  );
  for (let n = 0; n < 400; n++) {
    sim.step();
  }
  must(sim.stats.pop > 4000, 'with power back the town should fill again: pop ' + sim.stats.pop);
  console.log(
    'power cut | population',
    pop0,
    'then',
    dark[0],
    'after three passes and',
    dark[1],
    'after a year | with power back',
    sim.stats.pop,
  );
  sound(
    city,
    editor,
    sim,
    city.buildings.filter((building) => kindOfFam(building.fam)),
  );
}
// Buildings abandoned where nothing keeps them empty (power, a road, a last trip that arrived, and
// demand for their kind) are filled again the next time the developer looks at them, once in a
// pass: the same class moves back in, or the class today's land calls for is built afresh
// (SIMRCI.DLL 0x10028f12, state 2).  Tried on the kind of zone the town wants most.
let emptied;
{
  const kind = ['r', 'c', 'i'].reduce((a, b) => (sim.demand[b] > sim.demand[a] ? b : a));
  const picked = city.buildings
    .filter(
      (b) =>
        kindOfFam(b.fam) === kind &&
        state(b) === OCCUPIED &&
        !assets.isFiller(b.id) &&
        b.trip === true,
    )
    .slice(0, 24);
  must(picked.length === 24, 'two dozen buildings to empty, got ' + picked.length);
  for (const building of picked) {
    must(sim.setState(building, ABANDONED), 'emptying a building');
  }
  sim.survey();
  const standing = (as) => picked.filter((b) => city.buildings.includes(b) && state(b) === as);
  for (let n = 0; n < 61; n++) {
    sim.step();
  }
  const late = standing(ABANDONED).length;
  const back = standing(OCCUPIED).length;
  const renewed = picked.filter((b) => !city.buildings.includes(b)).length;
  must(
    sim.demand[kind] > 0 && late <= 2 && back + renewed + late === 24,
    'two passes on abandoned buildings with demand should be occupied again or built afresh: ' +
      [late, back, renewed, kind, sim.demand[kind]],
  );
  sound(
    city,
    editor,
    sim,
    city.buildings.filter((building) => kindOfFam(building.fam)),
  );
  emptied = { kind, late, back, renewed };
}
console.log(
  'two dozen buildings abandoned by hand, kind',
  emptied.kind,
  '| two passes on: empty',
  emptied.late,
  'occupied again',
  emptied.back,
  'built afresh',
  emptied.renewed,
);
console.log(
  'new town on',
  path.basename(T.file),
  '| first lots after',
  first,
  'days | population shown',
  JSON.stringify(log),
  '| lots',
  lots,
  'biggest',
  biggest,
  'tiles | budgets paid',
  paid,
  '| tax a person a year $' + rate.toFixed(3),
  '| pieces',
  JSON.stringify(kinds),
);
// ----- 1b. a town with medium and dense zones: bigger buildings, and the first small ones rebuilt
// -----
{
  // The share the denser homes cover swings with the run of chances: over seeds 7 to 12 it is
  // 0.55 to 0.75, but seed 7, used here before, fell to 0.38 once civic buildings made trips too
  // (gap piece 5b: the extra trips take draws from the same random source, and nothing else about
  // them changed it; with their trips made but never counted it is 0.38 as well).  Seed 10 is in
  // the middle both before (0.68) and after (0.75).
  const t = town(10, [2, 2, 3, 3, 2, 6, 7, 3, 2, 2, 6, 10, 1, 1, 11, 9]);
  const city = t.c;
  const sim = t.sim;
  const sizes = {};
  let rebuilt = 0;
  let big = false;
  // water under all of it, which is what lets a zone build past its smallest buildings: five towers
  // east of the town and three pipes
  {
    const editor = t.editor;
    const tower = editor.catalogue().find((i) => i.fam === 12840);
    const pipe = (x0, y0, x1, y1) => {
      const l = editor.lineTiles(t.X + x0, t.Y + y0, t.X + x1, t.Y + y1);
      must(editor.layPipe(l.tiles, l.alongX).ok, 'pipe refused');
    };
    for (let y = 2; y <= 18; y += 4) {
      must(editor.build(tower, t.X + 30, t.Y + y) === null, 'water tower refused');
    }
    pipe(29, 2, 29, 21);
    pipe(29, 7, 0, 7);
    pipe(29, 21, 0, 21);
    sim.survey();
    must(
      sim.stats.water.made === 3000 && !sim.needs().length,
      'five towers should make 3,000: ' + JSON.stringify(sim.stats.water) + ' ' + sim.needs(),
    );
    for (let y = 0; y <= 28; y++) {
      for (let x = 0; x <= 28; x++) {
        must(sim.watered[(t.Y + y) * editor.N + t.X + x] === 1, 'no water at ' + x + ',' + y);
      }
    }
  }
  for (let n = 0; n < 1095; n++) {
    const r = sim.step();
    rebuilt += r.rebuilt;
    if (!big) {
      const lot = city.buildings.find(
        (building) =>
          state(building) === BUILDING &&
          building.w === 2 &&
          kindOfFam(building.fam) === 'r' &&
          !assets.isFiller(building.id),
      );
      if (lot) {
        big = true;
        must(
          [167, 169].includes(assets.shownAs(lot)),
          "a 2 x 2 home under construction should be drawn as one of the game's two bigger building sites, got " +
            named(lot),
        );
      }
    }
  }
  sound(
    city,
    t.editor,
    sim,
    city.buildings.filter((building) => kindOfFam(building.fam)),
  );
  let built = 0;
  let fill = 0;
  for (const building of city.buildings) {
    if (!kindOfFam(building.fam)) {
      continue;
    }
    sizes[building.w] = (sizes[building.w] || 0) + 1;
    const stage2 = building.fam >= 3700 && building.fam < 5000;
    if (stage2 && assets.isFiller(building.id)) {
      fill += building.w * building.d;
    } else if (stage2) {
      built += building.w * building.d;
    }
  }
  // the rebuilding of small buildings when water arrives later is in checkwater.mjs
  must(
    big && sizes[2] > 10 && sizes[3] > 0 && sim.stats.pop > 8000,
    'medium and dense zones with water should grow bigger buildings from the start: sizes ' +
      JSON.stringify(sizes) +
      ', ' +
      sim.stats.pop +
      ' people',
  );
  must(
    built / (built + fill) > 0.4 && built / (built + fill) < 0.85,
    'medium and dense homes should cover about half to three quarters of their land: ' +
      built +
      ' tiles against ' +
      fill +
      ' of fillers',
  );
  const c2 = new City(city.toFile());
  must(
    sig(c2) === sig(city) && same(c2.serialize(), c2.raw),
    'the denser town reads back differently',
  );
  console.log(
    'town with medium and dense zones | population',
    sim.stats.pop,
    '| pieces rebuilt',
    rebuilt,
    '| by side',
    JSON.stringify(sizes),
    '| denser homes cover',
    Math.round((100 * built) / (built + fill)) + '% of their land',
  );
}
// ----- 2 and 3. the game's own cities: what the other cores found meanwhile -----
const { starters, others, zonedTiles, grewBy, bad } = sum(await cities.results());
console.log(
  'starter towns run a year',
  starters,
  '| zoned tiles with power',
  zonedTiles,
  '| people gained',
  grewBy,
  '| other cities run two months and saved',
  others,
  '| bad',
  JSON.stringify(bad),
);
if (bad.length) {
  process.exit(1);
}
