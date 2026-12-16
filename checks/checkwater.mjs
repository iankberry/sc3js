// Exercises water without a browser: pipes, pumps and towers, the underground view, and water as
// what lets a zone build taller.
//  1. The game's own cities.  Every pipe on level ground must be the piece the game's PIPE tables
//     give for its neighbours, and every pipe on a slope the slope piece, as the pipe tool would
//     lay them.  Every pump must stand within reach of water.  By the rules in sim.js water must
//     reach all but a handful of the buildings denser than the smallest kind, and no city may want
//     more water than its pumps and towers were built to give.  Pumps give less as they age
//     (docs/systems/AGEING-NOTES.md) and as their water fouls
// (docs/systems/WATER-POLLUTION-NOTES.md), so a city with old pumps may want more than they give
// today: those
//     are counted apart, and there must be only a few.  (One scenario, London Fires, opens with
//     most of its pipes cut off from its pumps and is counted apart.)  In each city a pipe is laid
//     across open ground, saved, read back, bulldozed and undone to the bytes it started from; a
//     pump put on its end is taken by the bulldozer in the pipes' view, and the pipe ends there.
//     Lines of pipe are then planned all over each map: where the ground is too rough for a piece
//     it must be reshaped as the game reshapes it (docs/systems/PIPE-GRADING-NOTES.md) or the line
//     refused, never laid on ground no piece fits, and never at the cost of anything built.
//  2. A new town with medium and dense zones and no water grows nothing but the smallest buildings
//     for two years.  Water towers and pipes are then laid under half of it: within a year that
//     half is rebuilt denser and the dry half is not.  Take the towers away and the denser
//     buildings stand abandoned two months on; put them back and they fill again.
//  3. The underground view of that town is drawn and its colours held against the ones measured on
//     the longplay: blue over watered buildings, teal over watered empty zone, orange over zoned
//     land without water, grey over roads, brown over bare ground.
// usage: node checks/checkwater.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
import { dayOf } from '../src/city/calendar.js';
import { City } from '../src/city/city.js';
import { Editor } from '../src/edit/editor.js';
import { WATER_NODE } from '../src/edit/tables.js';
import { Scene } from '../src/render/scene.js';
import { Surface } from '../src/render/surface.js';
import { ABANDONED, OCCUPIED, kindOfFam } from '../src/sim/rules.js';
import { Sim } from '../src/sim/sim.js';
import { loadAssets } from './render-node.mjs';
import { same } from './compare.mjs';
import { checkMoved } from './eased.mjs';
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
const pipeSig = (city) =>
  JSON.stringify(city.nets[1].map((n) => [n.pos, n.id, n.hi]).sort((a, b) => a[0] - b[0]));

// ----- 1. the game's cities -----
let level = 0;
let levelOk = 0;
let slope = 0;
let slopeOk = 0;
let pumps = 0;
let dense = 0;
let denseWet = 0;
let piped = 0;
let laid = 0;
// cities where a pump was built by a new pipe and bulldozed in the pipes' view
let pumped = 0;
let rough = 0;
let roughLaid = 0;
let eased = 0;
let roughUndone = 0;
const refused = {};
let cut = '';
const bad = [];
const old = [];
const twice = [];
let networks = 0;
// each pump's, tower's and desalination plant's Usage as the game saved it (key 8351fdf4, low
// word) against this build's share of what its network used: within 2% (or 2)
const USAGE_KEY = 0x8351fdf4;
let usages = 0;
let usagesNear = 0;
for (const f of files) {
  const name = path.basename(f);
  try {
    const city = open(f);
    const editor = new Editor(city, assets);
    const N = city.N;
    must(
      editor.pipeReady,
      "the game's pipe tables (Apps/Res/TilingRules/PIPE_GRND_*.txt) were not found under " + root,
    );
    const now = (x, y) => {
      if (!editor.inside(x, y)) {
        return null;
      }
      const building = editor.waterNode(x, y);
      if (building) {
        return { id: WATER_NODE[building.fam], rot: 0, node: true };
      }
      const p = editor.pipeAt(x, y);
      return p ? { id: p.id, rot: p.pos >>> 30 } : null;
    };
    for (const n of city.nets[1]) {
      const h = editor.corners(n.x, n.y);
      const rot = n.pos >>> 30;
      must(
        n.z === city.landAt(n.x, n.y) && n.hi === 0x3000,
        "a pipe that is not at its tile's first corner",
      );
      must(!editor.waterNode(n.x, n.y), 'a pipe under a water building');
      if (Math.max(...h) === Math.min(...h)) {
        level++;
        const code = editor.pipeRule(n.x, n.y, now);
        if (code >>> 8 === n.id && (code & 3) === rot) {
          levelOk++;
        }
      } else {
        slope++;
        const p = editor.pipePiece(n.x, n.y, now, null);
        if (typeof p !== 'string' && p.id === n.id && p.rot === rot && p.z === n.z) {
          slopeOk++;
        }
      }
    }
    for (const building of city.buildings) {
      if (building.fam === 12810) {
        pumps++;
        must(
          editor.waterNear(building.x, building.y, building.w, building.d, 4),
          'a pump more than four tiles from water at ' + building.x + ',' + building.y,
        );
      }
    }
    if (city.nets[1].length) {
      piped++;
      const sim = new Sim(city, editor, { invented: true, seed: 3 });
      const w = sim.stats.water;
      let full = 0;
      // what the working pumps and towers gave when new
      for (const [building, v] of sim.output) {
        if (v > 0 && sim.tuning.water.make.has(building.fam)) {
          full += sim.tuning.water.make.get(building.fam);
        }
      }
      // each pipe network has only its own sources' water (survey.js flow); a network too long
      // for the game's 500 rounds is found again from a later source and counts its sources
      // twice, so what is used may pass what the sources make (Madrid)
      must(
        w.made > 0 &&
          w.own <= full &&
          w.networks > 0 &&
          // when no tile goes dry every tile in reach is served; a network that ran out on a tile
          // another network then served has spent its last drop on it, so used may pass wanted;
          // the ordinances' share is cut to whole drops once a network
          (w.short || w.used >= Math.floor(w.wanted) - w.networks),
        'water wanted ' +
          w.wanted +
          ', used ' +
          w.used +
          ' of ' +
          w.made +
          ' made, ' +
          full +
          ' when new',
      );
      networks += w.networks;
      for (const building of city.buildings) {
        if (building.props && building.props.has(USAGE_KEY) && sim.output.has(building)) {
          const saved = building.props.get(USAGE_KEY) & 0xffff;
          const mine = sim.waterUse.get(building) || 0;
          usages++;
          if (Math.abs(saved - mine) <= Math.max(2, saved * 0.02)) {
            usagesNear++;
          }
        }
      }
      if (w.short && !/London Fires/i.test(name)) {
        old.push(name + ': ' + w.short + ' tiles dry');
      }
      if (w.used > w.made + 1e-6) {
        twice.push(name);
      }
      let d = 0;
      let dw = 0;
      for (const building of city.buildings) {
        if (
          kindOfFam(building.fam) &&
          state(building) === OCCUPIED &&
          (sim.tuning.stageOf.get(building.fam) || 1) > 1
        ) {
          d++;
          if (sim.wet(building)) {
            dw++;
          }
        }
      }
      // that scenario opens with most of its pipes cut off from the pumps: the fires are the point
      // of it
      if (/London Fires/i.test(name)) {
        cut = name + ': ' + dw + ' of ' + d;
      } else if (!w.short) {
        dense += d;
        denseWet += dw;
      }
    }
    // lay a pipe over the first 12 tiles of level, empty ground in a row; save; read back; take it
    // up; undo to the start
    const free = (x, y) =>
      editor.inside(x, y) &&
      !editor.wet(x, y) &&
      !editor.buildingAt(x, y) &&
      !editor.pipeAt(x, y) &&
      new Set(editor.corners(x, y)).size === 1;
    let at = null;
    find: for (let y = 9; y < N - 9; y += 2) {
      for (let x = 9; x < N - 21; x += 2) {
        let ok = true;
        for (let j = -1; j <= 1 && ok; j++) {
          for (let i = -1; i <= 12 && ok; i++) {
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
      const n0 = city.nets[1].length;
      const line = editor.lineTiles(at[0], at[1], at[0] + 11, at[1]);
      editor.free = false;
      if (funds < 200) {
        city.funds = 200;
      }
      const had = city.funds;
      const plan = editor.layPipe(line.tiles, line.alongX);
      must(
        plan.ok && city.nets[1].length === n0 + 12 && city.funds === had - 60,
        'twelve tiles of pipe should cost $60: ' + plan.why + ' ' + (had - city.funds),
      );
      must(
        editor.pipeAt(at[0], at[1]).id === 0x4660 &&
          editor.pipeAt(at[0] + 11, at[1]).id === 0x4660 &&
          editor.pipeAt(at[0] + 5, at[1]).id === 0x14f,
        'a straight pipe should be two end pieces with straight ones between',
      );
      const c2 = new City(city.toFile());
      must(
        pipeSig(c2) === pipeSig(city) && same(c2.serialize(), c2.raw),
        'the city with the new pipe reads back differently',
      );
      const cost = editor.pipeBulldozeCost(line.tiles.slice(0, 6));
      must(
        cost === 30 &&
          editor.bulldozePipes(line.tiles.slice(0, 6)) === 6 &&
          city.nets[1].length === n0 + 6 &&
          editor.pipeAt(at[0] + 6, at[1]).id === 0x4660,
        'taking up half the pipe should leave an end piece on the rest',
      );
      // in the pipes' view the bulldozer takes a water building as well, at its price a tile (the
      // game's bulldozer works on what the view holds: SIMGEOM.DLL 0x100091e2), and the pipe
      // beside it ends where it stood; where a road or a power line crosses the tile past the
      // pipe's end no pump goes there
      const pump = editor.catalogue().find((item) => item.id === WATER_NODE[12810]);
      must(!!pump, 'the catalogue has no pumping station');
      const spot = pump ? editor.footprint(pump, at[0] + 12, at[1]) : [];
      const pumping = spot.length && !spot.some(([x, y]) => editor.pieceAt(x, y));
      if (pumping) {
        city.funds = Math.max(city.funds, 5000);
        const why = editor.build(pump, at[0] + 12, at[1]);
        must(why === null, 'the pump should be built: ' + why);
        const pumpCost = editor.underBulldozeCost(spot, editor.lines.pipe);
        const paid = city.funds;
        const razed = editor.bulldozeUnder(spot, editor.lines.pipe);
        must(
          razed.buildings === 1 &&
            pumpCost === spot.length * editor.special('Demolish') &&
            city.funds === paid - pumpCost &&
            !editor.waterNode(at[0] + 12, at[1]) &&
            editor.pipeAt(at[0] + 11, at[1]).id === 0x4660,
          'the bulldozer should take the pump in the pipes view',
        );
        must(
          editor.undo() && editor.waterNode(at[0] + 12, at[1]),
          'undo should bring the pump back',
        );
        must(editor.undo(), 'undo should take the pump away');
        pumped++;
      }
      must(
        editor.undo() && editor.undo() && city.nets[1].length === n0,
        'undo should take the pipe away',
      );
      city.funds = funds;
      must(same(city.serialize(), before), 'after undo the city should be what it was');
      laid++;
    }
    // rough ground: lines of 12 tiles all over the map, each way.  A line that was laid on the
    // ground as it lies is still laid that way.  One that was not is laid on reshaped ground or
    // refused; where it is laid every tile under it is level or an even slope of 1 or 2 and nothing
    // built has its ground moved.  How far the ground moves is not limited, and water is not looked
    // at, as in the game, and the ground beside the line is eased to within 4 of it
    // (src/edit/grading.js planProfile, easeCorners).
    editor.free = true;
    let firstRough = null;
    for (let y = 4; y < N - 16; y += 8) {
      for (let x = 4; x < N - 16; x += 8) {
        for (const [dx, dy] of [
          [1, 0],
          [0, 1],
          [-1, 0],
          [0, -1],
        ]) {
          const line = editor.lineTiles(
            x + (dx < 0 ? 11 : 0),
            y + (dy < 0 ? 11 : 0),
            x + (dx > 0 ? 11 : 0),
            y + (dy > 0 ? 11 : 0),
          );
          const asIs = editor.planPipeOn(line.tiles, line.alongX, false);
          const plan = editor.planPipe(line.tiles, line.alongX);
          if (asIs.ok) {
            must(plan.ok && !plan.land.length, 'a pipe that fitted the ground had it reshaped');
            continue;
          }
          if (!asIs.bad.some((b) => /uneven|slope/.test(b[2]))) {
            continue;
          }
          rough++;
          if (!plan.ok) {
            refused[plan.why] = (refused[plan.why] || 0) + 1;
            continue;
          }
          roughLaid++;
          const land = new Map(plan.land);
          must(land.size, 'a pipe that did not fit the ground was laid without reshaping it');
          eased += checkMoved(editor, line.tiles, plan.land, must, '', false);
          editor.onGradedLand(new Map(plan.land), () => {
            for (const [k, piece] of plan.set) {
              const h = editor.corners(k % N, (k - (k % N)) / N);
              const lo = Math.min(...h);
              const hi = Math.max(...h);
              const evenSlope =
                h.every((v) => v === lo || v === hi) &&
                h.filter((v) => v === hi).length === 2 &&
                h[0] !== h[2] &&
                hi - lo <= 2;
              must(!piece || hi === lo || evenSlope, 'a pipe on ground no piece fits');
              must(!piece || piece.z === h[0], "a pipe that is not at its tile's first corner");
            }
          });
          firstRough = firstRough || line;
        }
      }
    }
    // lay the first of them; save; read back; undo to the start
    if (firstRough) {
      const before = city.serialize();
      const wetBefore = city.buildings.map((building) => editor.wet(building.x, building.y));
      const plan = editor.layPipe(firstRough.tiles, firstRough.alongX);
      must(plan.ok && plan.land.length, 'the pipe over rough ground was not laid: ' + plan.why);
      must(
        plan.land.every(([i, h]) => city.land[i] === h),
        'the ground was not reshaped under the pipe',
      );
      must(
        same(
          wetBefore,
          city.buildings.map((building) => editor.wet(building.x, building.y)),
        ),
        'reshaping the ground put a building in or out of the water',
      );
      const c2 = new City(city.toFile());
      must(
        pipeSig(c2) === pipeSig(city) && same(c2.land, city.land) && same(c2.serialize(), c2.raw),
        'the city with the reshaped ground reads back differently',
      );
      must(editor.undo(), 'undo should take the pipe away');
      must(same(city.serialize(), before), 'after undo the ground should be what it was');
      roughUndone++;
    }
  } catch (e) {
    bad.push(name + ': ' + e.message);
  }
}
must(
  level > 100000 && levelOk / level > 0.995,
  'pipes on level ground that are the piece the tables give: ' + levelOk + ' of ' + level,
);
must(
  slopeOk / slope > 0.99,
  'pipes on slopes that are the slope piece: ' + slopeOk + ' of ' + slope,
);
must(
  rough > 20000 && roughLaid / rough > 0.6 && roughUndone > 40,
  'pipes over rough ground laid by reshaping it: ' + roughLaid + ' of ' + rough,
);
must(
  usages > 2000 && usagesNear / usages > 0.7,
  'water sources whose Usage is the saved one: ' + usagesNear + ' of ' + usages,
);
must(pumped >= 20, 'a pump was bulldozed in the pipes view in too few cities: ' + pumped);
must(
  dense > 20000 && denseWet / dense > 0.999,
  'denser buildings that have water: ' + denseWet + ' of ' + dense,
);
console.log(
  'cities',
  files.length,
  '| pipes on level ground by the tables',
  levelOk,
  'of',
  level,
  '| on slopes',
  slopeOk,
  'of',
  slope,
  '| pumps within four tiles of water',
  pumps,
  '| denser buildings with water',
  denseWet,
  'of',
  dense,
  'in',
  piped,
  'piped cities (apart from ' + cut + ') |',
  networks,
  'pipe networks | sources using what the game saved',
  usagesNear,
  'of',
  usages,
  '| short of water',
  JSON.stringify(old),
  '| a network found twice',
  JSON.stringify(twice),
  '| pipe laid, saved, taken up and undone in',
  laid,
  '| a pump by it bulldozed in the pipes view in',
  pumped,
  '| lines over rough ground',
  rough,
  'laid on reshaped ground',
  roughLaid,
  '| corners eased beside them',
  eased,
  'refused',
  JSON.stringify(refused),
  'one laid, saved and undone in',
  roughUndone,
  '| bad',
  JSON.stringify(bad),
);
// no network in the game's own cities is short of water (they were saved with every denser
// building watered); one would mean the sharing rule is off
if (bad.length || old.length) {
  process.exit(1);
}

// ----- 2. a town that waits for water -----
const f =
  files.find((p) => /\.sct$/i.test(p) && /Bonn/.test(p)) || files.find((p) => /\.sct$/i.test(p));
const city = open(f);
const editor = new Editor(city, assets);
const N = editor.N;
editor.free = true;
const flat = (x, y) =>
  editor.inside(x, y) &&
  !editor.wet(x, y) &&
  !editor.buildingAt(x, y) &&
  !editor.pieceAt(x, y) &&
  new Set(editor.corners(x, y)).size === 1;
let X = -1;
let Y = -1;
const K = 36;
find: for (let y = 8; y < N - K - 2; y += 3) {
  for (let x = 8; x < N - K - 2; x += 3) {
    let ok = true;
    for (let j = -1; j <= K && ok; j++) {
      for (let i = -5; i <= K && ok; i++) {
        ok = flat(x + i, y + j);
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
  const l = editor.lineTiles(X + x0, Y + y0, X + x1, Y + y1);
  must(editor.layNet(k, l.tiles, l.alongX).ok, k + ' refused');
};
const item = (fam) => editor.catalogue().find((i) => i.fam === fam);
// four columns of blocks between streets at 0, 7, 14, 21 and 28; the two on the west will get water
// and the two on the east will not, and each half has homes, shops and industry
for (let i = 0; i <= 28; i += 7) {
  lay('road', i, 0, i, 28);
  lay('road', 0, i, 28, i);
}
[2, 10, 2, 10, 6, 3, 6, 3, 11, 2, 11, 2, 2, 7, 2, 7].forEach((code, i) =>
  editor.zone(
    editor.rectTiles(
      X + 1 + 7 * (i % 4),
      Y + 1 + 7 * (i >> 2),
      X + 6 + 7 * (i % 4),
      Y + 6 + 7 * (i >> 2),
    ),
    code,
  ),
);
must(editor.build(item(12111), X + 30, Y + 22) === null, 'coal plant refused');
lay('power', 29, 24, 28, 24);
city.day = dayOf(1950, 1, 2);
const sim = new Sim(city, editor, { invented: true, seed: 21 });
must(
  sim.ready &&
    sim.tuning.water.reach === 7 &&
    sim.tuning.water.make.get(12810) === 1500 &&
    sim.tuning.water.make.get(12840) === 600 &&
    sim.tuning.water.use.get(4700) === 14,
  'the water figures should come from SC3WaterLayer.ini',
);
const stageOf = (building) => sim.tuning.stageOf.get(building.fam) || 1;
const homes = () =>
  city.buildings.filter((building) => kindOfFam(building.fam) && !assets.isFiller(building.id));
const west = (b) => b.x < X + 14;
for (let n = 0; n < 730; n++) {
  sim.step();
}
must(
  sim.stats.pop > 2000 && homes().length > 120,
  'the town should have grown: ' + sim.stats.pop + ' people in ' + homes().length + ' buildings',
);
{
  const odd = homes().filter(
    (building) => stageOf(building) !== 1 || (kindOfFam(building.fam) === 'r' && building.w !== 1),
  );
  must(
    !odd.length,
    'without water nothing denser than the smallest kind may grow, and no home bigger than a tile: ' +
      odd.slice(0, 5).map((building) => building.fam + ' ' + building.w + 'x' + building.d),
  );
}
must(
  sim.needs().includes('City Needs Water') &&
    sim.stats.water.made === 0 &&
    !sim.watered.some((v) => v),
  'a town with no pump should need water',
);
const dryPop = sim.stats.pop;
// two water towers at the west edge and a pipe down the street at x = 7: seven tiles to each side
// waters x = 0 to 14
editor.free = false;
city.funds = 100000;
{
  // trees under a tower are cleared at the bulldozer's price a tile (docs/systems/PARKS-NOTES.md)
  const tower = item(12840);
  const wooded = [Y + 6, Y + 20]
    .flatMap((y) => editor.footprint(tower, X - 3, y))
    .filter(([x, y]) => city.floraAt(x, y)).length;
  const a = editor.build(tower, X - 3, Y + 6);
  const b = editor.build(tower, X - 3, Y + 20);
  must(
    a === null && b === null && city.funds === 100000 - 300 - wooded * 5,
    'two water towers should cost $150 each: ' + a + ', ' + b + ', ' + city.funds,
  );
}
{
  const a = editor.lineTiles(X - 1, Y + 7, X + 7, Y + 7);
  const b = editor.lineTiles(X + 7, Y, X + 7, Y + 28);
  const d = editor.lineTiles(X - 1, Y + 21, X + 7, Y + 21);
  const before = city.funds;
  for (const l of [a, b, d]) {
    must(editor.layPipe(l.tiles, l.alongX).ok, 'pipe refused');
  }
  must(
    before - city.funds === 5 * city.nets[1].length && city.nets[1].length === 9 + 29 + 9 - 2,
    'pipe should cost $5 a tile: ' + (before - city.funds) + ' for ' + city.nets[1].length,
  );
  must(
    editor.pipeAt(X + 7, Y + 7).id === 0x158 || editor.pipeAt(X + 7, Y + 7).id === 0x15b,
    'where the side pipe meets the main there should be a tee, got ' +
      editor.pipeAt(X + 7, Y + 7).id.toString(16),
  );
  must(
    editor.pipeAt(X - 1, Y + 7).id === 0x14f,
    'the pipe beside the tower should join it, got ' + editor.pipeAt(X - 1, Y + 7).id.toString(16),
  );
}
editor.free = true;
sim.survey();
// What the town's towers give: 600 each, less the little that the pollution of the water under
// them takes (sim/environment/water-pollution.js).
const towersGive = (from) => {
  let gives = 0;
  for (const building of from.city.buildings) {
    gives += building.fam === 12840 ? from.waterGiven(building) : 0;
  }
  return gives;
};
const bothTowers = (from) => {
  const made = from.stats.water.made;
  return made === towersGive(from) && made > 1150 && made <= 1200;
};
{
  const w = sim.stats.water;
  must(
    bothTowers(sim) &&
      w.sources === 2 &&
      w.wanted === w.used &&
      w.used > 0 &&
      !sim.needs().some((s) => /Water/.test(s)),
    'two towers should make 1,200: ' + JSON.stringify(w),
  );
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const near =
        (x >= X && x <= X + 14 && y >= Y - 7 && y <= Y + 35) ||
        (x >= X - 12 &&
          x <= X + 14 &&
          ((y >= Y - 2 && y <= Y + 14) || (y >= Y + 12 && y <= Y + 28)));
      if (!near) {
        must(
          !sim.watered[y * N + x],
          'water further than seven tiles from a pipe at ' + (x - X) + ',' + (y - Y),
        );
      }
    }
  }
  for (let y = Y; y <= Y + 28; y++) {
    must(
      sim.watered[y * N + X] === 1 && sim.watered[y * N + X + 14] === 1,
      'water should reach seven tiles from the pipe',
    );
    must(!sim.watered[y * N + X + 15], 'and not eight');
  }
}
let rebuilt = 0;
for (let n = 0; n < 365; n++) {
  rebuilt += sim.step().rebuilt;
}
{
  const all = homes();
  const w = all.filter(west);
  const e = all.filter((b) => !west(b) && b.x > X + 14);
  const big = w.filter((b) => stageOf(b) > 1);
  must(
    rebuilt > 0 && big.length > 15 && big.some((b) => b.w >= 2),
    'the watered half should be rebuilt denser within a year: ' +
      big.length +
      ' denser buildings, ' +
      rebuilt +
      ' pieces rebuilt',
  );
  must(
    all.filter((b) => stageOf(b) > 1).every((b) => sim.wet(b) || state(b) !== OCCUPIED),
    'a denser building on land without water',
  );
  must(
    e.length > 40 && e.every((b) => stageOf(b) === 1),
    'the dry half should still hold only the smallest kind',
  );
  must(
    sim.stats.pop > dryPop * 1.2,
    'the town should hold more people once half of it has water: ' +
      dryPop +
      ' then ' +
      sim.stats.pop,
  );
  console.log(
    'town on',
    path.basename(f),
    '| two years dry:',
    dryPop,
    'people, nothing denser than the smallest kind | a year after water: ',
    sim.stats.pop,
    'people,',
    big.length,
    'denser buildings on the watered half,',
    rebuilt,
    'pieces rebuilt, water',
    sim.stats.water.used,
    'of',
    sim.stats.water.made,
  );
}
// short supply: one tower cannot serve what two did, so the far end goes without and says so
{
  const far = city.buildings.find((building) => building.fam === 12840 && building.y > Y + 10);
  editor.bulldoze([[far.x, far.y]]);
  sim.survey();
  const w = sim.stats.water;
  if (w.short > 0) {
    must(
      sim.needs().includes('City Needs More Water') &&
        sim.watered.some((v) => v === 2) &&
        w.used <= w.made,
      'a short supply should leave the far tiles dry',
    );
  }
  must(editor.undo(), 'undo');
  sim.survey();
  must(bothTowers(sim), 'undo should bring the tower back');
}
// pipes that are not joined do not share: with the main cut in two, each tower serves only its
// own half (survey.js flow, SIMUTIL.DLL 0x1000e8c4), and with the south tower gone too the south
// half has no water: the north tower's water never crosses the cut
{
  const north = city.buildings.find((building) => building.fam === 12840 && building.y < Y + 10);
  const south = city.buildings.find((building) => building.fam === 12840 && building.y > Y + 10);
  const farSouth = (Y + 27) * N + X + 10;
  must(
    sim.stats.water.networks === 1 && sim.watered[farSouth] === 1,
    'one network should water the far south: ' + sim.stats.water.networks,
  );
  must(editor.bulldozePipes([[X + 7, Y + 14]]) === 1, 'the main should be cut');
  sim.survey();
  const w = sim.stats.water;
  must(
    w.networks === 2 &&
      sim.waterUse.get(north) <= sim.output.get(north) &&
      sim.waterUse.get(south) <= sim.output.get(south) &&
      sim.watered[farSouth] === 1,
    'two networks, each tower serving its own: ' +
      w.networks +
      ' ' +
      sim.waterUse.get(north) +
      ' ' +
      sim.waterUse.get(south),
  );
  editor.bulldoze([[south.x, south.y]]);
  sim.survey();
  must(
    sim.stats.water.networks === 1 && sim.watered[farSouth] === 0,
    "the north tower's water should not reach the cut-off south: " +
      sim.watered[farSouth] +
      ' ' +
      sim.waterUse.get(north) +
      ' of ' +
      sim.output.get(north),
  );
  must(editor.undo() && editor.undo(), 'undo');
  sim.survey();
  must(bothTowers(sim) && sim.stats.water.networks === 1, 'undo should join the pipes again');
  console.log(
    'pipes cut in two: two networks, each tower serves its own half | joined again, the north',
    'tower gives',
    sim.waterUse.get(north),
    'of its',
    sim.output.get(north),
  );
}
// no water at all: each pass a denser building without it is abandoned by the game's
// NoServicePercentage over its side (homes 15 in 100, so 7 for a lot two tiles wide), and an
// abandoned one is built afresh as the smallest kind, the only one that needs no water
// (sim/growth/developer.js); with water back the zone builds denser again
{
  const towers = city.buildings.filter((building) => building.fam === 12840);
  const denser = () => homes().filter((b) => stageOf(b) > 1 && state(b) !== 4);
  const before = denser().filter((b) => state(b) === OCCUPIED);
  editor.bulldoze(towers.map((b) => [b.x, b.y]));
  sim.survey();
  must(sim.stats.water.made === 0, 'no towers, no water');
  must(
    editor.pipeAt(X - 1, Y + 7).id === 0x4660,
    'with the tower gone the pipe beside it should end, got ' +
      editor.pipeAt(X - 1, Y + 7).id.toString(16),
  );
  for (let n = 0; n < 365; n++) {
    sim.step();
  }
  const d = denser();
  const left = before.filter((b) => city.buildings.includes(b) && state(b) === OCCUPIED).length;
  must(
    before.length > 10 && left < 0.6 * before.length,
    'a year without water should empty or replace most of the denser buildings: ' +
      left +
      ' of ' +
      before.length +
      ' still occupied',
  );
  must(
    homes().filter((b) => stageOf(b) === 1 && state(b) === OCCUPIED).length > 40,
    'the smallest kind should live on without water',
  );
  for (const b of towers) {
    must(editor.build(item(12840), b.x, b.y) === null, 'putting a tower back');
  }
  must(editor.pipeAt(X - 1, Y + 7).id === 0x14f, 'the pipe should join the tower again');
  for (let n = 0; n < 400; n++) {
    sim.step();
  }
  const back = denser().filter((b) => state(b) === OCCUPIED).length;
  must(back > 10, 'with water back the denser buildings should fill again: ' + back);
  const c2 = new City(city.toFile());
  must(
    pipeSig(c2) === pipeSig(city) && same(c2.serialize(), c2.raw),
    'the town reads back differently',
  );
  const s2 = new Sim(c2, new Editor(c2, assets), { invented: true, seed: 1 });
  must(
    bothTowers(s2) && s2.stats.water.used === sim.stats.water.used,
    'the saved town has other water',
  );
  console.log(
    'towers taken away: of',
    before.length,
    'denser buildings occupied',
    left,
    'are a year on,',
    d.filter((b) => state(b) === ABANDONED).length,
    'denser stand abandoned | put back:',
    back,
    'occupied again a year on',
  );
}
// a pump needs water close by and power; a tower only power
{
  const pump = item(12810);
  const spots = [];
  for (let y = 4; y < N - 4 && spots.length < 2; y++) {
    for (let x = 4; x < N - 4 && spots.length < 2; x++) {
      if (flat(x, y) && !editor.pipeAt(x, y) && !city.zoneAt(x, y)) {
        const d = editor.waterNear(x, y, 1, 1, 4);
        if (
          spots.length === 0
            ? d === 1
            : d === 0 && !editor.waterNear(x, y, 1, 1, 8) && Math.abs(x - X) > 45
        ) {
          spots.push([x, y]);
        }
      }
    }
  }
  if (spots.length === 2) {
    const made = sim.stats.water.made;
    for (const [x, y] of spots) {
      must(editor.build(pump, x, y) === null, 'pump refused');
    }
    sim.survey();
    must(
      sim.stats.water.made === made && sim.stats.water.idle === 2,
      'pumps with no power should stand idle',
    );
    for (const [x, y] of spots) {
      must(
        editor.build(item(12118), x + 1, y) === null ||
          editor.build(item(12118), x - 1, y) === null ||
          editor.build(item(12118), x, y + 1) === null ||
          editor.build(item(12118), x, y - 1) === null,
        'wind plant refused',
      );
    }
    sim.survey();
    const gain = sim.stats.water.made - made;
    must(
      gain > 1400 && gain <= 1500 && sim.stats.water.idle === 1,
      'the pump beside water should make 1,500 once it has power and the one far from water nothing: ' +
        JSON.stringify(sim.stats.water),
    );
    console.log(
      'a pump beside water with power makes 1,500; one far from water, or without power, nothing',
    );
  } else {
    console.log('(no place on this map to try a pump beside water and one far from it)');
  }
}

// ----- 3. the underground view -----
{
  const scene = new Scene(city, assets, 3, 0, {
    underground: true,
    water: sim.watered,
    grid: false,
  });
  const px = (x, y) => {
    const [sx, sy] = scene.tileToScreen(x, y);
    const surf = new Surface(9, 5, Math.round(sx) - 4, Math.round(sy) - 2);
    scene.render(surf);
    const v = surf.px[2 * 9 + 4];
    return [v & 255, (v >>> 8) & 255, (v >>> 16) & 255];
  };
  const near = (got, want, what) =>
    must(
      Math.max(...got.map((v, i) => Math.abs(v - want[i]))) <= 14,
      what + ' should be near ' + want + ' in the underground view, is ' + got,
    );
  const pick = (test) => {
    for (let y = Y - 6; y < Y + 34; y++) {
      for (let x = X - 10; x < X + 36; x++) {
        if (
          !editor.pipeAt(x, y) &&
          !editor.pipeAt(x, y - 1) &&
          !editor.pipeAt(x - 1, y) &&
          !editor.pipeAt(x + 1, y) &&
          !editor.pipeAt(x, y + 1) &&
          test(x, y)
        ) {
          return [x, y];
        }
      }
    }
    return null;
  };
  const bare = (x, y) => !editor.buildingAt(x, y) && !editor.pieceAt(x, y);
  const wetAt = (x, y) => sim.watered[y * N + x] === 1;
  const spots = {
    'a watered building': [
      pick(
        (x, y) => editor.buildingAt(x, y) && kindOfFam(editor.buildingAt(x, y).fam) && wetAt(x, y),
      ),
      [40, 55, 115],
    ],
    'a building without water': [
      pick(
        (x, y) => editor.buildingAt(x, y) && kindOfFam(editor.buildingAt(x, y).fam) && !wetAt(x, y),
      ),
      [122, 70, 32],
    ],
    'bare ground without water': [
      pick((x, y) => bare(x, y) && !city.zoneAt(x, y) && !wetAt(x, y) && x > X + 30),
      [82, 58, 40],
    ],
    'bare ground with water': [
      pick((x, y) => bare(x, y) && !city.zoneAt(x, y) && wetAt(x, y)),
      [82, 77, 73],
    ],
    'a road': [
      pick(
        (x, y) =>
          editor.pieceAt(x, y) &&
          editor.kindsOf(editor.pieceAt(x, y).id).includes('road') &&
          !wetAt(x, y),
      ),
      [82, 77, 73],
    ],
  };
  const seen = {};
  for (const k in spots) {
    const [at, want] = spots[k];
    must(at, 'no tile to look at for ' + k);
    const got = px(at[0], at[1]);
    seen[k] = got.join(',');
    near(got, want, k);
  }
  // zoned land with nothing on it, with and without water: lay a fresh strip of zone across the
  // edge of the water
  editor.zone(editor.rectTiles(X + 12, Y - 3, X + 18, Y - 2), 2);
  sim.survey();
  const s2 = new Scene(city, assets, 3, 0, { underground: true, water: sim.watered, grid: false });
  const p2 = (x, y) => {
    const [sx, sy] = s2.tileToScreen(x, y);
    const surf = new Surface(9, 5, Math.round(sx) - 4, Math.round(sy) - 2);
    s2.render(surf);
    const v = surf.px[2 * 9 + 4];
    return [v & 255, (v >>> 8) & 255, (v >>> 16) & 255];
  };
  must(
    wetAt(X + 13, Y - 3) && !wetAt(X + 17, Y - 3),
    'the strip should straddle the edge of the water',
  );
  const teal = p2(X + 13, Y - 3);
  const orange = p2(X + 17, Y - 3);
  near(teal, [55, 75, 90], 'empty zoned land with water');
  // on this town's higher ground; the longplay's (131, 97, 72) is on low ground, where the soil is
  // paler
  near(orange, [108, 78, 53], 'empty zoned land without water');
  must(
    s2.build().some((item) => /pipe/i.test(item.name)) &&
      s2.build().some((item) => /tower/i.test(item.name)),
    'the underground view should draw the pipes and the water towers',
  );
  must(s2.missing === 0, 'pipe or tower artwork missing: ' + s2.missing);
  console.log(
    'underground view at zoom 4/5 |',
    Object.entries(seen)
      .map(([k, v]) => k + ' ' + v)
      .join(' | '),
    '| empty zone with water',
    teal.join(','),
    '| without',
    orange.join(','),
  );
}
