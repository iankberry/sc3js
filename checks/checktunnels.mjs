// Road and rail tunnels without a browser (docs/systems/TUNNEL-NOTES.md).
//  1. The game's own tunnels.  Every road and rail tunnel mouth in the bundled cities stands on a
//     tile that rises by exactly 4 from the edge it opens on to the edge toward the hill, at the
//     height of its lower edge, turned 2 where the hill lies toward higher x or y; its record
//     names the way under the hill and the distance to the other mouth, which is the same piece
//     at the same height facing back.  The editor takes a mouth to join on its open side only,
//     and finds the other mouth of each.
//  2. The game's rule replayed.  Seoul's terrain file still has the hill its northern tunnel runs
//     under as it was: the rule gives that tunnel, mouth for mouth.
//  3. Lines of three tiles are drawn up to every tile of every map, each of the four ways, with
//     the Road and the Rail tool.  Where the game would offer a tunnel it is planned, and laid or
//     refused.  For every tunnel planned: the price is the game's for each tile between the
//     mouths and for the tiles of line laid; nothing over the tunnel moves; no ground moves under
//     anything built.  In each file the first few of each length are laid: both mouths are the
//     pieces the game uses on ground shaped as the game shapes it, the line joins them and goes
//     on for a level tile beyond the far mouth, and a trip can take the tunnel both ways.  One in
//     each file is saved and read back, the bulldozer takes both mouths at once, and undo gives
//     back the bytes the city started with.
// usage: node checks/checktunnels.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
import { City } from '../src/city/city.js';
import { Editor } from '../src/edit/editor.js';
import { DIRS, NETS, TUNNELS, TUNNEL_PIECE } from '../src/edit/tables.js';
import { Sim } from '../src/sim/sim.js';
import { loadAssets } from './render-node.mjs';
import { same } from './compare.mjs';
import { easedFrom } from './eased.mjs';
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
// how many tunnels of one length are laid in a file, and the price of a tile of tunnel
const LAID_OF_A_LENGTH = 3;
const PRICE = 1000;
// the two corners of a tile's edge toward one of the four ways, as the editor numbers them
const edge = (editor, x, y, way) =>
  [
    [0, 3],
    [0, 1],
    [1, 2],
    [3, 2],
  ][way].map((corner) => editor.corners(x, y)[corner]);
// Whether a tile holds a tunnel mouth of `kind` as the game lays one: the piece for its axis,
// turned to the hill, at the height of its open edge, on ground that rises by 4 to the hill.
const mouthFits = (editor, kind, x, y, way, count) => {
  const piece = editor.pieceAt(x, y);
  const open = edge(editor, x, y, (way + 2) & 3);
  const hill = edge(editor, x, y, way);
  return (
    !!piece &&
    piece.id === TUNNELS[kind].mouth[way & 1] &&
    piece.pos >>> 30 === (way >= 2 ? 2 : 0) &&
    open[0] === open[1] &&
    hill[0] === hill[1] &&
    hill[0] === open[0] + 4 &&
    piece.z === open[0] &&
    (piece.hi & 0xfff) === ((count << 3) | (way << 1) | 1)
  );
};

// What one file gives: its tallies for the parts above.  The files are gone through on several
// cores at once (checks/spread.mjs) and their tallies added up in the files' order.
const perFile = (f) => {
  const name = path.relative(path.join(root, 'Cities'), f);
  const bad = [];
  const game = { road: 0, rail: 0, fit: 0, paired: 0, joins: 0, lengths: [] };
  const tally = {};
  for (const kind of KINDS) {
    tally[kind] = {
      lines: 0,
      offered: 0,
      planned: 0,
      refused: {},
      laid: 0,
      undone: 0,
      eased: 0,
      lengths: [],
    };
  }
  try {
    // ----- 1. the game's own tunnels -----
    const editor = new Editor(open(f), assets);
    const { city, N } = editor;
    for (const piece of city.nets[0]) {
      const mouth = TUNNEL_PIECE.get(piece.id);
      if (!mouth) {
        continue;
      }
      game[mouth.kind]++;
      const way = (piece.hi >> 1) & 3;
      const count = (piece.hi & 0xfff) >> 3;
      if (mouthFits(editor, mouth.kind, piece.x, piece.y, way, count)) {
        game.fit++;
      } else {
        bad.push(name + ': the mouth at ' + piece.x + ',' + piece.y + ' is not as the notes say');
      }
      const both = editor.tunnelAt(piece.x, piece.y);
      const [dx, dy] = DIRS[way];
      if (
        both.length === 2 &&
        both[1][0] === piece.x + count * dx &&
        both[1][1] === piece.y + count * dy &&
        editor.pieceAt(both[1][0], both[1][1]).z === piece.z
      ) {
        game.paired++;
        game.lengths.push(count);
      } else {
        bad.push(name + ': the mouth at ' + piece.x + ',' + piece.y + ' has no other mouth');
      }
      const open = [0, 1, 2, 3].filter((d) => editor.joins(mouth.kind, piece.x, piece.y, d));
      if (open.length === 1 && open[0] === ((way + 2) & 3)) {
        game.joins++;
      } else {
        bad.push(name + ': the mouth at ' + piece.x + ',' + piece.y + ' joins toward ' + open);
      }
    }

    // ----- 3. tunnels all over the map -----
    const before = city.serialize();
    const sim = /\.(sc3|snr)$/i.test(f) ? new Sim(city, editor, { invented: true, seed: 7 }) : null;
    for (const kind of KINDS) {
      const t = tally[kind];
      const laidOf = new Map();
      let saved = false;
      for (let y = 0; y < N; y++) {
        for (let x = 0; x < N; x++) {
          for (let way = 0; way < 4; way++) {
            const [dx, dy] = DIRS[way];
            const tiles = [
              [x - 2 * dx, y - 2 * dy],
              [x - dx, y - dy],
              [x, y],
            ];
            if (!editor.inside(tiles[0][0], tiles[0][1])) {
              continue;
            }
            t.lines++;
            const alongX = dx !== 0;
            const offer = editor.tunnelOffer(kind, tiles, alongX);
            if (!offer) {
              continue;
            }
            t.offered++;
            const where = name + ' ' + kind + ' to ' + x + ',' + y + ' way ' + way;
            const plan = editor.planTunnel(kind, tiles, alongX);
            if (!plan.ok) {
              const why = plan.why.replace(/: this costs .*/, '');
              t.refused[why] = (t.refused[why] || 0) + 1;
              continue;
            }
            t.planned++;
            t.lengths[0] = Math.max(t.lengths[0] || 0, offer.under);
            const { mouth, far, beyond, count, lo } = offer;
            must(
              far[0] === x + count * dx && far[1] === y + count * dy && offer.under === count - 1,
              where + ': the far mouth is not where the count says',
            );
            // the price: the game's for each tile between the mouths, and the line's for each tile
            // that gains it (the tiles drawn, the far mouth's place in the list, the tile beyond)
            const gains = [...tiles.slice(0, -1), beyond].filter(([tx, ty]) => {
              const piece = editor.pieceAt(tx, ty);
              return !piece || !editor.kindsOf(piece.id).includes(kind);
            }).length;
            must(
              city.funds === null ||
                plan.cost === PRICE * offer.under + gains * editor.placing(NETS[kind].fam),
              where + ': the price is ' + plan.cost,
            );
            // the ground that moves lies under the line's own tiles, or beside them where the
            // game eases it, never under anything built and never over the tunnel
            // (with the tiles of the line's own network beside it that were reshaped as runs of
            // their own and fitted again: SIMNTWRK.DLL 0x10008474)
            const lineKeys = new Set(
              [...tiles, far, beyond, ...plan.refit].map(([tx, ty]) => ty * N + tx),
            );
            const moved = new Map(plan.land);
            const lineCorners = new Set();
            for (const [tx, ty] of [...tiles, far, beyond, ...plan.refit]) {
              for (const [cx, cy] of [
                [tx, ty],
                [tx + 1, ty],
                [tx + 1, ty + 1],
                [tx, ty + 1],
              ]) {
                lineCorners.add(city.landIndex(cx, cy));
              }
            }
            for (const [i, h] of plan.land) {
              const cy = i % (N + 1);
              const cx = N - (i - cy) / (N + 1);
              let onLine = false;
              for (const [ox, oy] of [
                [0, 0],
                [-1, 0],
                [0, -1],
                [-1, -1],
              ]) {
                const tx = cx + ox;
                const ty = cy + oy;
                if (!editor.inside(tx, ty)) {
                  continue;
                }
                onLine = onLine || lineKeys.has(ty * N + tx);
                const piece = editor.pieceAt(tx, ty);
                editor.gradeOwn = kind;
                const own = !!piece && editor.ownPiece(piece);
                editor.gradeOwn = null;
                must(
                  !editor.buildingAt(tx, ty) &&
                    !editor.pipeAt(tx, ty) &&
                    (!piece || own || (lineKeys.has(ty * N + tx) && editor.simple.has(piece.id))),
                  where + ': the ground moves under something built at ' + tx + ',' + ty,
                );
              }
              must(
                onLine || easedFrom(city, moved, lineCorners, i, h),
                where + ': the ground moves away from the line at ' + cx + ',' + cy,
              );
              t.eased += onLine ? 0 : 1;
            }
            const done = laidOf.get(offer.under) || 0;
            if (done >= LAID_OF_A_LENGTH) {
              continue;
            }
            laidOf.set(offer.under, done + 1);
            // lay it
            const funds = city.funds;
            const laid = editor.layTunnel(kind, tiles, alongX);
            must(laid && laid.ok, where + ': planned but not laid');
            t.laid++;
            must(
              city.funds === null || funds - city.funds === plan.cost,
              where + ': the city paid ' + (funds - city.funds),
            );
            must(
              mouthFits(editor, kind, mouth[0], mouth[1], way, count) &&
                mouthFits(editor, kind, far[0], far[1], (way + 2) & 3, count) &&
                editor.pieceAt(mouth[0], mouth[1]).z === lo,
              where + ': the mouths are not as the game lays them',
            );
            const end = editor.pieceAt(beyond[0], beyond[1]);
            must(
              end &&
                editor.kindsOf(end.id).includes(kind) &&
                editor.corners(beyond[0], beyond[1]).every((h) => h === lo) &&
                editor.joins(kind, beyond[0], beyond[1], (way + 2) & 3) &&
                editor.joins(kind, tiles[1][0], tiles[1][1], way),
              where + ': the line does not join the mouths',
            );
            for (let step = 1; step < count; step++) {
              const piece = editor.pieceAt(x + step * dx, y + step * dy);
              must(
                !piece || !laid.set.has((y + step * dy) * N + x + step * dx),
                where + ': something was laid over the tunnel',
              );
            }
            const both = editor.tunnelAt(far[0], far[1]);
            must(
              both.length === 2 && both[1][0] === mouth[0] && both[1][1] === mouth[1],
              where + ': the far mouth does not lead back',
            );
            if (sim) {
              sim.survey();
              const net = sim.network();
              must(
                net.tunnels.get(mouth[1] * N + mouth[0]) === far[1] * N + far[0] &&
                  net.tunnels.get(far[1] * N + far[0]) === mouth[1] * N + mouth[0],
                where + ': a trip cannot take the tunnel',
              );
            }
            if (!saved) {
              saved = true;
              const again = new City(city.toFile());
              must(
                same(again.land, city.land) &&
                  same(again.serialize(), again.raw) &&
                  JSON.stringify(again.nets[0].map((n) => [n.pos, n.id, n.hi])) ===
                    JSON.stringify(city.nets[0].map((n) => [n.pos, n.id, n.hi])),
                where + ': the city with the tunnel reads back differently',
              );
              // the bulldozer on one mouth takes the other with it
              const pieces = city.nets[0].length;
              must(
                editor.bulldozeCost([far]) === (city.funds === null ? null : 2 * 5) &&
                  editor.bulldoze([far]) === 2 &&
                  city.nets[0].length === pieces - 2 &&
                  !editor.pieceAt(mouth[0], mouth[1]) &&
                  !editor.pieceAt(far[0], far[1]),
                where + ': the bulldozer did not take both mouths',
              );
              must(editor.undo(), 'undo should put the mouths back');
            }
            must(editor.undo(), 'undo should take the tunnel away');
            must(
              same(city.serialize(), before),
              where + ': after undo the city is not what it was',
            );
            t.undone++;
          }
        }
      }
    }
  } catch (e) {
    bad.push(name + ': ' + e.message);
  }
  return { game, tally, bad };
};
const { game, tally, bad } = sum(await overFiles(import.meta.url, files, perFile));

// ----- 2. the game's rule replayed on Seoul's terrain -----
const replay = [];
{
  const city = new Editor(open(path.join(root, 'Cities/Seoul, Korea.sc3')), assets);
  const terrain = new Editor(open(path.join(root, 'Cities/Terrains/Seoul, Korea.sct')), assets);
  for (const piece of city.city.nets[0]) {
    if (!TUNNEL_PIECE.has(piece.id)) {
      continue;
    }
    const way = (piece.hi >> 1) & 3;
    const [dx, dy] = DIRS[way];
    const offer = terrain.tunnelOffer(
      'road',
      [
        [piece.x - dx, piece.y - dy],
        [piece.x, piece.y],
      ],
      dx !== 0,
    );
    replay.push({
      at: piece.x + ',' + piece.y,
      game: (piece.hi & 0xfff) >> 3,
      rule: offer ? offer.count : 0,
      level: offer && offer.lo === piece.z,
    });
  }
}
const replayed = replay.filter((r) => r.game === r.rule && r.level);

console.log(
  "the game's tunnel mouths: road",
  game.road,
  '| rail',
  game.rail,
  '| on ground that rises by 4, with the way and the distance in the record',
  game.fit,
  '| with the other mouth where the record says',
  game.paired,
  '| joining on the open side only',
  game.joins,
  '| mouths apart, shortest and longest',
  Math.min(...game.lengths),
  Math.max(...game.lengths),
);
console.log(
  "Seoul's tunnels on its terrain file:",
  replay.map((r) => r.at + ' game ' + r.game + ' rule ' + r.rule).join('; '),
  '| the same',
  replayed.length,
);
for (const kind of KINDS) {
  const t = tally[kind];
  console.log(
    kind + ': lines drawn',
    t.lines,
    '| a tunnel offered',
    t.offered,
    '| planned',
    t.planned,
    '(the longest under ' + Math.max(...t.lengths) + ' tiles)',
    '| refused',
    JSON.stringify(t.refused),
    '| laid, checked and undone',
    t.undone,
    '| corners eased beside the line',
    t.eased,
  );
}
console.log('files', files.length, '| bad', JSON.stringify(bad));
must(game.road === 32 && game.rail === 4, 'tunnel mouths in the game: ' + JSON.stringify(game));
must(
  game.fit === 36 && game.paired === 36 && game.joins === 36,
  "the game's mouths: " + JSON.stringify(game),
);
must(
  replayed.some((r) => r.at === '82,91' && r.rule === 18),
  "Seoul's northern tunnel on its terrain: " + JSON.stringify(replay),
);
for (const kind of KINDS) {
  const t = tally[kind];
  must(
    t.offered > 20000 && t.planned / t.offered > 0.2 && t.undone > 1500,
    kind + ' tunnels: ' + JSON.stringify(t),
  );
}
if (bad.length) {
  process.exit(1);
}
