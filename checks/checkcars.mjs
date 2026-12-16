// Exercises the cars of the streets without a browser: the game's vehicle producer as
// src/motion/producer.js has it (docs/systems/STREET-CARS-NOTES.md).
//  1. The figures the game's code holds: 0.008 of the traffic, 200 cars at the most, a tenth of
//     what is short each turn, the quiet road's 40, districts of 32 tiles, two tiles round the
//     view.
//  2. How many.  In three of the game's cities the whole map has 0.008 of the traffic of its road
//     and highway tiles in cars, 200 at the most, and the average is that traffic over the number
//     of those tiles.  Told a part of the city, the cars are kept to it and two tiles round it,
//     as many as its own traffic says; a minute on, none is outside it; told that nothing is
//     looked at there are none, and the trains run on.  In an emergency a fifth.
//  3. Where they come out.  Filling a part of a city with no limit puts 0.008 of each tile's
//     traffic on it; a car that comes out later is on a busy tile far more often than on a quiet
//     one, and never off the roads.
//  4. Where they go.  A car on a road busier than the average is never taken off; on a quieter one
//     it lasts as many stretches as the game's draw gives (the chance worked out here).  At a
//     fork it takes the first way a little more often than the second, always with a traffic of
//     1, half the time with none.
//  5. Which vehicle.  A district's vehicles are the game's general list and the lists of its
//     buildings, each by its producer's rate, worked out here from the game's tables.
//  6. What a page shows.  The box of tiles under a picture holds the tile in the middle of it
//     whichever way the city is turned; further out than cars are drawn, and under the ground,
//     there is none.
// usage: node checks/checkcars.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
import { City } from '../src/city/city.js';
import { Editor } from '../src/edit/editor.js';
import { Motion } from '../src/motion/motion.js';
import {
  ALERT_CARS,
  CARS_A_DENSITY,
  CARS_JOIN,
  CARS_MOST,
  CAR_DISTRICT,
  CAR_QUIET,
  GENERAL_CARS,
  VIEW_MARGIN,
} from '../src/motion/rules.js';
import { Scene } from '../src/render/scene.js';
import { Sim } from '../src/sim/sim.js';
import { loadAssets } from './render-node.mjs';
import { cityFiles, must } from './kit.mjs';
const root = process.argv[2] || GAME;
const assets = loadAssets(root);
const files = cityFiles(path.join(root, 'Cities'), /\.(sc3|st3|snr)$/i);
const start = (word, opts = {}) => {
  const f = files.find((p) => path.basename(p).startsWith(word));
  must(f, 'no city named ' + word + ' under ' + root);
  const city = new City(new Uint8Array(fs.readFileSync(f)));
  assets.use(city.sets);
  const editor = new Editor(city, assets);
  const sim = new Sim(city, editor, { invented: true, seed: 7 });
  const motion = new Motion(city, assets, editor, sim, { seed: 5, ...opts });
  return { city, editor, sim, motion, N: city.N };
};
// the traffic of a tile cars drive on, worked out here from the simulation's planes
const trafficOf = (motion, sim, k) =>
  motion.carNet[k] ? Math.max(motion.road[k] ? sim.jam.shown[0][k] : 0, sim.jam.shown[1][k]) : 0;
// the traffic added up and the number of tiles cars drive on, in a box of tiles
const count = (motion, sim, N, x0, y0, x1, y1) => {
  let sum = 0;
  let cells = 0;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (motion.carNet[y * N + x]) {
        sum += trafficOf(motion, sim, y * N + x);
        cells++;
      }
    }
  }
  return { sum, cells };
};
const produced = (motion) => motion.cars.filter((car) => car.prod && !car.last);
const out = {};

// ----- 1. the figures -----
must(
  CARS_A_DENSITY === 0.008 &&
    CARS_MOST === 200 &&
    CARS_JOIN === 0.1 &&
    CAR_QUIET === 40 &&
    CAR_DISTRICT === 32 &&
    VIEW_MARGIN === 2 &&
    ALERT_CARS === 0.2 &&
    GENERAL_CARS === 1,
  "the producer's figures are not the game's",
);

// ----- 2. how many -----
out.cities = {};
for (const word of ['Farmsville', 'Madison', 'Madrid']) {
  const { sim, motion, N } = start(word);
  const all = count(motion, sim, N, 0, 0, N - 1, N - 1);
  must(
    all.cells > 500 &&
      motion.wantCars === Math.min(CARS_MOST, Math.floor(all.sum * CARS_A_DENSITY)) &&
      motion.meanDensity === Math.floor(all.sum / all.cells),
    word + ': not the cars the traffic says: ' + motion.wantCars + ', ' + motion.meanDensity,
  );
  const first = produced(motion).length;
  must(
    first >= motion.wantCars * 0.9 && first <= motion.wantCars + 1,
    word + ': the streets do not start with their cars: ' + first + ' of ' + motion.wantCars,
  );
  must(
    motion.cars.every((car) => !car.prod || (motion.carNet[car.k] === car.g && !car.route)),
    word + ': a car off the roads, or on a trip',
  );
  // the busiest part of the city, 24 tiles square
  let best = -1;
  let bx = 0;
  let by = 0;
  for (let y = 0; y + 24 <= N; y += 8) {
    for (let x = 0; x + 24 <= N; x += 8) {
      const here = count(motion, sim, N, x, y, x + 23, y + 23).sum;
      if (here > best) {
        best = here;
        bx = x;
        by = y;
      }
    }
  }
  motion.setView({ x0: bx, y0: by, x1: bx + 23, y1: by + 23 });
  const rect = {
    x0: Math.max(0, bx - VIEW_MARGIN),
    y0: Math.max(0, by - VIEW_MARGIN),
    x1: Math.min(N - 1, bx + 23 + VIEW_MARGIN),
    y1: Math.min(N - 1, by + 23 + VIEW_MARGIN),
  };
  const inside = (car) => {
    const x = car.k % N;
    const y = (car.k - x) / N;
    return x >= rect.x0 && x <= rect.x1 && y >= rect.y0 && y <= rect.y1;
  };
  const part = count(motion, sim, N, rect.x0, rect.y0, rect.x1, rect.y1);
  const want = Math.min(CARS_MOST, Math.floor(part.sum * CARS_A_DENSITY));
  must(
    JSON.stringify(motion.simRect) === JSON.stringify(rect) &&
      motion.wantCars === want &&
      want > 10 &&
      motion.meanDensity === Math.floor(part.sum / part.cells),
    word + ': not the cars of the part looked at: ' + motion.wantCars + ' for ' + want,
  );
  // The cars outside it are gone at once.  A part that has grown on no side is not filled (the
  // game fills for a new strip of tiles only): the producer brings what is short, a tenth of it
  // each turn.
  must(produced(motion).every(inside), word + ': cars outside the part looked at');
  for (let i = 0; i < 90; i++) {
    motion.tick(1 / 30);
  }
  must(
    produced(motion).length >= want * 0.8,
    word + ': too few cars in the part looked at: ' + produced(motion).length + ' of ' + want,
  );
  const others = motion.cars.length - produced(motion).length;
  let most = 0;
  let least = Infinity;
  let born = 0;
  const seen = new Set(motion.cars);
  for (let i = 0; i < 60 * 30; i++) {
    motion.tick(1 / 30);
    for (const car of motion.cars) {
      if (car.prod) {
        must(inside(car), word + ': a car drove out of the part looked at');
        if (!seen.has(car)) {
          seen.add(car);
          born++;
        }
      }
    }
    if (i > 150) {
      most = Math.max(most, produced(motion).length);
      least = Math.min(least, produced(motion).length);
    }
  }
  must(
    most <= motion.wantCars + 1 && least >= motion.wantCars * 0.8 && born > 5,
    word + ': the cars are not kept at their number: ' + least + ' to ' + most + ', ' + born,
  );
  // an emergency: a fifth
  motion.rescueOn = true;
  must(
    motion.carGoal() === Math.floor(motion.wantCars * ALERT_CARS),
    word + ': not a fifth of the cars in an emergency',
  );
  motion.rescueOn = false;
  // nothing looked at: no cars, and the rest runs on
  motion.setView(null);
  must(
    !motion.cars.some((car) => car.prod) && motion.wantCars === 0 && motion.simRect === null,
    word + ': cars with nothing looked at',
  );
  for (let i = 0; i < 60; i++) {
    motion.tick(1 / 30);
  }
  must(
    !motion.cars.some((car) => car.prod) && (!others || motion.cars.length > 0),
    word + ': cars came out with nothing looked at',
  );
  // the same part again: filled at once
  motion.setView({ x0: bx, y0: by, x1: bx + 23, y1: by + 23 });
  must(
    produced(motion).length >= want * 0.8 && produced(motion).every((car) => car.fade === 1),
    word + ': the part looked at again is not filled at once',
  );
  out.cities[word] = { whole: first, part: want, kept: [least, most], cameOut: born };
}

// ----- 3. where they come out -----
{
  const { sim, motion, N } = start('Madrid', { mostCars: Infinity });
  const all = count(motion, sim, N, 0, 0, N - 1, N - 1);
  const want = Math.floor(all.sum * CARS_A_DENSITY);
  const cars = produced(motion);
  // a car that finds no room on its lane is not put, so a little under
  must(
    motion.wantCars === want && cars.length > want * 0.9 && cars.length <= want + 1,
    'filling with no limit: ' + cars.length + ' cars for ' + want,
  );
  const per = new Float64Array(N * N);
  for (const car of cars) {
    per[car.k]++;
  }
  // by band of traffic: the cars on a tile against 0.008 of its traffic
  const bands = [];
  for (let from = 0; from < 256; from += 32) {
    let tiles = 0;
    let got = 0;
    let due = 0;
    for (let k = 0; k < N * N; k++) {
      const d = trafficOf(motion, sim, k);
      if (motion.carNet[k] && d >= from && d < from + 32) {
        tiles++;
        got += per[k];
        due += d * CARS_A_DENSITY;
      }
    }
    if (tiles > 200) {
      must(
        Math.abs(got - due) <= Math.max(12, due * 0.2),
        'tiles with traffic from ' + from + ': ' + got + ' cars for ' + due.toFixed(1),
      );
      bands.push([from, tiles, got, +due.toFixed(1)]);
    }
  }
  must(bands.length >= 4, 'too few bands of traffic to tell: ' + bands.length);
  // cars that come out one at a time: a tile as busy as the average always takes one, a quieter
  // one as often as it is busy
  motion.cars.length = 0;
  motion.lanes = new Map();
  motion.alive = 0;
  const mean = motion.meanDensity;
  let busy = 0;
  let quiet = 0;
  let busyTiles = 0;
  let quietTiles = 0;
  for (let k = 0; k < N * N; k++) {
    if (motion.carNet[k]) {
      const d = trafficOf(motion, sim, k);
      if (d >= mean) {
        busyTiles++;
      } else if (d * 4 < mean) {
        quietTiles++;
      }
    }
  }
  for (let i = 0; i < 4000; i++) {
    motion.alive = 0;
    must(motion.putOne(true), 'no car came out');
    const car = motion.cars[motion.cars.length - 1];
    must(motion.carNet[car.k] === car.g && car.prod && car.fade === 0, 'a car out off the roads');
    const d = trafficOf(motion, sim, car.k);
    if (d >= mean) {
      busy++;
    } else if (d * 4 < mean) {
      quiet++;
    }
    if (motion.cars.length > 500) {
      motion.cars.length = 0;
      motion.lanes = new Map();
    }
  }
  const lift = busy / busyTiles / (quiet / quietTiles);
  must(
    busyTiles > 500 && quietTiles > 500 && lift > 4,
    'cars do not come out on the busy roads: ' + lift.toFixed(1) + ' times as often a tile',
  );
  out.fill = { cars: cars.length, for: want, bands, busyAgainstQuiet: +lift.toFixed(1) };
}

// ----- 4. where they go -----
{
  const { sim, motion, N } = start('Madison');
  const mean = motion.meanDensity;
  let quietTile = -1;
  let busyTile = -1;
  for (let k = 0; k < N * N && (quietTile < 0 || busyTile < 0); k++) {
    if (motion.carNet[k]) {
      const d = trafficOf(motion, sim, k);
      if (d < mean && quietTile < 0) {
        quietTile = k;
      } else if (d >= mean && busyTile < 0) {
        busyTile = k;
      }
    }
  }
  must(mean > 0 && quietTile >= 0 && busyTile >= 0, 'no quiet and busy road to try');
  // a busy road: never, and the count starts again
  const car = { k: busyTile, quiet: 7 };
  for (let i = 0; i < 1000; i++) {
    must(!motion.quietGoes(car) && car.quiet === 0, 'a car was taken off a busy road');
  }
  // a quiet road: after n stretches it is still there with the chance of every draw so far,
  // each a number below 40 that is not under the count
  const lasted = new Array(CAR_QUIET + 2).fill(0);
  const TRIES = 40000;
  for (let i = 0; i < TRIES; i++) {
    const one = { k: quietTile, quiet: 0 };
    let n = 0;
    while (!motion.quietGoes(one)) {
      n++;
    }
    must(one.quiet === n + 1 && n < CAR_QUIET, 'the count of quiet stretches is off');
    lasted[n]++;
  }
  let still = 1;
  let meanLasted = 0;
  for (let n = 0; n < CAR_QUIET; n++) {
    // goes at the end of stretch n + 1 with chance (n + 1) / 40
    const goes = still * ((n + 1) / CAR_QUIET);
    must(
      Math.abs(lasted[n] / TRIES - goes) < 0.01,
      'after ' + n + ' quiet stretches: ' + lasted[n] / TRIES + ' against ' + goes.toFixed(4),
    );
    meanLasted += n * goes;
    still -= goes;
  }
  // a fork
  const share = (d, ways = 2) => {
    const shown = sim.jam.shown[0][busyTile];
    sim.jam.shown[0][busyTile] = d;
    const options = Array.from({ length: ways }, (unused, i) => i);
    let firsts = 0;
    for (let i = 0; i < 20000; i++) {
      if (motion.wayByTraffic(options, busyTile) === 0) {
        firsts++;
      }
    }
    sim.jam.shown[0][busyTile] = shown;
    return firsts / 20000;
  };
  must(motion.road[busyTile], 'the busy tile should be a road');
  const forks = [share(0), share(1), share(2), share(100), share(2, 3)];
  must(
    Math.abs(forks[0] - 0.5) < 0.02 &&
      forks[1] === 1 &&
      Math.abs(forks[2] - 0.75) < 0.02 &&
      Math.abs(forks[3] - 101 / 200) < 0.02 &&
      Math.abs(forks[4] - 0.5) < 0.02,
    'the way taken at a fork: ' + forks,
  );
  must(
    motion.wayByTraffic([], busyTile) === null && motion.wayByTraffic(['a'], busyTile) === 'a',
    'one way or none at a fork',
  );
  out.goes = { quietStretches: +meanLasted.toFixed(2), forks };
}

// ----- 5. which vehicle -----
{
  const { city, motion, N } = start('Madison');
  const across = Math.ceil(N / CAR_DISTRICT);
  // worked out here from the game's tables: every building's producer by district
  const makers = new Map();
  for (const building of city.buildings) {
    const occupant = assets.occupant(building.typ, building.id);
    const named = occupant && occupant.get(0x6c);
    if (named && named[0][2]) {
      const district =
        Math.floor(building.y / CAR_DISTRICT) * across + Math.floor(building.x / CAR_DISTRICT);
      const list = makers.get(district) || [];
      list.push(named[0][2]);
      makers.set(district, list);
    }
  }
  must(makers.size > 4, 'too few districts with buildings that name vehicles: ' + makers.size);
  const hasArt = (type) => {
    const id = assets.vehicles.get(type);
    const occupant = id && assets.occupant(0x57e, id);
    const key = occupant && occupant.get(0x67);
    const table = key && assets.spriteTable(key[0]);
    return table && table.entries.length >= 144;
  };
  let districts = 0;
  let own = 0;
  for (let district = 0; district < across * across; district++) {
    const weights = new Map();
    for (const number of [GENERAL_CARS, ...(makers.get(district) || [])]) {
      const maker = assets.carMakers.get(number);
      for (const [type, weight] of maker ? maker.list : []) {
        if (weight && hasArt(type)) {
          weights.set(type, (weights.get(type) || 0) + weight * maker.rate);
        }
      }
    }
    const total = [...weights.values()].reduce((a, b) => a + b, 0);
    const k = Math.floor(district / across) * CAR_DISTRICT * N + (district % across) * CAR_DISTRICT;
    const mix = motion.districtMix(k);
    must(mix && Math.abs(mix.total - total) < 1e-6 * total, 'district ' + district + ': the sum');
    let before = 0;
    for (const [id, upTo, type] of mix.list) {
      must(
        assets.vehicles.get(type) === id && Math.abs(upTo - before - weights.get(type)) < 1e-6,
        'district ' + district + ': the weight of vehicle ' + type,
      );
      before = upTo;
    }
    must(mix.list.length === weights.size, 'district ' + district + ': a vehicle left out');
    districts++;
    if (makers.has(district)) {
      own++;
    }
  }
  // the general list is in every district, and a district's cars are drawn by those weights
  const general = assets.carMakers.get(GENERAL_CARS);
  must(general && general.list.length >= 10, "the game's general list of vehicles is missing");
  const [district] = [...makers.keys()];
  const at = Math.floor(district / across) * CAR_DISTRICT * N + (district % across) * CAR_DISTRICT;
  const mix = motion.districtMix(at);
  const drawn = new Map();
  for (let i = 0; i < 30000; i++) {
    const choice = motion.vehicleFor(at);
    drawn.set(choice[2], (drawn.get(choice[2]) || 0) + 1);
  }
  let before = 0;
  for (const [, upTo, type] of mix.list) {
    const share = (upTo - before) / mix.total;
    must(
      Math.abs((drawn.get(type) || 0) / 30000 - share) < 0.012,
      'vehicle ' + type + ' drawn ' + (drawn.get(type) || 0) + ' times in 30000 for ' + share,
    );
    before = upTo;
  }
  out.vehicles = { districts, withBuildings: own, generalRate: general.rate };
}

// ----- 6. what a page shows -----
{
  const { city, motion, N } = start('Farmsville');
  const boxes = [];
  for (let rot = 0; rot < 4; rot++) {
    for (const zoom of [2, 3, 4]) {
      const scene = new Scene(city, assets, zoom, rot, {});
      for (const [x, y] of [
        [N >> 1, N >> 1],
        [20, 30],
        [N - 12, 40],
      ]) {
        const [sx, sy] = scene.tileToScreen(x, y);
        motion.lookAt(scene, sx - 400, sy - 300, sx + 400, sy + 300);
        const rect = motion.simRect;
        must(
          rect && x >= rect.x0 && x <= rect.x1 && y >= rect.y0 && y <= rect.y1,
          'the tile in the middle of the picture is not in the box: ' + [rot, zoom, x, y],
        );
        // the box is the picture's, not the map's: at the closest zoom a window of 800 by 600
        // shows some 12 tiles across and 19 down
        if (zoom === 4 && x === N >> 1) {
          const size = [rect.x1 - rect.x0 + 1, rect.y1 - rect.y0 + 1];
          must(
            size[0] >= 30 && size[0] <= 60 && size[1] >= 30 && size[1] <= 60,
            'the box of a small window at the closest zoom: ' + size,
          );
          boxes.push(size);
        }
        must(
          motion.cars.every((car) => !car.prod || motion.inRect(car.k)),
          'cars outside the box',
        );
      }
    }
    // further out than cars are drawn, and under the ground: none
    for (const [zoom, options] of [
      [1, {}],
      [0, {}],
      [4, { underground: true }],
    ]) {
      const scene = new Scene(city, assets, zoom, rot, options);
      motion.lookAt(scene, 0, 0, 800, 600);
      must(
        motion.simRect === null && !motion.cars.some((car) => car.prod),
        'cars where none are drawn: zoom ' + zoom,
      );
    }
  }
  // a page that draws cars at the closest zoom only (the game's Preferences)
  motion.drawnFrom = { cars: 4, people: 4 };
  const scene = new Scene(city, assets, 3, 0, {});
  motion.lookAt(scene, 0, 0, 800, 600);
  must(motion.simRect === null, 'cars at a zoom the page does not draw them at');
  out.boxes = boxes;
}
console.log(JSON.stringify(out));
console.log('ok: the cars of the streets go by the traffic as the game puts them out');
