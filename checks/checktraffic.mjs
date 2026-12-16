// Exercises traffic without a browser: the trips of src/sim/transport/traffic.js and what follows
// them on the streets (src/motion/trips.js).
//  1. The game's settings (STTraffic.ini) are read, with the figures the notes quote.
//  2. The traffic the game saved.  Every city file holds the planes where the notes say: what the
//     game shows and what stands today, a byte a tile for roads and rails, highways and the subway.
//     Today is never less than what is shown and the difference is always a whole number of trips
//     (a multiple of 3, the game's TripDensityAdder) unless today stands at the most, 255; nothing
//     shown is over 255 x 0.8; a starter town has none.
//  3. The rule held against those planes.  Every city with traffic is emptied of it and run for a
//     year of trips, every building on each Monday of a month's first four weeks.  The average traffic on its road tiles must
//     come to about what the game saved (the middle city within a fifth, two cities in three
//     within 0.6 to 1.7 times), tile for tile it must go with the game's (correlation), and the
//     subway must be used about as much as the game's where there is one.  A train may leave
//     every tile of railway, bridges and slopes among them.  The table is printed.
//  4. The walk itself, on a ring road laid on empty land with one home and one factory.  A trip
//     takes the busier way round, and the other way once the first is at the game's annoyance
//     level; it costs what the game's base figures and divisors make it; counted, it adds the
//     game's 3 a tile of the building to every tile it drove (twice where it passed twice: the
//     game's walk may come back over the first tile it took) and nothing anywhere else; the
//     month's end keeps three quarters.  With a bus stop by the home a trip that may ride boards
//     there, adds nothing to the road it rides, pays the bus fare a tile and is counted at the
//     stop.  A trip only goes where the lanes go: every step leaves its tile by a side a lane
//     leaves it by, never across to a road that lies beside it without joining.
//  5. A starter town run for two years gets traffic, only on its roads and rails; the same seed
//     gives the same traffic; saved and read again, the file holds it.  The fares are in the books.
//  6. The streets.  In three of the game's cities two minutes are run.  The cars are the game's
//     own, on no trip (src/motion/producer.js): 0.008 of the traffic of the roads and highways
//     added up, 200 at the most, and more of them where there is more traffic.  Five buses and
//     trains in six that set out on a trip come to its end on the game's lanes; a train is on the
//     rails, a locomotive first and every unit on a railway's lane, made up as one of the game's
//     own lists; where there are bus stops there are buses, of the kinds the game's bus stop
//     names, and they stand at stops.  With no simulation the cars go by the traffic the city's
//     file holds.
//  7. The Query window says how busy a road and a railway are and how many use a station.
//  8. It says so in the game's words at the game's bounds, one row a tile, and a stop's or a
//     station's passengers are the game's figure (Madrid).
// usage: node checks/checktraffic.mjs [game folder]   (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
import { dateOf, dayOf } from '../src/city/calendar.js';
import { City } from '../src/city/city.js';
import { Editor } from '../src/edit/editor.js';
import { Motion } from '../src/motion/motion.js';
import { CARS_A_DENSITY, CARS_MOST, IN_TUBE, RAIL_TRAINS } from '../src/motion/rules.js';

// the game's producer of vehicles that its bus stop names (VCLPROD.IXF)
const BUS_STOP_CARS = 18;
import { queryAt } from '../src/query/query.js';
import { kindOfFam, tripDay, tripWeek } from '../src/sim/rules.js';
import { Sim, income } from '../src/sim/sim.js';
import {
  AT_BUS_STOP,
  BY_BUS,
  BY_CAR,
  EXIT_TILE,
  HIGHWAY_TILE,
  RAIL_TILE,
  ROAD_TILE,
  STATION_TILE,
  SUBWAY_TILE,
  readTraffic,
} from '../src/sim/transport/traffic.js';
import { loadAssets } from './render-node.mjs';
import { cityFiles, must } from './kit.mjs';
const root = process.argv[2] || GAME;
const assets = loadAssets(root);
const files = cityFiles(path.join(root, 'Cities'));
const open = (f) => {
  const city = new City(new Uint8Array(fs.readFileSync(f)));
  assets.use(city.sets);
  return city;
};
const sum = (plane) => {
  let total = 0;
  for (const v of plane) {
    total += v;
  }
  return total;
};
const middle = (list) => list.slice().sort((a, b) => a - b)[list.length >> 1];
const out = {};

// ----- 1. the settings -----
const settings = readTraffic(assets);
must(settings.ok, "the game's traffic settings (STTraffic.ini in Apps/Sys/SYS.PAK) were not found");
must(
  settings.cost.road === 4 &&
    settings.cost.highway === 2 &&
    settings.cost.busStop === 8 &&
    settings.divisor.road === 25 &&
    settings.reach.r === 4 &&
    settings.reach.c === 3 &&
    settings.reach.i === 5 &&
    settings.adder === 3 &&
    settings.keep === 75 &&
    settings.annoyance === 165 &&
    settings.tripShare === 20 &&
    settings.transitChance === 60 &&
    settings.bound.r[0] === 10 &&
    settings.bound.c[1] === 80,
  'the traffic settings are not the ones the notes quote: ' + JSON.stringify(settings),
);

// ----- 2. the planes in the files -----
let withPlanes = 0;
let withTraffic = 0;
for (const f of files) {
  const city = open(f);
  const planes = city.trafficPlanes();
  if (!planes) {
    must(/\.sct$/i.test(f), path.basename(f) + ' has no traffic planes');
    continue;
  }
  withPlanes++;
  const size = city.N * city.N;
  let any = false;
  for (let p = 0; p < 3; p++) {
    const shown = planes.shown[p];
    const today = planes.today[p];
    must(shown.length === size && today.length === size, 'a traffic plane of the wrong size');
    for (let k = 0; k < size; k++) {
      const more = today[k] - shown[k];
      must(
        more >= 0 && (more % 3 === 0 || today[k] === 255),
        path.basename(f) + ": today's traffic is not what is shown plus whole trips: " + more,
      );
      must(shown[k] <= 204, path.basename(f) + ' shows traffic over 255 x 0.8: ' + shown[k]);
      any = any || shown[k] > 0;
    }
  }
  must(!(any && /\.st3$/i.test(f)), 'a starter town with traffic: ' + path.basename(f));
  if (any) {
    withTraffic++;
  }
}
must(
  withPlanes >= 20 && withTraffic >= 10,
  'too few files with traffic planes: ' + withPlanes + ', ' + withTraffic + ' with traffic',
);
out.files = { withPlanes, withTraffic };

// ----- 3. the rule against the game's planes -----
const table = [];
for (const f of files) {
  if (!/\.(sc3|snr)$/i.test(f)) {
    continue;
  }
  const city = open(f);
  const sim = new Sim(city, new Editor(city, assets), { invented: true, seed: 5 });
  const N = sim.N;
  const game = sim.jam.shown.map((plane) => plane.slice());
  const net = sim.network();
  if (net.count.road < 400 || sum(game[0]) < 1000) {
    continue;
  }
  // the traffic the simulation starts with is the file's, tile for tile
  const saved = city.trafficPlanes();
  for (let n = 0; n < 200; n++) {
    const x = (n * 7919) % N;
    const y = (n * 104729) % N;
    must(
      sim.trafficAt(x, y) === saved.shown[0][(N - 1 - x) * N + y],
      'the traffic of a tile is not the one saved for it',
    );
  }
  // traffic lies on roads, rails and stations, and nowhere else
  let off = 0;
  for (let k = 0; k < N * N; k++) {
    if (game[0][k] && !net.flags[k]) {
      off++;
    }
  }
  must(
    off <= 0.02 * net.count.road,
    path.basename(f) + ": the game's traffic lies off the roads on " + off + ' tiles',
  );
  // a train may leave every tile of railway alone by some side, a bridge's and a slope's too,
  // whose lanes are not at a track's height over the ground
  let shut = 0;
  for (let k = 0; k < N * N; k++) {
    const kinds = net.flags[k] & (RAIL_TILE | ROAD_TILE | HIGHWAY_TILE | STATION_TILE);
    if (kinds === RAIL_TILE && !(net.outs[k] >> 4)) {
      shut++;
    }
  }
  must(shut === 0, path.basename(f) + ': ' + shut + ' tiles of railway no train may leave');
  for (const which of ['shown', 'today']) {
    for (const plane of sim.jam[which]) {
      plane.fill(0);
    }
  }
  let tried = 0;
  let failed = 0;
  const start = dateOf(sim.day);
  for (let month = 0; month < 12; month++) {
    const y = start.y + Math.floor((start.m - 1 + month) / 12);
    const m = ((start.m - 1 + month) % 12) + 1;
    for (let d = 1; d <= 31; d++) {
      if (tripDay(dayOf(y, m, d), d)) {
        sim.commute(tripWeek(d));
      }
    }
    tried += sim.tripTally.tried;
    failed += sim.tripTally.failed;
    sim.trafficMonth();
  }
  let n = 0;
  let sa = 0;
  let sb = 0;
  let saa = 0;
  let sbb = 0;
  let sab = 0;
  for (let k = 0; k < N * N; k++) {
    if (net.flags[k] & ROAD_TILE) {
      const a = game[0][k];
      const b = sim.jam.shown[0][k];
      n++;
      sa += a;
      sb += b;
      saa += a * a;
      sbb += b * b;
      sab += a * b;
    }
  }
  table.push({
    name: path.basename(f),
    roads: n,
    game: +(sa / n).toFixed(1),
    model: +(sb / n).toFixed(1),
    ratio: +(sb / sa).toFixed(2),
    corr: +((n * sab - sa * sb) / Math.sqrt((n * saa - sa * sa) * (n * sbb - sb * sb))).toFixed(2),
    failed: +(failed / tried).toFixed(3),
    subwayGame: sum(game[2]),
    subwayModel: sum(sim.jam.shown[2]),
  });
}
console.log('city                            roads   game  model  ratio  corr  trips failed');
for (const row of table) {
  console.log(
    row.name.padEnd(30),
    String(row.roads).padStart(6),
    String(row.game).padStart(6),
    String(row.model).padStart(6),
    String(row.ratio).padStart(6),
    String(row.corr).padStart(5),
    (row.failed * 100).toFixed(1).padStart(6) + '%',
  );
}
must(table.length >= 15, 'too few cities with traffic to hold the rule against: ' + table.length);
const ratios = table.map((row) => row.ratio);
const near = ratios.filter((r) => r >= 0.6 && r <= 1.7).length;
must(
  middle(ratios) >= 0.9 && middle(ratios) <= 1.12,
  "the middle city's road traffic is not within a tenth or so of the game's: " + middle(ratios),
);
must(
  near >= table.length * 0.9,
  'too few cities come to 0.6 to 1.7 times the traffic the game saved: ' + near,
);
must(
  middle(table.map((row) => row.corr)) >= 0.3,
  "tile for tile the traffic does not go with the game's",
);
must(
  table.every((row) => row.failed < 0.25),
  'in some city a quarter of all trips get nowhere',
);
const tubes = table.filter((row) => row.subwayGame > 20000);
must(tubes.length >= 3, 'too few cities with a subway in use');
must(
  middle(tubes.map((row) => row.subwayModel / row.subwayGame)) > 0.5 &&
    middle(tubes.map((row) => row.subwayModel / row.subwayGame)) < 1.5,
  "the subway is not used about as much as the game's: " +
    JSON.stringify(tubes.map((row) => [row.name, row.subwayGame, row.subwayModel])),
);
out.against = {
  cities: table.length,
  middleRatio: middle(ratios),
  within: near,
  middleCorr: middle(table.map((row) => row.corr)),
  subways: tubes.map((row) => +(row.subwayModel / row.subwayGame).toFixed(2)),
};

// ----- 4. the walk, on a ring road -----
{
  const f =
    files.find((p) => /\.sct$/i.test(p) && /Bonn/.test(p)) || files.find((p) => /\.sct$/i.test(p));
  must(f, 'no terrain file under ' + root);
  const city = open(f);
  const editor = new Editor(city, assets);
  const N = editor.N;
  const free = (x, y) =>
    editor.inside(x, y) &&
    !editor.wet(x, y) &&
    !editor.buildingAt(x, y) &&
    !editor.pieceAt(x, y) &&
    new Set(editor.corners(x, y)).size === 1;
  let X = -1;
  let Y = -1;
  const K = 30;
  find: for (let y = 8; y < N - K - 8; y += 3) {
    for (let x = 8; x < N - K - 8; x += 3) {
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
  must(X >= 0, 'no level ground for a ring road in ' + path.basename(f));
  city.funds = 1e6;
  city.day = dayOf(1950, 1, 2);
  const lay = (kind, x0, y0, x1, y1) => {
    const line = editor.lineTiles(X + x0, Y + y0, X + x1, Y + y1);
    must(editor.layNet(kind, line.tiles, line.alongX).ok, kind + ' refused');
  };
  // the ring: its top side on y = 2, its bottom on y = 14, from x = 6 to x = 18; the home stands
  // west of its left side and the factory east of its right side, each within reach of that side
  // only
  lay('road', 6, 2, 18, 2);
  lay('road', 6, 14, 18, 14);
  lay('road', 6, 2, 6, 14);
  lay('road', 18, 2, 18, 14);
  // a road laid along the bottom of the ring, on the tiles beside it: the two make an avenue from
  // x = 10 to 14, closed by a corner and a T at each end of the new road
  lay('road', 9, 15, 15, 15);
  const pick = (kind) =>
    editor
      .catalogue()
      .find(
        (item) =>
          kindOfFam(item.fam) === kind && item.w === 1 && item.d === 1 && !assets.isFiller(item.id),
      );
  const put = (item, x, y) => {
    must(item && editor.build(item, X + x, Y + y) === null, 'a building was refused');
    return editor.buildingAt(X + x, Y + y);
  };
  const home = put(pick('r'), 4, 8);
  put(pick('i'), 20, 8);
  const sim = new Sim(city, editor, { invented: true, seed: 9 });
  must(sim.ready, 'the simulation is not ready');
  sim.survey();
  const net = sim.network();
  const at = (x, y) => (Y + y) * N + X + x;
  must(
    net.sources.length === 2 && net.count.road >= 45,
    'the ring town was not read as two buildings on a road: ' + JSON.stringify(net.count),
  );
  // a straight piece of road lets a trip off by its two ends only
  must(
    (net.outs[at(12, 2)] & 15) === 5 && (net.outs[at(6, 8)] & 15) === 10,
    'a straight road does not let trips off by its two ends: ' + net.outs[at(12, 2)],
  );
  const today = sim.jam.today[0];
  const none = { rail: false, bus: false, subway: false };
  const tilesOf = (top) => Array.from(sim.tripStack.at.slice(1, top + 1));
  // With more traffic the further up the left side and along the top, a trip goes that way round:
  // at every step it takes the busiest tile beside it.
  for (let y = 2; y <= 7; y++) {
    today[at(6, y)] = 100 + (8 - y) * 4;
  }
  for (let x = 7; x <= 18; x++) {
    today[at(x, 2)] = 124 + (x - 6) * 2;
  }
  let top = sim.trip(home, 'r', 'i', none);
  let tiles = tilesOf(top);
  must(top > 0, 'a trip round the ring got nowhere');
  must(
    tiles.includes(at(12, 2)) && !tiles.includes(at(12, 14)),
    'a trip did not take the busier way round',
  );
  must(
    sim.tripStack.mode.slice(1, top + 1).every((mode) => mode === BY_CAR),
    'a trip that may not ride went by something other than car',
  );
  // what it cost: the game's 4 a tile of road, and the traffic there over 25
  let cost = 0;
  for (const k of tiles) {
    cost += 4 + Math.trunc(today[k] / 25);
  }
  must(
    sim.tripStack.cost[top] === cost,
    'a trip cost ' + sim.tripStack.cost[top] + ', not ' + cost,
  );
  // every step is on to a tile beside the last, by a side the lanes leave it by
  const lawful = (list) => {
    for (let i = 1; i < list.length; i++) {
      const dx = (list[i] % N) - (list[i - 1] % N);
      const dy = Math.floor(list[i] / N) - Math.floor(list[i - 1] / N);
      must(Math.abs(dx) + Math.abs(dy) === 1, 'a trip jumped to a tile not beside the last');
      const out = dx < 0 ? 0 : dy < 0 ? 1 : dx > 0 ? 2 : 3;
      must((net.outs[list[i - 1]] >> out) & 1, 'a trip left a tile by a side with no lane');
    }
  };
  lawful(tiles);
  // counted, it adds 3 to every tile it drove and nothing anywhere else
  const before = today.slice();
  sim.countTrip(top, 3, 10);
  for (let k = 0; k < N * N; k++) {
    must(
      today[k] - before[k] === 3 * tiles.filter((tile) => tile === k).length,
      'a counted trip did not add 3 to the tiles it drove and nothing elsewhere',
    );
  }
  // with the upper left side and the top at the annoyance level and over, a trip goes the other
  // way round
  for (let y = 2; y <= 7; y++) {
    today[at(6, y)] = 165;
  }
  for (let x = 7; x <= 18; x++) {
    today[at(x, 2)] = 200;
  }
  top = sim.trip(home, 'r', 'i', none);
  tiles = tilesOf(top);
  must(
    top > 0 &&
      (tiles.includes(at(12, 14)) || tiles.includes(at(12, 15))) &&
      !tiles.includes(at(12, 2)),
    'a trip did not avoid a road at the annoyance level',
  );
  today.fill(0);
  // The road laid beside the bottom of the ring.  Where its tiles and the ring's lie side by side
  // without joining (the avenue's two halves), no trip steps from the one to the other, however busy
  // it is.
  let unjoined = 0;
  for (let x = 9; x <= 15; x++) {
    today[at(x, 15)] = 150;
    if (!((net.outs[at(x, 14)] >> 3) & 1)) {
      unjoined++;
    }
  }
  for (let n = 0; n < 20; n++) {
    top = sim.trip(home, 'r', 'i', none);
    must(top > 0, 'a trip round the ring got nowhere');
    lawful(tilesOf(top));
  }
  today.fill(0);
  // the month's end keeps three quarters, and that is what is shown
  today[at(12, 14)] = 100;
  sim.trafficMonth();
  must(
    sim.trafficAt(X + 12, Y + 14) === 75 && today[at(12, 14)] === 75,
    "the month's end did not keep three quarters of the traffic",
  );
  today.fill(0);
  sim.trafficMonth();
  // a bus stop by the home: a trip that may ride boards there
  const stop = put(
    editor.catalogue().find((item) => item.fam === 12210),
    5,
    7,
  );
  sim.survey();
  const net2 = sim.network();
  must(
    net2.flags[at(5, 7)] === (STATION_TILE | ROAD_TILE) && net2.count.stops === 1,
    'the bus stop was not read as one',
  );
  top = sim.trip(home, 'r', 'i', { rail: true, bus: true, subway: true });
  const modes = Array.from(sim.tripStack.mode.slice(1, top + 1));
  must(
    top > 1 && modes[0] === AT_BUS_STOP && modes.slice(1).every((mode) => mode === BY_BUS),
    'a trip that may ride did not go by the bus stop: ' + modes.join(' '),
  );
  const road = today.slice();
  const fares = sim.tripTally.fares;
  sim.countTrip(top, 3, 10);
  tiles = tilesOf(top);
  for (let i = 1; i < tiles.length; i++) {
    must(today[tiles[i]] === road[tiles[i]], 'a bus rider added traffic to the road');
  }
  must(
    Math.abs(sim.tripTally.fares - fares - top * settings.fare.bus) < 1e-9,
    'a bus rider did not pay the fare a tile',
  );
  // the month after, the stop's passengers are the people of the building the trip came from
  must(
    Math.abs(sim.trafficMonth() - top * settings.fare.bus) < 1e-9,
    "the month's fares are wrong",
  );
  must(sim.passengersAt(stop) === 10, 'a bus rider was not counted at the stop');
  // with the mass transit department paid nothing, nobody rides
  sim.setFunding('transit', 0);
  sim.tripTally.transit = 0;
  for (let n = 0; n < 40; n++) {
    sim.commute();
  }
  must(sim.tripTally.transit === 0, 'trips rode the bus with mass transit paid nothing');
  must(sim.tripTally.counted > 0, 'forty rounds of trips and none counted');
  // A strike of the transit workers shuts the system down (the longplay's news in 2092: "Striking
  // Transit Workers Shut Down System").  Paid in full again the buses run and are remembered for
  // the street; paid 60% the workers walk out within some months, by the game's chance.
  const riding = () =>
    sim.paths.filter((path) => path.modes.some((mode) => mode > 3 && mode !== 0x80));
  sim.setFunding('transit', 100);
  delete sim.strikes.transit;
  const rounds = () => {
    for (let n = 0; n < 300; n++) {
      sim.commute();
    }
    return sim.tripTally.transit;
  };
  const rode = rounds();
  must(rode > 3 && riding().length > 0, 'paid in full again, nobody rode: ' + rode);
  sim.setFunding('transit', 60);
  must(!sim.striking('transit') && sim.eff('transit') === 60, 'a strike at once at 60%');
  let waited = 0;
  while (!sim.striking('transit') && waited < 400) {
    sim.walkouts();
    waited++;
  }
  must(
    sim.striking('transit') &&
      sim.eff('transit') === 0 &&
      sim.report().strikes.join() === 'transit' &&
      riding().length === 0,
    'the transit workers should walk out at 60% and no remembered trip ride: ' + waited,
  );
  sim.tripTally.transit = 0;
  const counted = sim.tripTally.counted;
  must(
    rounds() === 0 && riding().length === 0 && sim.tripTally.counted > counted,
    'trips rode during a transit strike: ' + sim.tripTally.transit,
  );
  let lasted = 0;
  while (sim.striking('transit') && lasted < 100) {
    sim.walkouts();
    lasted++;
  }
  must(lasted === 24, "the transit strike should end by itself after the game's 24 months");
  sim.strikes.transit = 0;
  sim.setFunding('transit', 70);
  must(!sim.striking('transit'), 'paid what they accept the transit workers should come back');
  must(rounds() > 3, 'after the strike nobody rode');
  out.strike = { rode, waited, lasted };
  out.ring = { tiles: net.count.road, counted: sim.tripTally.counted, unjoined };
}

// ----- 5. a starter town over two years -----
{
  const f = files.find((p) => /\.st3$/i.test(p));
  must(f, 'no starter town under ' + root);
  const run = () => {
    const city = open(f);
    const editor = new Editor(city, assets);
    const sim = new Sim(city, editor, { invented: true, seed: 21 });
    let fares = 0;
    for (let day = 0; day < 730; day++) {
      sim.step();
      fares = Math.max(fares, sim.books.fares);
    }
    return { city, editor, sim, fares };
  };
  const first = run();
  const second = run();
  const { city, sim } = first;
  const N = city.N;
  const net = sim.network();
  must(sum(sim.jam.shown[0]) > 0, 'two years and no traffic in ' + path.basename(f));
  for (let k = 0; k < N * N; k++) {
    must(
      !sim.jam.today[0][k] || net.flags[k] & (ROAD_TILE | RAIL_TILE | STATION_TILE),
      'traffic on a tile with no road, rail or station',
    );
    must(
      !sim.jam.today[1][k] || net.flags[k] & HIGHWAY_TILE,
      'highway traffic on a tile with no highway',
    );
    must(
      !sim.jam.today[2][k] || net.flags[k] & (SUBWAY_TILE | STATION_TILE),
      'subway traffic on a tile with no subway',
    );
  }
  for (let p = 0; p < 3; p++) {
    must(
      first.sim.jam.today[p].every((v, k) => v === second.sim.jam.today[p][k]),
      'the same seed did not give the same traffic',
    );
  }
  // the busiest tile is one many trips can use: it is no dead end
  let busiest = 0;
  for (let k = 0; k < N * N; k++) {
    if (sim.jam.today[0][k] > sim.jam.today[0][busiest]) {
      busiest = k;
    }
  }
  const ways = (net.outs[busiest] & 15).toString(2).replace(/0/g, '').length;
  must(ways >= 2 || net.flags[busiest] & EXIT_TILE, 'the busiest tile is a dead end');
  // saved and read again
  const again = new City(city.toFile());
  const planes = again.trafficPlanes();
  must(planes, 'the saved town has no traffic planes');
  for (let n = 0; n < N * N; n += 7) {
    const x = n % N;
    const y = (n - x) / N;
    must(
      planes.today[0][(N - 1 - x) * N + y] === sim.jam.today[0][n] &&
        planes.shown[0][(N - 1 - x) * N + y] === sim.jam.shown[0][n],
      'the saved file does not hold the traffic',
    );
  }
  const report = sim.trafficReport();
  must(
    report.average > 0 && report.average < 255 && report.failed < 0.5 && report.counted > 0,
    'the traffic report is not sound: ' + JSON.stringify(report),
  );
  must(
    Math.abs(
      income(sim.books) - (sim.books.tax.r + sim.books.tax.c + sim.books.tax.i + sim.books.fares),
    ) < 1e-6,
    'the fares are not in the income',
  );
  out.town = {
    file: path.basename(f),
    average: +report.average.toFixed(1),
    failed: +report.failed.toFixed(3),
    countedAMonth: report.counted,
    paths: sim.paths.length,
  };
}

// ----- 6. the streets -----
out.streets = {};
// the trucks and engines sent somewhere, in the three towns together (a town has a handful)
const fared = { arrived: 0, strayed: 0 };
const pickFile = (word) => files.find((p) => path.basename(p).startsWith(word));
for (const [word, wantsBuses] of [
  ['Farmsville', false],
  ['Madison', true],
  ['Tutorial on Transportation', false],
]) {
  const f = pickFile(word);
  must(f, 'no city named ' + word + ' under ' + root);
  const city = open(f);
  const editor = new Editor(city, assets);
  const sim = new Sim(city, editor, { invented: true, seed: 3 });
  const motion = new Motion(city, assets, editor, sim, { seed: 5 });
  const N = city.N;
  // The cars are the game's own, which follow no trip (motion/producer.js): 0.008 of the traffic
  // of every road and highway tile added up, 200 at the most, the buses among them; a garbage
  // truck and a fire engine drive a route; a train comes out of an end of the track
  // (motion/trains.js).
  const ordinary = (car) => !car.rail && !car.truck && !car.service;
  let traffic = 0;
  for (let k = 0; k < N * N; k++) {
    if (motion.carNet[k]) {
      traffic += Math.max(motion.road[k] ? sim.jam.shown[0][k] : 0, sim.jam.shown[1][k]);
    }
  }
  const produced = motion.cars.filter(ordinary).length;
  must(
    motion.wantCars === Math.min(CARS_MOST, Math.floor(traffic * CARS_A_DENSITY)) &&
      motion.wantCars > 50,
    word + ': not the number of cars the traffic says: ' + motion.wantCars + ' for ' + traffic,
  );
  must(
    motion.cars.every((car) =>
      ordinary(car) ? car.prod && !car.route : car.train ? !car.route : car.route,
    ) &&
      produced >= motion.wantCars * 0.9 &&
      produced <= motion.wantCars + 1,
    word + ': the streets did not start full of the cars: ' + produced + ' of ' + motion.wantCars,
  );
  let engines = 0;
  let mostUnits = 0;
  let mostBuses = 0;
  const busArt = new Set((motion.maker(true, BUS_STOP_CARS) || { list: [] }).list.map((e) => e[0]));
  const trainTypes = new Set([].concat(...assets.trainMakers.get(RAIL_TRAINS).list));
  // how often a car was seen on each tile
  const per = new Float64Array(N * N);
  for (let i = 0; i < 120 * 30; i++) {
    motion.tick(1 / 30);
    if (i % 15) {
      continue;
    }
    let units = 0;
    for (const car of motion.cars) {
      if (car.prod && !car.last) {
        per[car.k]++;
      }
      if (car.rail === IN_TUBE) {
        must(motion.subNet[car.k] === car.g, word + ': a unit of a subway train is off its lanes');
      } else if (car.rail) {
        units++;
        must(motion.railNet[car.k] === car.g, word + ': a unit of a train is off the rails');
        must(trainTypes.has(car.type), word + ": a unit that is in none of the game's trains");
        must(car.train && !car.route, word + ': a unit of a train that follows a route');
        if (car.engine) {
          engines++;
        }
      } else {
        must(motion.carNet[car.k] === car.g, word + ': a car is on a tile with no lane');
      }
    }
    mostUnits = Math.max(mostUnits, units);
    mostBuses = Math.max(
      mostBuses,
      motion.cars.filter((car) => car.prod && busArt.has(car.art)).length,
    );
  }
  const { arrived, strayed } = motion.fared;
  fared.arrived += arrived;
  fared.strayed += strayed;
  // a city with an end of the railway sends out trains (one at most 90 seconds after it opens)
  if (motion.trainEnds.some((end) => end.rail === 1)) {
    must(engines > 0 && mostUnits >= 2, word + ': no train on the rails');
  }
  // a city with bus stops has buses among its cars (the bus stop names them in the district mix)
  if (wantsBuses) {
    must(mostBuses > 0, word + ': no bus among the cars');
  }
  // more cars where there is more traffic, over the two minutes
  let n = 0;
  let sa = 0;
  let sb = 0;
  let saa = 0;
  let sbb = 0;
  let sab = 0;
  for (let k = 0; k < N * N; k++) {
    if (motion.carNet[k]) {
      const a = Math.max(sim.jam.shown[0][k], sim.jam.shown[1][k]);
      const b = per[k];
      n++;
      sa += a;
      sb += b;
      saa += a * a;
      sbb += b * b;
      sab += a * b;
    }
  }
  const corr = (n * sab - sa * sb) / Math.sqrt((n * saa - sa * sa) * (n * sbb - sb * sb));
  must(corr > 0.3, word + ': the cars are not where the traffic is: ' + corr);
  // people come out of the buildings round them (motion/people.js)
  must(
    motion.walkers.length > 0 &&
      motion.walkers.every((w) => w.last || motion.crowds.get(w.home && w.home.key) === w.home),
    word + ': nobody on the pavements, or someone of no building',
  );
  out.streets[word] = {
    cars: motion.cars.length,
    arrived,
    strayed,
    carsWithTraffic: +corr.toFixed(2),
    trainUnits: mostUnits,
    buses: mostBuses,
  };
  // with no simulation the cars go by the traffic the city's file holds; only the garbage trucks
  // and the fire engines drive a round
  if (word === 'Farmsville') {
    const plain = new Motion(city, assets, editor, null, { seed: 5 });
    must(
      plain.wantCars > 20 &&
        plain.cars.length >= plain.wantCars * 0.9 &&
        plain.cars.every(
          (car) => car.truck || car.service || car.train || (car.prod && !car.route),
        ),
      'with no simulation the streets did not fill by the traffic the file holds',
    );
    plain.tick(0.1);
  }
  // ----- 7. the Query window -----
  if (word === 'Madison') {
    let roadRows = 0;
    let railRows = 0;
    let stations = 0;
    const words = new Set();
    for (const piece of city.nets[0]) {
      const q = queryAt(sim, piece.x, piece.y);
      const road = q.rows.find((row) => row.id === 0x3c);
      const rail = q.rows.find((row) => row.id === 0x43);
      if (road) {
        must(!road.gap && road.value, 'a road with no word for its traffic');
        words.add(road.value);
        roadRows++;
      }
      if (rail) {
        must(!rail.gap && rail.value, 'a railway with no word for its use');
        railRows++;
      }
    }
    for (let month = 0; month < 3; month++) {
      for (let day = 0; day < 31; day++) {
        sim.step();
      }
    }
    let riders = 0;
    for (const building of city.buildings) {
      if ([12210, 12230, 12360, 12361].includes(building.fam)) {
        const q = queryAt(sim, building.x, building.y);
        const row = q.rows.find((r) => r.id === 0x37);
        must(row && !row.gap && /^[\d,]+$/.test(row.value), 'a station with no passengers row');
        stations++;
        riders += sim.passengersAt(building);
      }
    }
    must(
      roadRows > 1000 && railRows > 100 && words.size >= 4 && stations > 20 && riders > 0,
      'the Query window does not say how busy the roads, rails and stations are: ' +
        JSON.stringify({ roadRows, railRows, words: [...words], stations, riders }),
    );
    out.query = { roadRows, railRows, words: words.size, stations, riders };
  }
}
// the trucks and engines sent somewhere get there
must(
  fared.arrived >= 5 * fared.strayed && fared.arrived > 10,
  'fewer than five in six came to the end of their route: ' + JSON.stringify(fared),
);
// ----- 8. the Query window's words -----
{
  const city = open(pickFile('Madrid'));
  const editor = new Editor(city, assets);
  const sim = new Sim(city, editor, { invented: true, seed: 3 });
  sim.survey();
  const N = city.N;
  // The words are the game's (SimTransit.dll 0x1000b2c2): one row, a road's before a highway's
  // before a railway's; "Light" under 65, "Medium" under 130, "Heavy" under 180, "Congested"
  // from there, and the subway's under 72, 129 and 187; a road reads the roads' traffic and a
  // highway the highways'; on strike the rails and the tube read "None".
  const T = (id) => assets.queryText.get(id);
  const shown = sim.jam.shown;
  const said = (x, y, id, opts) => {
    const rows = queryAt(sim, x, y, opts).rows.filter((r) => [0x3c, 0x43, 0x49].includes(r.id));
    must(rows.length === 1 && rows[0].id === id, 'not the one traffic row at ' + x + ',' + y);
    return rows[0].value;
  };
  const flagsAt = new Map(city.nets[0].map((piece) => [piece, sim.pieceFlags(piece.id)]));
  const first = (want) => [...flagsAt].find(([, f]) => (f & 7) === want)[0];
  const reads = (piece, id, plane, steps, list, opts) => {
    const k = piece.y * N + piece.x;
    const keep = shown[plane][k];
    const bounds = [
      0,
      1,
      steps[0] - 1,
      steps[0],
      steps[1] - 1,
      steps[1],
      steps[2] - 1,
      steps[2],
      255,
    ];
    const want = [0, 1, 1, 2, 2, 3, 3, 4, 4];
    bounds.forEach((v, i) => {
      shown[plane][k] = v;
      must(
        said(piece.x, piece.y, id, opts) === T(list[want[i]]),
        'traffic of ' + v + ' reads ' + said(piece.x, piece.y, id, opts) + ' (row ' + id + ')',
      );
    });
    shown[plane][k] = keep;
  };
  const ROADS = [0x3d, 0x3e, 0x3f, 0x40, 0x41];
  const RAILWAY = [0x44, 0x45, 0x46, 0x47, 0x48];
  const TUBE = [0x4a, 0x4b, 0x4c, 0x4d, 0x4e];
  const road = first(1);
  const highway = first(2);
  const rail = first(4);
  const crossing = first(5);
  reads(road, 0x3c, 0, [65, 130, 180], ROADS);
  reads(highway, 0x3c, 1, [65, 130, 180], ROADS);
  reads(rail, 0x43, 0, [65, 130, 180], RAILWAY);
  reads(crossing, 0x3c, 0, [65, 130, 180], ROADS);
  {
    // a highway takes nothing from the roads' traffic, nor a road from the highways'
    const kh = highway.y * N + highway.x;
    const kr = road.y * N + road.x;
    const keep = [shown[0][kh], shown[1][kh], shown[0][kr], shown[1][kr]];
    [shown[0][kh], shown[1][kh], shown[0][kr], shown[1][kr]] = [255, 0, 0, 255];
    must(
      said(highway.x, highway.y, 0x3c) === T(0x3d) && said(road.x, road.y, 0x3c) === T(0x3d),
      "a road and a highway read each other's traffic",
    );
    [shown[0][kh], shown[1][kh], shown[0][kr], shown[1][kr]] = keep;
  }
  const tube = city.nets[2].find((piece) => !editor.subwayNode(piece.x, piece.y));
  const under = { underground: true, subway: true };
  reads(tube, 0x49, 2, [72, 129, 187], TUBE, under);
  // a stop and a station: the traffic shown on the tile asked about times 4.3, cut
  const riding = (building, x, y) =>
    Number(
      queryAt(sim, x, y)
        .rows.find((r) => r.id === 0x37)
        .value.replace(/,/g, ''),
    );
  const stop = city.buildings.find((b) => b.fam === 12210 && (b.st & 255) === 1);
  const station = city.buildings.find((b) => b.fam === 12230 && (b.st & 255) === 1);
  for (const [building, v, want] of [
    [stop, 114, 490],
    [stop, 0, 0],
    [station, 255, 1096],
    [station, 1, 4],
  ]) {
    const x = building.x + (building.w || 1) - 1;
    const y = building.y + (building.d || 1) - 1;
    const keep = shown[0][y * N + x];
    shown[0][y * N + x] = v;
    must(riding(building, x, y) === want, 'traffic of ' + v + ' at a station is not ' + want);
    // on strike nothing rides, and the roads read as they did
    const kr = rail.y * N + rail.x;
    const kt = tube.y * N + tube.x;
    const kept = [shown[0][kr], shown[2][kt]];
    shown[0][kr] = shown[2][kt] = 200;
    const roadSays = said(road.x, road.y, 0x3c);
    sim.strikes.transit = 0;
    must(
      riding(building, x, y) === 0 &&
        said(rail.x, rail.y, 0x43) === T(0x44) &&
        said(tube.x, tube.y, 0x49, under) === T(0x4a) &&
        said(road.x, road.y, 0x3c) === roadSays,
      'on strike the stations, rails and tube do not read as idle',
    );
    delete sim.strikes.transit;
    must(
      said(rail.x, rail.y, 0x43) === T(0x48) && said(tube.x, tube.y, 0x49, under) === T(0x4e),
      'with the strike over the rails and the tube are not congested at 200',
    );
    [shown[0][kr], shown[2][kt]] = kept;
    shown[0][y * N + x] = keep;
  }
  out.words = { road: [65, 130, 180], subway: [72, 129, 187], passengers: 4.3 };
}
console.log(JSON.stringify(out));
