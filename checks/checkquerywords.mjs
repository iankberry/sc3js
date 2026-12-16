// The Query window's words that were missing (gap piece 5, docs/ui/QUERY-ROWS-NOTES.md), in
// the game's cities without a browser:
//  1. The statue's pigeons count every building of the city's services, the kinds under City
//     Services (13000) in the game's tree (CitySim.ini [AgentTypeHierarchy]), as the game's
//     building layer counts a tracked kind with the kinds under it; and no building is 13000
//     itself, so the old count by the exact kind gave none.
//  2. A subway station's Service Quality reads "Excellent" (the station's byte the game sets to
//     100 and never changes) and "Poor" while the transit workers strike.
//  3. A heap on a landfill tile no longer in use reads "(Decommissioned)" under its name, and a
//     heap on one in use does not.
// usage: node checks/checkquerywords.mjs [game folder]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { City } from '../src/city/city.js';
import { Editor } from '../src/edit/editor.js';
import { queryAt } from '../src/query/query.js';
import { IN_USE, LANDFILL_ZONE } from '../src/sim/utilities/landfill.js';
import { ABANDONED, BUILDING, OCCUPIED } from '../src/sim/rules.js';
import { Sim } from '../src/sim/sim.js';
import { loadAssets } from './render-node.mjs';
import { checker, cityFiles, must } from './kit.mjs';

const GAME = process.argv[2] || fileURLToPath(new URL('../game', import.meta.url));
let fails = 0;
const check = checker('json', () => fails++);
const assets = loadAssets(GAME);
must(assets.queryText.size > 300, "the game's Query texts were not found under " + GAME);
const files = cityFiles(path.join(GAME, 'Cities'), /\.sc3$/i).sort();
const open = (file) => {
  const city = new City(new Uint8Array(fs.readFileSync(file)));
  assets.use(city.sets);
  const editor = new Editor(city, assets);
  const sim = new Sim(city, editor, { invented: true, seed: 3, disasters: false });
  must(sim.ready, "the game's settings were not found");
  return { city, sim };
};
const text = (id) => assets.queryText.get(id).trim();

// ----- 1. the pigeons -----
{
  const parents = open(files[0]).sim.auraSettings.parents;
  const under = (fam) => {
    for (let k = fam, steps = 0; k && steps < 8; k = parents.get(k), steps++) {
      if (k === 13000) {
        return true;
      }
    }
    return false;
  };
  const got = [];
  for (const file of files.slice(0, 8)) {
    const { sim } = open(file);
    let services = 0;
    for (const [fam, n] of sim.stats.fams) {
      if (under(fam)) {
        services += n;
      }
    }
    got.push({
      city: path.basename(file),
      pigeons: sim.ownFigures('statue', null).pigeons,
      services,
      exact: sim.stats.fams.get(13000) || 0,
    });
  }
  check(
    got.every((one) => one.pigeons === one.services && one.exact === 0) &&
      got.some((one) => one.pigeons > 0),
    'the statue’s pigeons are the buildings of the city’s services, the kinds under 13000 (none is 13000 itself)',
    got,
  );
}

// ----- 2. a subway station's Service Quality -----
{
  let station = null;
  for (const file of files) {
    const { city, sim } = open(file);
    const found = city.buildings.find(
      (b) => (b.fam === 12360 || b.fam === 12361) && (b.st & 255) === 1,
    );
    if (found) {
      station = { city, sim, building: found, file };
      break;
    }
  }
  if (!station) {
    check(false, 'a city of the game’s has a subway station');
  } else {
    const { sim, building } = station;
    const quality = () => {
      const answer = queryAt(sim, building.x, building.y, { underground: true, subway: true });
      const row = answer && answer.rows.find((one) => one.id === 0x181);
      return row ? [row.value, !!row.gap] : null;
    };
    const running = quality();
    sim.strikes.transit = 30;
    const striking = quality();
    delete sim.strikes.transit;
    check(
      running &&
        running[0] === text(0x182) &&
        !running[1] &&
        striking &&
        striking[0] === text(0x185),
      'a subway station’s Service Quality: Excellent while it runs, Poor while the transit workers strike (' +
        path.basename(station.file) +
        ')',
      { running, striking },
    );
  }
}

// ----- 3. (Decommissioned) -----
{
  let heap = null;
  for (const file of files) {
    const { city, sim } = open(file);
    const found = city.buildings.find(
      (b) =>
        city.zoneAt(b.x, b.y) === LANDFILL_ZONE &&
        (b.st & 255) === 1 &&
        city.garbageWord(b.x, b.y) & IN_USE,
    );
    if (found) {
      heap = { city, sim, building: found, file };
      break;
    }
  }
  if (!heap) {
    check(false, 'a city of the game’s has a heap on landfill in use');
  } else {
    const { city, sim, building } = heap;
    const status = () => queryAt(sim, building.x, building.y, {}).status;
    const inUse = status();
    const word = city.garbageWord(building.x, building.y);
    city.setGarbageWord(building.x, building.y, word & ~IN_USE);
    const closed = status();
    city.setGarbageWord(building.x, building.y, word);
    check(
      inUse === '' && closed === text(0x1b4),
      'a heap on landfill in use has no status; on a tile no longer in use, "(Decommissioned)" (' +
        path.basename(heap.file) +
        ')',
      { inUse, closed },
    );
  }
}

// ----- 4. who makes trips (gap piece 5b) -----
// The game's cities keep a last trip for every building that made one (city.tripAt).  Every
// building with one on record is one the port makes trips from, by the game's test of kind
// (traffic.js tripKind), the fourth kind (civic, utility and deal buildings) and the ports among
// them; and a building of no kind has none on record, but for a building put up on a tile after
// the one there made its trip.  A ruin keeps the bits too and is left out.
{
  const tally = { kept: 0, notSource: 0, noKind: [], m: 0, ports: 0 };
  for (const file of files) {
    const { city, sim } = open(file);
    if (city.trafficAt < 0) {
      continue;
    }
    const sources = new Set(sim.network().sources.map(([b]) => b));
    for (const b of city.buildings) {
      // (a ruin keeps the bits the building there left; trips come only from buildings standing)
      if (city.tripAt(b.x, b.y) === 2 || ![OCCUPIED, ABANDONED, BUILDING].includes(b.st & 255)) {
        continue;
      }
      tally.kept++;
      const kind = sim.tripKind(b.fam);
      if (!kind) {
        tally.noKind.push(path.basename(file) + ' ' + b.fam);
      } else if (!sources.has(b)) {
        tally.notSource++;
      }
      tally.m += kind === 'm' ? 1 : 0;
      tally.ports += b.fam === 12310 || b.fam === 12330 ? 1 : 0;
    }
  }
  check(
    tally.kept > 80000 && tally.notSource === 0 && tally.noKind.length <= 1 && tally.m > 1500,
    'every building the game kept a last trip for makes trips here (the fourth kind and the ports among them)',
    tally,
  );
}

// ----- 5. (No Access to City) -----
// A power plant the game saved with a failed last trip says so under its name, one whose trip
// arrived does not; and a burner, a recycling center and a paying deal say it once their trip
// fails, while a school (the city's services make trips too, but their window never says it)
// does not.
{
  const plants = { failed: 0, said: 0, arrived: 0, quiet: 0 };
  const others = {};
  for (const file of files) {
    const { city, sim } = open(file);
    if (city.trafficAt < 0) {
      continue;
    }
    for (const b of city.buildings) {
      if ((b.st & 255) !== OCCUPIED || b.trip === undefined) {
        continue;
      }
      const status = () => queryAt(sim, b.x, b.y, {}).status;
      if (sim.tuning.power.has(b.fam) && b.fam !== 12853) {
        if (b.trip === false) {
          plants.failed++;
          plants.said += status() === text(0x1b8) ? 1 : 0;
        } else {
          plants.arrived++;
          plants.quiet += status() !== text(0x1b8) ? 1 : 0;
        }
        continue;
      }
      const key =
        b.fam === 12851
          ? 'recycler'
          : b.fam === 12852
            ? 'incinerator'
            : b.fam === 13010
              ? 'school'
              : sim.tripKind(b.fam) === 'm' && b.fam >= 19000 && b.fam < 20000
                ? 'deal ' + b.fam
                : null;
      if (!key || others[key]) {
        continue;
      }
      const was = b.trip;
      b.trip = false;
      const failed = status();
      b.trip = true;
      const arrived = status();
      b.trip = was;
      others[key] = { failed, arrived };
    }
  }
  const says = (one) => one && one.failed === text(0x1b8) && one.arrived !== text(0x1b8);
  const deals = Object.keys(others).filter((key) => key.startsWith('deal'));
  check(
    plants.failed > 10 &&
      plants.said === plants.failed &&
      plants.quiet === plants.arrived &&
      says(others.recycler) &&
      says(others.incinerator) &&
      others.school &&
      others.school.failed !== text(0x1b8) &&
      deals.length > 0 &&
      deals.every((key) => says(others[key])),
    'a power plant, a burner, a recycling center and a paying deal whose last trip failed say "(No Access to City)"; a school does not',
    { plants, others },
  );
}

console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
