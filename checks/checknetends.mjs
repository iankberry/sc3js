// The networks' loose ends and the bridge question's rules (docs/systems/NETWORK-ENDS-NOTES.md).
//  1. A line of 3 tiles or fewer gets no bridge (SIMNTWRK.DLL 0x10014d68): on the bundled
//     terrains, 3-tile lines with a tile of water on them are laid without it, at the price of
//     the dry tiles, and nothing stands on the water after.
//  2. The two tiles behind each ramp (0x10002172): road bridges drawn to stop on their far ramp
//     get the two tiles of road beyond it, free, on the bank the bridge shaped; laid and undone.
//  3. A bridge and a tunnel in one drag (0x10014d9e, then 0x10014fa3): a line across water up to
//     the foot of a hill is planned with both, at both prices; laid and undone.
//  4. A tunnel at the end of a diagonal drag: the game looks at the last step only.  Some are
//     offered on the terrains, laid with both mouths and undone.
//  5. The tire recycling ordinance takes a tenth off the building prices of the families its
//     setting lists (SIMMISC.DLL 0x10008fbe), and nothing off the others.
//  6. A highway over an avenue (0x100167d4 reads an avenue as a road): the lanes over it get the
//     game's pieces for a highway over a road; laid and undone.
//  7. A connected tile on the map's edge joins on toward the neighbour: in the bundled cities, a
//     road, rail, pipe or subway tube connected there, taken off and laid again from the tile
//     inside, comes back as the piece the city saved (without the rule it ends at the edge).
//  8. The Engineer's Report's messages with one button (app/tool-marks.js; SIMNTWRK.DLL's slot
//     0x140 with no figure): a bridge the city cannot pay the bridge's own price for gets 0x2e0,
//     one it can pay the bridge for and not the rest gets none (the sound for no money, as
//     before), a bridge given up for what stands round it 0x285; in the bundled cities, tunnels
//     the engineers offer and give up as they shape the mouths are asked about (0x284 follows),
//     and are not offered when the city cannot pay for them; a highway's the same (0x1001d6d5).
// usage: node checks/checknetends.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
import { City } from '../src/city/city.js';
import { Editor } from '../src/edit/editor.js';
import { HIGHWAY_OVER } from '../src/edit/highway-tables.js';
import { AVENUE, BRIDGE_PRICE, DISCONTINUED, NETS, TUNNEL_PIECE } from '../src/edit/tables.js';
import { TUNNEL_DAMAGE } from '../src/edit/tunnels.js';
import { HIGHWAY_DAMAGE } from '../src/edit/highway-tunnels.js';
import { ENGINEER_REPORT, refusalReport, tunnelGivenUp } from '../src/app/tool-marks.js';
import { isLinked, neighborOf } from '../src/city/neighbors.js';
import { Sim } from '../src/sim/sim.js';
import { loadAssets } from './render-node.mjs';
import { same } from './compare.mjs';
import { must } from './kit.mjs';
const root = process.argv[2] || GAME;
const assets = loadAssets(root);
const open = (file) => {
  const city = new City(new Uint8Array(fs.readFileSync(path.join(root, 'Cities', file))));
  assets.use(city.sets);
  // a terrain keeps no funds: it is given some, so that what is laid is priced
  if (city.funds === null) {
    city.funds = 10000000;
  }
  const editor = new Editor(city, assets);
  return { city, editor, N: editor.N };
};
const tileOf = (N, k) => [k % N, (k - (k % N)) / N];
const TERRAINS = ['Terrains/Seoul, Korea.sct', 'Terrains/Hong Kong, China.sct'];
const tally = {};
const count = (key, n = 1) => {
  tally[key] = (tally[key] || 0) + n;
};
// lays a plan through `lay`, checks with `after`, undoes it and checks the city is as before
const layAndUndo = (editor, lay, after, where) => {
  const { city } = editor;
  const land = city.land.slice();
  const bytes = city.serialize();
  const funds = city.funds;
  const done = lay();
  must(done && done.ok, where + ': not laid: ' + (done && done.why));
  must(
    funds === null || city.funds === funds - (done.cost || 0),
    where + ': paid ' + (funds - city.funds) + ' not ' + done.cost,
  );
  after(done);
  editor.undo();
  must(same(city.land, land) && same(city.serialize(), bytes), where + ': undo left it changed');
  count('laid and undone');
};

// 1 and 2: short lines and the tiles behind a ramp
for (const file of TERRAINS) {
  const { editor, N } = open(file);
  const road = editor.placing(NETS.road.fam);
  let shortSeen = 0;
  let behindSeen = 0;
  for (let y = 2; y < N - 30; y += 2) {
    for (let x = 2; x < N - 30; x += 2) {
      if (shortSeen < 20) {
        const line = editor.lineTiles(x, y, x + 2, y, 'road');
        const wet = line.tiles.filter(([a, b]) => editor.wet(a, b));
        if (wet.length === 1 && line.tiles.every(([a, b]) => !editor.pieceAt(a, b))) {
          const plan = editor.planNet('road', line.tiles, line.alongX);
          if (plan.ok) {
            const where = file + ' ' + x + ',' + y + ' short';
            must(plan.leftWet === 1 && !plan.bridges, where + ': a bridge on 3 tiles');
            must(plan.cost === 2 * road, where + ': the price is ' + plan.cost);
            const [wx, wy] = wet[0];
            must(!plan.set.get(wy * N + wx), where + ': a piece on the water');
            shortSeen++;
            count('short lines without a bridge');
          }
        }
      }
      if (behindSeen < 6 && y % 6 === 0 && x % 6 === 0) {
        // a road drawn along x that stops on the far ramp of its bridge
        const long = editor.lineTiles(x, y, x + 24, y, 'road');
        const plan = editor.planNet('road', long.tiles, long.alongX);
        if (!plan.ok || !plan.bridges || plan.bridges.length !== 1) {
          continue;
        }
        const ramps = [...plan.set].filter(([, p]) => p && editor.bridgePiece(p.id, p.rot));
        const far = Math.max(...ramps.map(([k]) => tileOf(N, k)[0]));
        if (far >= x + 24 || far + 2 >= N) {
          continue;
        }
        const line = editor.lineTiles(x, y, far, y, 'road');
        const stops = editor.planNet('road', line.tiles, line.alongX);
        const where = file + ' ' + x + ',' + y + ' to the ramp at ' + far;
        if (!stops.ok || [far + 1, far + 2].some((bx) => editor.pieceAt(bx, y))) {
          continue;
        }
        for (const bx of [far + 1, far + 2]) {
          const piece = stops.set.get(y * N + bx);
          must(piece && editor.kindsOf(piece.id).includes('road'), where + ': no road at ' + bx);
        }
        // the tiles behind both ramps are free; the first tile of the drag and the deck are not
        const lineKeys = new Set(line.tiles.map(([a, b]) => b * N + a));
        must(
          stops.cost <= plan.cost && stops.cost >= stops.bridgeCost,
          where + ': the price is ' + stops.cost,
        );
        must(
          stops.bridgeCost === stops.bridges[0].tiles * editor.placing(BRIDGE_PRICE),
          where + ': the bridge costs ' + stops.bridgeCost,
        );
        must(
          [...stops.set.keys()].filter((k) => !lineKeys.has(k) && stops.set.get(k)).length >= 2,
          where + ': nothing laid beyond the drag',
        );
        layAndUndo(
          editor,
          () => editor.layNet('road', line.tiles, line.alongX),
          () => {
            for (const bx of [far + 1, far + 2]) {
              must(editor.pieceAt(bx, y), where + ': nothing laid at ' + bx);
            }
          },
          where,
        );
        behindSeen++;
        count('bridges given the two tiles behind the ramp');
      }
    }
  }
}

// 3 and 4: a bridge and a tunnel in one drag, and tunnels at the end of a diagonal
for (const file of TERRAINS) {
  const { editor, N } = open(file);
  let both = 0;
  let diagonal = 0;
  for (let y = 4; y < N - 24 && (both < 2 || diagonal < 3); y += 3) {
    for (let x = 4; x < N - 24 && (both < 2 || diagonal < 3); x += 3) {
      for (const len of both < 2 ? [8, 12, 20] : []) {
        const line = editor.lineTiles(x, y, x + len, y, 'road');
        const plan = editor.planTunnel('road', line.tiles, line.alongX);
        if (!plan || !plan.ok || !plan.bridges || !plan.bridges.length) {
          continue;
        }
        const where = file + ' ' + x + ',' + y + ' by ' + len + ' bridge and tunnel';
        must(
          plan.cost >= plan.tunnel.cost + plan.bridgeCost,
          where + ': the price ' + plan.cost + ' leaves out the bridge or the tunnel',
        );
        layAndUndo(
          editor,
          () => editor.layTunnel('road', line.tiles, line.alongX),
          () => {
            const [mx, my] = plan.tunnel.mouth;
            const [fx, fy] = plan.tunnel.far;
            must(TUNNEL_PIECE.get(editor.pieceAt(mx, my).id), where + ': no mouth');
            must(TUNNEL_PIECE.get(editor.pieceAt(fx, fy).id), where + ': no far mouth');
            must(
              line.tiles.some(([a, b]) => {
                const p = editor.pieceAt(a, b);
                return p && editor.bridgePiece(p.id, p.pos >>> 30);
              }),
              where + ': no bridge',
            );
          },
          where,
        );
        both++;
        count('bridges and tunnels in one drag');
      }
      for (const [dx, dy] of diagonal < 3
        ? [
            [6, 6],
            [6, -6],
            [-6, 6],
          ]
        : []) {
        if (!editor.inside(x + dx, y + dy)) {
          continue;
        }
        const line = editor.lineTiles(x, y, x + dx, y + dy, 'road');
        const plan = line.diagonal && editor.planTunnel('road', line.tiles, line.alongX);
        if (!plan || !plan.ok) {
          continue;
        }
        const where = file + ' ' + x + ',' + y + ' by ' + dx + ',' + dy + ' diagonal tunnel';
        const [lx, ly] = line.tiles[line.tiles.length - 1];
        must(lx === plan.tunnel.mouth[0] && ly === plan.tunnel.mouth[1], where + ': mouth');
        layAndUndo(
          editor,
          () => editor.layTunnel('road', line.tiles, line.alongX),
          () => {
            must(TUNNEL_PIECE.get(editor.pieceAt(lx, ly).id), where + ': no mouth');
            const [fx, fy] = plan.tunnel.far;
            must(TUNNEL_PIECE.get(editor.pieceAt(fx, fy).id), where + ': no far mouth');
            must(editor.pieceAt(...line.tiles[0]), where + ': the diagonal is not laid');
          },
          where,
        );
        diagonal++;
        count('tunnels at the end of a diagonal');
      }
    }
  }
}

// 5: the tire recycling ordinance's prices
{
  const { city, editor } = open('Farmsville.sc3');
  const sim = new Sim(city, editor, { invented: true, seed: 7 });
  const fams = sim.ordSettings.tireFams;
  const listed = (fam) => editor.assets.costs.place.get(fam) || 0;
  must(fams.has(16000) && fams.has(16002) && fams.has(16004) && !fams.has(17000), 'tire families');
  const before = new Map([...fams, 17000, 17100, 16006].map((fam) => [fam, editor.placing(fam)]));
  const law = sim.laws.get('tires');
  law.offered = true;
  must(sim.setOrdinance('tires', true) !== false && sim.enacted('tires'), 'tires not enacted');
  for (const [fam, was] of before) {
    const want = fams.has(fam) ? listed(fam) - Math.floor((listed(fam) * 10) / 100) : listed(fam);
    must(was === listed(fam), fam + ' cost ' + was + ' before the ordinance');
    must(editor.placing(fam) === want, fam + ' costs ' + editor.placing(fam) + ' not ' + want);
  }
  count('prices with tire recycling', before.size);
}

// 6: a highway over an avenue
{
  const { city, editor, N } = open('Madison, WI.sc3');
  editor.free = true;
  let laid = 0;
  for (const n of city.nets[0]) {
    if (n.id !== AVENUE || laid >= 2) {
      continue;
    }
    const alongX = (n.pos >>> 30) % 2 === 0;
    const [x0, y0, x1, y1] = alongX ? [n.x, n.y - 4, n.x, n.y + 4] : [n.x - 4, n.y, n.x + 4, n.y];
    const line = editor.highwayLine(x0, y0, x1, y1);
    const plan = editor.planHighway(line);
    if (!plan.ok) {
      continue;
    }
    const where = 'Madison ' + n.x + ',' + n.y + ' highway over an avenue';
    const over = [...plan.set].filter(([k]) => {
      const p = editor.pieceAt(...tileOf(N, k));
      return p && p.id === AVENUE;
    });
    must(over.length >= 2, where + ': crosses no avenue');
    for (const [, piece] of over) {
      must(HIGHWAY_OVER.road.includes(piece.id), where + ': ' + piece.id.toString(16));
    }
    layAndUndo(
      editor,
      () => editor.layHighway(line),
      () => {
        for (const [k] of over) {
          must(HIGHWAY_OVER.road.includes(editor.pieceAt(...tileOf(N, k)).id), where + ': laid');
        }
      },
      where,
    );
    laid++;
    count('highways over an avenue');
  }
  must(laid >= 1, 'no highway was laid over an avenue');
}

// 7: connected tiles on the map's edge
{
  const INWARD = [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
  ];
  const LINK = { road: 'road', rail: 'rail', pipe: 'pipes', subway: 'subway' };
  for (const file of ['Berlin, Germany.sc3', 'Madison, WI.sc3', 'London, England.sc3']) {
    const { city, editor, N } = open(file);
    editor.free = true;
    const ways = {
      road: {
        at: (x, y) => editor.pieceAt(x, y),
        plan: (t, ax, rm) => editor.planNet('road', t, ax, rm),
        apply: (p) => editor.applyNet(p),
        crossing: true,
      },
      rail: {
        at: (x, y) => editor.pieceAt(x, y),
        plan: (t, ax, rm) => editor.planNet('rail', t, ax, rm),
        apply: (p) => editor.applyNet(p),
        crossing: true,
      },
      pipe: {
        at: (x, y) => editor.pipeAt(x, y),
        plan: (t, ax, rm) => editor.planLine(editor.lines.pipe, t, ax, rm),
        apply: (p) => editor.applyLine(editor.lines.pipe, p),
      },
      subway: {
        at: (x, y) => editor.subwayAt(x, y),
        plan: (t, ax, rm) => editor.planLine(editor.lines.subway, t, ax, rm),
        apply: (p) => editor.applyLine(editor.lines.subway, p),
      },
    };
    for (const [net, way] of Object.entries(ways)) {
      let tried = 0;
      for (const tile of city.neighbors ? city.neighbors.links[LINK[net]] : []) {
        const [x, y] = [tile >>> 16, tile & 0xffff];
        const to = neighborOf(N, x, y);
        const [ix, iy] = [x + INWARD[to][0], y + INWARD[to][1]];
        const saved = way.at(x, y);
        const inner = way.at(ix, iy);
        // a crossing is taken off whole (both its networks), so only plain pieces are tried
        if (
          tried >= 4 ||
          !saved ||
          !inner ||
          (ways[net].crossing && editor.kindsOf(saved.id).length > 1)
        ) {
          continue;
        }
        const alongX = to % 2 === 0;
        const where = file + ' ' + net + ' ' + x + ',' + y;
        const before = (saved.id << 8) | (saved.pos >>> 30);
        editor.begin();
        const off = way.plan([[x, y]], alongX, true);
        if (!off.ok) {
          editor.undo();
          continue;
        }
        way.apply(off);
        must(isLinked(city.neighbors, LINK[net], x, y), where + ': connection lost');
        const on = way.plan(
          [
            [x, y],
            [ix, iy],
          ],
          alongX,
          false,
        );
        must(on.ok, where + ': not laid again: ' + on.why);
        way.apply(on);
        const back = way.at(x, y);
        must(back, where + ': nothing laid');
        const after = (back.id << 8) | (back.pos >>> 30);
        must(after === before, where + ': ' + after.toString(16) + ' not ' + before.toString(16));
        editor.undo();
        tried++;
        count('edge tiles joined to the neighbour');
      }
    }
  }
}

// 8: the Engineer's Report's messages with one button
{
  const { city, editor, N } = open(TERRAINS[0]);
  let found = null;
  for (let y = 4; y < N - 24 && !found; y += 3) {
    for (let x = 4; x < N - 24 && !found; x += 3) {
      const line = editor.lineTiles(x, y, x + 16, y, 'road');
      const plan = editor.planNet('road', line.tiles, line.alongX);
      if (plan.ok && plan.bridges && plan.bridges.length && plan.cost > plan.bridgeCost) {
        found = { line, plan };
      }
    }
  }
  must(found, 'no bridge found to try the funds on');
  const { line, plan } = found;
  must(refusalReport(editor, plan) === null, 'a bridge the city can pay for gets a report');
  const funds = city.funds;
  city.funds = plan.bridgeCost - 1;
  const short = editor.planNet('road', line.tiles, line.alongX);
  const report = refusalReport(editor, short);
  must(
    !short.ok &&
      report &&
      report.words.text === ENGINEER_REPORT.funds &&
      report.words.title === 0x252,
    'a bridge the city cannot pay for: ' + JSON.stringify(report && report.words),
  );
  city.funds = plan.bridgeCost;
  const rest = editor.planNet('road', line.tiles, line.alongX);
  must(
    !rest.ok && refusalReport(editor, rest) === null,
    'a bridge paid for but not the rest of its line gets a report',
  );
  city.funds = funds;
  const given = refusalReport(editor, { ok: false, bad: [[0, 0, DISCONTINUED]] });
  must(given && given.words.text === ENGINEER_REPORT.bridge, 'a bridge given up: no 0x285');
  count('bridges the city cannot pay for');
}
for (const file of ['Berlin, Germany.sc3', 'Mount Herrang.sc3', 'Seoul, Korea.sc3']) {
  const { city, editor, N } = open(file);
  for (let y = 2; y < N - 2; y++) {
    for (let x = 2; x < N - 2; x++) {
      for (const [dx, dy] of [
        [1, 0],
        [0, 1],
        [-1, 0],
        [0, -1],
      ]) {
        const [tx, ty] = [x + dx * 6, y + dy * 6];
        if (!editor.inside(tx, ty)) {
          continue;
        }
        const line = editor.lineTiles(x, y, tx, ty, 'road');
        const offered = editor.planTunnel('road', line.tiles, line.alongX);
        if (!offered || !offered.bad.some((q) => q[2] === TUNNEL_DAMAGE)) {
          continue;
        }
        const funds = city.funds;
        city.funds = Math.max(offered.tunnel.cost, 1) + 1000000;
        must(tunnelGivenUp(editor, offered), file + ' ' + [x, y] + ': a tunnel given up not asked');
        city.funds = offered.tunnel.cost - 1;
        must(
          !offered.tunnel.cost || !tunnelGivenUp(editor, offered),
          file + ' ' + [x, y] + ': a tunnel the city cannot pay for is offered',
        );
        city.funds = funds;
        count('tunnels given up as their mouths are shaped');
      }
    }
  }
}

// the highway's tunnel given up the same way (SIMNTWRK.DLL 0x1001d6d5, string 0x284)
for (const file of ['Berlin, Germany.sc3', 'Mount Herrang.sc3', 'Seoul, Korea.sc3']) {
  const { city, editor, N } = open(file);
  for (let y = 2; y < N - 2; y += 2) {
    for (let x = 2; x < N - 2; x += 2) {
      for (let way = 0; way < 4; way++) {
        const [dx, dy] = [
          [1, 0],
          [0, 1],
          [-1, 0],
          [0, -1],
        ][way];
        const line = editor.highwayLine(x - 2 * dx, y - 2 * dy, x, y);
        if (!editor.highwayTunnelOffer(line)) {
          continue;
        }
        const funds = city.funds;
        city.funds = 1000000000;
        const offered = editor.planHighwayTunnel(line);
        if (!offered || !offered.bad.some((q) => q[2] === HIGHWAY_DAMAGE)) {
          city.funds = funds;
          continue;
        }
        must(
          tunnelGivenUp(editor, offered),
          file + ' ' + [x, y] + ': a highway tunnel given up not asked',
        );
        city.funds = offered.tunnel.cost - 1;
        must(
          !tunnelGivenUp(editor, offered),
          file + ' ' + [x, y] + ': a highway tunnel the city cannot pay for is offered',
        );
        city.funds = funds;
        count('highway tunnels given up as their mouths are shaped');
      }
    }
  }
}

for (const key of [
  'edge tiles joined to the neighbour',
  'highway tunnels given up as their mouths are shaped',
  'bridges the city cannot pay for',
  'tunnels given up as their mouths are shaped',
  'short lines without a bridge',
  'bridges given the two tiles behind the ramp',
  'bridges and tunnels in one drag',
  'tunnels at the end of a diagonal',
]) {
  must(tally[key] > 0, 'none found: ' + key);
}
console.log(
  Object.entries(tally)
    .map(([k, v]) => k + ' ' + v)
    .join(' | '),
);
console.log('network ends: all checks passed');
