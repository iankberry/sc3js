// Checks the piece chooser in edit/networks.js against the bundled cities: for every road, rail and
// power-line piece of a kind build mode can lay, on dry land, it asks the chooser what belongs on
// that tile and compares with what the game saved.
// usage: node checks/checkrules.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
import { City } from '../src/city/city.js';
import { Editor } from '../src/edit/editor.js';
import { NETS } from '../src/edit/tables.js';
import { loadAssets } from './render-node.mjs';
import { cityFiles } from './kit.mjs';
const root = process.argv[2] || GAME;
const assets = loadAssets(root);
const files = cityFiles(path.join(root, 'Cities'));
const stat = {};
const miss = new Map();
const curves = { n: 0, back: 0, clean: 0 };
for (const f of files) {
  const city = new City(new Uint8Array(fs.readFileSync(f)));
  if (!city.nets[0].length) {
    continue;
  }
  const editor = new Editor(city, assets);
  if (!editor.ready) {
    throw new Error('tiling tables not found under ' + root);
  }
  const has = (k, x, y, d) => editor.joins(k, x, y, d);
  for (const n of city.nets[0]) {
    if (!editor.simple.has(n.id) || editor.wet(n.x, n.y)) {
      continue;
    }
    const kinds = editor.kindsOf(n.id);
    if (!kinds.length) {
      continue;
    }
    const key = kinds.join('+');
    const st = stat[key] || (stat[key] = { n: 0, same: 0, none: 0 });
    st.n++;
    let p = editor.pieceFor(n.x, n.y, kinds, has, null);
    if (typeof p === 'string') {
      st.none++;
      continue;
    }
    const level = new Set(editor.corners(n.x, n.y)).size === 1;
    if (kinds.length === 1 && level && editor.loose[kinds[0]]) {
      // road and rail on level ground: the simple rules, which make diagonals, then the final table
      const now = (x, y) => {
        const q = editor.pieceAt(x, y);
        return q && { id: q.id, rot: q.pos >>> 30 };
      };
      const code = editor.ruleFor(kinds[0], n.x, n.y, has, now);
      if (code !== undefined) {
        p = { id: code >>> 8, rot: code & 3, z: p.z };
      }
      const dk = kinds[0] + ' diagonal';
      const ds = stat[dk] || (stat[dk] = { n: 0, same: 0, none: 0 });
      if (NETS[kinds[0]].diag.includes(n.id)) {
        ds.n++;
        if (p.id === n.id && p.rot === n.pos >>> 30) {
          ds.same++;
        }
      }
    }
    // a power line on a slope: a pylon where the line's next tile either way is not a slope too,
    // otherwise bare wire (docs/systems/POWER-LINES-NOTES.md).  Between two slopes the game
    // sometimes has a pylon as well, by how the line was laid, so those tiles are counted on their
    // own.
    const slope = kinds.length === 1 && kinds[0] === 'power' && editor.powerSlope(p);
    if (slope) {
      const [sx, sy] = slope.axis === 'x' ? [1, 0] : [0, 1];
      const sloping = (side) => {
        const q = editor.pieceAt(n.x + side * sx, n.y + side * sy);
        const beside = q && editor.powerSlope({ id: q.id, rot: q.pos >>> 30 });
        return !!beside && beside.axis === slope.axis;
      };
      const between = sloping(-1) && sloping(1);
      if (between) {
        p = editor.slopeWire(p, slope);
      }
      const sk = between ? 'power between slopes' : 'power at a slope end';
      const ss = stat[sk] || (stat[sk] = { n: 0, same: 0, none: 0 });
      ss.n++;
      if (p.id === n.id && p.rot === n.pos >>> 30 && p.z === n.z) {
        ss.same++;
      }
    }
    // a straight wire with a pole on it: which tiles get the pole depends on how the line was laid
    const pole = p.id === 0x5c && n.id === (p.rot ? 0xf : 0xe) && n.pos >>> 30 === 0;
    if (((p.id === n.id && p.rot === n.pos >>> 30) || pole) && p.z === n.z) {
      st.same++;
    } else {
      const k =
        key +
        ': saved ' +
        n.id.toString(16) +
        '/' +
        (n.pos >>> 30) +
        ' chooser ' +
        p.id.toString(16) +
        '/' +
        p.rot +
        (p.z !== n.z ? ' (height differs)' : '');
      miss.set(k, (miss.get(k) || 0) + 1);
    }
  }
  // wide road curves: take each one apart as build mode does when a road joins it (its three tiles
  // become plain road, the tile inside the bend goes), then let the simple and complex rules run,
  // and see whether the same four pieces come back and nothing else moved
  const N = editor.N;
  const seen = new Set();
  for (const n of city.nets[0]) {
    const b = editor.curveBlock(n.x, n.y);
    if (!b) {
      continue;
    }
    const k0 = b.tiles[0][1] * N + b.tiles[0][0];
    if (seen.has(k0)) {
      continue;
    }
    seen.add(k0);
    const plan = editor.planNet('road', [], null, false, [b.tiles[0]]);
    const saved = (k) => {
      const q = editor.pieceAt(k % N, (k - (k % N)) / N);
      const v = plan.set.get(k);
      return v === undefined ? true : !!v && !!q && v.id === q.id && v.rot === q.pos >>> 30;
    };
    curves.n++;
    if (b.tiles.every(([x, y]) => saved(y * N + x))) {
      curves.back++;
      if ([...plan.set.keys()].every(saved)) {
        curves.clean++;
      }
    }
  }
}
for (const [k, s] of Object.entries(stat)) {
  console.log(
    k.padEnd(20),
    'pieces',
    String(s.n).padStart(7),
    'same piece, turn and height',
    String(s.same).padStart(7),
    ((100 * s.same) / s.n).toFixed(1) + '%',
    ' chooser refuses',
    s.none,
  );
}
console.log(
  'road wide curves',
  String(curves.n).padStart(5),
  'taken apart and made again by the rules',
  String(curves.back).padStart(5),
  ((100 * curves.back) / curves.n).toFixed(1) + '%',
  ' with no other tile changed',
  curves.clean,
);
console.log('commonest differences:');
for (const [k, n] of [...miss].sort((a, b) => b[1] - a[1]).slice(0, 14)) {
  console.log('  ', String(n).padStart(6), k);
}
