// Checks that road, rail and highway pieces meet their neighbours: where a piece's artwork runs off
// one side of its tile, the piece on the next tile should run off the facing side.  A piece drawn
// with the wrong turn fails this.
// usage: node checks/checkjoins.mjs [game folder]  (default: game/ at the top of the
// repository) [city file ...]  (no city files = every file under Cities)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
import { City } from '../src/city/city.js';
import { TILE_W } from '../src/render/look.js';
import { spriteTurn } from '../src/render/rotation.js';
import { loadAssets } from './render-node.mjs';
const root = process.argv[2] || GAME;
const assets = loadAssets(root);
const ZOOM = 2;
const TW = TILE_W(ZOOM);
const TH = TW / 2;
const NET = 0xa317745f;
const files = process.argv.slice(3);
if (!files.length) {
  const walk = (d) => {
    for (const f of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, f.name);
      if (f.isDirectory()) {
        walk(p);
      } else if (/\.(sc3|st3|sct|snr)$/i.test(p)) {
        files.push(p);
      }
    }
  };
  walk(path.join(root, 'Cities'));
}

// which of a tile's four sides a sprite runs off, as bits: 1 = toward x-1, 2 = toward y+1, 4 =
// toward x+1, 8 = toward y-1 (view rotation 0)
const sigCache = new Map();
function sides(g) {
  let s = sigCache.get(g);
  if (s !== undefined) {
    return s;
  }
  const sprite = assets.sprite(g);
  s = 0;
  if (sprite) {
    const at = (X, Y) => {
      const x = Math.round(X + TW / 2 + sprite.ox);
      const y = Math.round(Y + sprite.oy);
      return (
        x >= 0 && y >= 0 && x < sprite.w && y < sprite.h && sprite.px[y * sprite.w + x] >>> 24 > 0
      );
    };
    // corners relative to the tile centre: top, right, bottom, left
    const C = [
      [0, -TH / 2],
      [TW / 2, 0],
      [0, TH / 2],
      [-TW / 2, 0],
    ];
    for (let e = 0; e < 4; e++) {
      const [ax, ay] = C[e];
      const [bx, by] = C[(e + 1) & 3];
      let hit = 0;
      let n = 0;
      // just inside the middle of that side
      for (let t = 0.3; t <= 0.701; t += 0.05) {
        const X = (ax + (bx - ax) * t) * 0.9;
        const Y = (ay + (by - ay) * t) * 0.9;
        n++;
        if (at(X, Y)) {
          hit++;
        }
      }
      if (hit >= n * 0.6) {
        s |= 1 << e;
      }
    }
  }
  sigCache.set(g, s);
  return s;
}
// side bit -> neighbour offset and the facing side.  top-right side faces x-1, bottom-right y+1,
// bottom-left x+1, top-left y-1
const NB = [
  [-1, 0, 4],
  [0, 1, 8],
  [1, 0, 1],
  [0, -1, 2],
];
const want = /^(Road|Rail|Highway)/i;
const byId = new Map();
let pieces = 0;
let joins = 0;
let bad = 0;
for (const f of files) {
  const city = new City(new Uint8Array(fs.readFileSync(f)));
  assets.use(city.sets);
  const N = city.N;
  const grid = new Map();
  for (const n of city.nets[0] || []) {
    const occupant = assets.occupant(NET, n.id);
    if (!occupant) {
      continue;
    }
    const name = occupant.get(0x64)[0];
    if (!want.test(name)) {
      continue;
    }
    const key = occupant.get(0x67);
    const table = key && assets.spriteTable(key[0]);
    if (!table) {
      continue;
    }
    const r = spriteTurn(n.pos >>> 30, 0);
    const ent = table.entries[ZOOM * 4 + r];
    if (!ent) {
      continue;
    }
    const k = n.y * N + n.x;
    if (!grid.has(k)) {
      grid.set(k, []);
    }
    grid.get(k).push({ n, name, s: sides(ent.sprite) });
  }
  for (const list of grid.values()) {
    for (const p of list) {
      pieces++;
      let st = byId.get(p.n.id);
      if (!st) {
        byId.set(p.n.id, (st = { name: p.name, n: 0, joins: 0, bad: 0, turn: [0, 0, 0, 0] }));
      }
      st.n++;
      st.turn[p.n.pos >>> 30]++;
      for (let e = 0; e < 4; e++) {
        if (p.s & (1 << e)) {
          const [dx, dy, face] = NB[e];
          const x = p.n.x + dx;
          const y = p.n.y + dy;
          if (x < 0 || y < 0 || x >= N || y >= N) {
            continue;
          }
          const nb = grid.get(y * N + x);
          // nothing next door: a dead end, not a mismatch
          if (!nb) {
            continue;
          }
          // slopes shift the artwork; only compare level neighbours
          if (Math.abs(nb[0].n.z - p.n.z) > 0) {
            continue;
          }
          joins++;
          st.joins++;
          if (!nb.some((q) => q.s & face)) {
            bad++;
            st.bad++;
          }
        }
      }
    }
  }
}
console.log(
  files.length,
  'files,',
  pieces,
  'road/rail/highway pieces,',
  joins,
  'joins checked,',
  bad,
  'do not meet (' + ((100 * bad) / Math.max(1, joins)).toFixed(2) + '%)',
);
const worst = [...byId]
  .filter(([, s]) => s.bad)
  .sort((a, b) => b[1].bad - a[1].bad)
  .slice(0, 25);
for (const [id, s] of worst) {
  console.log(
    '  id',
    id.toString(16).padStart(4),
    s.name.padEnd(12),
    'placed',
    String(s.n).padStart(6),
    'joins',
    String(s.joins).padStart(6),
    'bad',
    String(s.bad).padStart(6),
    ((100 * s.bad) / s.joins).toFixed(0).padStart(4) + '%',
    'turns used',
    s.turn.join('/'),
  );
}
