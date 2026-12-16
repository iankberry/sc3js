// Roads and rail over sloping and rough ground without a browser
// (docs/systems/LINE-SHAPING-NOTES.md).
//  1. The game's own cities.  No road or rail piece on dry land may lie on rough ground (eight road
//     tiles are the exception); a piece on an even slope of 1 or 2 is the slope piece for it, and
//     the only pieces on anything steeper are tunnel mouths.  In the six cities that have a terrain
//     file of the same name, ground that was rough in the terrain file and has a road or a rail
//     line on it now must be level or an even slope in the city: the game reshaped it.
//  2. Lines of twelve tiles, straight each way and diagonal, are planned all over each map with the
//     Road and the Rail tool (those that meet water are checkbridges.mjs's).  A line that fits the
//     ground as it lies is laid as before.  One that does not is laid on reshaped ground or
//     refused.  Where it is laid every tile under it is level or an even slope of 1 or 2 along the
//     line with the piece for that shape at its first corner, every tile of a diagonal is level,
//     nothing built has its ground moved and no ground under water moves.  How far dry land moves
//     is not limited, as in the game (src/edit/grading.js planProfile).
//  3. In each city the first such road and rail line is laid, saved, read back, and undone to the
//     bytes the city started with.
// usage: node checks/checkgrading.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
import { City } from '../src/city/city.js';
import { Editor } from '../src/edit/editor.js';
import { NETS } from '../src/edit/tables.js';
import { loadAssets } from './render-node.mjs';
import { same } from './compare.mjs';
import { checkMoved } from './eased.mjs';
import { overFiles, sum } from './spread.mjs';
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
const KINDS = ['road', 'rail'];
// 'level', 'even' (two neighbouring corners up by 1 or 2), 'steep' (by more) or 'rough'
const shape = (h) => {
  const lo = Math.min(...h);
  const hi = Math.max(...h);
  if (hi === lo) {
    return 'level';
  }
  const even =
    h.every((v) => v === lo || v === hi) && h.filter((v) => v === hi).length === 2 && h[0] !== h[2];
  return !even ? 'rough' : hi - lo <= 2 ? 'even' : 'steep';
};
// Whether a piece is the slope piece of its network for the even slope under it: the right rise,
// running up and down the slope, turned to its high side, at the height of the first corner.
const fits = (kind, h, piece) => {
  const rise = Math.max(...h) - Math.min(...h);
  const alongX = h[0] === h[3];
  const highFirst = h[0] === Math.max(...h);
  return (
    shape(h) === 'even' &&
    piece.id === NETS[kind].slope[rise][alongX ? 1 : 0] &&
    piece.rot === (highFirst ? 0 : 2) &&
    piece.z === h[0]
  );
};
const slopeIds = (kind) => [...NETS[kind].slope[1], ...NETS[kind].slope[2]];

// What one file gives: its tallies for the three parts below. The files are gone through on
// several cores at once (checks/spread.mjs) and their tallies added up in the files' order.
const perFile = (file) => {
  const files = [file];
  // ----- 1. the game's cities -----
  const ground = {};
  const slopes = {};
  const steepIds = {};
  const odd = [];
  for (const kind of KINDS) {
    ground[kind] = { level: 0, even: 0, steep: 0, rough: 0 };
    slopes[kind] = { tiles: 0, fit: 0 };
    steepIds[kind] = new Set();
  }
  for (const f of files) {
    if (/\.sct$/i.test(f)) {
      continue;
    }
    const editor = new Editor(open(f), assets);
    for (const n of editor.city.nets[0]) {
      const kind = editor.kindsOf(n.id).join();
      if (!KINDS.includes(kind) || editor.wet(n.x, n.y) || editor.bridgePiece(n.id, n.pos >>> 30)) {
        continue;
      }
      const h = editor.corners(n.x, n.y);
      const is = shape(h);
      ground[kind][is]++;
      if (is === 'rough') {
        odd.push(path.basename(f) + ' ' + kind + ' ' + n.x + ',' + n.y);
      } else if (is === 'steep') {
        steepIds[kind].add(n.id.toString(16));
      } else if (is === 'even') {
        slopes[kind].tiles++;
        slopes[kind].fit += fits(kind, h, { id: n.id, rot: n.pos >>> 30, z: n.z }) ? 1 : 0;
      }
    }
  }
  // what the game did to rough ground under a road or a rail line
  const reshaped = {};
  for (const kind of KINDS) {
    reshaped[kind] = { was: 0, fits: 0 };
  }
  let pairs = 0;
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
    const before = new Editor(open(terrainFile), assets);
    if (before.N !== editor.N) {
      continue;
    }
    pairs++;
    for (const n of editor.city.nets[0]) {
      const kind = editor.kindsOf(n.id).join();
      if (
        !KINDS.includes(kind) ||
        editor.bridgePiece(n.id, n.pos >>> 30) ||
        editor.wet(n.x, n.y) ||
        before.wet(n.x, n.y) ||
        !['rough', 'steep'].includes(shape(before.corners(n.x, n.y)))
      ) {
        continue;
      }
      reshaped[kind].was++;
      reshaped[kind].fits += ['level', 'even'].includes(shape(editor.corners(n.x, n.y))) ? 1 : 0;
    }
  }

  // ----- 2 and 3. lines over rough ground -----
  const tally = {};
  for (const kind of KINDS) {
    tally[kind] = {
      fitted: 0,
      overWater: 0,
      rough: 0,
      laid: 0,
      diagonalsLaid: 0,
      slopesLaid: 0,
      eased: 0,
      refitted: 0,
      undone: 0,
      refused: {},
    };
  }
  const bad = [];
  for (const f of files) {
    const name = path.basename(f);
    try {
      const city = open(f);
      const editor = new Editor(city, assets);
      const N = city.N;
      editor.free = true;
      for (const kind of KINDS) {
        const t = tally[kind];
        let first = null;
        for (let y = 4; y < N - 16; y += 12) {
          for (let x = 4; x < N - 16; x += 12) {
            for (const [x0, y0, x1, y1] of [
              [x, y, x + 11, y],
              [x, y, x, y + 11],
              [x + 11, y, x, y],
              [x, y + 11, x, y],
              [x, y, x + 6, y + 6],
              [x + 6, y, x, y + 6],
            ]) {
              const line = editor.lineTiles(x0, y0, x1, y1);
              const asIs = editor.planNetOn(kind, line.tiles, line.alongX, false, [], null);
              if (asIs.bridges) {
                t.overWater++;
                continue;
              }
              const plan = editor.planNet(kind, line.tiles, line.alongX);
              if (asIs.ok) {
                must(
                  plan.ok && !(plan.land || []).length,
                  'a ' + kind + ' that fitted the ground had it reshaped',
                );
                t.fitted++;
                continue;
              }
              if (!asIs.bad.some((b) => /uneven|slope/.test(b[2]))) {
                continue;
              }
              t.rough++;
              if (!plan.ok) {
                t.refused[plan.why] = (t.refused[plan.why] || 0) + 1;
                continue;
              }
              t.laid++;
              t.diagonalsLaid += line.diagonal ? 1 : 0;
              const where = ' (' + kind + ' from ' + [x0, y0] + ' to ' + [x1, y1] + ')';
              const land = new Map(plan.land);
              must(land.size, 'a line that did not fit the ground was laid without reshaping it');
              // the network's own pieces beside the line may move with the ground, and are
              // fitted again (SIMNTWRK.DLL 0x100077e7, 0x10008474)
              t.refitted += plan.refit.length ? 1 : 0;
              t.eased += checkMoved(
                editor,
                [...line.tiles, ...plan.refit],
                plan.land,
                must,
                where,
                true,
                kind,
              );
              editor.onGradedLand(new Map(plan.land), () => {
                for (const [tx, ty] of line.tiles) {
                  const piece = plan.set.get(ty * N + tx);
                  // a piece of this network that build mode does not rebuild stays as it is
                  if (!piece) {
                    const old = editor.pieceAt(tx, ty);
                    must(
                      old && editor.kindsOf(old.id).includes(kind),
                      'a tile of the line was left empty' + where,
                    );
                    continue;
                  }
                  const h = editor.corners(tx, ty);
                  const is = shape(h);
                  must(is === 'level' || is === 'even', 'a piece on ground no piece fits' + where);
                  // (a road that was on a slope already, at the start of a diagonal, stays on it)
                  must(
                    !line.diagonal || is === 'level' || editor.pieceAt(tx, ty),
                    'a diagonal on a slope' + where,
                  );
                  if (is === 'even') {
                    must(fits(kind, h, piece), 'not the slope piece for its slope' + where);
                    must(
                      line.diagonal || (h[0] === h[3]) === line.alongX,
                      'a slope piece across the line' + where,
                    );
                    t.slopesLaid++;
                  } else {
                    must(piece.z === h[0], 'a piece at the wrong height' + where);
                    must(
                      !slopeIds(kind).includes(piece.id),
                      'a slope piece on level ground' + where,
                    );
                  }
                }
              });
              first = first || line;
            }
          }
        }
        if (first) {
          const before = city.serialize();
          const plan = editor.layNet(kind, first.tiles, first.alongX);
          must(plan.ok && plan.land.length, 'the line over rough ground was not laid: ' + plan.why);
          must(
            plan.land.every(([i, h]) => city.land[i] === h),
            'the ground was not reshaped under the line',
          );
          const again = new City(city.toFile());
          must(
            same(again.land, city.land) &&
              same(again.serialize(), again.raw) &&
              JSON.stringify(again.nets[0].map((n) => [n.pos, n.id])) ===
                JSON.stringify(city.nets[0].map((n) => [n.pos, n.id])),
            'the city with the reshaped ground reads back differently',
          );
          must(editor.undo(), 'undo should take the line away');
          must(same(city.serialize(), before), 'after undo the city should be what it was');
          t.undone++;
        }
      }
    } catch (e) {
      bad.push(name + ': ' + e.message);
    }
  }
  return { ground, slopes, steepIds, odd, reshaped, pairs, tally, bad };
};
const { ground, slopes, steepIds, odd, reshaped, pairs, tally, bad } = sum(
  await overFiles(import.meta.url, files, perFile),
);

for (const kind of KINDS) {
  console.log(
    'the game: ' + kind + ' on level ground',
    ground[kind].level,
    '| on an even slope of 1 or 2',
    ground[kind].even,
    '(' + slopes[kind].fit + ' the slope piece for it)',
    '| steeper',
    ground[kind].steep,
    '(pieces ' + [...steepIds[kind]].join(', ') + ')',
    '| rough',
    ground[kind].rough,
    '| rough in the terrain file, level or an even slope under it now',
    reshaped[kind].fits,
    'of',
    reshaped[kind].was,
    'in',
    pairs,
    'cities',
  );
}
console.log("rough ground under the game's roads and rail:", odd.join('; '));
for (const kind of KINDS) {
  const t = tally[kind];
  console.log(
    kind + ': lines that fitted, laid as before',
    t.fitted,
    '| lines that meet water',
    t.overWater,
    '| lines over rough ground',
    t.rough,
    '| laid on reshaped ground',
    t.laid,
    '(' + t.diagonalsLaid + ' of them diagonal; ' + t.slopesLaid + ' slope pieces)',
    '| corners eased beside them',
    t.eased,
    '| lines that reshaped pieces of their own network beside them',
    t.refitted,
    '| refused',
    JSON.stringify(t.refused),
    '| laid, saved, read back and undone',
    t.undone,
  );
}
console.log('files', files.length, '| bad', JSON.stringify(bad));
for (const kind of KINDS) {
  const t = tally[kind];
  must(ground[kind].rough <= 8, kind + ' on rough ground in the game: ' + odd.join('; '));
  must(
    slopes[kind].tiles > 500 && slopes[kind].fit / slopes[kind].tiles > 0.99,
    kind + ' slope pieces that fit their slope: ' + slopes[kind].fit + ' of ' + slopes[kind].tiles,
  );
  must(
    reshaped[kind].was > 200 && reshaped[kind].fits / reshaped[kind].was > 0.99,
    kind + ': rough ground the game reshaped: ' + reshaped[kind].fits + ' of ' + reshaped[kind].was,
  );
  must(
    t.rough > 8000 && t.laid / t.rough > 0.5 && t.undone > 40 && t.diagonalsLaid > 500,
    kind + ' lines over rough ground laid by reshaping it: ' + t.laid + ' of ' + t.rough,
  );
}
if (bad.length) {
  process.exit(1);
}
