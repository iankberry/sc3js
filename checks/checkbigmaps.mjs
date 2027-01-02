// Maps larger than the game makes (city/map-sizes.js; docs/formats/BIG-MAPS-NOTES.md), without a
// browser.  No file of such a map is in the game's folder, so the check makes its own from one of
// the game's terrains (city/new-city.js) on flat ground of its own and, where there are files that
// a changed copy of the game saved, reads those too.
//  1. The sizes: the game's four and the five beyond them, and nothing between.
//  2. A city of each of the five sizes is made from a terrain of the game's: its size in the tile
//     grid, the three sizes of the simulator's record (the side, 256, the side), as many records
//     as the pattern lists; the simulator's lists of tiles and of squares have every tile and
//     square once in number, each written in two bytes (so 65,536 different ones at most).
//     Written to a file and read back it is the same city; a map of 896 tiles or more unpacks to
//     over 16 MB, where the packed data says only the low 24 bits of its size and the entry the
//     whole of it.
//  3. A town past tile 256 of a map of 512: roads, zones and a power plant go in, the buildings
//     that grow all stand past tile 256, people move in and crime is counted there; saved and
//     read back, every building and piece of road is where it was.
//  4. The same past tile 512 of a map of 768, where the file's list of squares no longer names
//     every square: crime is still counted there (the pass walks a list of its own), and the
//     file still gets a list of two bytes a square.
//  5. Water through a pipe longer than the game's 500 rounds reaches the far end on a map of 768.
//  6. The generator's ground on the larger sizes: no corner is left at nothing (the game's eight
//     halvings reach every corner only up to 512 tiles), and a river crosses the map unbroken.
//  7. Files a changed copy of the game saved (SC3K_BIG_CITIES, or local/big-maps/ at the top of
//     the repository; SKIP without them): each reads with a size beyond the game's, its objects
//     have the lengths and its records the places that a city made here has but for the objects
//     that hold lists of their own, and written back unchanged it unpacks to the same bytes.
// usage: node checks/checkbigmaps.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { City } from '../src/city/city.js';
import { BIG_SIZES, GAME_SIZES, isBigMap, isMapSize } from '../src/city/map-sizes.js';
import { isTemplate, layOut, makeCity } from '../src/city/new-city.js';
import { RIVER_ACROSS_J, generateTerrain } from '../src/city/terrain-generator.js';
import { Editor } from '../src/edit/editor.js';
import { Sim } from '../src/sim/sim.js';
import { loadAssets } from './render-node.mjs';
import { checker, cityFiles } from './kit.mjs';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
const LOCAL = fileURLToPath(new URL('../local/big-maps', import.meta.url));
const root = process.argv[2] || GAME;
let failures = 0;
const check = checker('columns', () => failures++);
// a plain random number of our own, the same on every run
const seeded = (seed) => () => {
  seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
  return (seed >>> 8) / 0x1000000;
};
const sameBytes = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const lengths = (city) =>
  city.marks.map((m, i) => (i + 1 < city.marks.length ? city.marks[i + 1] : city.raw.length) - m);

// ----- 1. the sizes -----
check(
  GAME_SIZES.join() === '64,128,192,256' && BIG_SIZES.join() === '512,640,768,896,1024',
  'the game’s four sizes and five beyond them',
  [GAME_SIZES, BIG_SIZES],
);
check(
  [...GAME_SIZES, ...BIG_SIZES].every(isMapSize) &&
    [0, 100, 320, 384, 1152, 2048].every((size) => !isMapSize(size)) &&
    BIG_SIZES.every(isBigMap) &&
    !GAME_SIZES.some(isBigMap),
  'a map is one of those sizes, and big past 256',
);

// ----- 2. made cities -----
const terrainDir = path.join(root, 'Cities', 'Terrains');
const pattern = fs
  .readdirSync(terrainDir)
  .filter((f) => /\.sct$/i.test(f))
  .sort()
  .map((f) => new City(new Uint8Array(fs.readFileSync(path.join(terrainDir, f)))))
  .find((t) => isTemplate(t) && t.N === 256);
if (!pattern) {
  throw new Error('no terrain of 256 tiles in ' + terrainDir);
}
// Flat, dry ground of the check's own for a map of `size` tiles, in the generator's form
// (city/terrain-generator.js): the land at one height everywhere, above the sea, and no trees.
const ground = (size) => {
  const C = size + 1;
  return {
    size,
    corners: C,
    land: new Uint8Array(C * C).fill(40),
    water: new Uint8Array(C * C).fill(20),
    trees: new Uint8Array(C * C),
    salt: new Uint8Array(C * C),
    sea: 20,
  };
};
const make = (size) =>
  makeCity(pattern, {
    size,
    name: 'Bigville',
    mayor: 'Mayor Big',
    difficulty: 1,
    year: 1900,
    disasters: false,
    autoBudget: false,
    ground: ground(size),
    random: seeded(size),
  });
// The simulator's record of a city: its three sizes.
const sizesOf = (city) => {
  const card = city.card;
  const view = new DataView(card.buffer, card.byteOffset, card.byteLength);
  const after = (at) => at + 4 + view.getUint32(at, true);
  let at = 8;
  if (view.getUint16(2, true) >= 3) {
    at = after(at);
  }
  at = after(at + 20);
  return [0, 4, 8].map((k) => view.getUint32(at + k, true));
};
// A shuffled list of the simulator's in a city's data, found by its six numbers in front (0,
// w - 1, 0, w - 1, w x w, w x w): { count, different } of its entries, or null.
const listOf = (city, from, to, w) => {
  const view = city.view;
  const head = [0, w - 1, 0, w - 1, w * w, w * w];
  for (let at = from; at + 24 + 2 * w * w <= to; at++) {
    if (head.every((v, i) => view.getUint32(at + 4 * i, true) === v)) {
      const seen = new Set();
      for (let k = 0; k < w * w; k++) {
        seen.add(view.getUint16(at + 24 + 2 * k, true));
      }
      return { count: w * w, different: seen.size };
    }
  }
  return null;
};
const made = {};
for (const size of BIG_SIZES) {
  const city = make(size);
  made[size] = city;
  const g = city.marks.indexOf(city.gridMark);
  const end = (k) => (g + k + 1 < city.marks.length ? city.marks[g + k + 1] : city.raw.length);
  const sizes = sizesOf(city);
  check(
    city.N === size &&
      city.view.getUint32(city.gridMark + 8, true) === size &&
      city.view.getUint32(city.gridMark + 12, true) === size &&
      sizes.join() === [size, 256, size].join() &&
      city.directory.length === pattern.directory.length,
    'a city of ' + size + ': its size, the record’s three sizes, the pattern’s records',
    [city.N, sizes, city.directory.length],
  );
  const tiles = listOf(city, city.gridMark, end(0), size);
  // the crime object is the fourteenth after the grid
  const squares = listOf(city, city.marks[g + 14], end(14), size / 2);
  const most = (n) => Math.min(n, 65536);
  check(
    tiles &&
      squares &&
      tiles.different === most(size * size) &&
      squares.different === most((size * size) / 4),
    'its lists: ' + size * size + ' tiles and ' + (size * size) / 4 + ' squares, two bytes each',
    [tiles, squares],
  );
  const bytes = city.toFile();
  const chunk = city.ixf.get(city.bigEntry);
  const file = new City(bytes);
  const packed = file.ixf.get(file.bigEntry);
  const whole = new DataView(packed.buffer, packed.byteOffset).getUint32(16, true);
  const short = (packed[26] << 16) | (packed[27] << 8) | packed[28];
  check(
    file.N === size && sameBytes(file.raw, city.raw) && chunk.length > 0,
    'written and read back it is the same city (' + bytes.length + ' bytes)',
    [file.N, file.raw.length, city.raw.length],
  );
  if (size >= 896) {
    check(
      whole === city.raw.length && whole >= 1 << 24 && short === (whole & 0xffffff),
      'over 16 MB unpacked: the packed data says the low 24 bits, the entry the whole size',
      [whole, short],
    );
  }
}

// ----- 3 and 4. a town far from the first corner -----
const assets = loadAssets(root);
// Opens a made city for building: { city, editor, sim }, with money to build with.
const opened = (city) => {
  assets.use(city.sets);
  const editor = new Editor(city, assets);
  const sim = new Sim(city, editor, { invented: true, seed: 5 });
  city.funds = 5000000;
  return { city, editor, sim };
};
// Lays a line of a network between two tiles; false when the tool refuses.
const lay = (editor, kind, x0, y0, x1, y1) => {
  const line = editor.lineTiles(x0, y0, x1, y1, kind);
  return editor.layNet(kind, line.tiles, line.alongX).ok;
};
// Builds a town of 30 x 30 tiles with its first corner at (X, Y): a grid of roads six tiles
// apart, the blocks between zoned (homes, shops, industry) and a power plant beside it.  Returns
// what went in.
const town = ({ editor }, X, Y) => {
  let roads = 0;
  for (let k = 0; k <= 30; k += 6) {
    roads += lay(editor, 'road', X, Y + k, X + 30, Y + k) ? 1 : 0;
    roads += lay(editor, 'road', X + k, Y, X + k, Y + 30) ? 1 : 0;
  }
  let zoned = 0;
  for (let by = 0; by < 5; by++) {
    for (let bx = 0; bx < 5; bx++) {
      const code = [1, 2, 5, 9, 1][(bx + by) % 5];
      const x = X + 6 * bx + 1;
      const y = Y + 6 * by + 1;
      zoned += editor.zone(editor.rectTiles(x, y, x + 4, y + 4), code);
    }
  }
  // the coal power plant
  const plant = editor.catalogue().find((item) => item.fam === 12111);
  const refused = editor.build(plant, X + 31, Y + 1);
  return { roads, zoned, plant: refused === null };
};
// The squares of 2 x 2 tiles with crime, all of them and those past tile `far` both ways.
const crimeSquares = ({ city, sim }, far) => {
  let all = 0;
  let beyond = 0;
  for (let y = 0; y < city.N; y += 2) {
    for (let x = 0; x < city.N; x += 2) {
      if (sim.crimeAt(x, y)) {
        all++;
        beyond += x >= far && y >= far ? 1 : 0;
      }
    }
  }
  return { all, beyond };
};
const places = (city) =>
  JSON.stringify([
    city.buildings.map((b) => [b.x, b.y, b.id]),
    city.nets.map((net) => net.map((piece) => [piece.x, piece.y, piece.id])),
  ]);
for (const [size, far, X] of [
  [512, 256, 440],
  [768, 512, 700],
]) {
  const game = opened(made[size]);
  const { city, sim } = game;
  const built = town(game, X, X);
  check(
    built.roads === 12 && built.zoned >= 600 && built.plant,
    'a map of ' + size + ': roads, zones and a power plant at tile ' + X,
    built,
  );
  const before = city.buildings.length;
  for (let day = 0; day < 200; day++) {
    sim.step();
  }
  const grown = city.buildings.length - before;
  const near = city.buildings.filter((b) => b.x < far || b.y < far).length;
  check(
    grown > 100 && near === 0 && sim.population() > 500,
    '200 days on, buildings have grown, all past tile ' + far + ', and people live in them',
    [grown, near, sim.population()],
  );
  const crime = crimeSquares(game, far);
  check(
    crime.beyond > 50 && crime.beyond === crime.all,
    'crime is counted in the town’s squares' +
      (size > 512 ? ', which the file’s list of squares cannot name' : ''),
    crime,
  );
  const file = new City(city.toFile());
  const g = file.marks.indexOf(file.gridMark);
  const squares = listOf(file, file.marks[g + 14], file.marks[g + 15], size / 2);
  check(
    file.N === size &&
      places(file) === places(city) &&
      file.funds === city.funds &&
      squares &&
      squares.different === 65536,
    'saved and read back: every building and piece where it was, the list of squares as the file has it',
    [file.buildings.length, city.buildings.length, squares],
  );
}

// ----- 5. water through a long pipe -----
{
  const game = opened(make(768));
  const { city, editor, sim } = game;
  // a water tower (which needs no water near it) with a power plant beside it at one end of a pipe
  // 620 tiles long, a road with homes at the other
  const y = 384;
  const tower = editor.catalogue().find((item) => item.fam === 12840);
  const plant = editor.catalogue().find((item) => item.fam === 12111);
  const pipe = editor.lineTiles(62, y + 1, 682, y + 1);
  const put = [
    !!tower && editor.build(tower, 60, y) === null,
    !!plant && editor.build(plant, 56, y - 4) === null,
    editor.layPipe(pipe.tiles, pipe.alongX).ok,
    lay(editor, 'power', 60, y + 3, 690, y + 3),
    lay(editor, 'road', 676, y, 690, y),
  ];
  const zoned = editor.zone(editor.rectTiles(676, y + 1, 690, y + 2), 1);
  for (let day = 0; day < 35; day++) {
    sim.step();
  }
  const wet = (x) => !!sim.watered[(y + 1) * city.N + x];
  check(
    put.every(Boolean) && zoned > 0 && wet(70) && wet(682),
    'a pipe 620 tiles long carries water to its far end on a map of 768',
    { put, zoned, near: wet(70), far: wet(682) },
  );
}

// ----- 6. the generator's ground -----
// Whether the water of generated ground joins the map's first edge along j to its last, going
// from wet corner to wet corner beside it.
const crossed = (made) => {
  const C = made.corners;
  const wet = (k) => made.water[k] > made.land[k];
  const seen = new Uint8Array(C * C);
  const queue = [];
  for (let i = 0; i < C; i++) {
    if (wet(i * C)) {
      seen[i * C] = 1;
      queue.push(i * C);
    }
  }
  while (queue.length) {
    const k = queue.pop();
    const i = Math.trunc(k / C);
    const j = k % C;
    if (j === C - 1) {
      return true;
    }
    for (const [di, dj] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const next = (i + di) * C + j + dj;
      if (i + di >= 0 && i + di < C && j + dj >= 0 && j + dj < C && !seen[next] && wet(next)) {
        seen[next] = 1;
        queue.push(next);
      }
    }
  }
  return false;
};
for (const size of BIG_SIZES) {
  const river = generateTerrain({
    size,
    seed: 4242,
    hills: 0x40,
    water: 0x10,
    trees: 0x40,
    features: RIVER_ACROSS_J,
    difficulty: 2,
  });
  const empty = river.land.reduce((sum, h) => sum + (h ? 0 : 1), 0);
  const wet = river.land.reduce((sum, h, k) => sum + (river.water[k] > h ? 1 : 0), 0);
  check(
    empty === 0 && wet > 0 && wet < river.land.length / 4 && crossed(river),
    'generated ground of ' + size + ': every corner has its height, and the river crosses the map',
    [empty, wet, crossed(river)],
  );
}

// ----- 7. files a changed copy of the game saved -----
{
  const folder = process.env.SC3K_BIG_CITIES || LOCAL;
  const files = fs.existsSync(folder) ? cityFiles(folder) : [];
  if (!files.length) {
    console.log('SKIP no file of a larger map (SC3K_BIG_CITIES, or local/big-maps/)');
  }
  // the objects (counted from the tile grid) that hold a list of their own, whose length is the
  // file's own business
  const OWN = [3];
  const key = (entry) => [entry.type, entry.group, entry.instance].join('/');
  // Where a record stands: its object and how far it is from the object's start and end.
  const place = (city, entry) => {
    const listStart = city.view.getUint32(4, true);
    const end = (i) => (i + 1 < city.marks.length ? city.marks[i + 1] : listStart);
    const i = city.marks.findIndex((m, k) => entry.offset >= m && entry.offset < end(k));
    return { i, fromStart: entry.offset - city.marks[i], fromEnd: end(i) - entry.offset };
  };
  for (const name of files) {
    const bytes = new Uint8Array(fs.readFileSync(name));
    const city = new City(bytes);
    const label = path.basename(name);
    const ours = made[city.N] || null;
    check(isBigMap(city.N) && !!ours, label + ': a map of ' + city.N + ' tiles', city.N);
    if (!ours) {
      continue;
    }
    const g = city.marks.indexOf(city.gridMark);
    if (city.marks.length === ours.marks.length) {
      // a city nothing was built in: the same objects as one made here, each within a label's
      // length of ours
      const theirs = lengths(city);
      const odd = layOut(pattern, city.N, seeded(1))
        .map((object, i) => [i - g, object.length - theirs[i]])
        .filter(([k, d]) => !OWN.includes(k) && Math.abs(d) > 64);
      check(odd.length === 0, label + ': every object as long as one made here', odd);
      const mine = new Map(ours.directory.map((entry) => [key(entry), place(ours, entry)]));
      const astray = city.directory.filter((entry) => {
        const a = place(city, entry);
        const b = mine.get(key(entry));
        return !b || a.i !== b.i || (a.fromStart !== b.fromStart && a.fromEnd !== b.fromEnd);
      });
      check(
        astray.length === 0 && city.directory.length === ours.directory.length,
        label + ': every record where one made here has it',
        astray.map(key),
      );
    }
    check(
      sizesOf(city).join() === [city.N, 256, city.N].join(),
      label + ': the record’s sizes are the side, 256, the side',
      sizesOf(city),
    );
    check(sameBytes(city.serialize(), city.raw), label + ': written back unchanged byte for byte');
    const back = new City(city.toFile());
    check(
      back.N === city.N && sameBytes(back.raw, city.raw) && back.funds === city.funds,
      label + ': its file written and read back is the same city',
      [back.N, back.raw.length],
    );
  }
}

console.log(failures ? failures + ' FAILED' : 'all ok');
process.exit(failures ? 1 : 0);
