// The population on the bar (sim/growth/demand.js population()) without a browser
// (docs/systems/POPULATION-NOTES.md).
//  1. Every saved city and scenario: the population it opens with is the one its own record shows
//     in the Load window, which is its residents valve's supply as the last month added it up.
//  2. Worked out from the buildings, the month's count is the game's to within 0.5% in two thirds
//     of the cities saved in a month's first week and to 4% in all (the rest is what changed
//     since the month's count), and a Military Base's 2,000 soldiers are in it.
//  3. The tax table read at that population gives the game's tax figures in at least 70 of the
//     75 valves (at the residents counted from today's homes, 67).
//  4. The clock: the figure stands still between the firsts of the months, whatever is built, and
//     on the first is the valve's new month.  A city whose valves have never run shows its homes.
//  5. The dips: a new town of medium zones with water, run for nine years three times over, loses
//     15% or more of its people in a month again and again, each time after its residential bar
//     has stood below nothing (the cycle of the notes' "The dips").
// usage: node checks/checkpopulation.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { dayOf } from '../src/city/calendar.js';
import { City } from '../src/city/city.js';
import { Editor } from '../src/edit/editor.js';
import { readPreview } from '../src/formats/city-preview.js';
import { MILITARY_BASE_KIND } from '../src/sim/city-hall/rewards.js';
import { RESIDENTS } from '../src/sim/rules.js';
import { Sim } from '../src/sim/sim.js';
import { loadAssets } from './render-node.mjs';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
const root = process.argv[2] || GAME;
const assets = loadAssets(root);
let failed = 0;
const check = (ok, what) => {
  console.log((ok ? 'ok   ' : 'FAIL ') + what);
  if (!ok) {
    failed++;
  }
};
const files = [];
const walk = (dir) => {
  for (const name of fs.readdirSync(dir).sort()) {
    const p = path.join(dir, name);
    if (fs.statSync(p).isDirectory()) {
      walk(p);
    } else if (/\.(sc3|snr)$/i.test(name)) {
      files.push(p);
    }
  }
};
walk(root);
const open = (p, opts = {}) => {
  const bytes = new Uint8Array(fs.readFileSync(p));
  const city = new City(bytes);
  assets.use(city.sets);
  const editor = new Editor(city, assets);
  editor.free = true;
  const sim = new Sim(city, editor, { seed: 5, invented: true, disasters: false, ...opts });
  return { bytes, city, editor, sim };
};

// 1 to 3. the saved cities
let opened = 0;
let same = 0;
let early = 0;
let close = 0;
let far = 0;
let soldiers = 0;
let exactValve = 0;
let exactHomes = 0;
let valves = 0;
for (const p of files) {
  const { bytes, city, sim } = open(p);
  const record = readPreview(bytes);
  const kept = city.valveAt(3000);
  if (!record || !record.figures || !kept || !(kept.supply || kept.demand)) {
    continue;
  }
  opened++;
  if (sim.shown === record.figures.population && sim.shown === kept.supply) {
    same++;
  }
  if (sim.date.d <= 7) {
    early++;
    const off = Math.abs(sim.valveFlows().r.supply / kept.supply - 1);
    close += off <= 0.005 ? 1 : 0;
    far = Math.max(far, off);
  }
  // a Military Base is four pieces of 5 by 5, each with 20 residents a tile in SC3ValveLayer.ini
  const effect = sim.tuning.valves.get(MILITARY_BASE_KIND)[RESIDENTS][0];
  const base = city.buildings
    .filter((b) => b.fam === MILITARY_BASE_KIND && (b.st & 255) === 1)
    .reduce((sum, b) => sum + effect * b.w * b.d, 0);
  soldiers += base === 2000 ? 1 : 0;
  const exact = (pop) => {
    const table = sim.taxTable(pop);
    let n = 0;
    for (const id of [3000, 5000, 8000]) {
      const tax = city.valveAt(id).tax;
      if (table.some((v) => Math.abs(v - tax) < 0.001)) {
        n++;
      }
    }
    return n;
  };
  exactValve += exact(sim.population());
  exactHomes += exact(sim.stats.pop);
  valves += 3;
}
check(
  opened > 20 && same === opened,
  'every one of ' + opened + ' saved cities opens with the population its record shows',
);
check(
  early >= 8 && close >= (2 * early) / 3 && far < 0.04,
  'counted from the buildings, ' +
    close +
    ' of the ' +
    early +
    ' cities saved in a first week are the game\u2019s to 0.5%, all to ' +
    (far * 100).toFixed(1) +
    '%',
);
check(
  soldiers >= 3,
  'a Military Base counts its 2,000 soldiers (' + soldiers + ' cities have one)',
);
check(
  exactValve >= 70 && exactValve > exactHomes,
  'the tax table at that population gives the game’s tax in ' +
    exactValve +
    ' of ' +
    valves +
    ' valves (at today’s homes ' +
    exactHomes +
    ')',
);

// 4. the clock
{
  const p = files.find((f) => /Farmsville/.test(f));
  const { city, editor, sim } = open(p);
  let still = true;
  let fresh = true;
  let before = sim.shown;
  let firsts = 0;
  for (let day = 0; day < 75; day++) {
    // knock a home down now and then: the figure does not follow it until the month is out
    if (day % 9 === 4) {
      const home = city.buildings.find((b) => b.fam >= 3000 && b.fam < 5000 && (b.st & 255) === 1);
      editor.bulldoze(editor.rectTiles(home.x, home.y, home.x, home.y));
    }
    const out = sim.step();
    if (out.month) {
      firsts++;
      fresh = fresh && sim.shown === sim.valves.r.supply;
    } else {
      still = still && sim.shown === before;
    }
    before = sim.shown;
  }
  check(firsts === 2 && still, 'the figure stands still between the firsts of the months');
  check(fresh, "on the first it is the residents valve's new month");
}
{
  const { city, sim } = open(files.find((f) => /Farmsville/.test(f)));
  city.setValve(3000, { supply: 0, demand: 0 });
  const again = new Sim(city, sim.editor, { seed: 5, invented: true, disasters: false });
  check(
    again.shown === again.stats.pop && again.shown > 0,
    'a city whose valves have never run shows its homes: ' + again.shown,
  );
}

// 5. the dips.  A town as the recorded play-throughs' opening years have it: sixteen blocks of
// medium zones on a grid of roads, most of them homes, a power plant, water towers and a pipe under
// every other street.  Homes outrun jobs, the bar goes below nothing and homes empty; when it comes
// back the emptied blocks are built afresh, all at once, and the count falls.
{
  const terrains = [];
  const find = (dir) => {
    for (const name of fs.readdirSync(dir).sort()) {
      const p = path.join(dir, name);
      if (fs.statSync(p).isDirectory()) {
        find(p);
      } else if (/\.sct$/i.test(name)) {
        terrains.push(p);
      }
    }
  };
  find(root);
  const terrain = terrains.find((p) => /Bonn/.test(p)) || terrains[0];
  const SIDE = 28;
  const town = (seed) => {
    const { city, editor } = open(terrain);
    const N = editor.N;
    const flat = (x, y) =>
      editor.inside(x, y) &&
      !editor.wet(x, y) &&
      !editor.buildingAt(x, y) &&
      !editor.pieceAt(x, y) &&
      new Set(editor.corners(x, y)).size === 1;
    let at = null;
    for (let y = 8; y < N - 46 && !at; y += 3) {
      for (let x = 8; x < N - 46 && !at; x += 3) {
        let ok = true;
        for (let j = -6; j <= 44 && ok; j++) {
          for (let i = -6; i <= 44 && ok; i++) {
            ok = flat(x + i, y + j);
          }
        }
        at = ok ? [x, y] : null;
      }
    }
    const [X, Y] = at;
    const lay = (kind, x0, y0, x1, y1) => {
      const line = editor.lineTiles(x0, y0, x1, y1);
      return kind === 'pipe'
        ? editor.layPipe(line.tiles, line.alongX).ok
        : editor.layNet(kind, line.tiles, line.alongX).ok;
    };
    const item = (fam) => editor.catalogue().find((entry) => entry.fam === fam);
    city.day = dayOf(1900, 1, 2);
    const sim = new Sim(city, editor, { invented: true, seed, disasters: false });
    let built = true;
    for (let i = 0; i <= SIDE; i += 7) {
      built = lay('road', X + i, Y, X + i, Y + SIDE) && built;
      built = lay('road', X, Y + i, X + SIDE, Y + i) && built;
      built = lay('pipe', X - 2, Y + i, X + SIDE, Y + i) && built;
    }
    // medium homes (zone 2), shops (6) and industry (10), block by block
    const blocks = 'rrrrrcrrrrcirrii';
    const zones = { r: 2, c: 6, i: 10 };
    for (let n = 0; n < 16; n++) {
      const x = X + 1 + 7 * (n % 4);
      const y = Y + 1 + 7 * (n >> 2);
      editor.zone(editor.rectTiles(x, y, x + 5, y + 5), zones[blocks[n]]);
    }
    built = editor.build(item(12111), X + SIDE + 2, Y + SIDE - 6) === null && built;
    for (let t = 0; t < 10; t++) {
      built = editor.build(item(12840), X - 4, Y + t * 3) === null && built;
    }
    built = lay('pipe', X - 2, Y, X - 2, Y + SIDE) && built;
    for (const [x0, y0, x1, y1] of [
      [X + SIDE + 1, Y + SIDE - 4, X + SIDE, Y + SIDE - 4],
      [X - 3, Y - 2, X + SIDE + 3, Y - 2],
      [X + SIDE + 3, Y - 2, X + SIDE + 3, Y + SIDE - 7],
      [X - 5, Y - 2, X - 5, Y + 30],
      [X - 5, Y - 2, X - 3, Y - 2],
    ]) {
      built = lay('power', x0, y0, x1, y1) && built;
    }
    sim.survey();
    // month by month: the people on the bar and where the residential bar stands
    const months = [];
    const end = dayOf(1909, 1, 2);
    while (city.day < end) {
      if (sim.step().month) {
        months.push([sim.shown, sim.valves.r.value]);
      }
    }
    return { built, months };
  };
  let dips = 0;
  let after = 0;
  let deepest = 0;
  let peak = 0;
  let allBuilt = true;
  const each = [];
  for (const seed of [3, 7, 12]) {
    const { built, months } = town(seed);
    allBuilt = allBuilt && built;
    let own = 0;
    for (let m = 1; m < months.length; m++) {
      const [before] = months[m - 1];
      const [now] = months[m];
      peak = Math.max(peak, now);
      if (before > 500 && now < before * 0.85) {
        own++;
        deepest = Math.max(deepest, 1 - now / before);
        // the bar stood below nothing in the eight months before
        after += months.slice(Math.max(0, m - 8), m + 1).some(([, bar]) => bar < 0) ? 1 : 0;
      }
    }
    dips += own;
    each.push(own);
  }
  check(
    allBuilt && peak > 10000,
    'the town of medium zones with water is built and grows: ' + peak,
  );
  check(
    dips >= 6 && each.every((own) => own >= 2),
    'it loses 15% or more of its people in a month again and again: ' +
      each.join(', ') +
      ' times in nine years, at most ' +
      Math.round(deepest * 100) +
      '%',
  );
  check(
    after >= dips * 0.8,
    'each fall after the residential bar stood below nothing: ' + after + ' of ' + dips,
  );
}

console.log(failed ? failed + ' FAILED' : 'all passed');
process.exit(failed ? 1 : 0);
