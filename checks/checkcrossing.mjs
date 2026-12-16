// Power lines across water (docs/systems/POWER-LINES-NOTES.md).
//  1. Every crossing in the bundled cities is compared with what build mode would lay over the same
//     number of tiles: the shore piece at each end, the wire and the pylons between, their turns
//     and their heights, and the ground under each shore piece (level, 1 above the water).  Each
//     is then bulldozed from one tile (a crossing comes down whole) and run again with the Power
//     line tool; the city must come out with the same pieces and the same ground.
//  2. In the six cities that have a terrain file of the same name, the crossing is run over the
//     bare terrain along the same tiles.  Its shore pieces must stand where the game's do.
//  3. On every file, lines are run across the water wherever a stretch of it has dry land at both
//     ends, each with eight tiles of land behind it so that some also meet rough ground.  A line
//     is laid or refused.  Where it is laid: a shore piece stands at each end on a level tile 1
//     above the water with the pieces of POWR_GRND_Bridges.txt between at the water's level, every
//     other tile of the line is level or an even slope with the piece for that shape, and nothing
//     built has its ground moved.  A sample in each file is laid, saved and read back, bulldozed
//     from one tile, laid again on the banks the first left (the same crossing, no ground moved)
//     and undone to the bytes the city started with.
// usage: node checks/checkcrossing.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
import { City } from '../src/city/city.js';
import { Editor } from '../src/edit/editor.js';
import { BRIDGES } from '../src/edit/tables.js';
import { loadAssets } from './render-node.mjs';
import { same } from './compare.mjs';
import { cityFiles, must } from './kit.mjs';
const root = process.argv[2] || GAME;
const assets = loadAssets(root);
const files = cityFiles(path.join(root, 'Cities'));
files.sort();
const open = (f) => {
  const city = new City(new Uint8Array(fs.readFileSync(f)));
  assets.use(city.sets);
  return city;
};
const hex = (p) => (p ? p.id.toString(16) + '/' + (p.pos >>> 30) + 'z' + p.z : '-');
const plain = (record) => record && { id: record.id, rot: record.pos >>> 30, z: record.z };
const crossing = BRIDGES.power.kinds[0];
const SHORE = new Set(crossing.ramp);
// 'level', 'even' (two neighbouring corners up by 1 or 2) or 'rough'
const shape = (h) => {
  const lo = Math.min(...h);
  const hi = Math.max(...h);
  if (hi === lo) {
    return 'level';
  }
  const even =
    h.every((v) => v === lo || v === hi) && h.filter((v) => v === hi).length === 2 && h[0] !== h[2];
  return even && hi - lo <= 2 ? 'even' : 'rough';
};
// the crossings of a city: [alongX, tiles from shore piece to shore piece]
const crossingsOf = (editor) => {
  const N = editor.N;
  const seen = new Set();
  const out = [];
  for (const n of editor.city.nets[0]) {
    const piece = editor.bridgePiece(n.id, n.pos >>> 30);
    if (!piece || piece.kind !== 'power' || seen.has(n.y * N + n.x)) {
      continue;
    }
    const whole = editor.bridgeAt(n.x, n.y);
    const alongX = piece.axis === 'x';
    whole.sort((p, q) => (alongX ? p[0] - q[0] : p[1] - q[1]));
    for (const [x, y] of whole) {
      seen.add(y * N + x);
    }
    out.push([alongX, whole]);
  }
  return out;
};
// what build mode lays from shore piece to shore piece over w tiles, as text
const wanted = (editor, alongX, w, level) => {
  const run = editor.bridgeRun('power', alongX, w);
  return [
    { id: run.ramp, rot: 2, z: level + 1 },
    ...run.pieces.map((p) => ({ id: p.id, rot: p.rot, z: level })),
    { id: run.ramp, rot: 0, z: level + 1 },
  ]
    .map((p) => p.id.toString(16) + '/' + p.rot + 'z' + p.z)
    .join(' ');
};

// ----- 1. the game's crossings -----
let found = 0;
let asBuilt = 0;
let shoreLevel = 0;
let relaid = 0;
const lengths = {};
const odd = [];
for (const f of files) {
  if (/\.sct$/i.test(f)) {
    continue;
  }
  const city = open(f);
  const editor = new Editor(city, assets);
  editor.free = true;
  for (const [alongX, tiles] of crossingsOf(editor)) {
    found++;
    const w = tiles.length - 2;
    lengths[w] = (lengths[w] || 0) + 1;
    const level = editor.bridgeLevel(tiles.slice(1, -1), alongX);
    const have = tiles.map(([x, y]) => hex(editor.pieceAt(x, y))).join(' ');
    const where = path.basename(f) + ' ' + tiles[0];
    if (have === wanted(editor, alongX, w, level)) {
      asBuilt++;
    } else {
      odd.push(where + ': ' + have);
    }
    for (const [x, y] of [tiles[0], tiles[tiles.length - 1]]) {
      shoreLevel += editor.corners(x, y).every((v) => v === level + 1) ? 1 : 0;
    }
    const pieces = () =>
      tiles.map(([x, y]) => hex(editor.pieceAt(x, y))).join(' ') + '|' + city.land.join();
    const before = pieces();
    editor.bulldoze([tiles[1]]);
    const gone = tiles.every(([x, y]) => !editor.pieceAt(x, y));
    const plan = editor.layNet('power', tiles, alongX);
    if (gone && plan.ok && pieces() === before) {
      relaid++;
    } else {
      odd.push(where + ' not relaid: ' + (gone ? plan.why || 'different' : 'not bulldozed whole'));
    }
  }
}

// ----- 2. the same crossings over the bare terrain -----
let onTerrain = 0;
let sameEnds = 0;
let cornersSame = 0;
let corners = 0;
for (const f of files) {
  const terrainFile = path.join(
    root,
    'Cities/Terrains',
    path.basename(f).replace(/\.sc3$/i, '.sct'),
  );
  if (!/\.sc3$/i.test(f) || !fs.existsSync(terrainFile)) {
    continue;
  }
  const editor = new Editor(open(f), assets);
  for (const [alongX, tiles] of crossingsOf(editor)) {
    const terrain = open(terrainFile);
    const bare = new Editor(terrain, assets);
    bare.free = true;
    const N = bare.N;
    const [ux, uy] = alongX ? [1, 0] : [0, 1];
    const [a, b] = [tiles[0], tiles[tiles.length - 1]];
    const line = bare.lineTiles(
      Math.max(0, a[0] - 3 * ux),
      Math.max(0, a[1] - 3 * uy),
      Math.min(N - 1, b[0] + 3 * ux),
      Math.min(N - 1, b[1] + 3 * uy),
    );
    onTerrain++;
    const plan = bare.layNet('power', line.tiles, line.alongX);
    const shoreAt = ([x, y]) => {
      const piece = bare.pieceAt(x, y);
      return !!piece && SHORE.has(piece.id);
    };
    if (!plan.ok || !shoreAt(a) || !shoreAt(b)) {
      odd.push(path.basename(f) + ' ' + a + ' on the terrain: ' + (plan.why || 'other ends'));
      continue;
    }
    sameEnds++;
    for (const [x, y] of line.tiles) {
      const now = bare.corners(x, y);
      editor.corners(x, y).forEach((v, i) => {
        corners++;
        cornersSame += v === now[i] ? 1 : 0;
      });
    }
  }
}

// ----- 3. new crossings -----
let tried = 0;
let laid = 0;
let withRough = 0;
let cycled = 0;
const refused = {};
const widths = {};
const bad = [];
for (const f of files) {
  const name = path.basename(f);
  try {
    const city = open(f);
    const editor = new Editor(city, assets);
    const N = editor.N;
    editor.free = true;
    // counts the plans that reshaped rough ground away from the banks
    let graded = 0;
    for (const method of ['planGrade', 'planProfile']) {
      const plain = editor[method].bind(editor);
      editor[method] = (...args) => {
        const grade = plain(...args);
        graded += grade && grade.land.size ? 1 : 0;
        return grade;
      };
    }
    const dry = (x, y) => editor.inside(x, y) && !editor.wet(x, y);
    const samples = [];
    for (const [ux, uy] of [
      [1, 0],
      [0, 1],
    ]) {
      for (let y = 9; y < N - 9; y += 3) {
        for (let x = 9; x < N - 9; x += 3) {
          if (!dry(x, y) || !editor.wet(x + ux, y + uy)) {
            continue;
          }
          let w = 0;
          while (
            editor.inside(x + ux * (w + 1), y + uy * (w + 1)) &&
            editor.wet(x + ux * (w + 1), y + uy * (w + 1))
          ) {
            w++;
          }
          const ex = x + ux * (w + 1);
          const ey = y + uy * (w + 1);
          if (!dry(ex, ey) || ex + 8 * ux >= N || ey + 8 * uy >= N) {
            continue;
          }
          // drawn from either end in turn
          const ends = [x - 8 * ux, y - 8 * uy, ex + 8 * ux, ey + 8 * uy];
          const line =
            tried % 2
              ? editor.lineTiles(ends[2], ends[3], ends[0], ends[1])
              : editor.lineTiles(...ends);
          tried++;
          graded = 0;
          const plan = editor.planNet('power', line.tiles, line.alongX);
          if (!plan.ok) {
            const why = plan.why.replace(/\d+/g, 'N');
            refused[why] = (refused[why] || 0) + 1;
            continue;
          }
          laid++;
          withRough += graded ? 1 : 0;
          must(plan.bridges.length >= 1, 'a line over water laid without a crossing');
          const land = new Map(plan.land);
          const where = ' (line from ' + line.tiles[0] + ' to ' + line.tiles[line.tiles.length - 1];
          // nothing built has its ground moved, other than this line's own pieces
          const onLine = new Set(line.tiles.map(([tx, ty]) => ty * N + tx));
          for (const i of land.keys()) {
            const cy = i % (N + 1);
            const cx = N - (i - cy) / (N + 1);
            for (const [dx, dy] of [
              [0, 0],
              [-1, 0],
              [0, -1],
              [-1, -1],
            ]) {
              const tx = cx + dx;
              const ty = cy + dy;
              const piece = editor.pieceAt(tx, ty);
              must(!editor.buildingAt(tx, ty), 'ground moved under a building' + where);
              must(
                !piece ||
                  (alongLine(line, tx, ty) && editor.kindsOf(piece.id).join() === 'power') ||
                  onLine.has(ty * N + tx),
                'ground moved under another piece' + where,
              );
            }
          }
          editor.onGradedLand(land, () => {
            const at = (tx, ty) => plan.set.get(ty * N + tx) || plain(editor.pieceAt(tx, ty));
            const sorted = line.tiles
              .slice()
              .sort((p, q) => (line.alongX ? p[0] - q[0] : p[1] - q[1]));
            let shores = 0;
            for (let i = 0; i < sorted.length; i++) {
              const [tx, ty] = sorted[i];
              const piece = at(tx, ty);
              must(piece, 'a tile of the line was left empty' + where);
              const part = editor.bridgePiece(piece.id, piece.rot);
              const h = editor.corners(tx, ty);
              if (part && part.ramp && piece.rot === 2) {
                // from this shore piece to the next: the game's run for that many tiles
                let j = i + 1;
                while (j < sorted.length && !SHORE.has(at(...sorted[j]).id)) {
                  j++;
                }
                must(j < sorted.length, 'a crossing with one shore piece' + where);
                const span = sorted.slice(i + 1, j);
                const level = editor.bridgeLevel(span, line.alongX);
                const have = sorted
                  .slice(i, j + 1)
                  .map(([px, py]) => {
                    const p = at(px, py);
                    return p.id.toString(16) + '/' + p.rot + 'z' + p.z;
                  })
                  .join(' ');
                must(
                  have === wanted(editor, line.alongX, span.length, level),
                  'not the pieces of a crossing over ' + span.length + where,
                );
                for (const [px, py] of [sorted[i], sorted[j]]) {
                  must(
                    editor.corners(px, py).every((v) => v === level + 1),
                    'a shore piece on ground that is not level, 1 above the water' + where,
                  );
                }
                for (const [px, py] of span) {
                  must(
                    Math.max(...editor.corners(px, py)) <= level + 1,
                    'ground left standing in the wire' + where,
                  );
                }
                widths[span.length] = (widths[span.length] || 0) + 1;
                shores += 2;
                i = j;
                continue;
              }
              must(!part, 'a piece of a crossing outside one' + where);
              must(!editor.wet(tx, ty), 'an ordinary piece on the water' + where);
              const kind = shape(h);
              must(kind !== 'rough', 'a power line on ground no piece fits' + where);
              if (editor.kindsOf(piece.id).join() === 'power') {
                must(
                  (kind === 'even') === !!editor.powerSlope(piece),
                  'the piece does not suit the ground' + where,
                );
              }
            }
            must(shores === 2 * plan.bridges.length, 'crossings named and laid differ' + where);
          });
          // a few in every file, of different widths, go through the whole round
          if (samples.length < 6 && !samples.some((s) => s.w === w)) {
            samples.push({ w, line });
          }
        }
      }
    }
    for (const { line } of samples) {
      const before = city.serialize();
      const plan = editor.layNet('power', line.tiles, line.alongX);
      // an earlier sample may be in the way now
      if (!plan.ok) {
        continue;
      }
      must(
        plan.land.every(([i, h]) => city.land[i] === h),
        'the banks were not reshaped',
      );
      const again = new City(city.toFile());
      must(
        same(again.land, city.land) &&
          same(again.serialize(), again.raw) &&
          JSON.stringify(again.nets[0].map((n) => [n.pos, n.id])) ===
            JSON.stringify(city.nets[0].map((n) => [n.pos, n.id])),
        'the city with the crossing reads back differently',
      );
      const laidPieces = line.tiles.map(([x, y]) => hex(editor.pieceAt(x, y))).join(' ');
      const laidLand = city.land.slice();
      const wet = line.tiles.find(([x, y]) => editor.wet(x, y));
      const whole = editor.bridgeAt(wet[0], wet[1]);
      editor.bulldoze([wet]);
      must(
        whole.every(([x, y]) => !editor.pieceAt(x, y)),
        'a crossing was not bulldozed whole',
      );
      const second = editor.layNet('power', line.tiles, line.alongX);
      must(second.ok, 'the crossing could not be laid again: ' + second.why);
      must(
        line.tiles.map(([x, y]) => hex(editor.pieceAt(x, y))).join(' ') === laidPieces,
        'laid again, the crossing came out differently',
      );
      must(same(city.land, laidLand), 'laying the crossing again moved the ground');
      must(editor.undo() && editor.undo() && editor.undo(), 'three steps to undo');
      must(same(city.serialize(), before), 'after undo the city should be what it was');
      cycled++;
    }
  } catch (e) {
    bad.push(name + ': ' + e.message);
  }
}
// whether a tile is on the row or column of a straight line
function alongLine(line, x, y) {
  return line.alongX ? y === line.tiles[0][1] : x === line.tiles[0][0];
}

console.log(
  "the game's crossings",
  found,
  '| the pieces build mode lays over the same tiles',
  asBuilt,
  '| shore pieces on a level tile 1 above the water',
  shoreLevel,
  'of',
  2 * found,
  '| bulldozed whole and laid again the same',
  relaid,
  '| tiles between the shore pieces',
  JSON.stringify(lengths),
);
console.log(
  'run over the bare terrain',
  onTerrain,
  '| shore pieces where the game has them',
  sameEnds,
  '| corners under the line as in the city',
  cornersSame,
  'of',
  corners,
);
console.log(
  'files',
  files.length,
  '| lines across water',
  tried,
  '| laid',
  laid,
  '| of those, with rough ground reshaped elsewhere on the line',
  withRough,
  '| refused',
  JSON.stringify(refused),
);
const spans = Object.keys(widths).map(Number);
console.log(
  'tiles between the shore pieces: from',
  Math.min(...spans),
  'to',
  Math.max(...spans),
  'in',
  spans.length,
  'different lengths',
  '| laid, saved, read back, bulldozed, laid again and undone',
  cycled,
  '| odd',
  JSON.stringify(odd),
  '| bad',
  JSON.stringify(bad),
);
must(found >= 41 && asBuilt === found, 'crossings as build mode lays them: ' + asBuilt);
must(shoreLevel === 2 * found, 'shore pieces on level ground: ' + shoreLevel);
// (one of them, Separation Anxiety's at 181,221, has a corner beside its bank under the water 5
// below the bank, which the game's easing raises when the crossing is laid again)
must(relaid >= found - 1, 'crossings laid again the same: ' + relaid + ' of ' + found);
must(onTerrain >= 14 && sameEnds === onTerrain, 'ends on the terrain: ' + sameEnds);
must(cornersSame / corners > 0.95, 'ground on the terrain: ' + cornersSame + ' of ' + corners);
must(laid > 2000 && laid / tried > 0.4 && withRough > 100, 'new crossings laid: ' + laid);
must(cycled > 100, 'crossings taken through the whole round: ' + cycled);
if (bad.length) {
  process.exit(1);
}
