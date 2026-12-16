// Exercises power lines over sloping and rough ground without a browser
// (docs/systems/POWER-LINES-NOTES.md).
//  1. The game's own cities.  No power line on dry land may lie on rough ground or on a slope
//     steeper than 2 (two tiles on London's map edge are the exception).  Every piece on a slope
//     is recorded at the height of its tile's first corner.  Where the line's next tile, either
//     way, is not a slope too the piece must be a pylon, as build mode lays it; between two slopes
//     it is mostly bare wire, never more than four tiles of it in a row.  In the six cities that
//     have a terrain file of the same name, ground that was rough in the terrain file and has a
//     power line on it now, with nothing else near, must be level or an even slope in the city:
//     the game reshaped it.
//  2. Lines of twelve tiles are planned all over each map, each way, and one that turns a corner
//     as a drag off the line does (those that meet water are checkcrossing.mjs's).  A line that
// fits the ground as it lies is laid as before.  One that
//     does not is laid on reshaped ground or refused.
//     Where it is laid every tile under it is level or an even slope of 1 or 2 with the piece for
//     that shape at its first corner, a pylon stands at the top and the foot of every slope and
//     after four tiles of wire, nothing built has its ground moved and no ground under water
//     moves.  How far dry land moves is not limited, as in the game (src/edit/grading.js).
//     Where a line turns, its corner tile is level and each side is shaped as a straight line.
//  3. In each city the first such line is laid, saved, read back, and undone to the bytes the
//     city started with.  Where the line has bare wire on a slope, the tile beside the wire is
//     bulldozed and the wire must become a pylon.
// usage: node checks/checkpower.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
import { City } from '../src/city/city.js';
import { Editor } from '../src/edit/editor.js';
import { POLE_X, POLE_Y, WIRE, WIRES_ON_A_SLOPE } from '../src/edit/tables.js';
import { loadAssets } from './render-node.mjs';
import { same } from './compare.mjs';
import { checkMoved } from './eased.mjs';
import { overFiles, sum } from './spread.mjs';
import { cityFiles, must } from './kit.mjs';
const root = process.argv[2] || GAME;
const assets = loadAssets(root);
const files = cityFiles(path.join(root, 'Cities'));
const open = (f) => {
  const city = new City(new Uint8Array(fs.readFileSync(f)));
  assets.use(city.sets);
  return city;
};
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
// Whether a power-line piece on a slope is the piece for the ground under it: the right rise,
// running up and down the slope, turned to its high side, at the height of the first corner.
const fits = (editor, x, y, piece) => {
  const h = editor.corners(x, y);
  const slope = editor.powerSlope(piece);
  if (!slope || shape(h) !== 'even' || piece.z !== h[0]) {
    return false;
  }
  const alongX = h[0] === h[3];
  const highFirst = h[0] === Math.max(...h);
  const turn = slope.pylon ? (highFirst ? 0 : 2) : (highFirst ? 0 : 2) | (alongX ? 0 : 1);
  return (
    slope.rise === Math.max(...h) - Math.min(...h) &&
    (slope.axis === 'x') === alongX &&
    piece.rot === turn
  );
};
const plain = (record) => record && { id: record.id, rot: record.pos >>> 30, z: record.z };

// What one file gives: its tallies for the three parts below. The files are gone through on
// several cores at once (checks/spread.mjs) and their tallies added up in the files' order.
const perFile = (file) => {
  const files = [file];
  // ----- 1. the game's cities -----
  const ground = { level: 0, even: 0, steep: 0, rough: 0 };
  const odd = [];
  let slopePieces = 0;
  let slopeFit = 0;
  let ends = 0;
  let endPylons = 0;
  let between = 0;
  let betweenWire = 0;
  let longestWire = 0;
  for (const f of files) {
    const city = open(f);
    const editor = new Editor(city, assets);
    const N = city.N;
    for (const n of city.nets[0]) {
      const kinds = editor.kindsOf(n.id);
      if (kinds.length !== 1 || kinds[0] !== 'power' || editor.wet(n.x, n.y)) {
        continue;
      }
      const piece = plain(n);
      const slope = editor.powerSlope(piece);
      // the pieces of a line over water stand on the shore too
      if (!slope && ![WIRE, POLE_X, POLE_Y].includes(n.id) && !editor.plain.has(n.id)) {
        continue;
      }
      const kind = shape(editor.corners(n.x, n.y));
      ground[kind]++;
      if (kind === 'rough' || kind === 'steep') {
        odd.push(path.basename(f) + ' ' + n.x + ',' + n.y);
      }
      if (!slope || kind !== 'even') {
        continue;
      }
      slopePieces++;
      if (fits(editor, n.x, n.y, piece)) {
        slopeFit++;
      }
      const [sx, sy] = slope.axis === 'x' ? [1, 0] : [0, 1];
      const sloping = (side) => {
        const beside = editor.powerSlope(plain(editor.pieceAt(n.x + side * sx, n.y + side * sy)));
        return !!beside && beside.axis === slope.axis;
      };
      if (sloping(-1) && sloping(1)) {
        between++;
        betweenWire += slope.pylon ? 0 : 1;
      } else {
        ends++;
        endPylons += slope.pylon ? 1 : 0;
      }
      if (!slope.pylon) {
        let run = 1;
        while (run < N) {
          const next = editor.powerSlope(plain(editor.pieceAt(n.x + run * sx, n.y + run * sy)));
          if (!next || next.pylon || next.axis !== slope.axis) {
            break;
          }
          run++;
        }
        longestWire = Math.max(longestWire, run);
      }
    }
  }
  // what the game did to rough ground under a power line
  const pairs = files.filter(
    (f) =>
      /\.sc3$/i.test(f) &&
      fs.existsSync(
        path.join(root, 'Cities/Terrains', path.basename(f).replace(/\.sc3$/i, '.sct')),
      ),
  );
  let wasRough = 0;
  let nowFits = 0;
  for (const f of pairs) {
    const city = open(f);
    const terrain = new City(
      new Uint8Array(
        fs.readFileSync(
          path.join(root, 'Cities/Terrains', path.basename(f).replace(/\.sc3$/i, '.sct')),
        ),
      ),
    );
    if (terrain.N !== city.N) {
      continue;
    }
    const editor = new Editor(city, assets);
    const before = new Editor(terrain, assets);
    const alone = (x, y) => {
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const piece = editor.pieceAt(x + dx, y + dy);
          if (
            editor.buildingAt(x + dx, y + dy) ||
            editor.pipeAt(x + dx, y + dy) ||
            (piece && editor.kindsOf(piece.id).join() !== 'power')
          ) {
            return false;
          }
        }
      }
      return true;
    };
    for (const n of city.nets[0]) {
      if (
        editor.kindsOf(n.id).join() !== 'power' ||
        editor.wet(n.x, n.y) ||
        before.wet(n.x, n.y) ||
        !alone(n.x, n.y) ||
        shape(before.corners(n.x, n.y)) !== 'rough'
      ) {
        continue;
      }
      wasRough++;
      nowFits += ['level', 'even'].includes(shape(editor.corners(n.x, n.y))) ? 1 : 0;
    }
  }

  // ----- 2 and 3. lines over rough ground -----
  let fitted = 0;
  let overWater = 0;
  let rough = 0;
  let roughLaid = 0;
  let eased = 0;
  let undone = 0;
  let turned = 0;
  let bendsLaid = 0;
  let bendsLevel = 0;
  let bendsSloped = 0;
  const refused = {};
  const bad = [];
  for (const f of files) {
    const name = path.basename(f);
    try {
      const city = open(f);
      const editor = new Editor(city, assets);
      const N = city.N;
      editor.free = true;
      let first = null;
      for (let y = 4; y < N - 16; y += 8) {
        for (let x = 4; x < N - 16; x += 8) {
          // four straight lines and one that turns a corner, as a drag off the line does
          const ell = ((x + y) / 8) % 2 ? [x, y, x + 6, y + 11] : [x + 11, y, x, y + 6];
          for (const [x0, y0, x1, y1] of [
            [x, y, x + 11, y],
            [x, y, x, y + 11],
            [x + 11, y, x, y],
            [x, y + 11, x, y],
            ell,
          ]) {
            const line = editor.lineTiles(x0, y0, x1, y1, 'power');
            const asIs = editor.planNetOn('power', line.tiles, line.alongX, false, [], null);
            // a line that meets water is checkcrossing.mjs's business
            if (asIs.bridges) {
              overWater++;
              continue;
            }
            const plan = editor.planNet('power', line.tiles, line.alongX);
            if (asIs.ok) {
              must(
                plan.ok && !(plan.land || []).length,
                'a line that fitted the ground had it reshaped',
              );
              fitted++;
              continue;
            }
            if (!asIs.bad.some((b) => /uneven|slope/.test(b[2]))) {
              continue;
            }
            rough++;
            if (!plan.ok) {
              refused[plan.why] = (refused[plan.why] || 0) + 1;
              continue;
            }
            roughLaid++;
            if (line.turn !== undefined) {
              bendsLaid++;
              // each side of the turn may slope, as a straight line does
              bendsSloped += [...plan.set.values()].some((q) => editor.powerSlope(q)) ? 1 : 0;
            }
            const land = new Map(plan.land);
            must(land.size, 'a line that did not fit the ground was laid without reshaping it');
            eased += checkMoved(
              editor,
              [...line.tiles, ...(plan.refit || [])],
              plan.land,
              must,
              '',
              true,
              'power',
            );
            editor.onGradedLand(new Map(plan.land), () => {
              const at = (tx, ty) => plan.set.get(ty * N + tx) || plain(editor.pieceAt(tx, ty));
              let wires = 0;
              for (const [tx, ty] of line.tiles) {
                const piece = plan.set.get(ty * N + tx);
                must(piece, 'a tile of the line was left empty');
                const kind = shape(editor.corners(tx, ty));
                must(kind === 'level' || kind === 'even', 'a power line on ground no piece fits');
                if (line.turn !== undefined && same(line.tiles[line.turn], [tx, ty])) {
                  must(kind === 'level', 'the corner of a line that turns is not level');
                  bendsLevel++;
                }
                const slope = editor.powerSlope(piece);
                must((kind === 'even') === !!slope, 'the piece does not suit the ground');
                if (!slope) {
                  must(piece.z === editor.corners(tx, ty)[0], 'a piece at the wrong height');
                  wires = 0;
                  continue;
                }
                must(fits(editor, tx, ty, piece), 'a slope piece that does not fit its slope');
                const [sx, sy] = slope.axis === 'x' ? [1, 0] : [0, 1];
                const sloping = (side) => {
                  const beside = editor.powerSlope(at(tx + side * sx, ty + side * sy));
                  return !!beside && beside.axis === slope.axis;
                };
                must(
                  slope.pylon || (sloping(-1) && sloping(1)),
                  'bare wire at the top or the foot of a slope',
                );
                wires = slope.pylon ? 0 : wires + 1;
                must(wires <= WIRES_ON_A_SLOPE, 'too much bare wire in a row on a slope');
              }
            });
            // the first line in each city with bare wire on a slope, or failing that the first
            const hasWire = [...plan.set.values()].some((piece) => {
              const slope = editor.powerSlope(piece);
              return slope && !slope.pylon;
            });
            if (!first || (hasWire && !first.hasWire)) {
              first = { line, hasWire };
            }
          }
        }
      }
      if (first) {
        const { line } = first;
        const before = city.serialize();
        const plan = editor.layNet('power', line.tiles, line.alongX);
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
        // bare wire on a slope takes a pylon when the tile beside it goes
        const wireAt = line.tiles.findIndex(([tx, ty]) => {
          const slope = editor.powerSlope(plain(editor.pieceAt(tx, ty)));
          return slope && !slope.pylon;
        });
        if (wireAt > 0) {
          const [wx, wy] = line.tiles[wireAt];
          editor.bulldoze([line.tiles[wireAt - 1]]);
          const left = editor.powerSlope(plain(editor.pieceAt(wx, wy)));
          must(left && left.pylon, 'bare wire was left hanging beside a bulldozed tile');
          must(
            fits(editor, wx, wy, plain(editor.pieceAt(wx, wy))),
            'the pylon that replaced the wire does not fit its slope',
          );
          must(editor.undo(), 'undo should put the bulldozed tile back');
          turned++;
        }
        must(editor.undo(), 'undo should take the line away');
        must(same(city.serialize(), before), 'after undo the city should be what it was');
        undone++;
      }
    } catch (e) {
      bad.push(name + ': ' + e.message);
    }
  }
  return {
    ground,
    odd,
    slopePieces,
    slopeFit,
    ends,
    endPylons,
    between,
    betweenWire,
    longestWire,
    pairs,
    wasRough,
    nowFits,
    fitted,
    overWater,
    rough,
    roughLaid,
    eased,
    undone,
    turned,
    bendsLaid,
    bendsLevel,
    bendsSloped,
    refused,
    bad,
  };
};
const each = await overFiles(import.meta.url, files, perFile);
const {
  ground,
  odd,
  slopePieces,
  slopeFit,
  ends,
  endPylons,
  between,
  betweenWire,
  pairs,
  wasRough,
  nowFits,
  fitted,
  overWater,
  rough,
  roughLaid,
  eased,
  undone,
  turned,
  bendsLaid,
  bendsLevel,
  bendsSloped,
  refused,
  bad,
} = sum(each);
// (the longest run anywhere, not the runs added up)
const longestWire = Math.max(...each.map((one) => one.longestWire));

console.log(
  'the game: power lines on level ground',
  ground.level,
  '| on an even slope of 1 or 2',
  ground.even,
  '| steeper',
  ground.steep,
  '| rough',
  ground.rough,
  '(' + odd.join('; ') + ')',
);
console.log(
  'slope pieces at their first corner and turned to their slope',
  slopeFit,
  'of',
  slopePieces,
  '| pylons at slope ends',
  endPylons,
  'of',
  ends,
  '| bare wire between slopes',
  betweenWire,
  'of',
  between,
  '| longest run of bare wire',
  longestWire,
);
console.log(
  'rough in the terrain file, under a power line with nothing near: level or an even slope now',
  nowFits,
  'of',
  wasRough,
  'in',
  pairs.length,
  'cities',
);
console.log(
  'files',
  files.length,
  '| lines that fitted, laid as before',
  fitted,
  '| lines that meet water, left to checkcrossing.mjs',
  overWater,
  '| lines over rough ground',
  rough,
  '| laid on reshaped ground',
  roughLaid,
  '| corners eased beside them',
  eased,
  '| refused',
  JSON.stringify(refused),
  '| lines that turn a corner, laid on reshaped ground',
  bendsLaid,
  '(level corner',
  bendsLevel + ', sloping sides',
  bendsSloped + ')',
);
console.log(
  'laid, saved, read back and undone',
  undone,
  '| wire turned to a pylon beside a bulldozed tile',
  turned,
  '| bad',
  JSON.stringify(bad),
);
must(
  ground.steep === 0 && ground.rough <= 2,
  'power lines on rough or steep ground in the game: ' + odd.join('; '),
);
must(
  slopePieces > 400 && slopeFit === slopePieces,
  'slope pieces that fit their slope: ' + slopeFit + ' of ' + slopePieces,
);
must(ends > 300 && endPylons === ends, 'pylons at slope ends: ' + endPylons + ' of ' + ends);
must(
  between > 100 && betweenWire / between > 0.7 && longestWire <= WIRES_ON_A_SLOPE,
  'bare wire between slopes: ' + betweenWire + ' of ' + between + ', longest run ' + longestWire,
);
must(
  wasRough > 100 && nowFits === wasRough,
  'rough ground the game reshaped: ' + nowFits + ' of ' + wasRough,
);
must(
  rough > 20000 && roughLaid / rough > 0.5 && undone > 50 && turned > 20,
  'lines over rough ground laid by reshaping it: ' + roughLaid + ' of ' + rough,
);
must(
  bendsLaid > 1000 && bendsLevel === bendsLaid && bendsSloped > 1000,
  'lines that turn a corner laid with a level corner: ' + bendsLevel + ' of ' + bendsLaid,
);
if (bad.length) {
  process.exit(1);
}
