// Exercises the city's power grids (sim/utilities/grids.js) without a browser
// (docs/systems/POWER-GRID-NOTES.md).
//  1. The grids of the saved cities.  Every tile that passes power on is in one grid; no two grids
//     come within reach of each other; every plant that makes power is in a grid, and what the
//     grids' plants make adds up to what the city's do.
//  2. The saved counts of overwork.  Of all the plants in the saved cities, one has been
//     overworked (Craterville's plant at 238, 64, for 3 months), and it is the one plant this
//     build finds overworked: it is alone in a small grid that uses more than it makes, while the
//     city as a whole makes far more than it uses.  A month more counts it a 4th month, and no
//     other plant a 1st.
//  3. The rule of a grid.  With no neighbour connected it may give a tenth more than its plants
//     make (cut short), and its plants' load is their share of what it gives; with a neighbour
//     connected it gives no more than its plants make, so none is overworked; what a purchase
//     brings makes up the rest.  A load is more than the output only by a whole unit, after the
//     share is kept in single precision.
//  4. Short grids.  No saved city is short.  Madrid's main grid, connected to a neighbour and
//     buying nothing, uses more than its plants make with two fillers' ordinary figures: the city
//     needs more power, and nothing is begun in that grid, while its other grids go on.
// usage: node checks/checkgrids.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
import { City } from '../src/city/city.js';
import { Editor } from '../src/edit/editor.js';
import { OVERWORK_KEY } from '../src/sim/utilities/radiation.js';
import { OCCUPIED, POWER_REACH } from '../src/sim/rules.js';
import { Sim } from '../src/sim/sim.js';
import { loadAssets } from './render-node.mjs';
import { cityFiles, must } from './kit.mjs';
const root = process.argv[2] || GAME;
const assets = loadAssets(root);
const files = cityFiles(path.join(root, 'Cities'), /\.sc3$/i);
files.sort();
const open = (file) => {
  const city = new City(new Uint8Array(fs.readFileSync(file)));
  assets.use(city.sets);
  const editor = new Editor(city, assets);
  const sim = new Sim(city, editor, { invented: true, seed: 7 });
  return { city, editor, sim };
};
const start = (word) => open(files.find((p) => path.basename(p).startsWith(word)));
const plantsOf = (sim) =>
  sim.city.buildings.filter(
    (b) => (b.st & 255) === OCCUPIED && sim.tuning.power.has(b.fam) && sim.output.get(b) > 0,
  );
const report = {};

// ----- 1. the grids of the saved cities -----
{
  const counts = {};
  const short = [];
  for (const file of files) {
    const { city, sim } = open(file);
    const N = city.N;
    const name = path.basename(file, '.sc3');
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const g = sim.gridAt[y * N + x];
        if (g < 0) {
          continue;
        }
        // a short grid has power up to the tile it ran out on, row by row, and none after it
        const cut = sim.grids[g].short ? sim.grids[g].cut : N * N;
        must(
          !!sim.powered[y * N + x] === y * N + x <= cut,
          name + ': a tile of a grid with power or not at ' + [x, y],
        );
        for (let ny = Math.max(0, y - POWER_REACH); ny <= Math.min(N - 1, y + POWER_REACH); ny++) {
          for (
            let nx = Math.max(0, x - POWER_REACH);
            nx <= Math.min(N - 1, x + POWER_REACH);
            nx++
          ) {
            const h = sim.gridAt[ny * N + nx];
            must(h < 0 || h === g, name + ': grids ' + g + ' and ' + h + ' touch at ' + [x, y]);
          }
        }
      }
    }
    let own = 0;
    for (const b of plantsOf(sim)) {
      must(sim.gridOfBuilding(b) >= 0, name + ': a plant in no grid');
    }
    for (const grid of sim.grids) {
      own += grid.own;
    }
    must(own === sim.stats.power.own, name + ': the grids make ' + own);
    counts[name] = sim.grids.length;
    for (const grid of sim.grids.filter((grid) => grid.short)) {
      const at = sim.city.buildings.find(
        (b) => (b.st & 255) === OCCUPIED && b.y * N + b.x === grid.cut,
      );
      must(
        grid.asked > grid.budget && at && sim.use.get(at.id) > grid.left,
        name + ': a short grid runs out on a building that asks for more than is left',
      );
      let dark = 0;
      for (let k = grid.cut + 1; k < N * N; k++) {
        dark += sim.grids[sim.gridAt[k]] === grid ? 1 : 0;
      }
      short.push(
        name +
          ' ' +
          grid.asked +
          ' of ' +
          grid.budget +
          ', dark from ' +
          [grid.cut % N, Math.floor(grid.cut / N)] +
          ': ' +
          dark +
          ' tiles',
      );
    }
  }
  must(counts.Craterville === 9 && counts.Farmsville === 1, 'grids ' + JSON.stringify(counts));
  // none: with the three fillers' holiday records, as the game has them (HOLIDAY-NOTES.md), Madrid's
  // main grid asks for 190,055 of its 190,463, and the two cities that buy power have bought
  // enough (with the ordinary records Madrid was short and both buyers would be too)
  must(short.length === 0, 'short grids: ' + short.join('; '));
  report.grids = counts;
  report.dark = short;
  console.log('1. grids:', JSON.stringify(counts), '| short:', short.join('; '));
}

// ----- 2. the saved counts of overwork -----
{
  const saved = [];
  const found = [];
  for (const file of files) {
    const { sim } = open(file);
    const name = path.basename(file, '.sc3');
    for (const b of plantsOf(sim)) {
      const months = (b.props && b.props.get(OVERWORK_KEY)) || 0;
      if (months) {
        saved.push([name, b.x, b.y, months].join());
      }
      if (sim.overworkedPlant(b)) {
        found.push([name, b.x, b.y, months].join());
      }
    }
  }
  must(saved.join(';') === 'Craterville,238,64,3', 'saved counts ' + saved.join(';'));
  must(found.join(';') === saved.join(';'), 'overworked here: ' + found.join(';'));
  const { sim } = start('Craterville');
  must(sim.stats.used < sim.stats.power.own, 'Craterville as a whole is short of power');
  const plant = plantsOf(sim).find((b) => b.x === 238 && b.y === 64);
  const grid = sim.grids[sim.gridOfBuilding(plant)];
  must(
    plantsOf(sim).filter((b) => sim.gridOfBuilding(b) === sim.gridOfBuilding(plant)).length === 1,
    'the plant is not alone in its grid',
  );
  must(grid.used > grid.own && !grid.linked, 'its grid ' + JSON.stringify(grid));
  sim.plantsMonth();
  for (const b of plantsOf(sim)) {
    const months = (b.props && b.props.get(OVERWORK_KEY)) || 0;
    must(months === (b === plant ? 4 : 0), 'after a month ' + [b.x, b.y, months]);
  }
  report.saved = { plant: [238, 64], months: 3, grid };
  console.log('2. saved counts:', JSON.stringify(grid));
}

// ----- 3. the rule of a grid -----
{
  const { sim } = start('Craterville');
  const plant = plantsOf(sim).find((b) => b.x === 238 && b.y === 64);
  const grid = sim.grids[sim.gridOfBuilding(plant)];
  const output = sim.output.get(plant);
  must(output === 200 && grid.own === 200, 'the plant makes ' + output);
  // no neighbour: room for a tenth more, cut short as the game's single-precision 1.1 is
  must(grid.room === 220, 'room ' + grid.room);
  const set = (used, linked, bought = 0) => {
    Object.assign(grid, { used, linked, bought });
    grid.room = linked ? grid.own : Math.trunc(grid.own * Math.fround(1.1));
    grid.drawn = Math.min(grid.used + grid.sold, grid.room);
    grid.short = grid.used + grid.sold > grid.room + grid.bought;
  };
  const cases = [
    // used, linked, bought: load, overworked, short
    [100, false, 0, 100, false, false],
    [200, false, 0, 200, false, false],
    // 201 / 200 kept in single precision is a hair under 1.005: 200.99..., so 200
    [201, false, 0, 200, false, false],
    [202, false, 0, 201, true, false],
    [220, false, 0, 220, true, false],
    [300, false, 0, 220, true, true],
    [300, true, 0, 200, false, true],
    [300, true, 100, 200, false, false],
  ];
  for (const [used, linked, bought, load, over, short] of cases) {
    set(used, linked, bought);
    const k = plant.y * sim.N + plant.x;
    must(
      sim.plantLoad(plant) === load &&
        sim.overworkedPlant(plant) === over &&
        sim.shortOfPower(k) === short,
      'a grid using ' + used + (linked ? ', connected' : '') + ': load ' + sim.plantLoad(plant),
    );
  }
  // a load is the output times the share kept in single precision, cut short: a plant making 3 of
  // a grid's 1,000 that gives 1,100 is given 3.3, so 3, not overworked
  Object.assign(grid, { own: 1000, drawn: 1100 });
  sim.output.set(plant, 3);
  must(sim.plantLoad(plant) === 3 && !sim.overworkedPlant(plant), 'a small plant overworked');
  console.log('3. rule: ok');
}

// ----- 4. short grids -----
{
  // Madrid with the ordinary records' figures for the Llama Shrine and Tarmac o' Plenty (8 and 4
  // where the holiday records have 1): its main grid asks for 191,169 of its 190,463
  const { sim } = start('Madrid');
  sim.use.set(0xfc2, 8);
  sim.use.set(0xfbb, 4);
  sim.survey();
  const short = sim.grids.filter((g) => g.short);
  must(short.length === 1 && short[0].linked && !short[0].bought, 'Madrid ' + short.length);
  must(sim.stats.used <= sim.stats.capacity, 'Madrid as a whole is short of power');
  must(sim.needs().includes('City Needs More Power'), 'Madrid does not need more power');
  must(!plantsOf(sim).some((b) => sim.overworkedPlant(b)), 'a connected grid overworks');
  // nothing begun in the short grid, and lots in the other grids still taken
  const g = sim.grids.indexOf(short[0]);
  let inShort = 0;
  let elsewhere = 0;
  for (const kind of ['r', 'c', 'i']) {
    for (const k of sim.free[kind]) {
      if (sim.gridAt[k] === g) {
        inShort++;
        must(sim.shortOfPower(k), 'a free lot of the short grid has power to spare');
      } else if (sim.gridAt[k] >= 0) {
        elsewhere++;
        must(!sim.shortOfPower(k), 'a lot elsewhere is short of power');
      }
    }
  }
  report.short = { inShort, elsewhere };
  console.log('4. short grids:', JSON.stringify(report.short));
}

console.log('grids: ok', JSON.stringify(report));
