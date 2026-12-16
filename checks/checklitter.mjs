// Exercises litter and the garbage trucks without a browser (docs/systems/LITTER-TRUCKS-NOTES.md).
//  1. The game's table.  SC3BuildingLayer.ini's lines ending :G are read: a lawn, yard or field
//     of one tile with garbage on it is drawn as one of the game's two piles of garbage, whether
//     it is occupied, abandoned or being built; the larger ones and the ruins have the table's
//     plain stand-ins, never a pile.  A building that is no filler never changes, and without garbage nothing does.
//  2. The game's files.  In no city, scenario or starter town is anything drawn as a pile: none
//     has garbage lying outside its landfill.
//  3. A town with nowhere for its garbage.  Farmsville with its landfill full: after a month
//     garbage lies on some tiles, the day's step says how many changed, and the city view draws
//     piles on exactly the lawns, yards and fields of one tile there, and on nothing else.  The
//     Query window shows the pile.  With a neighbour taking the garbage the piles are gone a
//     month later.
//  4. The trucks' tables.  The game's producer 15 is the Garbage Truck and 16 the Recycle Truck;
//     the incinerator, the Waste to Energy plant and four of the landfill's eight heap pictures
//     name the first and the recycling center the second.
//  5. Trucks on the streets.  Farmsville's landfill sends garbage trucks out and has them come
//     back: every round is a run of road tiles side by side that begins or ends by a heap, the
//     trucks arrive, none loses the way, and there are as many out as the rule says.  Frankfurt
//     has both kinds, from its incinerators and its recycling centers.  When a landfill is given
//     nothing more to bury its trucks stop coming.  A viewer without a simulation sends
//     them from every such building.
// usage: node checks/checklitter.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
import { City } from '../src/city/city.js';
import { Editor } from '../src/edit/editor.js';
import { Motion } from '../src/motion/motion.js';
import {
  GARBAGE_TRUCKS,
  MOST_TRUCKS,
  RECYCLE_TRUCKS,
  TRUCKS_A_RATE,
  TRUCK_LEAST,
} from '../src/motion/rules.js';
import { queryAt } from '../src/query/query.js';
import { Scene } from '../src/render/scene.js';
import {
  INCINERATOR,
  LITTER_FLAG,
  RECYCLER,
  WASTE_TO_ENERGY,
} from '../src/sim/utilities/garbage.js';
import { LANDFILL_ZONE, TILE_MOST } from '../src/sim/utilities/landfill.js';
import { Sim } from '../src/sim/sim.js';
import { loadAssets } from './render-node.mjs';
import { cityFiles, must } from './kit.mjs';
const root = process.argv[2] || GAME;
const assets = loadAssets(root);
const files = cityFiles(path.join(root, 'Cities'), /\.(sc3|st3|snr)$/i);
const BLD = 0x57e;
const HEAP_FAM = 12850;
const LITTER_FAM = 12854;
const open = (f) => {
  const city = new City(new Uint8Array(fs.readFileSync(f)));
  assets.use(city.sets);
  return city;
};
const start = (f) => {
  const city = open(f);
  const editor = new Editor(city, assets);
  return { city, editor, sim: new Sim(city, editor, { invented: true, seed: 7 }) };
};
const pick = (word) => files.find((p) => path.basename(p).startsWith(word));
// Runs the clock to the first of the next month; returns that day's result.
const month = (sim) => {
  for (let i = 0; i < 40; i++) {
    const result = sim.step();
    if (result.month) {
      return result;
    }
  }
  throw new Error('no month began in 40 days');
};
// Fills a town's landfill to the brim and takes away the tiles that hold nothing.
const fillLandfill = ({ city, editor, sim }) => {
  for (let y = 0; y < city.N; y++) {
    for (let x = 0; x < city.N; x++) {
      if (city.zoneAt(x, y) === LANDFILL_ZONE) {
        if (sim.heldAt(x, y)) {
          city.setGarbageWord(x, y, 0x8000 | TILE_MOST);
        } else {
          city.setGarbageWord(x, y, 0);
          city.setZone(x, y, 0);
        }
      }
    }
  }
  editor.changes++;
  // the landfill read again from its tiles (garbage-pass.js)
  sim.landfillReread();
};
const vehicleMaker = (id) => {
  const names = assets.occupant(BLD, id).get(0x6c);
  return names ? names[0][2] : 0;
};

// ----- 1. the game's table -----
let piles;
{
  const town = start(pick('Farmsville'));
  const { city } = town;
  piles = assets.states.get('1:1:100:G');
  must(piles && piles.length === 2, 'two pictures for a tile with garbage: ' + piles);
  for (const id of piles) {
    const occupant = assets.occupant(BLD, id);
    const size = occupant && occupant.get(0x66);
    must(
      occupant && occupant.get(0x65)[0] === LITTER_FAM && size[0] === 1 && size[2] === 1,
      "a pile is the game's litter, one tile: " + id,
    );
  }
  const marked = [...assets.states.keys()].filter((key) => key.endsWith(':G'));
  must(marked.length === 23, "the table's lines for garbage: " + marked.length);
  const fillers = city.buildings.filter((b) => assets.isFiller(b.id));
  const small = (b) => (b.w || 1) === 1 && (b.d || 1) === 1;
  let seen = 0;
  for (const kind of [3000, 5000, 8000, 9000]) {
    for (const state of [1, 2, 4]) {
      const lot = fillers.find((b) => small(b) && Math.floor(b.fam / 1000) * 1000 === kind);
      must(!!lot, 'Farmsville has a filler of kind ' + kind);
      const shown = assets.shownAs({ ...lot, st: state }, true);
      must(piles.includes(shown), 'a ' + kind + ' filler in state ' + state + ' shows ' + shown);
      must(
        assets.shownAs({ ...lot, st: state }, false) === assets.shownAs({ ...lot, st: state }),
        'no garbage, no change',
      );
      must(!piles.includes(assets.shownAs({ ...lot, st: state })), 'a clean filler has no pile');
      seen++;
    }
  }
  // both pictures are used, by where the tile is
  const used = new Set(fillers.filter(small).map((b) => assets.shownAs(b, true)));
  must(used.size === 2 && piles.every((id) => used.has(id)), 'both piles appear: ' + [...used]);
  // ruins and larger fillers keep their picture
  const lot = fillers.find(small);
  for (const state of [8, 16]) {
    must(
      assets.shownAs({ ...lot, st: state }, true) ===
        assets.shownAs({ ...lot, st: state, x: lot.x }),
      'a ruin with garbage looks as it did',
    );
  }
  // a larger filler never shows a pile: occupied it keeps its picture, abandoned or being built
  // it has the plain stand-in the table's garbage lines give
  const wide = fillers.find((b) => (b.w || 1) === 2);
  if (wide) {
    must(assets.shownAs({ ...wide, st: 1 }, true) === wide.id, 'four tiles, occupied: no change');
    for (const state of [2, 4]) {
      const shown = assets.shownAs({ ...wide, st: state }, true);
      must(
        assets.states.get(state + ':2:100:G').includes(shown) && !piles.includes(shown),
        'a filler of four tiles in state ' + state + ' shows ' + shown,
      );
    }
  }
  // a building that is no filler never changes
  let plain = 0;
  for (const building of city.buildings) {
    if (!assets.isFiller(building.id)) {
      must(
        assets.shownAs(building, true) === assets.shownAs(building),
        'a building is not litter: ' + building.id,
      );
      plain++;
    }
  }
  console.log(
    'the table: ' + marked.length + ' lines for garbage, piles ' + piles.join(' and ') + ';',
    seen + ' kinds and states of filler show them, ' + plain + ' buildings never do',
  );
}

// ----- 2. the game's files -----
{
  let tiles = 0;
  for (const f of files) {
    const city = open(f);
    for (let y = 0; y < city.N; y++) {
      for (let x = 0; x < city.N; x++) {
        must(!city.litterAt(x, y), path.basename(f) + ' has garbage lying at ' + x + ',' + y);
        tiles++;
      }
    }
    for (const building of city.buildings) {
      must(
        !piles.includes(building.id) && building.fam !== LITTER_FAM,
        path.basename(f) + ' keeps a pile as a building',
      );
    }
  }
  console.log("the game's " + files.length + ' files: no litter on any of ' + tiles + ' tiles');
}

// ----- 3. a town with nowhere for its garbage -----
{
  const town = start(pick('Farmsville'));
  const { city, editor, sim } = town;
  const N = city.N;
  const pileName = assets.occupant(BLD, piles[0]).get(0x64)[0];
  const count = () => {
    const scene = new Scene(city, assets, 2, 0);
    let drawn = 0;
    let due = 0;
    let wrong = 0;
    for (const item of scene.build()) {
      const building = item.ref;
      if (!building) {
        continue;
      }
      const isPile = item.name === pileName;
      const owed =
        assets.isFiller(building.id) &&
        (building.w || 1) === 1 &&
        [1, 2, 4].includes(building.st & 255) &&
        city.litterAt(building.x, building.y);
      drawn += isPile ? 1 : 0;
      due += owed ? 1 : 0;
      wrong += isPile !== owed ? 1 : 0;
    }
    return { drawn, due, wrong };
  };
  const before = count();
  must(before.drawn === 0 && before.due === 0, 'Farmsville as saved has no piles');
  // the litter a step reports comes day by day, as the squares have their turn: summed to the
  // turn of the month
  const steps = () => {
    let litter = 0;
    for (let i = 0; i < 40; i++) {
      const result = sim.step();
      litter += result.litter || 0;
      if (result.month) {
        return litter;
      }
    }
    throw new Error('no month began in 40 days');
  };
  const marked = () =>
    city.buildings.every(
      (b) => !assets.isFiller(b.id) || !!(b.st & LITTER_FLAG) === city.litterAt(b.x, b.y),
    );
  const calm = steps();
  must(calm === 0 && sim.trash.turned === 0, 'a month with room for the garbage: no litter');
  fillLandfill(town);
  steps();
  const litter = steps();
  must(sim.trash.lyingTiles > 10, 'garbage is left in the streets');
  must(litter > 0 && sim.trash.turned > 0, 'the steps say litter appeared: ' + litter);
  let lyingUnder = 0;
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      must(city.litterAt(x, y) === sim.lyingAt(x, y) > 0, 'litter is garbage lying');
      lyingUnder += city.litterAt(x, y) && editor.buildingAt(x, y) ? 1 : 0;
    }
  }
  must(lyingUnder > 10, 'garbage lies on tiles with a building: ' + lyingUnder);
  must(marked(), "the fillers' litter marks follow the garbage lying on them");
  const after = count();
  must(
    after.drawn > 10 && after.drawn === after.due && after.wrong === 0,
    'piles are drawn where they are due: ' + JSON.stringify(after),
  );
  // the Query window shows the pile, under the lawn's own name
  const lot = city.buildings.find(
    (b) => assets.isFiller(b.id) && (b.w || 1) === 1 && city.litterAt(b.x, b.y),
  );
  const answer = queryAt(sim, lot.x, lot.y);
  must(
    piles.includes(answer.picture.id) && answer.building === lot,
    "the Query window's picture of a littered lawn: " + JSON.stringify(answer.picture),
  );
  // a neighbour takes it: the streets are clear within two months, and the steps say so
  must(sim.setDeal('export', true), 'the export deal is made');
  const swept = steps() + steps();
  const clean = count();
  must(
    sim.trash.lyingTiles === 0 && swept > 0 && clean.drawn === 0 && clean.due === 0 && marked(),
    'with the garbage taken away the piles go: ' + JSON.stringify(clean),
  );
  console.log(
    'Farmsville with its landfill full: garbage on ' + lyingUnder + ' tiles with a building,',
    after.drawn + ' lawns, yards and fields drawn as piles; none once a neighbour takes it',
  );
}

// ----- 4. the trucks' tables -----
{
  const town = start(pick('Farmsville'));
  const motion = new Motion(town.city, assets, town.editor, town.sim, { seed: 5 });
  const garbage = motion.maker(true, GARBAGE_TRUCKS);
  const recycle = motion.maker(true, RECYCLE_TRUCKS);
  must(
    garbage && garbage.list.length === 1 && recycle && recycle.list.length === 1,
    'each producer has one vehicle with artwork',
  );
  const [garbageTruck, recycleTruck] = [garbage.list[0][0], recycle.list[0][0]];
  must(garbageTruck === 11506 && recycleTruck === 11507, 'the two trucks');
  const rates = [GARBAGE_TRUCKS, RECYCLE_TRUCKS].map((n) => assets.carMakers.get(n).rate);
  must(Math.abs(rates[0] - 0.05) < 1e-6 && rates[1] === 1, "the producers' rates: " + rates);
  const namers = new Map();
  for (let id = 1; id < 20000; id++) {
    const occupant = assets.occupant(BLD, id);
    const names = occupant && occupant.get(0x6c);
    const maker = names ? names[0][2] : 0;
    if (maker === GARBAGE_TRUCKS || maker === RECYCLE_TRUCKS) {
      const fam = occupant.get(0x65)[0];
      namers.set(fam + ':' + maker, (namers.get(fam + ':' + maker) || 0) + 1);
    }
  }
  must(
    namers.size === 4 &&
      namers.get(INCINERATOR + ':' + GARBAGE_TRUCKS) === 1 &&
      namers.get(WASTE_TO_ENERGY + ':' + GARBAGE_TRUCKS) === 1 &&
      namers.get(RECYCLER + ':' + RECYCLE_TRUCKS) === 1 &&
      namers.get(HEAP_FAM + ':' + GARBAGE_TRUCKS) >= 4,
    'who names the trucks: ' + JSON.stringify([...namers]),
  );
  must(
    vehicleMaker(10055) === GARBAGE_TRUCKS && vehicleMaker(10056) === 0,
    'the two commonest heaps: one names the truck, one does not',
  );
  console.log(
    'the trucks: producer ' + GARBAGE_TRUCKS + ' is vehicle ' + garbageTruck + ' at a rate of',
    rates[0].toFixed(2) +
      ', producer ' +
      RECYCLE_TRUCKS +
      ' is ' +
      recycleTruck +
      ' at ' +
      rates[1],
  );
}

// ----- 5. trucks on the streets -----
// Runs a city's streets for so many seconds and looks at every truck that appears.
const drive = (motion, seconds) => {
  const N = motion.N;
  const sites = new Set(motion.fleets.flatMap((fleet) => fleet.sites.map((site) => site.at)));
  const out = { seen: 0, arrived: 0, strayed: 0, byKind: {}, most: {} };
  const known = new Set();
  for (let i = 0; i < seconds * 10; i++) {
    motion.tick(0.1);
    const now = {};
    for (const car of motion.cars) {
      if (!car.truck) {
        continue;
      }
      now[car.truck] = (now[car.truck] || 0) + 1;
      if (!known.has(car)) {
        known.add(car);
        out.seen++;
        out.byKind[car.art] = (out.byKind[car.art] || 0) + 1;
        const route = car.route;
        must(route && route.length >= TRUCK_LEAST, 'a round is long enough to see');
        must(
          sites.has(route[0]) || sites.has(route[route.length - 1]),
          'a round begins or ends by a garbage building',
        );
        for (let j = 0; j < route.length; j++) {
          must(motion.carNet[route[j]], 'a round keeps to the roads');
          if (j) {
            const dx = Math.abs((route[j] % N) - (route[j - 1] % N));
            const dy = Math.abs(Math.floor(route[j] / N) - Math.floor(route[j - 1] / N));
            must(dx + dy === 1, 'a round goes from tile to the tile beside it');
          }
        }
        car.fate = 0;
      }
      if (!car.fate && !car.route) {
        car.fate = 1;
        out.strayed++;
      } else if (!car.fate && car.last) {
        car.fate = 2;
        out.arrived++;
      }
    }
    for (const kind in now) {
      out.most[kind] = Math.max(out.most[kind] || 0, now[kind]);
      must(now[kind] === motion.truckCount[kind], 'the count of trucks out is kept');
    }
  }
  return out;
};
const wanted = (fleet) =>
  Math.min(MOST_TRUCKS, Math.max(1, Math.round(fleet.sites.total * TRUCKS_A_RATE)));
{
  // Farmsville: a landfill
  const town = start(pick('Farmsville'));
  const { city, editor, sim } = town;
  const motion = new Motion(city, assets, editor, sim, { seed: 5 });
  must(
    motion.fleets.length === 1 && motion.fleets[0].maker === GARBAGE_TRUCKS,
    'Farmsville has garbage trucks only',
  );
  const fleet = motion.fleets[0];
  const heaps = city.buildings.filter(
    (b) => b.fam === HEAP_FAM && vehicleMaker(b.id) === GARBAGE_TRUCKS,
  );
  must(
    fleet.sites.length > 0 && fleet.sites.length <= heaps.length,
    'its trucks work from heaps: ' + fleet.sites.length + ' of ' + heaps.length,
  );
  must(
    Math.abs(fleet.sites.total - 0.05 * fleet.sites.length) < 1e-6 && fleet.want === wanted(fleet),
    'how many trucks: ' + fleet.want,
  );
  must((motion.truckCount[GARBAGE_TRUCKS] || 0) === fleet.want, 'they are out from the start');
  const fared = drive(motion, 300);
  must(
    fared.seen >= 2 && fared.arrived >= 1 && fared.strayed === 0,
    "Farmsville's trucks arrive: " + JSON.stringify(fared),
  );
  must(
    fared.most[GARBAGE_TRUCKS] === fleet.want && Object.keys(fared.byKind).join() === '11506',
    'never more than wanted, and all garbage trucks: ' + JSON.stringify(fared),
  );
  // nothing to bury (for the test, the town's buildings make no garbage): the trucks stop coming
  sim.tuning.trash = new Map();
  month(sim);
  must(sim.trash.made === 0 && sim.trash.buried === 0, 'a town that makes nothing buries nothing');
  must(motion.fleets.length === 1, 'the streets have not looked yet');
  motion.tick(0.1);
  must(motion.fleets.length === 0, 'no trucks work from a landfill that takes nothing');
  for (let i = 0; i < 3000; i++) {
    motion.tick(0.1);
  }
  must(!motion.cars.some((car) => car.truck), 'the trucks that were out have gone');
  // without a simulation every heap that names the truck and is by a road counts
  const bare = new Motion(city, assets, editor, null, { seed: 5 });
  must(
    bare.fleets.length === 1 && bare.fleets[0].sites.length >= fleet.sites.length,
    'with no simulation the heaps send trucks out all the same',
  );
  console.log(
    'Farmsville: ' + fleet.sites.length + ' heaps send ' + fleet.want + ' garbage truck out;',
    fared.seen + ' drove in five minutes, ' + fared.arrived + ' arrived, none lost; none once',
    'nothing is buried',
  );
}
{
  // Frankfurt: incinerators and recycling centers
  const { city, editor, sim } = start(pick('Frankfurt'));
  const motion = new Motion(city, assets, editor, sim, { seed: 5 });
  const [garbage, recycle] = [GARBAGE_TRUCKS, RECYCLE_TRUCKS].map((maker) =>
    motion.fleets.find((fleet) => fleet.maker === maker),
  );
  must(garbage && recycle && motion.fleets.length === 2, 'Frankfurt has both kinds of truck');
  const burning = city.buildings.filter((b) => b.fam === INCINERATOR && sim.carted(b) > 0);
  const working = city.buildings.filter((b) => b.fam === RECYCLER && sim.carted(b) > 0);
  must(
    garbage.sites.length === burning.length && recycle.sites.length === working.length,
    'one place for each incinerator that burned and each center that recycled',
  );
  must(garbage.want === wanted(garbage) && recycle.want === wanted(recycle), 'how many of each');
  must(recycle.want > garbage.want, 'more recycling trucks than garbage trucks, by the rates');
  const fared = drive(motion, 90);
  must(
    fared.byKind[11506] >= 1 && fared.byKind[11507] >= recycle.want,
    'both kinds drive: ' + JSON.stringify(fared),
  );
  must(
    fared.arrived >= 5 && fared.strayed * 10 <= fared.seen,
    "Frankfurt's trucks arrive: " + JSON.stringify(fared),
  );
  must(
    fared.most[GARBAGE_TRUCKS] <= garbage.want && fared.most[RECYCLE_TRUCKS] <= recycle.want,
    'never more than wanted',
  );
  console.log(
    'Frankfurt: ' + garbage.sites.length + ' incinerators send ' + garbage.want + ' garbage',
    'truck, ' + recycle.sites.length + ' recycling centers ' + recycle.want + ' trucks;',
    fared.seen +
      ' drove in ninety seconds, ' +
      fared.arrived +
      ' arrived, ' +
      fared.strayed +
      ' lost',
  );
}
console.log('litter and garbage trucks: all checks passed');
