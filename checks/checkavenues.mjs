// Checks avenues in build mode (docs/systems/AVENUE-NOTES.md).  Two roads side by side become an
// avenue by the game's road rules.
//  1. Round every avenue of the bundled cities it lays the road again (one drag over every road
// tile
//     within three of the avenue) and compares what the rules give with what the game saved.
//  2. On bare level land it lays two roads side by side and then changes them as a player would
//     (a road from the side, a power line and a rail line across, one half made longer, a corner,
//     one half bulldozed, undo) and checks the pieces after each step.
// usage: node checks/checkavenues.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
import { City } from '../src/city/city.js';
import { Editor } from '../src/edit/editor.js';
import { AVENUE } from '../src/edit/tables.js';
import { loadAssets } from './render-node.mjs';
const root = process.argv[2] || GAME;
const assets = loadAssets(root);
const bad = [];
const level = (editor, x, y) => new Set(editor.corners(x, y)).size === 1;

// ----- 1. the bundled cities' avenues, laid again -----
const cities = fs
  .readdirSync(path.join(root, 'Cities'))
  .filter((f) => /\.sc3$/i.test(f))
  .map((f) => path.join(root, 'Cities', f));
const tally = { avenue: 0, avenueSame: 0, beside: 0, besideSame: 0, runs: 0 };
const miss = new Map();
for (const file of cities) {
  const city = new City(new Uint8Array(fs.readFileSync(file)));
  assets.use(city.sets);
  const editor = new Editor(city, assets);
  editor.free = true;
  const N = editor.N;
  const seen = new Set();
  for (const n of city.nets[0]) {
    if (n.id !== AVENUE || seen.has(n.y * N + n.x)) {
      continue;
    }
    // the run of avenue tiles this one belongs to
    const stack = [[n.x, n.y]];
    const run = [];
    seen.add(n.y * N + n.x);
    while (stack.length) {
      const [x, y] = stack.pop();
      run.push([x, y]);
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const piece = editor.pieceAt(x + dx, y + dy);
        const k = (y + dy) * N + x + dx;
        if (piece && piece.id === AVENUE && !seen.has(k)) {
          seen.add(k);
          stack.push([x + dx, y + dy]);
        }
      }
    }
    tally.runs++;
    const xs = run.map(([x]) => x);
    const ys = run.map(([, y]) => y);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const tiles = [];
    for (let y = y0 - 3; y <= y1 + 3; y++) {
      for (let x = x0 - 3; x <= x1 + 3; x++) {
        const piece = editor.pieceAt(x, y);
        if (
          piece &&
          editor.loose.road.has(piece.id) &&
          editor.kindsOf(piece.id).length === 1 &&
          !editor.wet(x, y) &&
          level(editor, x, y)
        ) {
          tiles.push([x, y]);
        }
      }
    }
    const plan = editor.planNet('road', tiles, null);
    for (const [x, y] of tiles) {
      // the avenue and the tiles touching it; further out the drag's own ends show
      if (x < x0 - 1 || x > x1 + 1 || y < y0 - 1 || y > y1 + 1) {
        continue;
      }
      const saved = editor.pieceAt(x, y);
      const made = plan.set.get(y * N + x) || { id: saved.id, rot: saved.pos >>> 30 };
      const same = made.id === saved.id && made.rot === saved.pos >>> 30;
      if (saved.id === AVENUE) {
        tally.avenue++;
        tally.avenueSame += same;
      } else {
        tally.beside++;
        tally.besideSame += same;
      }
      if (!same) {
        const k =
          'saved ' +
          saved.id.toString(16) +
          '/' +
          (saved.pos >>> 30) +
          ' made ' +
          made.id.toString(16) +
          '/' +
          made.rot;
        miss.set(k, (miss.get(k) || 0) + 1);
      }
    }
  }
}
const pct = (a, b) => ((100 * a) / b).toFixed(2) + '%';
console.log(
  'avenues laid again:',
  tally.runs,
  'runs;',
  tally.avenue,
  'avenue tiles, the same piece and turn',
  tally.avenueSame,
  pct(tally.avenueSame, tally.avenue) + ';',
  tally.beside,
  'road tiles touching them',
  tally.besideSame,
  pct(tally.besideSame, tally.beside),
);
console.log('commonest differences:');
for (const [k, n] of [...miss].sort((a, b) => b[1] - a[1]).slice(0, 8)) {
  console.log('  ', String(n).padStart(5), k);
}
// measured: 99.30% and 94.7% (the junctions round an avenue depend on the
// order the game's player laid them)
if (tally.avenueSame < 0.99 * tally.avenue) {
  bad.push('fewer than 99% of the avenue tiles come back');
}
if (tally.besideSame < 0.93 * tally.beside) {
  bad.push('fewer than 93% of the road tiles beside the avenues come back');
}

// ----- 2. a player's avenue on bare land -----
{
  const city = new City(
    new Uint8Array(fs.readFileSync(path.join(root, 'Cities', 'Roadless Paradise.sc3'))),
  );
  assets.use(city.sets);
  const editor = new Editor(city, assets);
  editor.free = true;
  const N = editor.N;
  const empty = (x, y) =>
    editor.inside(x, y) &&
    !editor.wet(x, y) &&
    !editor.buildingAt(x, y) &&
    !editor.pieceAt(x, y) &&
    level(editor, x, y);
  let at = null;
  for (let y = 4; y < N - 14 && !at; y++) {
    for (let x = 4; x < N - 16 && !at; x++) {
      let clear = true;
      for (let dy = -2; dy < 12 && clear; dy++) {
        for (let dx = -2; dx < 15 && clear; dx++) {
          clear = empty(x + dx, y + dy);
        }
      }
      if (clear) {
        at = [x, y];
      }
    }
  }
  if (!at) {
    throw new Error('no bare level land in Roadless Paradise');
  }
  const [X, Y] = at;
  const lay = (kind, a, b, c, d) => {
    const line = editor.lineTiles(X + a, Y + b, X + c, Y + d, kind);
    const plan = editor.layNet(kind, line.tiles, line.alongX);
    if (!plan.ok) {
      bad.push(kind + ' from ' + [a, b] + ' to ' + [c, d] + ' refused: ' + plan.why);
    }
  };
  // the pieces of row `j` from column a to column b, as "id.turn" (. for none)
  const row = (j, a, b) =>
    Array.from({ length: b - a + 1 }, (_, i) => {
      const piece = editor.pieceAt(X + a + i, Y + j);
      return piece ? piece.id.toString(16) + '.' + (piece.pos >>> 30) : '.';
    }).join(' ');
  const expect = (what, j, a, b, want) => {
    const got = row(j, a, b);
    if (got !== want) {
      bad.push(what + ', row ' + j + ': ' + got + ', expected ' + want);
    }
  };
  const avenue = (n, rot) =>
    Array(n)
      .fill('2bc4.' + rot)
      .join(' ');
  const start = editor.city.serialize();
  lay('road', 0, 0, 11, 0);
  lay('road', 0, 1, 11, 1);
  // the two halves, closed at each end by a corner
  expect('two roads', 0, 0, 11, '2bc3.3 ' + avenue(10, 2) + ' 2bc3.0');
  expect('two roads', 1, 0, 11, '2bc3.2 ' + avenue(10, 0) + ' 2bc3.1');
  // a road from the side meets the near half in a T, the far half stays as it is (the complex
  // rule that makes a road tile against a median a T: ROAD_GRND_ComplexRules.txt rule 17)
  lay('road', 4, 2, 4, 6);
  expect('a road from the side', 0, 0, 11, '2bc3.3 ' + avenue(10, 2) + ' 2bc3.0');
  expect('a road from the side', 1, 3, 5, '2bc4.0 27.3 2bc4.0');
  // a power line and a rail line cross each half on its own
  lay('power', 7, -2, 7, 4);
  lay('rail', 9, -2, 9, 4);
  expect('a power line and a rail line across', 0, 6, 10, '2bc4.2 43.0 2bc4.2 45.0 2bc4.2');
  expect('a power line and a rail line across', 1, 6, 10, '2bc4.0 43.0 2bc4.0 45.0 2bc4.0');
  // one half made longer, then the other: the avenue goes on
  lay('road', 12, 0, 14, 0);
  lay('road', 12, 1, 14, 1);
  expect('made longer', 0, 10, 14, '2bc4.2 ' + avenue(3, 2) + ' 2bc3.0');
  expect('made longer', 1, 10, 14, '2bc4.0 ' + avenue(3, 0) + ' 2bc3.1');
  // an avenue turning a corner: corner pieces on the two tiles across the bend, as most of the
  // saved cities' corners have
  lay('road', 6, 7, 13, 7);
  lay('road', 13, 7, 13, 11);
  lay('road', 6, 8, 12, 8);
  lay('road', 12, 8, 12, 11);
  expect('a corner', 7, 11, 13, '2bc4.2 2bc4.2 2bc3.0');
  expect('a corner', 8, 11, 13, '2bc4.0 2bc3.0 2bc4.3');
  expect('a corner', 10, 12, 13, '2bc4.1 2bc4.3');
  // one half bulldozed between the side road and the start: the other is a plain road there
  const gone = editor.lineTiles(X, Y, X + 3, Y).tiles;
  editor.begin();
  editor.applyNet(editor.planNet('road', gone, true, true));
  expect('one half bulldozed', 1, 0, 2, '2bd9.3 1d.0 1d.0');
  // undo takes it all back
  for (let i = 0; i < 12; i++) {
    editor.undo();
  }
  if (!Buffer.from(editor.city.serialize()).equals(Buffer.from(start))) {
    bad.push('undo does not give back the city as it was');
  }
  console.log(
    "a player's avenue: two roads, a road from the side, power and rail across, longer, a corner, bulldozed, undone",
  );
}

if (bad.length) {
  console.log('PROBLEMS:');
  for (const b of bad) {
    console.log('  ' + b);
  }
  process.exit(1);
}
console.log('ok');
