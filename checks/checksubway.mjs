// Exercises the subway without a browser: the tube and its stations as the Subway tool lays them,
// against the game's own cities, and the trains that run in it.  docs/systems/SUBWAY-NOTES.md has the
// rules.
//  1. The game's own cities.  The Subway tool is put to every tile of tube in them: it must leave
//     99 in 100 as the game has them (the rest are tees the game drew another way, and tubes at
//     the map's edge), every tube on a slope must be the slope piece the tool lays, all but a few
//     of the straight and two-track pieces the ones the game's complex rules give, and no station
//     may have a tube under it.  In each city twelve tiles of tube are laid across open ground for the game's
//     price, drawn two tracks wide in the middle as the game draws a long straight run, a station
//     is built on the end and the tube joins it, the city is saved and read back, the bulldozer
//     takes the station in the subway's view (and not in the pipes'), and the bulldozer and undo
//     bring it back to the bytes it started from.
//  1b. Over hills.  In Madison, WI, lines across rough ground are laid on ground reshaped as
//     the game reshapes it, however far that moves it, and refused only as the game refuses them.
//  2. Trains.  In a city with a subway and people to ride it the trips by subway put trains in
//     the tube: every unit is one the game's list of subway trains names, runs on the lanes of a
//     tile where the tube has a window, and is drawn there in the subway's view of the underground
//     and not on the surface.  That view shows the tubes and stations only, the pipes' view no
//     tube.  The stations count their passengers.  With the tube taken up the stations are all
//     but empty and no train runs; with the tube back, both are back.
// usage: node checks/checksubway.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
import { City } from '../src/city/city.js';
import { Editor } from '../src/edit/editor.js';
import { SUBWAY, SUBWAY_NODE, SUBWAY_STRAIGHT, SUBWAY_WIDE } from '../src/edit/tables.js';
import { Motion } from '../src/motion/motion.js';
import { IN_TUBE, SUBWAY_TRAINS } from '../src/motion/rules.js';
import { Scene } from '../src/render/scene.js';
import { Sim } from '../src/sim/sim.js';
import { loadAssets } from './render-node.mjs';
import { same } from './compare.mjs';
import { cityFiles, must } from './kit.mjs';
const root = process.argv[2] || GAME;
const assets = loadAssets(root);
const files = cityFiles(path.join(root, 'Cities'));
const open = (f) => {
  const city = new City(new Uint8Array(fs.readFileSync(f)));
  assets.use(city.sets);
  return city;
};
const tubeSig = (city) =>
  JSON.stringify(city.nets[2].map((n) => [n.pos, n.id, n.hi, n.z]).sort((a, b) => a[0] - b[0]));
const SLOPES = new Set([...SUBWAY.slope[1], ...SUBWAY.slope[2]]);
const STRAIGHT = new Set([...SUBWAY_STRAIGHT, ...Object.keys(SUBWAY_WIDE).map(Number)]);

// ----- 1. the game's cities -----
let cities = 0;
let tiles = 0;
let kept = 0;
let sloped = 0;
let straight = 0;
let straightKept = 0;
let stations = 0;
let laid = 0;
let riding = null;
for (const f of files) {
  const city = open(f);
  if (!city.nets[2].length) {
    continue;
  }
  const name = path.basename(f);
  const editor = new Editor(city, assets);
  const N = city.N;
  must(editor.subwayReady, "the game's subway tables were not read");
  cities++;
  // every tile of tube, put to the tool again
  editor.free = true;
  for (const tube of city.nets[2]) {
    const plan = editor.planSubway([[tube.x, tube.y]], null);
    tiles++;
    const changes = plan.ok ? plan.set.size : -1;
    if (changes === 0) {
      kept++;
    }
    if (SLOPES.has(tube.id)) {
      sloped++;
      must(changes === 0, name + ': a tube on a slope is not the piece the tool lays');
    }
    if (STRAIGHT.has(tube.id) && tube.x > 0 && tube.y > 0 && tube.x < N - 1 && tube.y < N - 1) {
      straight++;
      if (plan.ok && !plan.set.has(tube.y * N + tube.x)) {
        straightKept++;
      }
    }
    must(
      !editor.buildingAt(tube.x, tube.y) || !SUBWAY_NODE[editor.buildingAt(tube.x, tube.y).fam],
      name + ': a tube under a station',
    );
  }
  for (const building of city.buildings) {
    if (SUBWAY_NODE[building.fam] && building.id === SUBWAY_NODE[building.fam]) {
      stations++;
      must(editor.subwayNode(building.x, building.y) === building, name + ': a station is no node');
    }
  }
  editor.free = false;
  // twelve tiles across open ground, a station on the end; save; read back; take up; undo
  const free = (x, y) =>
    editor.inside(x, y) &&
    !editor.wet(x, y) &&
    !editor.buildingAt(x, y) &&
    !editor.pieceAt(x, y) &&
    !editor.pipeAt(x, y) &&
    !editor.subwayAt(x, y) &&
    new Set(editor.corners(x, y)).size === 1;
  let at = null;
  find: for (let y = 9; y < N - 9; y += 2) {
    for (let x = 9; x < N - 23; x += 2) {
      let ok = true;
      for (let j = -3; j <= 3 && ok; j++) {
        for (let i = -3; i <= 15 && ok; i++) {
          ok = free(x + i, y + j);
        }
      }
      if (ok) {
        at = [x, y];
        break find;
      }
    }
  }
  if (at && city.funds !== null) {
    const before = city.serialize();
    const funds = city.funds;
    const n0 = city.nets[2].length;
    const b0 = city.buildings.length;
    const line = editor.lineTiles(at[0], at[1], at[0] + 11, at[1]);
    city.funds = Math.max(funds, 5000);
    const had = city.funds;
    const plan = editor.laySubway(line.tiles, line.alongX);
    must(
      plan.ok && city.nets[2].length === n0 + 12 && city.funds === had - 1800,
      name + ': twelve tiles of subway should cost $1,800: ' + plan.why + ' ' + (had - city.funds),
    );
    const row = () =>
      line.tiles
        .map(([x, y]) => editor.subwayAt(x, y))
        .map((piece) => (piece ? piece.id.toString(16) + '/' + (piece.pos >>> 30) : '-'))
        .join(' ');
    must(
      row() ===
        '465e/2 2d5b/0 3ea7/2 3e8c/0 3e8c/0 3e8c/0 3e8c/0 3e8c/0 3e8c/0 3ea7/0 2d5b/0 465e/0',
      name + ': a straight run should be two tracks wide between its ends: ' + row(),
    );
    const station = editor.catalogue().find((item) => item.id === SUBWAY_NODE[12360]);
    must(station && station.fam === 12360, 'the catalogue has no Subway Station');
    // trees under a building are cleared at the bulldozer's price a tile (docs/systems/PARKS-NOTES.md)
    const wooded = editor
      .footprint(station, at[0] + 12, at[1])
      .filter(([x, y]) => city.floraAt(x, y)).length;
    must(
      editor.build(station, at[0] + 12, at[1]) === null && city.funds === had - 2300 - wooded * 5,
      name + ': a Subway Station should cost $500: ' + (had - city.funds),
    );
    must(
      editor.subwayAt(at[0] + 11, at[1]).id === 0x2d5b && !editor.subwayAt(at[0] + 12, at[1]),
      name + ': the tube should join the station: ' + row(),
    );
    const c2 = new City(city.toFile());
    must(
      tubeSig(c2) === tubeSig(city) &&
        c2.buildings.length === b0 + 1 &&
        same(c2.serialize(), c2.raw),
      name + ': the city with the new subway reads back differently',
    );
    const cost = editor.underBulldozeCost(line.tiles.slice(0, 6), editor.lines.subway);
    const gone = editor.bulldozeUnder(line.tiles.slice(0, 6), editor.lines.subway);
    must(
      cost > 0 &&
        gone.subway === 6 &&
        gone.pipes === 0 &&
        city.nets[2].length === n0 + 6 &&
        [0x465a, 0x465e].includes(editor.subwayAt(at[0] + 6, at[1]).id),
      name + ': taking up half the tube should leave an end piece on the rest: ' + row(),
    );
    // in the subway's view the bulldozer takes the station too, at its price a tile (the game's
    // bulldozer works on what the view holds: SIMGEOM.DLL 0x100091e2), and the tube beside it
    // ends where it stood
    const spot = [[at[0] + 12, at[1]]];
    const stationCost = editor.underBulldozeCost(spot, editor.lines.subway);
    const paid = city.funds;
    const razed = editor.bulldozeUnder(spot, editor.lines.subway);
    must(
      razed.buildings === 1 &&
        razed.subway === 0 &&
        stationCost === editor.special('Demolish') &&
        city.funds === paid - stationCost &&
        city.buildings.length === b0 &&
        !editor.subwayNode(at[0] + 12, at[1]) &&
        [0x465a, 0x465e].includes(editor.subwayAt(at[0] + 11, at[1]).id),
      name + ': the bulldozer should take the station in the subway view: ' + row(),
    );
    // the pipes' view holds no station
    must(
      editor.underBulldozeCost(spot, editor.lines.pipe) === 0 &&
        !editor.bulldozeUnder([[at[0] + 11, at[1]]], editor.lines.pipe).subway,
      name + ': the pipes view bulldozer should leave the subway alone',
    );
    must(
      editor.undo() &&
        editor.subwayNode(at[0] + 12, at[1]) &&
        editor.undo() &&
        editor.undo() &&
        editor.undo() &&
        city.nets[2].length === n0,
      name + ': undo should take the subway away',
    );
    city.funds = funds;
    must(same(city.serialize(), before), name + ': after undo the city should be what it was');
    laid++;
  }
  // the city the trains are tried in: a small one whose people ride its subway
  if (name.startsWith('Craterville')) {
    riding = { f };
  }
}
must(cities >= 5, 'too few cities with a subway under ' + root + ': ' + cities);
must(kept >= 0.99 * tiles, 'the tool would redraw too many of the tubes: ' + (tiles - kept));
must(sloped > 50 && straight > 5000 && stations > 100, 'too little subway to judge by');
must(
  straightKept >= 0.995 * straight,
  'the tool would redraw too many straight runs: ' + (straight - straightKept),
);
must(laid >= 5, 'a subway was laid in too few cities: ' + laid);
console.log(
  cities,
  'cities with a subway |',
  tiles,
  'tiles of tube,',
  kept,
  'as the tool lays them (' + ((100 * kept) / tiles).toFixed(1) + '%) |',
  sloped,
  'on slopes, all as laid |',
  straightKept,
  'of',
  straight,
  'straight and two-track pieces as laid |',
  stations,
  'stations, none over a tube | a line and a station laid, saved, taken up and undone in',
  laid,
);

// ----- 1b. over hills, as the game reshapes the ground (src/edit/grading.js planProfile) -----
// In Madison, WI, straight lines of 16 tiles across the map, each way.  The ground under a line no
// piece fits is reshaped as the game reshapes it: its ends pinned (a level end tile left as it is,
// another at the mean of its corners, rounded down), each cross-section brought to one height, at
// most 2 from the next, however far that moves the ground.  A line is refused only when a corner
// that would move touches something built (the whole line from there on is refused, as the game
// paints it), or when its ends lie too far apart in height for its length.
{
  const city = open(path.join(root, 'Cities', 'Madison, WI.sc3'));
  const editor = new Editor(city, assets);
  const N = city.N;
  editor.free = true;
  const tally = { rough: 0, laid: 0, deep: 0, held: 0, steep: 0 };
  const pinOf = (x, y) => {
    const h = editor.corners(x, y);
    return h.every((v) => v === h[0])
      ? { h: h[0], level: true }
      : { h: Math.floor((h[0] + h[1] + h[2] + h[3]) / 4), level: false };
  };
  for (let y = 4; y < N - 20; y += 9) {
    for (let x = 4; x < N - 20; x += 9) {
      for (const [x1, y1] of [
        [x + 15, y],
        [x, y + 15],
      ]) {
        const [a, b] =
          (x + y) % 2
            ? [
                [x, y],
                [x1, y1],
              ]
            : [
                [x1, y1],
                [x, y],
              ];
        const line = editor.lineTiles(a[0], a[1], b[0], b[1]);
        const asIs = editor.planLineOn(editor.lines.subway, line.tiles, line.alongX, false);
        if (asIs.ok || !asIs.bad.some((q) => /uneven|slope/.test(q[2]))) {
          continue;
        }
        tally.rough++;
        const plan = editor.planSubway(line.tiles, line.alongX);
        const where = ' (subway from ' + a + ' to ' + b + ')';
        if (!plan.ok) {
          const held = /something is built/.test(plan.why);
          must(held || /too steep/.test(plan.why), 'an odd refusal: ' + plan.why + where);
          if (held) {
            tally.held++;
            must(
              plan.bad.length === line.tiles.length &&
                plan.bad.every((q, i) => q[0] === line.tiles[i][0] && q[1] === line.tiles[i][1]),
              'a refused line should be refused from its start to its end' + where,
            );
          } else {
            tally.steep++;
            const lo = line.tiles[0][line.alongX ? 0 : 1] < b[line.alongX ? 0 : 1];
            const [s, e] = lo ? [line.tiles[0], b] : [b, line.tiles[0]];
            const ps = pinOf(...s);
            const pe = pinOf(...e);
            const steps = line.tiles.length - (ps.level ? 1 : 0) - (pe.level ? 1 : 0);
            must(
              Math.abs(ps.h - pe.h) > 2 * steps,
              'refused as too steep with ends that a slope of 2 reaches' + where,
            );
          }
          continue;
        }
        tally.laid++;
        const most = Math.max(...plan.land.map(([k, h]) => Math.abs(h - city.land[k])));
        tally.deep += most > 3 ? 1 : 0;
        const moved = new Map(plan.land);
        editor.onGradedLand(new Map(plan.land), () => {
          for (const [tx, ty] of line.tiles) {
            const h = editor.corners(tx, ty);
            const even = line.alongX
              ? h[0] === h[3] && h[1] === h[2]
              : h[0] === h[1] && h[3] === h[2];
            must(
              even && Math.max(...h) - Math.min(...h) <= 2,
              'a tube on ground no piece fits' + where,
            );
          }
        });
        for (const [cx, cy] of line.tiles.flatMap(([tx, ty]) => [
          [tx, ty],
          [tx + 1, ty],
          [tx, ty + 1],
          [tx + 1, ty + 1],
        ])) {
          if (moved.has(city.landIndex(cx, cy))) {
            must(!editor.cornerHeld(cx, cy), 'ground moved beside something built' + where);
          }
        }
      }
    }
  }
  must(
    tally.rough > 100 && tally.laid > 30 && tally.deep > 5 && tally.held > 10,
    'too few lines over hills: ' + JSON.stringify(tally),
  );
  console.log(
    'Madison, WI: lines of 16 over rough ground',
    tally.rough,
    '| laid on reshaped ground',
    tally.laid,
    '(' + tally.deep + ' moving it more than 3) | refused for something built',
    tally.held,
    '| ends too far apart',
    tally.steep,
  );
}

// ----- 2. trains -----
{
  must(riding, 'no city named Craterville under ' + root);
  const city = open(riding.f);
  const name = path.basename(riding.f);
  const editor = new Editor(city, assets);
  const sim = new Sim(city, editor, { invented: true, seed: 3 });
  const motion = new Motion(city, assets, editor, sim, { seed: 5 });
  must(sim.ready, 'the simulation is not ready');
  // a producer of trains at every end of a window of the tube (motion/trains.js)
  const tubeEnds = () => motion.trainEnds.filter((end) => end.rail === IN_TUBE).length;
  must(tubeEnds() > 0, name + ': no end of a window of the tube to send out trains');
  const maker = assets.trainMakers.get(SUBWAY_TRAINS);
  must(maker && maker.list.length, "the game's list of subway trains was not read");
  const types = new Set([].concat(...maker.list));
  const under = new Scene(city, assets, 3, 0, { underground: true, subway: true });
  const above = new Scene(city, assets, 3, 0, {});
  // the game's two views of the underground: the subway's has the tubes and their stations and
  // nothing of the water, the pipes' has the pipes and the water's buildings and no tube
  const pipes = new Scene(city, assets, 3, 0, { underground: true });
  const inTubes = under.build().map((item) => item.name);
  const inPipes = pipes.build().map((item) => item.name);
  const stops = city.buildings.filter((building) => SUBWAY_NODE[building.fam]).length;
  must(
    inTubes.length === city.nets[2].length + stops &&
      inTubes.every((itemName) => /^Subway/.test(itemName)),
    name + ': the subway view should show the tubes and the stations and nothing else',
  );
  must(
    city.nets[1].length > 0 &&
      inPipes.filter((itemName) => itemName === 'Water Pipe').length === city.nets[1].length &&
      !inPipes.some((itemName) => /^Subway/.test(itemName)),
    name + ': the pipe view should show the pipes and no tube',
  );
  const all = [0, 0, under.width, under.height];
  const tubeArt = new Set();
  let most = 0;
  let trains = 0;
  let drawn = 0;
  let windows = 0;
  const run = (seconds, each) => {
    for (let i = 0; i < seconds * 30; i++) {
      motion.tick(1 / 30);
      if (i % 15 === 0) {
        each();
      }
    }
  };
  run(120, () => {
    const units = motion.cars.filter((car) => car.rail === IN_TUBE);
    most = Math.max(most, units.length);
    trains = Math.max(trains, motion.trainCount(IN_TUBE));
    for (const unit of units) {
      tubeArt.add(unit.art);
      must(types.has(unit.type), name + ": a unit that is in none of the game's subway trains");
      must(
        motion.subNet[unit.k] === unit.g &&
          motion.subShown[unit.k] > 0 &&
          (!unit.hop || motion.subShown[unit.hop.k] > 0),
        name + ': a unit of a subway train is off the lanes of a window',
      );
    }
    const seen = units.filter((unit) => !(unit.under > 0));
    if (seen.length) {
      // every unit in sight is in the underground picture's list, and nothing else is
      const list = motion.movers(under, ...all);
      must(
        list.length === seen.length,
        name + ': the underground view lists other than the trains',
      );
      drawn = Math.max(drawn, list.length);
      windows += seen.filter((unit) => motion.subShown[unit.k] === 1).length;
    }
  });
  must(most >= 3 && trains >= 1, name + ': no subway train ran in two minutes');
  must(drawn >= 1 && windows >= 1, name + ': no subway train was seen in a window of its tube');
  // on the surface nothing has the subway train's picture
  const pictures = new Set(motion.cars.filter((car) => car.rail !== IN_TUBE).map((car) => car.art));
  must(
    [...tubeArt].every((art) => !pictures.has(art)),
    name + ': a subway train is on the surface',
  );
  const everything = motion.cars;
  const withTrains = motion.movers(above, ...all).length;
  motion.cars = everything.filter((car) => car.rail !== IN_TUBE);
  const without = motion.movers(above, ...all).length;
  motion.cars = everything;
  must(withTrains > 0 && withTrains === without, name + ': the surface view lists subway trains');
  // the stations count their passengers
  for (let day = 0; day < 31; day++) {
    sim.step();
  }
  const riders = () =>
    city.buildings
      .filter((building) => SUBWAY_NODE[building.fam])
      .reduce((sum, building) => sum + sim.passengersAt(building), 0);
  const inTube = () => sim.jam.today[2].reduce((sum, v) => sum + v, 0);
  const rode = { riders: riders(), tube: inTube() };
  must(rode.riders > 0 && rode.tube > 0, name + ': nobody rode the subway in a month');
  // with the tube taken up nobody rides and no train runs
  editor.free = true;
  const records = city.nets[2].slice();
  const tubes = records.length;
  // the tube's own tiles: the stations stay
  const gone = editor.bulldozeUnder(
    records.map((n) => [n.x, n.y]),
    editor.lines.subway,
  );
  must(
    gone.subway === tubes && !city.nets[2].length && !gone.pipes && !gone.buildings,
    name + ': tube left behind',
  );
  sim.survey();
  // two months, so that a whole month has gone by without it
  for (let day = 0; day < 62; day++) {
    sim.step();
  }
  motion.survey();
  run(20, () => {});
  // (what was on the tube's tiles falls away month by month, as on any tile; and the trip model
  // lets a trip cross a station's tile on foot, which counts there as a passenger: how many do
  // depends on where the city has grown meanwhile, an eighth of the riders in Craterville)
  must(
    riders() < rode.riders / 5 &&
      inTube() < rode.tube &&
      !tubeEnds() &&
      !motion.cars.some((car) => car.rail === IN_TUBE),
    name + ': the subway is ridden with its tube taken up',
  );
  const idle = inTube();
  // the tube as it was (the simulation has built since, so this is past undoing)
  city.nets[2] = records;
  editor.reindex();
  sim.survey();
  for (let day = 0; day < 62; day++) {
    sim.step();
  }
  motion.survey();
  must(
    riders() > rode.riders / 2 && inTube() > idle && tubeEnds() > 0,
    name + ': nobody rides the tube put back',
  );
  console.log(
    name + ':',
    tubeEnds(),
    'ends of windows send trains |',
    trains,
    'trains at once, at most',
    most,
    'units, every one on the lanes of a window |',
    rode.riders,
    'passengers at its stations in a month | tube taken up: no trains; put back: they ride again',
  );
}
console.log('subway OK');
