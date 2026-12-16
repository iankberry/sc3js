// Exercises what trees do to pollution (sim/environment/trees.js) and the kind of tree the Place
// Trees tool plants (edit/land.js), without a browser.
//  1. The settings.  The game's pollution table gives a tile of trees 4 off the air and 5 off the
//     water, each for 5 tiles; one tile of trees reaches 61 tiles, the furthest 4 off by the
//     game's measure, and takes the full amount from its own.
//  2. The game's pollution maps.  Every city keeps the sums its sources make for each square of
//     2 x 2 tiles, the water's and then the air's.  Further than 26 tiles from every building
//     those sums are the trees' alone, and the rule here gives each of them to the unit in every
//     file that has such squares but Seoul and the scenario made from it, where two spots still
//     hold the cleaning of trees that are no longer on the map.
//  3. In a city.  In Farmsville a wood planted beside the dirtiest building takes pollution out
//     of the air and the water there, a thicker wood takes no more than a thin one, bulldozing it
//     gives the pollution back, and nowhere does pollution go below nothing.  Land value by the
//     wood does not fall.
//  4. The kind of tree.  The game picks palm, deciduous or pine by how high the tile stands above
//     the sea.  That rule agrees with at least 98 of every 100 trees in every file, and with all
//     of them in at least 15 files; where the game tosses a coin both kinds are found.  The Place Trees tool
//     plants by the same rule, and a tree keeps its kind as it grows.
//  5. Every form of tree.  The game's table has, for each of four kinds (wetlands, palm,
//     deciduous, pine), the sizes 0 to 6, a second picture the game may draw by the toss of a coin
//     (for the biggest trees: "Five Huge Palm Trees" and the like) and a burned tree.  Every entry
//     has a record and a picture in the standard set and in each of the four tree sets.  The toss
//     shows in the flammability map a saved city keeps: of the biggest trees about half are saved
//     with the first picture's figure and half with the second's, and smaller trees with their
//     one figure.  The page's own coin falls each way about as often and the same way each time.
//  6. A fire in the trees.  A tile of trees that burns down is left as the game's "Burned Tree",
//     written as the game writes it: it is drawn and named, cannot burn again, cannot be planted
//     over, still counts as trees for the air, comes back from a saved file, and the bulldozer
//     clears it.
//  7. Names by tree set.  Every set's records keep the standard set's own names (property 0x64),
//     but each names a text of the game's by property 0x6d, and the four other sets' texts are
//     their own: Query and the drawn tree show that text (docs/systems/TREES-NOTES.md).
// usage: node checks/checktrees.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
import {
  BURNED_TREE,
  City,
  FLORA_TYPE,
  TREE_BIGGEST,
  floraId,
  isBurnedTree,
  kindOfTree,
  tileCoin,
} from '../src/city/city.js';
import { Editor } from '../src/edit/editor.js';
import { DECIDUOUS, PALM, PINE, TREE_HEIGHTS } from '../src/edit/land.js';
import { FLORA, POLLUTION_SQUARE } from '../src/sim/growth/aura.js';
import { queryAt } from '../src/query/query.js';
import { Scene } from '../src/render/scene.js';
import { Sim } from '../src/sim/sim.js';
import { spreadOf, tilesApart, treeCleaning, treeFigures } from '../src/sim/environment/trees.js';
import { loadAssets } from './render-node.mjs';
import { cityFiles, must } from './kit.mjs';
const root = process.argv[2] || GAME;
const assets = loadAssets(root);
const files = cityFiles(path.join(root, 'Cities'), /\.(sc3|st3|snr)$/i);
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

// how far from every building a square must be for its sums to be the trees' alone: further than
// the longest reach in the pollution table (25 tiles)
const CLEAR = 26;

// The game's sums of pollution sources for a city: { water(sx, sy), air(sx, sy) } for the square
// of 2 x 2 tiles at (sx, sy), or null where the file keeps none.  They follow the garbage planes
// in the pollution layer: two planes of a 16-bit figure a tile, 1,029 bytes, a 16-bit figure for
// every square, then the water's sums and the air's, a whole number of four bytes for every
// square in the file's order of tiles.
const savedSums = (city) => {
  const N = city.N;
  const across = N / POLLUTION_SQUARE;
  const at = city.garbageAt + 2 * N * N + 1029 + (N * N) / 2;
  if (!city.garbageAt || at + 2 * N * N > city.raw.length) {
    return null;
  }
  const read = (plane) => (sx, sy) =>
    city.view.getInt32(at + plane * N * N + 4 * ((across - 1 - sx) * across + sy), true);
  return { water: read(0), air: read(1) };
};

// ----- 1. the settings -----
const figures = (() => {
  const { sim } = start(pick('Farmsville'));
  return treeFigures(sim.tuning);
})();
{
  must(FLORA === 300, 'trees are kind ' + FLORA);
  must(figures.air && figures.air.join() === '-4,5', 'trees and the air: ' + figures.air);
  must(figures.water && figures.water.join() === '-5,5', 'trees and the water: ' + figures.water);
  must(tilesApart(3, -3) === 4 && tilesApart(-4, 1) === 4 && tilesApart(4, 2) === 5, 'distances');
  const air = spreadOf(figures.air);
  const water = spreadOf(figures.water);
  const at = (spread, dx, dy) => (spread.find((s) => s[0] === dx && s[1] === dy) || [0, 0, 0])[2];
  must(air.length === 61 && water.length === 61, 'a tree reaches ' + air.length + ' tiles');
  must(at(air, 0, 0) === -4 && at(water, 0, 0) === -5, 'on its own tile');
  must(at(air, 1, 1) === -3 && at(water, 1, 1) === -4, 'one tile off');
  must(at(air, 2, 2) === -2 && at(air, 3, 0) === -2 && at(water, 3, 0) === -2, 'three tiles off');
  must(at(air, 3, 3) === -1 && at(water, -4, 1) === -1 && at(water, 4, 2) === 0, 'at the edge');
  console.log(
    '1. settings: a tile of trees takes 4 off the air and 5 off the water, over ' +
      air.length +
      ' tiles: ok',
  );
}

// ----- 2. the game's own sums -----
{
  let fitted = 0;
  let squaresSeen = 0;
  let treesSeen = 0;
  // files whose sums still hold trees that are no longer on the map
  const ghosts = [];
  for (const f of files) {
    const city = open(f);
    const saved = savedSums(city);
    if (!saved) {
      continue;
    }
    const N = city.N;
    const near = new Uint8Array(N * N);
    for (const b of city.buildings) {
      for (let y = Math.max(0, b.y - CLEAR); y < Math.min(N, b.y + (b.d || 1) + CLEAR); y++) {
        near.fill(
          1,
          y * N + Math.max(0, b.x - CLEAR),
          y * N + Math.min(N, b.x + (b.w || 1) + CLEAR),
        );
      }
    }
    const floraAt = (x, y) => city.floraAt(x, y);
    const air = treeCleaning(N, floraAt, figures.air);
    const water = treeCleaning(N, floraAt, figures.water);
    let squares = 0;
    let cleaned = 0;
    let missed = 0;
    for (let sy = 0; sy < air.across; sy++) {
      for (let sx = 0; sx < air.across; sx++) {
        const x = sx * POLLUTION_SQUARE;
        const y = sy * POLLUTION_SQUARE;
        if (near[y * N + x] || near[(y + 1) * N + x + 1]) {
          continue;
        }
        squares++;
        const k = sy * air.across + sx;
        const wantAir = saved.air(sx, sy);
        const wantWater = saved.water(sx, sy);
        cleaned += wantAir < 0 ? 1 : 0;
        if (air.squares[k] * 4 !== wantAir || water.squares[k] * 4 !== wantWater) {
          missed++;
          // the game may remember trees that are gone, never the other way round
          must(
            air.squares[k] * 4 > wantAir && water.squares[k] * 4 > wantWater,
            path.basename(f) +
              ' square ' +
              sx +
              ',' +
              sy +
              ': air ' +
              air.squares[k] * 4 +
              ' for ' +
              wantAir +
              ', water ' +
              water.squares[k] * 4 +
              ' for ' +
              wantWater,
          );
        }
      }
    }
    if (missed) {
      ghosts.push(path.basename(f));
      must(missed < squares * 0.2, path.basename(f) + ': ' + missed + ' of ' + squares + ' off');
    }
    if (cleaned) {
      fitted++;
      squaresSeen += squares;
      treesSeen += cleaned;
    }
  }
  must(fitted >= 20, 'only ' + fitted + ' files have trees away from every building');
  must(
    ghosts.length <= 2 && ghosts.every((name) => name.startsWith('Seoul')),
    'sums off in ' + ghosts.join(', '),
  );
  must(treesSeen >= 5000, 'only ' + treesSeen + ' squares with trees near');
  console.log(
    '2. saved sums: ' +
      squaresSeen +
      ' squares away from every building in ' +
      fitted +
      ' files, ' +
      treesSeen +
      ' of them cleaned by trees, to the unit in all but ' +
      ghosts.length +
      ' (Seoul): ok',
  );
}

// ----- 3. in a city -----
{
  const { city, editor, sim } = start(pick('Farmsville'));
  const N = city.N;
  editor.free = true;
  sim.survey();
  // bare, dry ground with nothing built on it, nearest the dirtiest building
  const dirty = city.buildings
    .filter((b) => (b.st & 255) === 1 && (sim.tuning.air.get(b.fam) || [0])[0] > 0)
    .sort((a, b) => sim.tuning.air.get(b.fam)[0] - sim.tuning.air.get(a.fam)[0])[0];
  must(dirty, 'Farmsville has nothing that smokes');
  const bare = (x, y) => editor.canPlant(x, y) && !city.floraAt(x, y) && !city.zoneAt(x, y);
  let wood = null;
  for (let r = 1; r < 12 && !wood; r++) {
    for (let y = dirty.y - r; y <= dirty.y + r && !wood; y++) {
      for (let x = dirty.x - r; x <= dirty.x + r && !wood; x++) {
        const tiles = editor.rectTiles(x, y, x + 2, y + 2);
        if (tiles.every(([tx, ty]) => bare(tx, ty))) {
          wood = tiles;
        }
      }
    }
  }
  must(wood, 'no bare ground by the ' + dirty.fam);
  const [mx, my] = wood[4];
  // the water's pollution and the air's move month by month (sim/environment/water-pollution.js,
  // sim/environment/air-pollution.js): they are left to settle before the wood is planted and given
  // a few months after each change
  const months = (count) => {
    for (let month = 0; month < count; month++) {
      sim.foulMonth();
      sim.airMonth();
    }
  };
  months(60);
  const airBefore = sim.airAt(mx, my);
  const foulBefore = sim.foulAt(mx, my);
  const valueBefore = sim.squareValue((mx + 3) >> 1, my >> 1);
  must(airBefore > 20, 'the air by the ' + dirty.fam + ' is clean: ' + airBefore);
  must(editor.plant(wood) === 9, 'the wood was not planted');
  sim.survey();
  months(6);
  const airWith = sim.airAt(mx, my);
  const foulWith = sim.foulAt(mx, my);
  // nine tiles of trees round the middle one: the middle square of four tiles loses what the nine
  // spread onto it
  must(
    airBefore - airWith > 15 && airBefore - airWith < 36,
    'the wood took ' + (airBefore - airWith),
  );
  must(foulWith < foulBefore || foulBefore === 0, 'the water is no cleaner');
  must(sim.squareValue((mx + 3) >> 1, my >> 1) >= valueBefore, 'land value fell by the wood');
  // a thicker wood cleans no more: the game counts the tile, not the trees on it
  must(editor.plant(wood) === 9, 'the wood did not thicken');
  must((city.floraAt(mx, my) & 15) === 2, 'the trees did not grow');
  sim.survey();
  months(6);
  must(sim.airAt(mx, my) === airWith, 'a thicker wood cleans more');
  // nowhere below nothing, and woods far from smoke sit at nothing
  let least = Infinity;
  let clean = 0;
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const air = sim.airAt(i, j);
      least = Math.min(least, air, sim.foulAt(i, j));
      clean += city.floraAt(i, j) && air === 0 ? 1 : 0;
    }
  }
  must(least === 0, 'pollution of ' + least);
  must(clean > 500, 'only ' + clean + ' tiles of trees stand in clean air');
  // the bulldozer gives the pollution back
  must(editor.bulldoze(wood) === 9, 'the wood was not cleared');
  sim.survey();
  months(6);
  must(sim.airAt(mx, my) === airBefore, 'the air after the bulldozer');
  must(sim.foulAt(mx, my) === foulBefore, 'the water after the bulldozer');
  console.log(
    '3. Farmsville: nine tiles of trees by the ' +
      dirty.fam +
      ' take the air from ' +
      airBefore.toFixed(1) +
      ' to ' +
      airWith.toFixed(1) +
      ' and the water from ' +
      foulBefore +
      ' to ' +
      foulWith +
      ', back when bulldozed: ok',
  );
}

// ----- 4. the kind of tree -----
{
  // the kinds the game's rule allows at a height above the sea
  const allowed = (above) => {
    const kinds = [];
    if (above >= 1 && above <= TREE_HEIGHTS.palmTop) {
      kinds.push(PALM);
    }
    if (above < 1 || above >= TREE_HEIGHTS.deciduous) {
      kinds.push(DECIDUOUS);
    }
    if (above >= TREE_HEIGHTS.pine && above < TREE_HEIGHTS.end) {
      kinds.push(PINE);
    }
    return kinds;
  };
  let trees = 0;
  let wrong = 0;
  let exact = 0;
  let cities = 0;
  const tossed = { low: [0, 0], high: [0, 0] };
  for (const f of files) {
    const city = open(f);
    const N = city.N;
    const sea = city.seaLevel();
    let here = 0;
    let off = 0;
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const kind = city.floraAt(x, y) >> 4;
        if (kind < PALM || kind > PINE) {
          continue;
        }
        here++;
        const above = city.landAt(x, y) - sea;
        const kinds = allowed(above);
        off += kinds.includes(kind) ? 0 : 1;
        if (kinds.length === 2 && kinds.includes(kind)) {
          tossed[kinds[0] === PALM ? 'low' : 'high'][kind === kinds[0] ? 0 : 1]++;
        }
      }
    }
    if (here >= 50) {
      cities++;
      exact += off ? 0 : 1;
      must(
        off <= here * 0.02,
        path.basename(f) + ': ' + off + ' of ' + here + ' trees off the rule',
      );
    }
    trees += here;
    wrong += off;
  }
  must(cities >= 30 && exact >= 15, exact + ' of ' + cities + ' files fit to the tree');
  const share = ([a, b]) => a / (a + b);
  must(share(tossed.low) > 0.3 && share(tossed.low) < 0.7, 'palm or deciduous: ' + tossed.low);
  must(share(tossed.high) > 0.3 && share(tossed.high) < 0.7, 'deciduous or pine: ' + tossed.high);
  // the tool
  const { city, editor } = start(pick('Farmsville'));
  editor.free = true;
  const N = city.N;
  const sea = city.seaLevel();
  const planted = { [PALM]: 0, [DECIDUOUS]: 0, [PINE]: 0 };
  const done = [];
  for (let y = 1; y < N - 1 && done.length < 400; y += 2) {
    for (let x = 1; x < N - 1 && done.length < 400; x += 3) {
      if (editor.canPlant(x, y) && !city.floraAt(x, y) && !city.zoneAt(x, y)) {
        must(editor.plant([[x, y]]) === 1, 'no tree at ' + x + ',' + y);
        const code = city.floraAt(x, y);
        must((code & 15) === 1, 'a new tree of size ' + (code & 15));
        must(
          allowed(city.landAt(x, y) - sea).includes(code >> 4),
          'kind ' + (code >> 4) + ' at ' + (city.landAt(x, y) - sea) + ' above the sea',
        );
        planted[code >> 4]++;
        done.push([x, y, code]);
      }
    }
  }
  must(done.length === 400, 'only ' + done.length + ' trees planted');
  // by the shore only palms, a little higher only deciduous trees
  const bareAt = (low, high) => {
    for (let y = 1; y < N - 1; y++) {
      for (let x = 1; x < N - 1; x++) {
        const above = city.landAt(x, y) - sea;
        if (above >= low && above <= high && editor.canPlant(x, y) && !city.floraAt(x, y)) {
          return [x, y];
        }
      }
    }
    return null;
  };
  const shore = bareAt(1, TREE_HEIGHTS.deciduous - 1);
  const slope = bareAt(TREE_HEIGHTS.palmTop + 1, TREE_HEIGHTS.pine - 1);
  must(shore && slope, 'no bare ground by the shore or above it');
  must(editor.plant([shore]) === 1 && city.floraAt(...shore) >> 4 === PALM, 'no palm by the shore');
  must(editor.plant([slope]) === 1 && city.floraAt(...slope) >> 4 === DECIDUOUS, 'the slope');
  planted[PALM]++;
  planted[DECIDUOUS]++;
  must(planted[DECIDUOUS] > 0 && planted[PINE] > 0, 'kinds planted: ' + JSON.stringify(planted));
  // growing keeps the kind, and planting the same bare tile again gives the same tree
  const [gx, gy, code] = done[0];
  must(editor.plant([[gx, gy]]) === 1 && city.floraAt(gx, gy) === code + 1, 'the tree grew');
  must(editor.bulldoze([[gx, gy]]) === 1 && city.floraAt(gx, gy) === 0, 'the tree stands');
  must(editor.plant([[gx, gy]]) === 1 && city.floraAt(gx, gy) === code, 'another kind of tree');
  console.log(
    '4. kinds: ' +
      (trees - wrong) +
      ' of ' +
      trees +
      ' trees in ' +
      cities +
      ' files stand where the rule puts their kind (' +
      exact +
      ' files to the tree); the tool planted ' +
      planted[PALM] +
      ' palms, ' +
      planted[DECIDUOUS] +
      ' deciduous and ' +
      planted[PINE] +
      ' pines: ok',
  );
}

// ----- 5. every form of tree -----
{
  const WETLANDS = 1;
  const SETS = [null, 'c55a6d62', 'c55a6d84', '79ef435a', '39edf62b'];
  // the game's names in the standard set, by kind: the smallest, the biggest, its second picture
  const NAMES = {
    [PALM]: ['Tiny Palm Tree', 'Five Palm Trees', 'Five Huge Palm Trees'],
    [DECIDUOUS]: ['Small Deciduous Tree', 'Four Deciduous Trees', /^Variation on a Theme/],
    [PINE]: ['Small Pine Tree', 'Five Big Pine Trees', 'Five Huge Pine Trees'],
  };
  const named = (id) => (assets.occupant(FLORA_TYPE, id).get(0x64) || [])[0];
  let records = 0;
  for (const set of SETS) {
    assets.use({ building: null, flora: set, landscape: null });
    for (const kind of [WETLANDS, PALM, DECIDUOUS, PINE]) {
      for (let size = 0; size <= 9; size++) {
        for (const second of [false, true]) {
          const id = floraId((kind << 4) | size, second);
          const record = id === null ? null : assets.occupant(FLORA_TYPE, id);
          must(record && record.get(0x64), 'no record for kind ' + kind + ' size ' + size);
          must(
            (record.get(0x65) || [])[0] === FLORA,
            'kind ' + kind + ' size ' + size + ' is no tree',
          );
          // a picture for it, at every zoom
          const key = record.get(0x67);
          const table = key && assets.spriteTable(key[0]);
          must(
            table && [0, 1, 2, 3, 4].every((zoom) => table.entries[zoom * 4]),
            'no picture for kind ' + kind + ' size ' + size + ' in set ' + set,
          );
          records++;
          // only the burned tree cannot burn
          must(!record.get(0x6e) === size >= 8, 'flammability of kind ' + kind + ' size ' + size);
        }
      }
    }
  }
  assets.use({ building: null, flora: null, landscape: null });
  for (const kind of [PALM, DECIDUOUS, PINE]) {
    const [smallest, biggest, second] = NAMES[kind];
    must(named(floraId(kind << 4)) === smallest, 'the smallest of kind ' + kind);
    must(named(floraId((kind << 4) | TREE_BIGGEST)) === biggest, 'the biggest of kind ' + kind);
    const other = named(floraId((kind << 4) | TREE_BIGGEST, true));
    must(typeof second === 'string' ? other === second : second.test(other), 'second: ' + other);
    must(floraId((kind << 4) | 7) === floraId((kind << 4) | TREE_BIGGEST), 'size 7');
    must(floraId((kind << 4) | 5, true) === floraId((kind << 4) | 5), 'a second smaller tree');
    must(named(floraId((kind << 4) | 8)) === 'Burned Tree', 'the burned tree of kind ' + kind);
  }
  must(named(floraId(WETLANDS << 4)) === 'Wetlands', 'wetlands');
  must(named(floraId(BURNED_TREE)) === 'Burned Tree' && isBurnedTree(BURNED_TREE), 'burned');
  must(floraId(0x50) === null && floraId(0x0a) === null && floraId(0x2a) === null, 'no tree');
  // the game's toss, as its flammability maps kept it
  const toss = { first: 0, second: 0, neither: 0, small: 0, smallOff: 0 };
  for (const f of files) {
    const { city, editor, sim } = start(f);
    const N = city.N;
    const g = city.marks.indexOf(city.gridMark);
    const at = city.marks[g + 23];
    const end = g + 24 < city.marks.length ? city.marks[g + 24] : city.raw.length;
    if (at === undefined || end - at - 8 < N * N) {
      continue;
    }
    const own = (id) => (assets.occupant(FLORA_TYPE, id).get(0x6e) || [0])[0];
    // files whose map was never worked out hold nothing for a tree
    let filled = 0;
    const seen = { first: 0, second: 0, neither: 0, small: 0, smallOff: 0 };
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const code = city.floraAt(x, y);
        if (!code || editor.buildingIndex[y * N + x]) {
          continue;
        }
        const saved = city.raw[at + 8 + (N - 1 - x) * N + y];
        filled += saved ? 1 : 0;
        const first = sim.flammable(own(floraId(code)), x, y);
        const second = sim.flammable(own(floraId(code, true)), x, y);
        if ((code & 15) < TREE_BIGGEST) {
          seen.small++;
          seen.smallOff += saved === first ? 0 : 1;
        } else if (first !== second) {
          seen[saved === first ? 'first' : saved === second ? 'second' : 'neither']++;
        }
      }
    }
    // files that fit their smaller trees are the ones whose map is the city's as it stands
    if (filled && seen.smallOff < seen.small * 0.01) {
      for (const k in toss) {
        toss[k] += seen[k];
      }
    }
  }
  const tossed = toss.first + toss.second;
  must(tossed > 10000, 'only ' + tossed + ' of the biggest trees in the maps');
  must(toss.neither < tossed * 0.01, toss.neither + ' of the biggest trees fit neither picture');
  must(toss.first > tossed * 0.45 && toss.first < tossed * 0.55, 'the toss: ' + toss.first);
  // the page's coin
  let heads = 0;
  let again = 0;
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      heads += tileCoin(x, y, 1) ? 1 : 0;
      again += tileCoin(x, y, 1) === tileCoin(x + 1, y, 1) ? 1 : 0;
    }
  }
  must(Math.abs(heads / 65536 - 0.5) < 0.02 && Math.abs(again / 65536 - 0.5) < 0.02, 'the coin');
  must(tileCoin(17, 40, 1) === tileCoin(17, 40, 1), 'the coin changes its mind');
  // a wood of the biggest trees shows both pictures
  {
    const { city } = start(pick('Farmsville'));
    const ids = new Set();
    for (let y = 0; y < city.N; y++) {
      for (let x = 0; x < city.N; x++) {
        if ((city.floraAt(x, y) & 15) === TREE_BIGGEST) {
          ids.add(city.treeIdAt(x, y));
        }
      }
    }
    must(ids.size >= 4, 'the biggest trees of Farmsville have ' + ids.size + ' pictures');
  }
  console.log(
    '5. forms: ' +
      records +
      ' entries with a record and a picture in ' +
      SETS.length +
      ' sets; of ' +
      tossed +
      ' biggest trees in the saved maps ' +
      toss.first +
      ' have the first picture and ' +
      toss.second +
      ' the second (' +
      toss.small +
      ' smaller trees, ' +
      toss.smallOff +
      ' off): ok',
  );
}

// ----- 6. a fire in the trees -----
{
  const f = pick('Farmsville');
  const { city, editor, sim } = start(f);
  const N = city.N;
  editor.free = true;
  // a tile of trees with no trees and nothing built within three tiles, so nothing else catches
  let lone = null;
  for (let y = 4; y < N - 4 && !lone; y++) {
    for (let x = 4; x < N - 4 && !lone; x++) {
      if (!city.floraAt(x, y) || editor.buildingAt(x, y)) {
        continue;
      }
      let alone = true;
      for (let j = -3; j <= 3 && alone; j++) {
        for (let i = -3; i <= 3 && alone; i++) {
          alone = !(i || j) || (!city.floraAt(x + i, y + j) && !editor.buildingAt(x + i, y + j));
        }
      }
      lone = alone ? [x, y] : null;
    }
  }
  must(lone, 'no lone tree in Farmsville');
  const [x, y] = lone;
  sim.survey();
  const airSum = () => sim.airMade().reduce((sum, v) => sum + v, 0);
  const cleanBefore = airSum();
  // no fire station may put it out
  sim.protection = () => 0;
  must(sim.ignite(x, y, 2), 'the tree did not catch fire');
  let ticks = 0;
  while (sim.fires.length && ticks++ < 5000) {
    sim.fireTick();
  }
  must(!sim.fires.length, 'the fire did not end');
  must(sim.burntDown.trees === 1, sim.burntDown.trees + ' tiles of trees burnt down');
  must(city.floraAt(x, y) === BURNED_TREE, 'the tile holds ' + city.floraAt(x, y).toString(16));
  must(!sim.burnable(x, y) && !sim.ignite(x, y), 'a burned tree burns again');
  const q = queryAt(sim, x, y);
  must(q.name === 'Burned Tree' && q.what === 'trees', 'Query says ' + q.name);
  const scene = new Scene(city, assets, 3, 0, {});
  const drawn = scene.build().find((item) => item.at && item.at[0] === x && item.at[1] === y);
  must(
    drawn && drawn.name === 'Burned Tree' && !scene.unknownFlora,
    'the burned tree is not drawn',
  );
  // it is still a tile of trees to the pollution maps, as its record's kind says
  sim.survey();
  must(airSum() === cleanBefore, 'a burned tree stopped cleaning');
  // nothing is planted over it
  must(!editor.canPlant(x, y) && editor.plant([[x, y]]) === 0, 'trees planted on a burned tree');
  // saved and read again
  const again = new City(city.toFile());
  must(again.floraAt(x, y) === BURNED_TREE, 'the burned tree was not saved');
  must(again.treeIdAt(x, y) === floraId(BURNED_TREE), 'the saved burned tree');
  // the bulldozer clears it, and then a tree can be planted
  must(editor.bulldoze([[x, y]]) === 1 && city.floraAt(x, y) === 0, 'the bulldozer left it');
  must(editor.plant([[x, y]]) === 1 && (city.floraAt(x, y) & 15) === 1, 'no new tree');
  console.log(
    '6. fire: the trees at ' +
      x +
      ',' +
      y +
      ' burned down in ' +
      ticks +
      ' ticks and stand as a "Burned Tree", saved, cleared and planted again: ok',
  );
}
// ----- 7. names by tree set -----
{
  const SETS = [null, 'c55a6d62', 'c55a6d84', '79ef435a', '39edf62b'];
  const WORD = { [PALM]: 'Palm Tree', [DECIDUOUS]: 'Deciduous Tree', [PINE]: 'Pine Tree' };
  let names = 0;
  let ownText = 0;
  const differ = {};
  for (const set of SETS) {
    assets.use({ building: null, flora: set, landscape: null });
    differ[set] = 0;
    for (const kind of [PALM, DECIDUOUS, PINE]) {
      for (let size = 0; size <= TREE_BIGGEST; size++) {
        for (const second of [false, true]) {
          const id = floraId((kind << 4) | size, second);
          must(kindOfTree(id) === kind, 'record ' + id.toString(16) + ' is of kind ' + kind);
          const record = assets.occupant(FLORA_TYPE, id);
          const own = record.get(0x64)[0];
          // the records' own names are the slot's, whatever the set draws
          must(own.includes(WORD[kind]), 'set ' + set + ' calls ' + id.toString(16) + ' ' + own);
          // and each names a text of the game's, which is what is shown
          const shown = assets.buildingName(FLORA_TYPE, id);
          must(record.get(0x6d) && shown, 'set ' + set + ': no text for ' + id.toString(16));
          ownText += shown !== own ? 1 : 0;
          differ[set] += shown !== own ? 1 : 0;
          names++;
        }
      }
    }
  }
  // the standard set's texts are its records' names; every other set has words of its own
  must(differ.null === 0, 'the standard set is named as its records');
  for (const set of SETS.slice(1)) {
    must(differ[set] > 12, 'set ' + set + ' has only ' + differ[set] + ' names of its own');
  }
  // the Query window and the drawn trees of a city in the North West set
  const { city, editor, sim } = start(pick('Farmsville'));
  city.sets.flora = '39edf62b';
  assets.use(city.sets);
  let at = null;
  for (let y = 4; y < city.N - 4 && !at; y++) {
    for (let x = 4; x < city.N - 4 && !at; x++) {
      at = city.floraAt(x, y) && !editor.buildingAt(x, y) ? [x, y] : null;
    }
  }
  must(at, 'no tile of trees in Farmsville');
  const [x, y] = at;
  city.setFlora(x, y, (PALM << 4) | TREE_BIGGEST);
  const id = city.treeIdAt(x, y);
  const expected = assets.buildingName(FLORA_TYPE, id);
  const q = queryAt(sim, x, y);
  must(
    q.what === 'trees' &&
      q.name === expected &&
      expected !== assets.occupant(FLORA_TYPE, id).get(0x64)[0],
    'Query says ' + q.name,
  );
  const scene = new Scene(city, assets, 3, 0, {});
  const drawn = scene.build().find((item) => item.at && item.at[0] === x && item.at[1] === y);
  must(drawn && drawn.name === expected, 'drawn as ' + (drawn && drawn.name));
  assets.use({ building: null, flora: null, landscape: null });
  console.log(
    '7. names: ' +
      names +
      ' trees in five sets, each naming a text of the game, ' +
      ownText +
      " of them other than its record's own name; Query and the drawn trees show the text: ok",
  );
}
console.log('checktrees: all ok');
