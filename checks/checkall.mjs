import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
import { City } from '../src/city/city.js';
import { Scene } from '../src/render/scene.js';
import { loadAssets } from './render-node.mjs';
import { cityFiles } from './kit.mjs';
const root = process.argv[2] || GAME;
// Runs every city through the scene builder: every piece has its record, its table and its
// artwork.  And the order things are drawn in is right round every building of several tiles:
// whatever stands in front of it on tiles its picture can fall across is drawn after it, and
// whatever stands behind it before (a highway beside a park was drawn before the park and lost
// its roadway to it).
// usage: node checks/checkall.mjs [game folder]   (default: game/ at the top of the repository)
const assets = loadAssets(root);
const files = cityFiles(root + '/Cities');
// How far round a building of several tiles the order is looked at, in tiles.
const ROUND = 8;
// The pairs of a building of several tiles and a thing near it of which one stands in front of the
// other, and how many of them are drawn in the wrong order: [pairs, wrong, the first wrong one].
function order(scene, built) {
  const N = scene.N;
  // the tiles a thing stands on, in the view's grid: [least u, least v, most u, most v]
  const box = (item) => {
    const b = item.ref;
    const w = (b && b.w) || 1;
    const d = (b && b.d) || 1;
    const across = scene.rot & 1 ? d : w;
    const deep = scene.rot & 1 ? w : d;
    return [item.fu - across, item.fv - deep, item.fu - 1, item.fv - 1];
  };
  const on = new Map();
  const boxes = built.map(box);
  boxes.forEach(([u0, v0, u1, v1], i) => {
    for (let v = v0; v <= v1; v++) {
      for (let u = u0; u <= u1; u++) {
        on.set(v * N + u, [...(on.get(v * N + u) || []), i]);
      }
    }
  });
  let pairs = 0;
  let wrong = 0;
  let first = null;
  boxes.forEach(([u0, v0, u1, v1], i) => {
    if (u0 === u1 && v0 === v1) {
      return;
    }
    const seen = new Set([i]);
    for (let v = Math.max(0, v0 - ROUND); v <= Math.min(N - 1, v1 + ROUND); v++) {
      for (let u = Math.max(0, u0 - ROUND); u <= Math.min(N - 1, u1 + ROUND); u++) {
        for (const j of on.get(v * N + u) || []) {
          if (seen.has(j)) {
            continue;
          }
          seen.add(j);
          const [a0, b0, a1, b1] = boxes[j];
          // across the picture a thing takes up v - u from its left corner to its right
          if (b0 - a1 - 1 >= v1 + 1 - u0 || v0 - u1 - 1 >= b1 + 1 - a0) {
            continue;
          }
          const front = a0 > u1 || b0 > v1;
          const behind = a1 < u0 || b1 < v0;
          if (front === behind) {
            continue;
          }
          pairs++;
          if (front !== j > i) {
            wrong++;
            first =
              first || `${built[i].label || built[i].name} and ${built[j].label || built[j].name}`;
          }
        }
      }
    }
  });
  return [pairs, wrong, first];
}
let ok = 0;
let pairs = 0;
let wrong = 0;
let items = 0;
let missing = 0;
let uf = 0;
let nospr = 0;
const bad = [];
const missIds = new Map();
for (const f of files) {
  try {
    const city = new City(new Uint8Array(fs.readFileSync(f)));
    for (const rot of [0, 1, 2, 3]) {
      const sc = new Scene(city, assets, 2, rot);
      const built = sc.build();
      const [some, off, first] = order(sc, built);
      pairs += some;
      wrong += off;
      if (off) {
        bad.push(`${path.basename(f)} turned ${rot}: ${off} drawn in the wrong order (${first})`);
      }
      if (rot === 0) {
        items += built.length;
        missing += sc.missing;
        uf += sc.unknownFlora || 0;
        for (const i of built) {
          if (!assets.sprite(i.picture)) {
            nospr++;
          }
        }
      }
    }
    assets.use(city.sets);
    for (const n of city.nets[0] || []) {
      if (!assets.occupant(0xa317745f, n.id)) {
        missIds.set(n.id.toString(16), (missIds.get(n.id.toString(16)) || 0) + 1);
      }
    }
    ok++;
  } catch (e) {
    bad.push(path.basename(f) + ': ' + e.message);
  }
}
console.log(
  'files',
  files.length,
  'ok',
  ok,
  'items',
  items,
  'no occupant/table',
  missing,
  'no sprite',
  nospr,
  'unknown flora codes',
  uf,
  'pairs in front of or behind a big building',
  pairs,
  'in the wrong order',
  wrong,
  'bad',
  bad,
);
console.log(
  'missing net ids',
  [...missIds]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .join(' '),
);
// anything in bad is a failure: say so in the exit code, for run.mjs and npm run check
if (bad.length) {
  process.exitCode = 1;
}
