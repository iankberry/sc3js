// The water's surface and the shore.
//  1. Open water is nothing but water.  In every city and terrain a window is laid over the middle
//     of its widest water, in all four view rotations at the two closest zooms, and drawn without
//     buildings or trees: every pixel must be one of the water's colours.  (Two faults showed here:
//     slivers of the bed around a corner that stands just above the water, and tiles left undrawn
//     along the bottom of the picture where the bed under them was below it.)
//  2. A view of Farmsville's lake that once showed jagged spikes along the shore and slivers of
//     land in the water: the open part of that view holds nothing but water.
//  3. The colours themselves.  Level ground one step above the sea is drawn in one row of the
//     game's land table (the olive of row 254) and nothing else, and level water in the three
//     shades of the one row of the game's water table that belongs to its depth, so deeper water is
//     darker.  (Not a half-and-half mix of its row and the next one down, which makes the land by
//     the water grey, and not one blue for all water.)
// usage: node checks/checkshore.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
import { City } from '../src/city/city.js';
import { Scene } from '../src/render/scene.js';
import { Surface } from '../src/render/surface.js';
import { loadAssets } from './render-node.mjs';
import { cityFiles } from './kit.mjs';
const root = process.argv[2] || GAME;
const assets = loadAssets(root);
const files = cityFiles(path.join(root, 'Cities'));
// the ground and the water only
const bare = (c, zoom, rot) => {
  const s = new Scene(c, assets, zoom, rot, { zones: false, grid: false });
  s.build = () => [];
  return s;
};
const draw = (s, cx, cy, w, h) => {
  const surf = new Surface(w, h, Math.round(cx - w / 2), Math.round(cy - h / 2));
  s.render(surf);
  return surf;
};
const bad = [];
let windows = 0;
let cities = 0;
for (const f of files) {
  const name = path.basename(f);
  const city = new City(new Uint8Array(fs.readFileSync(f)));
  const N = city.N;
  assets.use(city.sets);
  cities++;
  // the tile deepest inside the water: furthest (in tiles, by rows and columns) from anything that
  // is not under water, and at one water level all round
  const under = (x, y) =>
    x >= 0 && y >= 0 && x <= N && y <= N && city.landAt(x, y) < city.waterAt(x, y);
  const reach = new Int16Array((N + 1) * (N + 1));
  let best = 0;
  let bx = -1;
  let by = -1;
  for (let y = 0; y <= N; y++) {
    for (let x = 0; x <= N; x++) {
      const i = y * (N + 1) + x;
      reach[i] = under(x, y)
        ? 1 +
          Math.min(
            x && y ? reach[i - 1] : 0,
            x && y ? reach[i - N - 1] : 0,
            x && y ? reach[i - N - 2] : 0,
          )
        : 0;
      if (reach[i] > best) {
        best = reach[i];
        bx = x - (reach[i] >> 1);
        by = y - (reach[i] >> 1);
      }
    }
  }
  if (best >= 12) {
    for (const zoom of [3, 4]) {
      for (let rot = 0; rot < 4; rot++) {
        const s = bare(city, zoom, rot);
        const half = (best >> 1) - 2;
        const side = Math.min(400, Math.floor((half * s.tileWidth) / 2));
        const q = s.tileQuad(bx, by);
        const surf = draw(s, (q[0][0] + q[2][0]) / 2, (q[0][1] + q[2][1]) / 2, side, side >> 1);
        const water = new Set(s.waterTable);
        let other = 0;
        for (let i = 0; i < surf.px.length; i++) {
          if (!water.has(surf.px[i])) {
            other++;
          }
        }
        windows++;
        if (other) {
          bad.push(
            name +
              ': ' +
              other +
              ' pixels that are not water in a ' +
              side +
              ' x ' +
              (side >> 1) +
              ' window over open water at ' +
              bx +
              ',' +
              by +
              ' (zoom ' +
              zoom +
              ', turned ' +
              rot +
              ')',
          );
        }
      }
    }
  }
  // 2. the lake's view
  if (/^Farmsville\.sc3$/i.test(name)) {
    const s = bare(city, 3, 0);
    const [cx, cy] = s.tileToScreen(66, 88);
    const surf = draw(s, cx, cy, 1600, 760);
    const water = new Set(s.waterTable);
    let other = 0;
    for (let y = 0; y < 700; y++) {
      for (let x = 0; x < 1250; x++) {
        if (!water.has(surf.px[y * 1600 + x])) {
          other++;
        }
      }
    }
    windows++;
    if (other) {
      bad.push(
        name +
          ': ' +
          other +
          ' pixels of land or backdrop in the open part of the lake as reported',
      );
    }
  }
}
// 3. level ground at sea + 1 and level water of a known depth, a few tiles of each in every file
// that has them
let ground = 0;
const depths = new Set();
let deep = 0;
for (const f of files) {
  const name = path.basename(f);
  const city = new City(new Uint8Array(fs.readFileSync(f)));
  const N = city.N;
  assets.use(city.sets);
  const s = bare(city, 3, 0);
  const sea = s.sea;
  const flat = (x, y, r) => {
    const h = city.landAt(x, y);
    const w = city.waterAt(x, y);
    for (let j = -r; j <= r + 1; j++) {
      for (let i = -r; i <= r + 1; i++) {
        if (city.landAt(x + i, y + j) !== h || city.waterAt(x + i, y + j) !== w) {
          return false;
        }
      }
    }
    return true;
  };
  const patch = (x, y) => {
    const q = s.tileQuad(x, y);
    return draw(s, (q[0][0] + q[2][0]) / 2, (q[0][1] + q[2][1]) / 2, 20, 8);
  };
  let g = 0;
  let d = 0;
  const seen = new Set();
  for (let y = 2; y < N - 3 && (g < 4 || d < 6); y += 3) {
    for (let x = 2; x < N - 3 && (g < 4 || d < 6); x += 3) {
      if (!flat(x, y, 1)) {
        continue;
      }
      const h = city.landAt(x, y);
      const w = city.waterAt(x, y);
      if (g < 4 && h === sea + 1 && w <= h && s.landColours) {
        g++;
        ground++;
        const row = new Set(s.landColours.subarray(254 * 32, 255 * 32));
        const surf = patch(x, y);
        let other = 0;
        for (const px of surf.px) {
          if (!row.has(px)) {
            other++;
          }
        }
        if (other) {
          bad.push(
            name +
              ': level ground one above the sea at ' +
              x +
              ',' +
              y +
              ' has ' +
              other +
              ' of ' +
              surf.px.length +
              ' pixels that are not from row 254 of the land table',
          );
        }
      }
      const depth = w - h;
      if (d < 6 && depth >= 2 && depth <= 255 && !seen.has(depth) && s.waterTable) {
        seen.add(depth);
        d++;
        deep++;
        depths.add(depth);
        const T = s.waterTable;
        const ok = new Set([T[depth], T[256 + depth], T[512 + depth]]);
        const surf = patch(x, y);
        let other = 0;
        for (const px of surf.px) {
          if (!ok.has(px)) {
            other++;
          }
        }
        if (other) {
          bad.push(
            name +
              ': level water ' +
              depth +
              ' deep at ' +
              x +
              ',' +
              y +
              ' has ' +
              other +
              ' pixels that are not the shades for that depth',
          );
        }
        if (depth >= 8 && !((T[256 + depth] & 255) < (T[256 + 1] & 255))) {
          bad.push(name + ': water ' + depth + ' deep is not darker than water 1 deep');
        }
      }
    }
  }
}
console.log(
  'level ground one above the sea checked on',
  ground,
  'tiles; level water checked on',
  deep,
  'tiles at depths',
  [...depths].sort((a, b) => a - b).join(' '),
);
console.log(
  'cities and terrains',
  cities,
  'windows over open water',
  windows,
  'with something other than water in them',
  bad.length,
  JSON.stringify(bad, null, 1),
);
if (bad.length) {
  process.exit(1);
}
