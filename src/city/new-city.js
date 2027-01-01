// A brand-new city, as the game's New City Options window and Terrain Edit screen make one: a city
// file of any of the game's four sizes (or of a size beyond them, ./map-sizes.js, laid out by the
// same rules: docs/formats/BIG-MAPS-NOTES.md) with generated ground (./terrain-generator.js), nothing
// built, the mayor's choices in its records.  docs/ui/NEW-CITY-NOTES.md says what is the game's and
// what is estimated.
//
// No city file is written from nothing here: a terrain file of the player's own game folder (one of
// Cities/Terrains/*.sct, which the game's terrain editor saved) is the pattern.  Each of the map's
// objects is laid out again for the size asked for, by the rules read from the game's files of two
// sizes (256 and 192 tiles) and checked against those of a third (128): planes of so many bytes a
// tile, the shuffled lists of tiles the simulator walks in, and the parts that do not grow with the
// map, which are carried over.  Then the ground, the trees, the date, the names, the funds and the
// neighbours are written in.
import { refpackCompress } from '../formats/refpack.js';
import {
  FILE_KIND,
  FILE_KIND_ENTRY,
  PREVIEW_ENTRY,
  writePreview,
} from '../formats/city-preview.js';
import { landEditing } from '../edit/land.js';
import { dayOf } from './calendar.js';
import { City } from './city.js';
import { packDirectory } from './directory.js';
import { isBigMap } from './map-sizes.js';

// The four sizes the window offers (SIMUI 0x1005eb40: Miniature, Small, Medium, Large).
export const CITY_SIZES = [64, 128, 192, 256];

// The starting funds by difficulty (the same place): easy $50,000, medium $20,000, hard $10,000
// borrowed.
export const START_FUNDS = { 1: 50000, 2: 20000, 3: 10000 };

// The three start years the window offers.
export const START_YEARS = [1900, 1950, 2000];

// The table of names the game gives neighbouring cities and their mayors (SC3StringsSim): a city's
// name is one of numbers 0x29 to 0x4c, a mayor's one of 2 to 0x25 (SIMMISC 0x10016678).
export const NEIGHBOUR_TABLE = 0xc29a6083;
const NEIGHBOUR_NAMES = { first: 0x29, count: 0x24 };
const NEIGHBOUR_MAYORS = { first: 2, count: 0x24 };

const CITY_CARD_TYPE = 0x617e198d;
const CITY_SETS_TYPE = 0x4525a6e2;

// The objects of a terrain file, counted from its tile grid (as `City.marks` has them).
const PART = {
  dirt: -4,
  grid: 0,
  people: 12,
  pollution: 13,
  crime: 14,
  bits: 18,
  budget: 19,
  flammability: 23,
  sparse: 24,
  timers: 34,
};
const TERRAIN_OBJECTS = 39;

// Whether a parsed city can be the pattern: a file the terrain editor saved, with its 39 objects.
export function isTemplate(city) {
  return (
    city.marks.length === TERRAIN_OBJECTS &&
    city.marks.indexOf(city.gridMark) === -PART.dirt &&
    city.raw[city.marks[0] + 2] === 3
  );
}

// Picks the pattern for a size among the folder's terrain files ({ path, read() }): one of the same
// size where there is one (the game's Terrains folder has two of 192 tiles and the rest of 256),
// else the first.  Returns { entry, city } or null.
export async function findTemplate(entries, size) {
  let first = null;
  for (const entry of entries.filter((e) => /\.sct$/i.test(e.path))) {
    let city;
    try {
      city = new City(new Uint8Array(await entry.read()));
    } catch {
      continue;
    }
    if (!isTemplate(city)) {
      continue;
    }
    if (city.N === size) {
      return { entry, city };
    }
    first = first || { entry, city };
  }
  return first;
}

// ----- laying the objects out again -----
const u32s = (...values) => {
  const out = new Uint8Array(4 * values.length);
  const view = new DataView(out.buffer);
  values.forEach((v, i) => view.setUint32(4 * i, v >>> 0, true));
  return out;
};
const joined = (parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};

// The simulator's shuffled list of the squares of a side `w` (each once, as x << 8 | y), with the
// square it covers in front: 0, w - 1, 0, w - 1, then w x w twice.  The game shuffles its own way
// (not read); here a plain shuffle by `random`.  The list has a byte for x and a byte for y, so
// past 256 squares a side each is written without its higher bits, as the files of maps that large
// have them.
function shuffled(w, random) {
  const head = u32s(0, w - 1, 0, w - 1, w * w, w * w);
  const list = new Uint16Array(w * w);
  for (let x = 0, k = 0; x < w; x++) {
    for (let y = 0; y < w; y++) {
      list[k++] = ((x & 255) << 8) | (y & 255);
    }
  }
  for (let k = list.length - 1; k > 0; k--) {
    const r = Math.floor(random() * (k + 1));
    [list[k], list[r]] = [list[r], list[k]];
  }
  const bytes = new Uint8Array(list.length * 2);
  const view = new DataView(bytes.buffer);
  list.forEach((v, i) => view.setUint16(2 * i, v, true));
  return joined([head, bytes]);
}

// The objects of the pattern `t` laid out for a map of `N` tiles: an array of the new objects' bytes,
// one for each of the pattern's.
export function layOut(t, N, random = Math.random) {
  const T = t.N;
  const g = t.marks.indexOf(t.gridMark);
  const object = (k) => {
    const i = g + k;
    return t.raw.subarray(t.marks[i], i + 1 < t.marks.length ? t.marks[i + 1] : t.raw.length);
  };
  const zero = (n) => new Uint8Array(n);
  const NN = N * N;
  const TT = T * T;
  const out = [];
  for (let i = 0; i < t.marks.length; i++) {
    out.push(t.raw.slice(t.marks[i], i + 1 < t.marks.length ? t.marks[i + 1] : t.raw.length));
  }
  const put = (k, parts) => {
    out[g + k] = joined(parts);
  };
  const tail = (bytes, n) => bytes.subarray(bytes.length - n);

  // the ground: a label, a number, the land and the water at every corner, the sea, a bit for every
  // tile, a label (written over below)
  {
    const o = object(PART.dirt);
    const head = 8 + 4 + new DataView(o.buffer, o.byteOffset).getUint32(8, true) + 4;
    const C = N + 1;
    put(PART.dirt, [o.subarray(0, head), zero(2 * C * C + 1 + NN / 8), tail(o, 15)]);
  }
  // the tile grid: the sizes, the trees and zones, the rest carried over, the simulator's list of
  // tiles
  {
    const o = object(PART.grid);
    const head = o.slice(0, 16);
    head.set(u32s(N, N), 8);
    put(PART.grid, [
      head,
      zero(2 * NN),
      o.subarray(16 + 2 * TT, 16 + 2 * TT + 840),
      shuffled(N, random),
      tail(o, 84),
    ]);
  }
  // people and jobs on each tile, a flag for each tile, a list carried over, a map of squares of 4
  // x 4 tiles and its history
  {
    const o = object(PART.people);
    put(PART.people, [
      o.subarray(0, 8),
      zero(2 * NN + 24),
      o.subarray(2 * TT + 32, 2 * TT + 32 + 256),
      zero(NN / 16 + 1),
      tail(o, 149),
    ]);
  }
  // pollution: a label, a number for each square of 2 x 2 tiles (salt water set below), 37 bytes,
  // the garbage on each tile, the books, the simulator's list of squares, the sums of each square,
  // what each square makes, the rest
  {
    const o = object(PART.pollution);
    put(PART.pollution, [
      o.subarray(0, 33),
      zero(NN),
      o.subarray(33 + TT, 33 + TT + 37),
      zero(2 * NN),
      o.subarray(3 * TT + 70, 3 * TT + 70 + 989),
      shuffled(N / 2, random),
      zero(2 * NN + 16 + NN / 2),
      tail(o, 1411),
    ]);
  }
  // crime for each square of 2 x 2 tiles, some carried over, the simulator's list of squares, a
  // plane of squares, a list carried over
  {
    const o = object(PART.crime);
    const after = 8 + TT / 4 + 155 + 24 + TT / 2;
    put(PART.crime, [
      o.subarray(0, 8),
      zero(NN / 4),
      o.subarray(8 + TT / 4, 8 + TT / 4 + 155),
      shuffled(N / 2, random),
      o.subarray(after, after + 12),
      zero(NN / 2),
      o.subarray(after + 12 + TT / 2),
    ]);
  }
  // a bit for each tile
  {
    const o = object(PART.bits);
    put(PART.bits, [o.subarray(0, 8), zero(NN / 4 + 1), tail(o, 153)]);
  }
  // the budget object: traffic on each tile (6 planes), the funds and the books
  {
    const o = object(PART.budget);
    const at = (13 * TT) / 4 + 16;
    put(PART.budget, [
      o.subarray(0, 8),
      zero((13 * NN) / 4 + 8),
      o.subarray(at, at + 134),
      zero(3 * NN + 23),
      tail(o, 1981),
    ]);
  }
  // flammability of each tile (the simulator fills it in)
  {
    const o = object(PART.flammability);
    put(PART.flammability, [o.subarray(0, 8), zero(NN), tail(o, 17)]);
  }
  // a sparse map of squares of 4 x 4 tiles
  {
    const o = object(PART.sparse);
    put(PART.sparse, [o.subarray(0, 8), zero(NN / 16)]);
  }
  // the simulator's timers: 16-byte records whose fourth number grows with the map (an estimate:
  // in proportion to the tiles)
  if (N !== T) {
    const o = out[g + PART.timers];
    const view = new DataView(o.buffer, o.byteOffset, o.byteLength);
    for (let at = 24; at + 16 <= o.length; at += 16) {
      view.setUint32(at + 12, Math.round((view.getUint32(at + 12, true) * NN) / TT), true);
    }
  }
  return out;
}

// Where a record that starts inside one of the objects stands once the objects are laid out for
// another size: from the object's end (the police's and the fire service's records, the budget's
// books, the zone layer's small records), from its start, or from its start moved by so many
// times the change in the number of tiles (the zone layer's bulk after one plane, two records
// after two).  Read from the game's terrains of 192 and 256 tiles, whose lists agree with these
// in every case (checks/checkroundtrip.mjs).
const INNER_RECORDS = {
  0x00abf2ec: { from: 'end' },
  0xa0f42214: { from: 'end' },
  0xa11bcc54: { from: 'end' },
  0x409ff3ba: { from: 'end', bulk: { from: 'start', planes: 1 } },
  0x82937b60: { from: 'start', planes: 0 },
  0xc259c02d: { from: 'start', planes: 2 },
  0xe1193c2a: { from: 'start', planes: 2 },
};

// The unpacked data of a city laid out from the pattern `t` (`parts` as layOut gives them, for a
// map of N tiles), with its list of records made again as the game keeps one (./directory.js):
// the number of records and where the list starts, the objects, then the list, each record where
// it now stands.  A pattern without a list gives its objects as they are.
function withDirectory(t, parts, N) {
  if (!t.directory) {
    return joined(parts);
  }
  const listStart = t.view.getUint32(4, true);
  const last = parts.length - 1;
  const objects = parts.slice();
  // the last object without the pattern's old list
  objects[last] = objects[last].subarray(0, objects[last].length - (t.raw.length - listStart));
  // where each object starts and ends, in the pattern and now
  const was = [];
  const now = [];
  let at = 8;
  for (let i = 0; i < objects.length; i++) {
    was.push([t.marks[i], i < last ? t.marks[i + 1] : listStart]);
    now.push([at, at + objects[i].length]);
    at += objects[i].length;
  }
  const grow = N * N - t.N * t.N;
  const entries = t.directory.map((entry) => {
    const i = t.marks.indexOf(entry.offset);
    if (i >= 0) {
      return { ...entry, offset: now[i][0] };
    }
    const k = was.findIndex(([start, end]) => entry.offset > start && entry.offset < end);
    const known = INNER_RECORDS[entry.group >>> 0];
    if (k < 0 || !known) {
      throw new Error('a record of ' + (entry.group >>> 0).toString(16) + ' has no known place');
    }
    const rule = known.bulk && entry.instance === 0 ? known.bulk : known;
    const offset =
      rule.from === 'end'
        ? now[k][1] - (was[k][1] - entry.offset)
        : now[k][0] + (entry.offset - was[k][0]) + rule.planes * grow;
    return { ...entry, offset };
  });
  const list = packDirectory(entries);
  const head = new Uint8Array(8);
  const view = new DataView(head.buffer);
  view.setUint32(0, entries.length, true);
  view.setUint32(4, at, true);
  return joined([head, ...objects, list]);
}

// ----- the record the Load window reads -----
// A small map of the city for the record: a pixel a tile, 5-5-5 colour (the colours are our own:
// water blue, the land from green to pale brown with height, trees darker).  `tint(x, y)`, where
// given, may colour a tile instead: it returns [r, g, b] or null (app/save-file.js gives zones,
// roads and buildings).
export function previewPicture(city, tint = null) {
  const N = city.N;
  const sea = city.seaLevel();
  const px = new Uint8Array(2 * N * N);
  const rgb = (r, g, b) => ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      const x = N - 1 - r;
      const y = c;
      const h = city.landAt(x, y);
      const own = tint && city.waterAt(x, y) <= h ? tint(x, y) : null;
      let colour;
      if (own) {
        colour = rgb(...own);
      } else if (city.waterAt(x, y) > h) {
        colour = rgb(36, 60, 132);
      } else {
        const f = Math.min(1, Math.max(0, (h - sea) / 40));
        colour = rgb(70 + 80 * f, 104 + 46 * f, 58 + 46 * f);
        if (city.floraAt(x, y)) {
          colour = rgb(40 + 60 * f, 88 + 30 * f, 40 + 30 * f);
        }
      }
      px[2 * (r * N + c)] = colour & 255;
      px[2 * (r * N + c) + 1] = colour >> 8;
    }
  }
  const packed = refpackCompress(px);
  return joined([u32s(2, packed.length + 4, N, N, 5, packed.length + 4), packed]);
}

function previewRecord(head, city, figures) {
  return writePreview(head, { population: 0, ...figures }, previewPicture(city));
}

// ----- the simulator's record -----
// The pattern's record with the map's sizes, the names, the date, the start year and the two
// switches of the window (disasters, auto budget) written in (read at SIMCITY 0x1000351e; a new
// city's is made at 0x10003b8b).  The sizes are three numbers: the game's cities have the map's
// side in all three, and the files of maps beyond the game's 256 in the middle one.
function cardFor(card, { N, name, mayor, year, disasters, autoBudget }) {
  const view = new DataView(card.buffer, card.byteOffset, card.byteLength);
  const after = (at) => at + 4 + view.getUint32(at, true);
  let at = 8;
  if (view.getUint16(2, true) >= 3) {
    at = after(at);
  }
  at = after(at + 20);
  const sizes = card.slice(at, at + 12);
  new DataView(sizes.buffer).setUint32(0, N, true);
  new DataView(sizes.buffer).setUint32(4, isBigMap(N) ? 256 : N, true);
  new DataView(sizes.buffer).setUint32(8, N, true);
  const names = after(after(at + 12));
  const rest = card.subarray(names + 4 * 4 + 3);
  const text = (s) => joined([u32s(s.length), Uint8Array.from(s, (ch) => ch.charCodeAt(0) & 255)]);
  return joined([
    card.subarray(0, at),
    sizes,
    text(name),
    text(mayor),
    u32s(1, year, 1, year),
    Uint8Array.of(disasters ? 1 : 0, autoBudget ? 1 : 0, card[names + 18]),
    rest,
  ]);
}

// An IXF file of the pattern's entries with some replaced (`replace`: type -> bytes).
function rebuildIXF(ixf, replace) {
  const entries = ixf.entries;
  // (the sets record is the game's number 1 of its type; another of the type is a mod's own)
  const replaced = (e) => replace.has(e.type) && (e.type !== CITY_SETS_TYPE || e.group === 1);
  const datas = entries.map((e) => (replaced(e) ? replace.get(e.type) : ixf.get(e)));
  const first = 4 + 20 * entries.length + 20;
  const size = datas.reduce((n, d) => n + d.length, first);
  const out = new Uint8Array(size);
  const view = new DataView(out.buffer);
  out.set(ixf.bytes.subarray(0, 4));
  let offset = first;
  entries.forEach((e, i) => {
    const at = 4 + 20 * i;
    view.setUint32(at, e.type, true);
    view.setUint32(at + 4, e.group, true);
    view.setUint32(at + 8, e.number, true);
    view.setUint32(at + 12, offset, true);
    view.setUint32(at + 16, datas[i].length, true);
    out.set(datas[i], offset);
    offset += datas[i].length;
  });
  return out;
}

// ----- the city -----
// The neighbours of a new city (SIMMISC 0x10016678): four with names and mayors drawn from the
// game's table, all different, each of 2,000 to 14,999 people, on land unless the middle of its
// edge of the map is water.  `words(number)` gives the table's words.
function newNeighbours(city, words, random = Math.random) {
  const draw = (table, used) => {
    for (;;) {
      const n = table.first + Math.floor(random() * table.count);
      if (!used.includes(n)) {
        used.push(n);
        return n;
      }
    }
  };
  const N = city.N;
  const h = N >> 1;
  const wet = (x, y) => city.waterAt(x, y) > city.landAt(x, y);
  const edges = [
    [0, h],
    [h, 0],
    [N - 1, h],
    [h, N - 1],
  ];
  const names = [];
  const mayors = [];
  return edges.map(([x, y]) => ({
    name: words(draw(NEIGHBOUR_NAMES, names)) || '',
    mayor: words(draw(NEIGHBOUR_MAYORS, mayors)) || '',
    pop: 2000 + Math.floor(random() * 13000),
    most: 4000000,
    land: !wet(x, y),
    counts: { road: 0, rail: 0, power: 0, pipes: 0, highway: 0, subway: 0 },
    dealing: [0, 0, 0, 0, 0, 0],
  }));
}

// Writes generated ground (generateTerrain's result, of the city's size) into a new city: the land
// and water at every corner, the sea, the trees on each tile (a tile has trees where its corner's
// number is 32 or more: number / 32 of them, the kind by height as the game plants them) and salt
// water in the pollution layer.
function writeGround(city, ground) {
  const N = city.N;
  if (ground.size !== N) {
    throw new Error('ground of ' + ground.size + ' tiles for a city of ' + N);
  }
  const C = N + 1;
  city.land.set(ground.land);
  city.water.set(ground.water);
  city.sea = undefined;
  // the sea's height after the two planes (the DirtBag object)
  city.raw[city.water.byteOffset - city.raw.byteOffset + C * C] = ground.sea;
  city.flora.fill(0);
  const kinds = { city, ...landEditing };
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < N; j++) {
      const level = ground.trees[i * C + j];
      if (level < 0x20) {
        continue;
      }
      const x = N - 1 - i;
      const y = j;
      city.flora[i * N + j] = (landEditing.treeKindAt.call(kinds, x, y) << 4) | (level >> 5);
    }
  }
  // a square of 2 x 2 tiles is salt where the corner in its middle is (an estimate)
  const half = N >> 1;
  for (let r = 0; r < half; r++) {
    for (let c = 0; c < half; c++) {
      const sx = half - 1 - r;
      const word = city.pollutionWord(sx, c) & ~(1 << 30);
      city.setPollutionWord(
        sx,
        c,
        ground.salt[(2 * r + 1) * C + 2 * c + 1] ? word | (1 << 30) : word,
      );
    }
  }
}

// Makes a new city from the pattern `template` ({ city, entry } of findTemplate, or a parsed City)
// and the window's choices:
//   { size, name, mayor, difficulty (1-3), year, disasters, autoBudget, sets: { building, flora,
//     landscape } (hex ids or null), ground (generateTerrain's result), words (the neighbour
//     table's words by number), random }
// Returns the City, ready to be opened.  Its file is written when it is saved (City.toFile).
export function makeCity(template, choice) {
  const t = template.city || template;
  const N = choice.size;
  const random = choice.random || Math.random;
  const parts = layOut(t, N, random);
  const raw = withDirectory(t, parts, N);
  const funds = START_FUNDS[choice.difficulty] || START_FUNDS[1];
  const year = choice.year;
  const name = String(choice.name || '').slice(0, 0x7f);
  const mayor = String(choice.mayor || '');
  const setsEntry = t.ixf.entries.find((e) => e.type === CITY_SETS_TYPE && e.group === 1);
  const sets = new Uint8Array(setsEntry ? setsEntry.length : 12);
  const setIds = [choice.sets?.building, choice.sets?.flora, choice.sets?.landscape];
  setIds.forEach((id, i) => {
    if (4 * i + 4 <= sets.length) {
      new DataView(sets.buffer).setUint32(4 * i, id ? parseInt(id, 16) >>> 0 : 0, true);
    }
  });
  const replace = new Map([
    [FILE_KIND_ENTRY, u32s(FILE_KIND.city)],
    [CITY_SETS_TYPE, sets],
    [CITY_CARD_TYPE, cardFor(t.card, { N, name, mayor, year, ...choice })],
  ]);
  const city = new City(rebuildIXF(t.ixf, replace), raw);
  writeGround(city, choice.ground);
  // the date: 1 January of the start year, in the record and in the clock's lists (every day the
  // pattern keeps in the objects after the grid that is the lists' day)
  const old = city.dayAt.length ? city.view.getUint32(city.dayAt[0], true) : -1;
  const today = dayOf(year, 1, 1);
  const g = city.marks.indexOf(city.gridMark);
  for (let i = g + 1; i <= g + 10; i++) {
    const at = city.marks[i] + 12;
    if (at + 4 <= city.marks[i + 1] && city.view.getUint32(at, true) === old) {
      city.view.setUint32(at, today, true);
    }
  }
  city.day = today;
  city.funds = funds;
  if (city.neighbors && choice.words) {
    city.neighbors.list = newNeighbours(city, choice.words, random);
    city.neighbors.deals = [];
    city.neighbors.offers = [];
  }
  city.newCity = {
    difficulty: choice.difficulty,
    disasters: !!choice.disasters,
    autoBudget: !!choice.autoBudget,
  };
  // the Load window's record, for when the city is saved
  const record = t.ixf.entries.find((e) => e.type === PREVIEW_ENTRY);
  if (record) {
    city.previewRecord = () =>
      previewRecord(t.ixf.get(record).subarray(0, 16), city, {
        funds: city.funds,
        day: 1,
        year,
        // the names as City Options left them, if it has been opened
        mayor: city.renamed ? city.renamed.mayor : mayor,
        name: city.renamed ? city.renamed.name : name,
      });
  }
  return city;
}

// ----- a starter town or a real city's terrain opened with its options -----
// Picking a starter town or a terrain in the Load window opens the New City Options window in its
// third or fourth mode (Starter Town Options, Real City Terrain Options: SIMINIT.DLL 0x1000985b
// sends City Options' command 0x855a2dc4 with mode 2 or 3), and its tick loads the file with the
// choices, which the loader then puts on the city (0x10009074 to 0x100091a4): the date, for a
// terrain only; the city's and the mayor's names; the difficulty, with its start money (on Hard
// borrowed, as in a new city: sim/city-hall/year-end.js hardLoan); the two switches.  `choice` is
// the window's { name, mayor, difficulty, year, disasters, autoBudget }, `terrain` true for a
// terrain.  Done before the city starts, so that its simulation starts from them.
export function applyStartChoices(city, choice, terrain) {
  city.setChoices({
    name: String(choice.name || '').slice(0, 0x7f),
    mayor: String(choice.mayor || ''),
    disasters: !!choice.disasters,
    autoBudget: !!choice.autoBudget,
  });
  if (terrain && choice.year) {
    startOn(city, choice.year);
  }
  city.funds = START_FUNDS[choice.difficulty] || START_FUNDS[1];
  city.newCity = {
    difficulty: choice.difficulty,
    disasters: !!choice.disasters,
    autoBudget: !!choice.autoBudget,
  };
  // The add-on sets chosen in the window are not the city's: the window's tick puts them on the
  // game's scheme (SIMUI 0x10011d21), but the load that follows starts again from the game's own
  // sets and takes the file's record of sets where it has one (SIMINIT 0x10009e1f: the defaults
  // at +0x1c, +0x30, +0x54 are only ever 0), so a starter town opens with the game's own sets and a
  // terrain with its own.  The city keeps what the file has.
}

// Sets a city's date to 1 January of `year`, in the simulator's record and the clock's lists, and
// the year it was founded (the record's figure after the date: City.founded).
function startOn(city, year) {
  city.day = dayOf(year, 1, 1);
  if (city.cardDayAt >= 0 && city.cardDayAt + 16 <= city.card.length) {
    new DataView(city.card.buffer, city.card.byteOffset, city.card.byteLength).setUint32(
      city.cardDayAt + 12,
      year,
      true,
    );
  }
}
