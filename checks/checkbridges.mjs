// Bridges.
//  1. Every road and rail bridge in the bundled cities is compared with what build mode would lay
//     over the same number of tiles: the pieces from ramp to ramp with their turns and heights, and
//     the shape of the ground under each ramp.
//  2. Each of those bridges is then bulldozed (one tile is enough: a bridge comes down whole) and
//     laid again with the road or rail tool; the city must come out with the same pieces on every
//     tile and the same ground.
//  3. On every terrain bridges of each length the map offers are laid along x and along y, saved,
//     read back, bulldozed, laid again on the banks the first one left (which must give the same
//     bridge without moving any ground) and undone.
// usage: node checks/checkbridges.mjs [game folder]  (default: game/ at the top of the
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
import { overFiles, sum } from './spread.mjs';
import { cityFiles } from './kit.mjs';
const root = process.argv[2] || GAME;
const assets = loadAssets(root);
const files = cityFiles(path.join(root, 'Cities'));
const hex = (p) => (p ? p.id.toString(16) + '/' + (p.pos >>> 30) + 'z' + p.z : '-');
const RAMP = new Map();
// (a power line's water crossing is checkcrossing.mjs's)
for (const kind of ['road', 'rail']) {
  for (const b of BRIDGES[kind].kinds) {
    b.ramp.forEach((id, a) => RAMP.set(id, { kind, alongX: a === 0 }));
  }
}
// What one file gives: its tallies. The files are gone through on several cores at once
// (checks/spread.mjs) and their tallies added up in the files' order.
const perFile = (file) => {
  const files = [file];
  const tally = {
    road: { found: 0, same: 0, relaid: 0, tried: 0, lengths: {} },
    rail: { found: 0, same: 0, relaid: 0, tried: 0, lengths: {} },
  };
  const bad = [];
  const odd = [];
  // (which of them were noted only because the list was still short)
  const capped = [];
  let terrains = 0;
  let laid = 0;
  let refused = 0;
  let reached = 0;
  const kinds = {};
  for (const f of files) {
    const name = path.basename(f);
    try {
      const city = new City(new Uint8Array(fs.readFileSync(f)));
      assets.use(city.sets);
      const editor = new Editor(city, assets);
      const N = editor.N;
      if (!editor.ready) {
        throw new Error('tiling tables not found under ' + root);
      }
      editor.free = true;
      if (/\.sct$/i.test(f)) {
        // ----- 3. new bridges on an empty terrain -----
        terrains++;
        const raw0 = city.serialize();
        const dry = (x, y) => editor.inside(x, y) && !editor.wet(x, y);
        const spots = new Map();
        const touch = (x, y) =>
          [
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 1],
          ].some(([dx, dy]) => city.landAt(x + dx, y + dy) <= city.waterAt(x + dx, y + dy));
        for (const [ux, uy] of [
          [1, 0],
          [0, 1],
        ]) {
          for (let y = 4; y < N - 4; y++) {
            for (let x = 4; x < N - 4; x++) {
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
              if (
                w < 2 ||
                !dry(ex, ey) ||
                [1, 2, 3].some(
                  (k) => !dry(x - k * ux, y - k * uy) || !dry(ex + k * ux, ey + k * uy),
                )
              ) {
                continue;
              }
              const k = (ux ? 'x' : 'y') + w;
              if (!spots.has(k)) {
                spots.set(k, [x, y, ex, ey, ux, uy, w]);
              } else if (!spots.has(k + 'b') && spots.get(k)[0] + spots.get(k)[1] + 20 < x + y) {
                spots.set(k + 'b', [x, y, ex, ey, ux, uy, w]);
              }
            }
          }
        }
        for (const [, [sx, sy, sex, sey, ux, uy, sw]] of spots) {
          for (const kind of ['road', 'rail']) {
            const l = editor.lineTiles(sx - 3 * ux, sy - 3 * uy, sex + 3 * ux, sey + 3 * uy);
            const touched = new Set(
              l.tiles.filter(([tx, ty]) => touch(tx, ty)).map(([tx, ty]) => ty * N + tx),
            );
            const plan = editor.layNet(kind, l.tiles, l.alongX);
            // an awkward bank: refused, which is allowed
            if (!plan.ok) {
              refused++;
              continue;
            }
            // where it stands: the ramps are found on the map.  Every tile between them had a corner
            // at the water's level or under it, all the water on the line is between them, and the
            // bridge reaches at most a tile or two past the water at each end.
            const must = (v, what) => {
              if (!v) {
                throw new Error(
                  kind +
                    ' bridge over the ' +
                    sw +
                    ' wet tiles from ' +
                    sx +
                    ',' +
                    sy +
                    ': ' +
                    what,
                );
              }
            };
            const ramps = l.tiles.filter(([tx, ty]) => RAMP.has(editor.pieceAt(tx, ty).id));
            must(ramps.length === 2, ramps.length + ' ramps on the line');
            const [[x, y], [ex, ey]] = ramps;
            const w = (ex - x) * ux + (ey - y) * uy - 1;
            const want = editor.bridgeRun(kind, !!ux, w);
            const lowExt = (sx - x) * ux + (sy - y) * uy;
            const highExt = (ex - sex) * ux + (ey - sey) * uy;
            must(
              lowExt >= 0 && lowExt <= 2 && highExt >= 0 && highExt <= 2,
              'the ramps stand ' + lowExt + ' and ' + highExt + ' tiles back from the water',
            );
            for (let i = 1; i <= w; i++) {
              must(
                touched.has((y + uy * i) * N + x + ux * i),
                'tile ' + i + ' of the bridge was dry land',
              );
            }
            must(
              plan.bridges.length === 1 &&
                plan.bridges[0].tiles === w &&
                plan.bridges[0].name === want.name,
              'the plan names ' + JSON.stringify(plan.bridges),
            );
            for (let i = 0; i < w; i++) {
              const p = editor.pieceAt(x + ux * (i + 1), y + uy * (i + 1));
              must(
                p && p.id === want.pieces[i].id && p.pos >>> 30 === want.pieces[i].rot,
                'piece ' + i + ' is ' + hex(p),
              );
            }
            must(
              editor.pieceAt(x, y).id === want.ramp &&
                editor.pieceAt(x, y).pos >>> 30 === 2 &&
                editor.pieceAt(ex, ey).id === want.ramp &&
                editor.pieceAt(ex, ey).pos >>> 30 === 0,
              'ramps',
            );
            must(
              !editor.touchesWater(x, y) && !editor.touchesWater(ex, ey),
              'a ramp stands in the water',
            );
            for (let i = 2; i <= w; i++) {
              for (const s of [0, 1]) {
                const cx = x + ux * i + (ux ? 0 : s);
                const cy = y + uy * i + (ux ? s : 0);
                must(
                  city.landAt(cx, cy) <= editor.pieceAt(x + ux, y + uy).z,
                  'ground stands above the deck at ' + cx + ',' + cy,
                );
              }
            }
            for (const [tx, ty] of l.tiles) {
              const p = editor.pieceAt(tx, ty);
              must(p && editor.kindsOf(p.id).includes(kind), 'gap in the line at ' + tx + ',' + ty);
              for (let d = 0; d < 4; d++) {
                const along = ux ? d === 0 || d === 2 : d === 1 || d === 3;
                const nx = tx + [-1, 0, 1, 0][d];
                const ny = ty + [0, -1, 0, 1][d];
                if (along && l.tiles.some((t) => t[0] === nx && t[1] === ny)) {
                  must(
                    editor.joins(kind, tx, ty, d),
                    'the piece at ' + tx + ',' + ty + ' does not join along the line: ' + hex(p),
                  );
                }
              }
            }
            const c2 = new City(city.toFile());
            must(
              same(c2.serialize(), city.serialize()) && same(c2.land, city.land),
              'the saved city reads back differently',
            );
            const n = city.nets[0].length;
            must(
              editor.bulldoze([[x + ux, y + uy]]) === w + 2 &&
                city.nets[0].length === n - w - 2 &&
                !editor.pieceAt(x, y) &&
                !editor.pieceAt(ex, ey),
              'bulldozing one tile should take the whole bridge and its ramps',
            );
            // with the bridge gone the banks stay as the bridge shaped them, and the same line gives
            // the same bridge again
            const again = editor.layNet(kind, l.tiles, l.alongX);
            must(
              again.ok &&
                again.bridges.length === 1 &&
                again.bridges[0].tiles === w &&
                !again.land.length,
              'laid a second time it is ' +
                JSON.stringify(again.bridges) +
                ' and moves ' +
                again.land.length +
                ' corners',
            );
            editor.undo();
            editor.undo();
            must(city.nets[0].length === n, 'undoing the bulldozer');
            editor.undo();
            must(
              same(city.serialize(), raw0),
              'undo does not give back the original ground and pieces',
            );
            laid++;
            kinds[want.name] = (kinds[want.name] || 0) + 1;
            if (lowExt + highExt) {
              reached++;
            }
          }
        }
        // refusals: a bridge may not start in the water, cross a building's bank or run diagonally
        const first = [...spots.values()][0];
        if (first) {
          const [x, y, ex, ey, ux, uy] = first;
          const l = editor.lineTiles(x + ux, y + uy, ex + 3 * ux, ey + 3 * uy);
          const p = editor.planNet('road', l.tiles, l.alongX);
          if (p.ok || !/dry land/.test(p.why)) {
            throw new Error('a bridge starting in the water should be refused, got ' + p.why);
          }
        }
        continue;
      }
      // ----- 1 and 2. the game's own bridges -----
      const done = new Set();
      for (const n of city.nets[0].slice()) {
        const r = RAMP.get(n.id);
        if (!r || n.pos >>> 30 !== 2 || done.has(n.y * N + n.x)) {
          continue;
        }
        done.add(n.y * N + n.x);
        const [ux, uy] = r.alongX ? [1, 0] : [0, 1];
        const run = [];
        let x = n.x + ux;
        let y = n.y + uy;
        while (
          editor.pieceAt(x, y) &&
          editor.bridgeAt(x, y) &&
          editor.pieceAt(x, y).id !== n.id &&
          !RAMP.has(editor.pieceAt(x, y).id)
        ) {
          run.push(editor.pieceAt(x, y));
          x += ux;
          y += uy;
        }
        const far = editor.pieceAt(x, y);
        const T = tally[r.kind];
        if (!far || far.id !== n.id || far.pos >>> 30 !== 0 || !run.length) {
          odd.push(name + ' ' + n.x + ',' + n.y + ': a ramp with no bridge');
          continue;
        }
        T.found++;
        const w = run.length;
        const want = editor.bridgeRun(r.kind, r.alongX, w);
        const level = Math.min(
          ...run
            .slice(1)
            .flatMap((p) =>
              r.alongX
                ? [
                    [p.x, p.y],
                    [p.x, p.y + 1],
                  ]
                : [
                    [p.x, p.y],
                    [p.x + 1, p.y],
                  ],
            )
            .filter(([cx, cy]) => city.landAt(cx, cy) <= city.waterAt(cx, cy))
            .map(([cx, cy]) => city.waterAt(cx, cy)),
        );
        const across = (tx, ty, k) =>
          (r.alongX
            ? [city.landAt(tx + k, ty), city.landAt(tx + k, ty + 1)]
            : [city.landAt(tx, ty + k), city.landAt(tx + 1, ty + k)]
          )
            .map((h) => h - level)
            .join();
        const z = level + (r.alongX ? 5 : 7);
        const fits =
          want &&
          want.ramp === n.id &&
          n.z === z &&
          far.z === z &&
          run.every(
            (p, i) =>
              p.id === want.pieces[i].id && p.pos >>> 30 === want.pieces[i].rot && p.z === level,
          ) &&
          across(n.x, n.y, 0) === '5,5' &&
          across(n.x, n.y, 1) === '3,3' &&
          across(far.x, far.y, 0) === '3,3' &&
          across(far.x, far.y, 1) === '5,5';
        if (fits) {
          T.same++;
        } else if (odd.length < 12) {
          capped.push(odd.length);
          odd.push(
            name +
              ' ' +
              n.x +
              ',' +
              n.y +
              ' ' +
              r.kind +
              ' over ' +
              w +
              ': ' +
              hex(n) +
              ' ' +
              run.map(hex).join(' ') +
              ' ' +
              hex(far),
          );
        }
        T.lengths[w] = (T.lengths[w] || 0) + 1;
        if (!fits) {
          continue;
        }
        // take it down and lay it again
        const tiles = editor.lineTiles(n.x - 2 * ux, n.y - 2 * uy, far.x + 2 * ux, far.y + 2 * uy);
        const before = tiles.tiles.map(([tx, ty]) => hex(editor.pieceAt(tx, ty)));
        const land0 = city.land.slice();
        if (tiles.tiles.some(([tx, ty]) => !editor.inside(tx, ty))) {
          continue;
        }
        if (editor.bulldoze([[run[0].x, run[0].y]]) !== w + 2) {
          throw new Error(
            'bulldozing the bridge at ' + n.x + ',' + n.y + ' did not take all of it',
          );
        }
        T.tried++;
        const plan = editor.layNet(r.kind, tiles.tiles, tiles.alongX);
        const after = tiles.tiles.map(([tx, ty]) => hex(editor.pieceAt(tx, ty)));
        if (plan.ok && same(before, after) && same(city.land, land0)) {
          T.relaid++;
        } else if (odd.length < 12) {
          capped.push(odd.length);
          odd.push(
            name +
              ' ' +
              n.x +
              ',' +
              n.y +
              ' ' +
              r.kind +
              ' relaid differently: ' +
              (plan.ok
                ? before
                    .map((b, i) => (b === after[i] ? '' : i + ':' + b + '>' + after[i]))
                    .filter(Boolean)
                    .join(' ') + (same(city.land, land0) ? '' : ' ground changed')
                : plan.why),
          );
        }
        if (plan.ok) {
          editor.undo();
        }
        editor.undo();
      }
    } catch (e) {
      bad.push(name + ': ' + e.message);
    }
  }
  return {
    tally,
    bad,
    odd: odd.map((text, i) => ({ text, capped: capped.includes(i) })),
    terrains,
    laid,
    refused,
    reached,
    kinds,
  };
};
const all = sum(await overFiles(import.meta.url, files, perFile));
const { tally, bad, terrains, laid, refused, reached, kinds } = all;
// the list of what did not match takes no more than twelve of the ordinary kind, as it did when
// the files were gone through one after another
const odd = [];
for (const { text, capped } of all.odd) {
  if (!capped || odd.length < 12) {
    odd.push(text);
  }
}
for (const k of ['road', 'rail']) {
  const T = tally[k];
  console.log(
    k.padEnd(4),
    'bridges in the bundled cities',
    String(T.found).padStart(4),
    ' same pieces, heights and ramp ground as build mode lays',
    T.same,
    ((100 * T.same) / (T.found || 1)).toFixed(1) + '%',
    ' taken down and laid again identically',
    T.relaid,
    'of',
    T.tried,
    ' tiles of water',
    JSON.stringify(T.lengths),
  );
}
console.log(
  'terrains',
  terrains,
  'new bridges laid, saved, bulldozed, laid again and undone',
  laid,
  '(' + reached + ' of them reach over a shore tile, ' + refused + ' more refused for the bank)',
  JSON.stringify(kinds),
  'bad',
  JSON.stringify(bad),
);
if (odd.length) {
  console.log('not matched:\n  ' + odd.join('\n  '));
}
if (bad.length) {
  process.exit(1);
}
