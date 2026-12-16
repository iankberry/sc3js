// Checks road wear and the transport departments' upkeep (sim/transport/road-wear.js) without a
// browser (docs/systems/ROAD-WEAR-NOTES.md).
//  1. The settings: STTraffic.ini's wear, mending, worn step cost, MaxEfficiencyRoads and the
//     monthly cost of a tile of road, highway, rail and subway.
//  2. A saved city: Sacramento keeps the game's three worn pieces, which the Query window calls
//     "Road Needing Repair", the trips see as worn and the view has pictures for.
//  3. The month: nothing changes at 100%; with no money the worn share grows by at most ten points
//     a month and only plain straight and diagonal road wears, to the game's pieces; at 50% by at
//     most five; above 100% it is mended back to the plain pieces.
//  4. A tile worn in the month is worn for the trips at once (a step on to it costs 32 more).
//  5. The budget: the road and mass transit lines are the game's figures a tile, at the funding.
//  6. The clock: a month with no road money reports worn tiles, a save keeps them.
// usage: node checks/checkroadwear.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { dayOf } from '../src/city/calendar.js';
import { City } from '../src/city/city.js';
import { Editor } from '../src/edit/editor.js';
import {
  NET_TYP,
  PLAIN_DIAGONAL,
  PLAIN_STRAIGHT,
  WORN_DIAGONAL,
  WORN_HI,
  WORN_PIECES,
  WORN_STRAIGHT,
} from '../src/edit/tables.js';
import { queryAt } from '../src/query/query.js';
import { Sim } from '../src/sim/sim.js';
import { WORN_TILE } from '../src/sim/transport/traffic.js';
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
const open = (word, opts = {}) => {
  const f = fs.readdirSync(path.join(root, 'Cities')).find((name) => name.startsWith(word));
  const city = new City(new Uint8Array(fs.readFileSync(path.join(root, 'Cities', f))));
  assets.use(city.sets);
  const editor = new Editor(city, assets);
  editor.free = true;
  const sim = new Sim(city, editor, { seed: 5, invented: true, disasters: false, ...opts });
  return { city, editor, sim };
};
// the worn pieces of a city, and the id each tile had
const wornOf = (city) => city.nets[0].filter((piece) => WORN_PIECES.has(piece.id));
const idsOf = (city) =>
  new Map(city.nets[0].map((piece) => [piece.y * city.N + piece.x, piece.id]));

// 1. the settings
{
  const { sim } = open('Farmsville');
  const roads = sim.trafficSettings.roads;
  check(
    roads.wear === 0.1 && roads.mend === 0.05 && roads.worn === 32 && roads.most === 120,
    'STTraffic.ini: wear 0.1 and mending 0.05 a month, 32 a worn step, roads work up to 120%',
  );
  const u = roads.upkeep;
  check(
    u.road === 0.02 && u.highway === 0.3 && u.rail === 0.01 && u.subway === 0.2,
    'a month a tile: road $0.02, highway $0.30, rail $0.01, subway $0.20',
  );
}

// 2. a saved city
{
  const { city, sim } = open('Sacramento');
  const worn = wornOf(city);
  check(
    worn.length === 3 && worn.every((piece) => piece.hi === WORN_HI),
    'Sacramento keeps three worn pieces, each with 0x800 in its high word',
  );
  const tiles = sim.roadTiles();
  check(tiles.worn === 3 && tiles.roads > 7000, 'of ' + tiles.roads + ' road tiles');
  check(
    worn.every((piece) => queryAt(sim, piece.x, piece.y).name === 'Road Needing Repair'),
    'the Query window calls each "Road Needing Repair"',
  );
  const net = sim.network();
  check(
    worn.every((piece) => net.flags[piece.y * city.N + piece.x] & WORN_TILE),
    'the trips see them as worn',
  );
  check(
    [...WORN_PIECES].every((id) => assets.occupant(NET_TYP, id)),
    'the game has a picture for each worn piece',
  );
}

// 3. the month
{
  const { city, sim } = open('Farmsville');
  const before = idsOf(city);
  for (let m = 0; m < 12; m++) {
    sim.roadsMonth();
  }
  check(wornOf(city).length === 0, 'at 100% nothing wears in a year');
  sim.funding.roads = 0;
  let share = 0;
  let most = 0;
  let rightPieces = true;
  for (let m = 0; m < 12; m++) {
    sim.roadsMonth();
    const now = sim.wornShare();
    most = Math.max(most, now - share);
    share = now;
    for (const piece of city.nets[0]) {
      const was = before.get(piece.y * city.N + piece.x);
      if (piece.id !== was) {
        rightPieces =
          rightPieces &&
          piece.hi === WORN_HI &&
          ((was === PLAIN_STRAIGHT && WORN_STRAIGHT.includes(piece.id)) ||
            (was === PLAIN_DIAGONAL && piece.id === WORN_DIAGONAL));
      }
    }
  }
  check(
    share > 0.3 && most <= 0.1 + 1e-9,
    'no money: ' + Math.round(share * 100) + '% worn in a year, at most 10 points a month',
  );
  check(rightPieces, 'only plain straight and diagonal road wears, to the game pieces');
  const kinds = new Set(wornOf(city).map((piece) => piece.id));
  check(
    WORN_STRAIGHT.every((id) => kinds.has(id)),
    'the three straight pieces are picked at random',
  );
  sim.funding.roads = 120;
  let months = 0;
  while (wornOf(city).length && months < 24) {
    sim.roadsMonth();
    months++;
  }
  const back = city.nets[0].every((piece) => piece.id === before.get(piece.y * city.N + piece.x));
  check(
    back && city.nets[0].every((piece) => piece.hi !== WORN_HI),
    '120%: mended back to the plain pieces in ' + months + ' months',
  );
  const half = open('Farmsville').sim;
  half.funding.roads = 50;
  half.roadsMonth();
  const first = half.wornShare();
  check(
    first > 0.03 && first <= 0.05,
    'at 50% the first month wears ' + (first * 100).toFixed(1) + '%',
  );
}

// 4. a worn tile costs a trip more
{
  const { city, sim } = open('Farmsville');
  sim.funding.roads = 0;
  sim.roadsMonth();
  const piece = wornOf(city)[0];
  const k = piece.y * city.N + piece.x;
  const flags = sim.network().flags[k];
  check(!!(flags & WORN_TILE), 'a newly worn tile is worn for the trips');
}

// 5. the budget
{
  const { sim } = open('Berlin');
  // (Berlin's file keeps its roads at 112%)
  sim.funding.roads = 100;
  sim.month(false);
  const due = sim.transportDue();
  const tiles = sim.roadTiles();
  check(
    due.roads === Math.ceil(tiles.roads * 0.02) + Math.ceil(tiles.highways * 0.3) &&
      due.transit === Math.ceil(tiles.rails * 0.01) + Math.ceil(tiles.subway * 0.2),
    'Berlin: roads $' + due.roads + ' and rails and subway $' + due.transit + ' a month at 100%',
  );
  const spent = sim.monthly.spend.roads;
  sim.funding.roads = 50;
  sim.month(false);
  check(
    Math.abs(sim.monthly.spend.roads - spent / 2) < 0.01,
    'the road line follows the funding: $' + spent.toFixed(0) + ' at 100%, half at 50%',
  );
}

// 6. the clock, and a save
{
  const { city, sim } = open('Farmsville');
  sim.funding.roads = 0;
  sim.day = dayOf(1904, 6, 25);
  let reported = 0;
  for (let day = 0; day < 40; day++) {
    const out = sim.step();
    if (out.roads) {
      reported += out.roads.worn;
    }
  }
  const worn = wornOf(city).length;
  check(reported > 0 && reported === worn, "the clock reports the month's " + reported + ' worn');
  const again = new City(city.toFile());
  check(wornOf(again).length === worn, 'and a save keeps them');
}

console.log(failed ? failed + ' FAILED' : 'all passed');
process.exit(failed ? 1 : 0);
