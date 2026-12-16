// Checks that road and rail pieces on sloping ground are drawn on the ground: the artwork of each
// is laid over the outline of its own tile, in all four view rotations, and may sit no more than 3
// pixels off at the largest zoom (one height step is 16 pixels).
// Highways and power lines follow the same rule in render/scene.js but stand above their tile, so their
// artwork cannot be measured this way.
// usage: node checks/checkslopes.mjs [game folder]  (default: game/ at the top of the
// repository) [city file ...]  (no city files = every file under Cities)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
import { City } from '../src/city/city.js';
import { Scene } from '../src/render/scene.js';
import { loadAssets } from './render-node.mjs';
const root = process.argv[2] || GAME;
const assets = loadAssets(root);
const ZOOM = 4;
const NET = 0xa317745f;
const LIMIT = 3;
const FAMILY = new Map([
  [16000, 'road'],
  [17000, 'rail'],
]);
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
const inQuad = (q, x, y) => {
  let s = 0;
  for (let i = 0; i < 4; i++) {
    const a = q[i];
    const b = q[(i + 1) & 3];
    const c = (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]);
    if (c > 0) {
      s |= 1;
    } else if (c < 0) {
      s |= 2;
    }
  }
  return s !== 3;
};
// how far down (+) or up (-) the artwork would have to move to cover its tile best; the same piece
// on the same shape of ground is measured once per rotation
const memo = new Map();
function misfit(sc, c, n, shape) {
  const key = n.id + ':' + (n.pos >>> 30) + ':' + shape + ':' + sc.rot;
  const v = memo.get(key);
  if (v !== undefined) {
    return v;
  }
  const item = sc.item(NET, n.id, n.x, n.y, 1, 1, n.pos >>> 30, 0, n.z);
  const sprite = item && assets.sprite(item.picture);
  if (!sprite) {
    memo.set(key, null);
    return null;
  }
  const r = sc.rect(item, sprite);
  const q = sc.tileQuad(n.x, n.y);
  let best = 0;
  let bestN = -1;
  for (let dy = -72; dy <= 72; dy++) {
    let inside = 0;
    for (let y = 0; y < sprite.h; y += 2) {
      for (let x = 0; x < sprite.w; x += 2) {
        if (sprite.px[y * sprite.w + x] >>> 24 && inQuad(q, r.x + x + 0.5, r.y + y + dy + 0.5)) {
          inside++;
        }
      }
    }
    if (inside > bestN || (inside === bestN && Math.abs(dy) < Math.abs(best))) {
      bestN = inside;
      best = dy;
    }
  }
  memo.set(key, best);
  return best;
}
let pieces = 0;
let off = 0;
let cities = 0;
const kinds = new Map();
const worst = [];
for (const f of files) {
  const city = new City(new Uint8Array(fs.readFileSync(f)));
  assets.use(city.sets);
  cities++;
  const scenes = [0, 1, 2, 3].map(
    (rot) => new Scene(city, assets, ZOOM, rot, { zones: false, grid: false }),
  );
  for (const n of city.nets[0] || []) {
    const occupant = assets.occupant(NET, n.id);
    const kind = occupant && FAMILY.get(occupant.get(0x65)[0]);
    if (!kind) {
      continue;
    }
    const h = [
      city.landAt(n.x, n.y),
      city.landAt(n.x + 1, n.y),
      city.landAt(n.x + 1, n.y + 1),
      city.landAt(n.x, n.y + 1),
    ];
    const lo = Math.min(...h);
    const hi = Math.max(...h);
    // level ground, or not a piece that follows a slope
    if (
      hi === lo ||
      hi - lo > 2 ||
      n.z !== h[0] ||
      !((h[0] === h[1] && h[2] === h[3]) || (h[0] === h[3] && h[1] === h[2]))
    ) {
      continue;
    }
    pieces++;
    kinds.set(kind, (kinds.get(kind) || 0) + 1);
    let bad = null;
    for (const sc of scenes) {
      const d = misfit(sc, city, n, h.map((v) => v - lo).join(''));
      if (d !== null && Math.abs(d) > LIMIT) {
        bad = { d, rot: sc.rot };
      }
    }
    if (bad) {
      off++;
      if (worst.length < 12) {
        worst.push(
          path.basename(f) +
            ' ' +
            n.x +
            ',' +
            n.y +
            ' piece 0x' +
            n.id.toString(16) +
            ' turn ' +
            (n.pos >>> 30) +
            ' is ' +
            Math.abs(bad.d) +
            ' px too ' +
            (bad.d > 0 ? 'high' : 'low') +
            ' at rotation ' +
            bad.rot,
        );
      }
    }
  }
}
console.log(
  cities +
    ' files, ' +
    pieces +
    ' sloped pieces (' +
    [...kinds].map(([k, n]) => n + ' ' + k).join(', ') +
    '), ' +
    memo.size +
    ' piece-and-rotation shapes measured: ' +
    off +
    ' drawn off the ground',
);
for (const w of worst) {
  console.log('  ' + w);
}
process.exit(off ? 1 : 0);
