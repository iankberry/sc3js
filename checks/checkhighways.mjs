// Highways without a browser (docs/systems/HIGHWAY-NOTES.md).
//  1. The game's own highways.  In every bundled city with a highway: the rules, run over the bare
//     highway, give back the pieces the city holds for all but a few tiles; a lane with a road, a
//     railway or a power line under it is turned as the lane is; a lane on a slope is the piece
//     the slope calls for; every on-ramp is three pieces in a row beside a lane, joined to a road
//     at its foot; every bridge is the pieces highwayDeck() gives, lane for lane; the connections
//     to the neighbours are two lanes wide (but for one of three).  The Highway tool drawn over a
//     stretch that is there already costs nothing and nearly always changes nothing.
//  2. Lines are drawn all over every map with the Highway tool: straight both ways along x and y,
//     and both diagonals.  For every line that can be laid: every tile of it gets a highway piece,
//     the price is the game's for each tile (a tile of bridge deck at the bridge's price), and no
//     ground moves under anything built.  In each file some of each sort (on level ground, on
//     reshaped ground, up a slope, diagonal, over water, over a road or a rail or a power line)
//     are laid: the city pays the price, every piece stands on the ground it needs, the bulldozer
//     takes the line away again, and undo gives back the bytes the city started with.  One in
//     each file is saved and read back.
//  3. Tunnels: short lines are drawn up to tiles all over every map.  Where the game would offer a
//     tunnel it is planned; some in each file are laid: the mouths are the game's pieces two deep
//     in both lanes on ground that rises by 4 a tile, nothing is laid between them, a trip can
//     take the tunnel both ways in each lane, and the bulldozer takes all of it at once.
//  4. Lines are drawn in from the edges of every city that has neighbours: one connection is
//     offered for the two lanes, at the game's price, and made.
//  5. On an empty level stretch of Farmsville: a road, a railway and a power line drawn under a
//     highway and a highway drawn over a road give the game's crossing pieces and join only across
//     the lanes; the eight on-ramps are built, each beside its own corner; a trip takes a road, a
//     ramp, the highway, a ramp and a road; the bulldozer takes what its stroke follows, a tile of
//     plain lane across both lanes, and leaves an on-ramp whose lane it takes; where two
//     highways cross, the on-ramp tool builds each corner of the interchange.  In the picture,
//     from all four sides, the highway hides what passes under it and what is just behind it, and
//     nothing in front of it or on its roadway; a big park on either side of a highway hides none
//     of the roadway, and no ground is drawn over the parks.
// usage: node checks/checkhighways.mjs [game folder]  (default: game/ at the top of the
// repository)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const GAME = fileURLToPath(new URL('../game', import.meta.url));
import { City } from '../src/city/city.js';
import { Editor } from '../src/edit/editor.js';
import {
  HIGHWAY_BRIDGE,
  HIGHWAY_BRIDGE_IDS,
  HIGHWAY_CREATED,
  HIGHWAY_MOUTH,
  HIGHWAY_OVER,
  HIGHWAY_RAMPS,
  HIGHWAY_RAMP_IDS,
  HIGHWAY_SLOPE_IDS,
  HIGHWAY_TUNNEL_IDS,
  LANE_X,
  RAMP_ROADS,
} from '../src/edit/highway-tables.js';
import { DIRS } from '../src/edit/tables.js';
import { paintMovers } from '../src/motion/paint.js';
import { DECK, Scene } from '../src/render/scene.js';
import { Surface } from '../src/render/surface.js';
import { kindOfFam } from '../src/sim/rules.js';
import { Sim } from '../src/sim/sim.js';
import { BY_HIGHWAY, BY_RAMP, HIGHWAY_TILE } from '../src/sim/transport/traffic.js';
import { loadAssets } from './render-node.mjs';
import { same } from './compare.mjs';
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
// the game's prices for a tile of highway, of bridge deck and of tunnel, a piece of on-ramp and a
// connection to a neighbour
const PRICE = { tile: 150, deck: 1000, tunnel: 1000, ramp: 75, link: 5000 };
// A price as the editor charges it: where the city has the tire recycling ordinance in force, the
// highway's tile and its bridge's are a tenth less (SIMMISC.DLL 0x10008fbe); the tunnel is not.
const FAMILY = { tile: 16001, deck: 16004, tunnel: 16006, ramp: 17202, link: 17207 };
const priceOf = (editor, what) => editor.placing(FAMILY[what]);
// how many lines of one sort are laid in a file, and how far apart the lines are drawn
const LAID_OF_A_SORT = 3;
const EVERY = 9;
const LONG = 9;
const WAYS = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
  [1, 1],
  [1, -1],
];
const DECKS = new Set([0x3eaa, 0x3eab, 0x3eac, 0x3ead]);
const hex = (piece) => (piece ? piece.id.toString(16) + '.' + (piece.pos >>> 30) : '-');
const pieceName = ([id, rot]) => id.toString(16) + '.' + rot;
const bump = (tally, key) => {
  tally[key] = (tally[key] || 0) + 1;
};
const tileOf = (N, k) => [k % N, (k - (k % N)) / N];
const BIG_PARK = 14312;
const same2 = (a, b) => a[0] === b[0] && a[1] === b[1];

// a small opaque square that stands for a car, its foot in the middle of its lower edge
const SQUARE = { px: new Uint32Array(25).fill(0xff0000ff), w: 5, h: 5, ox: 2, oy: 4 };

// The lanes of the bridge a tile belongs to, each as its pieces from the low end, and whether each
// is what the tables give for a bridge of its length.
const bridgeLanes = (editor, x, y) => {
  const whole = editor.highwayBridgeAt(x, y);
  const alongX = new Set(whole.map((t) => t[0])).size > new Set(whole.map((t) => t[1])).size;
  const lanes = new Map();
  for (const [tx, ty] of whole) {
    const across = alongX ? ty : tx;
    lanes.set(across, [...(lanes.get(across) || []), alongX ? tx : ty]);
  }
  const keys = [...lanes.keys()].sort((a, b) => a - b);
  return keys.map((across, side) => {
    const along = lanes.get(across).sort((a, b) => a - b);
    const got = along.map((a) =>
      hex(alongX ? editor.pieceAt(a, across) : editor.pieceAt(across, a)),
    );
    const lane = HIGHWAY_BRIDGE[alongX ? 'x' : 'y'][side];
    const want =
      keys.length === 2 && lane
        ? [lane.start, ...editor.highwayDeck(lane, along.length - 2), lane.end].map(pieceName)
        : [];
    return {
      first: (alongX ? [along[0], across] : [across, along[0]]).join(),
      fits: got.join() === want.join(),
    };
  });
};

// Whether a highway piece stands on the ground it needs: a lane on a slope on that slope, a tile of
// a bridge or a tunnel's mouth wherever its tool put it (those are looked at as a whole), and
// everything else level at its own height.
const stands = (editor, x, y) => {
  const piece = editor.pieceAt(x, y);
  const corners = editor.corners(x, y);
  if (HIGHWAY_SLOPE_IDS.has(piece.id)) {
    // (beyond the edge of the map the highway is taken to go on, as the rules take it)
    const lane = (tx, ty) => !editor.inside(tx, ty) || !!editor.highwayAt(tx, ty);
    const code = editor.highwaySlope(x, y, lane);
    return code === ((piece.id << 8) | (piece.pos >>> 30)) && piece.z === corners[0];
  }
  if (DECKS.has(piece.id) || HIGHWAY_TUNNEL_IDS.has(piece.id)) {
    return true;
  }
  return corners.every((h) => h === piece.z);
};

// A level stretch of `size` tiles each way with nothing on it, as [x, y], or null.
const levelSpot = (editor, size) => {
  const { N, city } = editor;
  for (let y = 4; y < N - size - 4; y += 3) {
    for (let x = 4; x < N - size - 4; x += 3) {
      const h = city.landAt(x, y);
      let free = true;
      for (let j = 0; j <= size && free; j++) {
        for (let i = 0; i <= size && free; i++) {
          free =
            city.landAt(x + i, y + j) === h &&
            !editor.pieceAt(x + i, y + j) &&
            !editor.buildingAt(x + i, y + j) &&
            !editor.wet(x + i, y + j);
        }
      }
      if (free) {
        return [x, y];
      }
    }
  }
  return null;
};

// ----- 1. the game's own highways -----
const ownHighways = (editor, name, bad) => {
  const { city, N } = editor;
  const game = {
    files: 0,
    tiles: 0,
    differ: 0,
    over: 0,
    overTurned: 0,
    slopes: 0,
    slopeFit: 0,
    ramps: 0,
    rampFit: 0,
    feet: 0,
    rampRoads: 0,
    bridges: 0,
    bridgeLanes: 0,
    laneFit: 0,
    mouths: 0,
    links: 0,
    linkPairs: 0,
    again: 0,
    againFree: 0,
    againSame: 0,
  };
  const highway = city.nets[0].filter((piece) => editor.isHighway(piece.id));
  if (!highway.length) {
    return game;
  }
  game.files = 1;
  game.tiles = highway.length;
  const bare = highway.filter((piece) => !HIGHWAY_CREATED.has(piece.id));
  game.differ = editor.settleHighway({ add: bare.map((piece) => [piece.x, piece.y]) }).set.size;
  const bridgesSeen = new Set();
  const feetSeen = new Set();
  for (const piece of highway) {
    const { x, y } = piece;
    const rot = piece.pos >>> 30;
    const over = editor.highwayOver(piece);
    if (over) {
      game.over++;
      // turned 2 the lane is the one on the lower side: the other lane lies toward higher y or x
      const [sx, sy] = over.axis === 'x' ? [0, 1] : [1, 0];
      const s = rot === 2 ? 1 : -1;
      if (editor.highwayAt(x + s * sx, y + s * sy) && !editor.highwayAt(x - s * sx, y - s * sy)) {
        game.overTurned++;
      } else {
        bad.push(name + ': the crossing at ' + x + ',' + y + ' is not turned as its lane');
      }
    }
    if (HIGHWAY_SLOPE_IDS.has(piece.id)) {
      game.slopes++;
      if (stands(editor, x, y)) {
        game.slopeFit++;
      } else {
        bad.push(name + ': the lane on the slope at ' + x + ',' + y + ' is not the piece for it');
      }
    }
    if (HIGHWAY_RAMP_IDS.has(piece.id)) {
      const ramp = editor.rampAt(x, y);
      if (ramp && ramp.tiles[0][0] === x && ramp.tiles[0][1] === y) {
        game.ramps++;
        const [fx, fy] = [x - ramp.chain[0], y - ramp.chain[1]];
        const foot = editor.pieceAt(fx, fy);
        const whole = ramp.tiles.every(([tx, ty], i) => {
          const part = editor.pieceAt(tx, ty);
          return (
            !!part &&
            part.id === ramp.id - 4 * i &&
            part.pos >>> 30 === ramp.rot &&
            !!editor.highwayAt(tx + ramp.side[0], ty + ramp.side[1])
          );
        });
        const d = editor.rampFoot(x, y);
        if (
          whole &&
          foot &&
          editor.kindsOf(foot.id).includes('road') &&
          editor.joins('road', x, y, d) &&
          [0, 1, 2, 3].every((other) => other === d || !editor.joins('road', x, y, other))
        ) {
          game.rampFit++;
        } else {
          bad.push(name + ': the on-ramp at ' + x + ',' + y + ' is not as the notes say');
        }
        if (foot && !feetSeen.has(fy * N + fx)) {
          feetSeen.add(fy * N + fx);
          game.feet++;
          game.rampRoads += RAMP_ROADS.includes(foot.id) ? 1 : 0;
        }
      }
    }
    if (HIGHWAY_BRIDGE_IDS.has(piece.id)) {
      const lanes = bridgeLanes(editor, x, y);
      if (!bridgesSeen.has(lanes[0].first)) {
        bridgesSeen.add(lanes[0].first);
        game.bridges++;
        game.bridgeLanes += lanes.length;
        game.laneFit += lanes.filter((lane) => lane.fits).length;
        if (!lanes.every((lane) => lane.fits)) {
          bad.push(name + ': the bridge at ' + x + ',' + y + ' is not the pieces of the tables');
        }
      }
    }
    game.mouths += HIGHWAY_TUNNEL_IDS.has(piece.id) ? 1 : 0;
    // the tool drawn again over a plain stretch
    if (piece.id === LANE_X && rot === 2 && x % 7 === 0 && x + 5 < N) {
      const line = editor.highwayLine(x, y, x + 4, y);
      if (line.tiles.every(([tx, ty]) => editor.highwayAt(tx, ty))) {
        const plan = editor.planHighway(line);
        game.again++;
        game.againFree += plan.ok && !plan.cost ? 1 : 0;
        game.againSame += plan.ok && !plan.set.size && !plan.land.length ? 1 : 0;
      }
    }
  }
  const links = (city.neighbors && city.neighbors.links.highway) || [];
  const linked = new Set(links);
  game.links = links.length;
  for (const link of links) {
    const [x, y] = [link >>> 16, link & 0xffff];
    const beside = DIRS.filter(([dx, dy]) => linked.has((((x + dx) << 16) | (y + dy)) >>> 0));
    game.linkPairs += beside.length === 1 ? 1 : 0;
  }
  return game;
};

// What changed ground lies under, for a plan's land: throws where it moves under anything built.
// `own(x, y)` says which tiles may hold a piece all the same.
const groundIsFree = (editor, plan, own, where) => {
  const { N } = editor;
  for (const [i] of plan.land) {
    const cy = i % (N + 1);
    const cx = N - (i - cy) / (N + 1);
    for (const [ox, oy] of [
      [0, 0],
      [-1, 0],
      [0, -1],
      [-1, -1],
    ]) {
      const [tx, ty] = [cx + ox, cy + oy];
      if (!editor.inside(tx, ty)) {
        continue;
      }
      must(
        !editor.buildingAt(tx, ty) &&
          !editor.pipeAt(tx, ty) &&
          !editor.subwayAt(tx, ty) &&
          (!editor.pieceAt(tx, ty) || own(tx, ty)),
        where + ': the ground moves under something built at ' + tx + ',' + ty,
      );
    }
  }
};

// Lays a planned line, looks at what stands there, bulldozes it, and undoes both: the city is then
// what it was.  `save` also writes the city with the line to a file and reads it back.
const layAndUndo = (editor, lay, plan, tiles, before, where, save, look = () => {}) => {
  const { city, N } = editor;
  const funds = city.funds;
  const laid = lay();
  must(laid && laid.ok, where + ': planned but not laid');
  must(
    city.funds === null || funds - city.funds === plan.cost,
    where + ': the city paid ' + (funds - city.funds) + ', not ' + plan.cost,
  );
  for (const [k, piece] of laid.set) {
    const [x, y] = tileOf(N, k);
    must(
      hex(editor.pieceAt(x, y)) === (piece ? piece.id.toString(16) + '.' + piece.rot : '-'),
      where + ': the piece at ' + x + ',' + y + ' is not the one planned',
    );
    must(
      !piece || stands(editor, x, y),
      where + ': ' + hex(editor.pieceAt(x, y)) + ' at ' + x + ',' + y + ' does not fit the ground',
    );
    if (piece && HIGHWAY_BRIDGE_IDS.has(piece.id)) {
      must(
        bridgeLanes(editor, x, y).every((lane) => lane.fits),
        where + ': the bridge at ' + x + ',' + y + ' is not the pieces of the tables',
      );
    }
  }
  look(laid);
  if (save) {
    const again = new City(city.toFile());
    must(
      same(again.land, city.land) &&
        same(again.serialize(), again.raw) &&
        JSON.stringify(again.nets[0].map((n) => [n.pos, n.id, n.hi])) ===
          JSON.stringify(city.nets[0].map((n) => [n.pos, n.id, n.hi])),
      where + ': the city with the highway reads back differently',
    );
  }
  const cleared = editor.bulldoze(tiles);
  must(
    cleared > 0 && tiles.every(([x, y]) => !editor.inside(x, y) || !editor.highwayAt(x, y)),
    where + ': the bulldozer left highway on the line',
  );
  must(editor.undo() && editor.undo(), where + ': nothing to undo');
  must(same(city.serialize(), before), where + ': after undo the city is not what it was');
};

// ----- 2. lines all over the map -----
const linesAllOver = (editor, name, before, tally) => {
  const { city, N } = editor;
  const laidOf = {};
  let saved = false;
  for (let y = 3; y < N - 3; y += EVERY) {
    for (let x = 3; x < N - 3; x += EVERY) {
      for (const [dx, dy] of WAYS) {
        const line = editor.highwayLine(x, y, x + dx * LONG, y + dy * LONG);
        const plan = editor.planHighway(line);
        tally.lines++;
        if (!plan.ok) {
          bump(tally.refused, plan.why.replace(/: this costs .*|\$[\d,]+/g, ''));
          continue;
        }
        tally.ok++;
        const where = name + ' from ' + x + ',' + y + ' by ' + dx + ',' + dy;
        let fresh = 0;
        let decks = 0;
        let slopes = 0;
        let crossings = 0;
        for (const [tx, ty] of line.tiles) {
          const piece = plan.set.get(ty * N + tx);
          const old = editor.pieceAt(tx, ty);
          must(
            piece
              ? editor.isHighway(piece.id)
              : !plan.set.has(ty * N + tx) && editor.highwayAt(tx, ty),
            where + ': no highway comes to ' + tx + ',' + ty,
          );
          fresh += editor.highwayAt(tx, ty) ? 0 : 1;
          decks += piece && DECKS.has(piece.id) && !editor.highwayAt(tx, ty) ? 1 : 0;
          slopes += piece && HIGHWAY_SLOPE_IDS.has(piece.id) ? 1 : 0;
          if (old && !editor.isHighway(old.id)) {
            // what was there passes under, across the lane
            const under = editor.passesUnder(old);
            crossings++;
            must(
              under && piece && HIGHWAY_OVER[under.kind][under.axis === 'x' ? 0 : 1] === piece.id,
              where + ': ' + hex(old) + ' at ' + tx + ',' + ty + ' does not pass under',
            );
          }
        }
        for (const [k, piece] of plan.set) {
          must(!piece || editor.isHighway(piece.id), where + ': a piece that is no highway');
          must(
            piece || HIGHWAY_CREATED.has(editor.pieceAt(...tileOf(N, k)).id),
            where + ': a tile of highway is taken away at ' + tileOf(N, k),
          );
        }
        must(
          // a bridge is charged by the tile of its length, the two lanes together
          city.funds === null ||
            plan.cost ===
              (fresh - decks) * priceOf(editor, 'tile') + (decks / 2) * priceOf(editor, 'deck'),
          where + ': the price is ' + plan.cost + ' for ' + fresh + ' tiles, ' + decks + ' of deck',
        );
        groundIsFree(editor, plan, () => false, where);
        const sort = plan.bridges
          ? 'bridge'
          : crossings
            ? 'over'
            : slopes
              ? 'slope'
              : line.diagonal
                ? 'diagonal'
                : plan.land.length
                  ? 'reshaped'
                  : 'level';
        bump(tally.sorts, sort);
        if ((laidOf[sort] || 0) >= LAID_OF_A_SORT) {
          continue;
        }
        bump(laidOf, sort);
        layAndUndo(editor, () => editor.layHighway(line), plan, line.tiles, before, where, !saved);
        saved = true;
        tally.laid++;
      }
    }
  }
};

// ----- 3. tunnels -----
const tunnelsAllOver = (editor, name, before, tally, sim) => {
  const { city, N } = editor;
  let laidHere = 0;
  for (let y = 2; y < N - 2; y += 2) {
    for (let x = 2; x < N - 2; x += 2) {
      for (let way = 0; way < 4; way++) {
        const [dx, dy] = DIRS[way];
        const line = editor.highwayLine(x - 2 * dx, y - 2 * dy, x, y);
        tally.tunnelLines++;
        if (!editor.highwayTunnelOffer(line)) {
          continue;
        }
        tally.offered++;
        const plan = editor.planHighwayTunnel(line);
        if (!plan.ok) {
          bump(tally.tunnelRefused, plan.why.replace(/: this costs .*|\$[\d,]+/g, ''));
          continue;
        }
        tally.tunnelPlanned++;
        const offer = plan.tunnel;
        const { count } = offer;
        const where = name + ' tunnel from ' + x + ',' + y + ' way ' + way;
        tally.longest = Math.max(tally.longest, count);
        const lineKeys = new Set(line.tiles.map(([tx, ty]) => ty * N + tx));
        const fresh = [...plan.set].filter(([k, piece]) => {
          const [tx, ty] = tileOf(N, k);
          return piece && !HIGHWAY_TUNNEL_IDS.has(piece.id) && !editor.highwayAt(tx, ty);
        }).length;
        must(
          city.funds === null ||
            plan.cost === 2 * count * priceOf(editor, 'tunnel') + fresh * priceOf(editor, 'tile'),
          where +
            ': the price is ' +
            plan.cost +
            ' for ' +
            count +
            ' hidden and ' +
            fresh +
            ' laid',
        );
        groundIsFree(
          editor,
          plan,
          (tx, ty) => lineKeys.has(ty * N + tx) && !!editor.highwayAt(tx, ty),
          where,
        );
        if (laidHere >= LAID_OF_A_SORT) {
          continue;
        }
        laidHere++;
        const ends = [0, 1, count + 2, count + 3].flatMap((t) => offer.tile(t));
        const tiles = [...line.tiles, ...ends, ...offer.tile(count + 4)];
        const look = (laid) => {
          const back = (way + 2) & 3;
          for (const [t, toward, inner] of [
            [0, way, false],
            [1, way, true],
            [count + 2, back, true],
            [count + 3, back, false],
          ]) {
            offer.tile(t).forEach(([tx, ty], side) => {
              const piece = editor.pieceAt(tx, ty);
              const mouth = editor.highwayMouth(piece);
              const ids = HIGHWAY_MOUTH[toward][side ? 'high' : 'low'];
              // across the tile the ground rises by 4 toward the hill
              const [ax, ay] = DIRS[toward];
              const rise =
                city.landAt(tx + (ax > 0 ? 1 : 0), ty + (ay > 0 ? 1 : 0)) -
                city.landAt(tx + (ax < 0 ? 1 : 0), ty + (ay < 0 ? 1 : 0));
              must(
                mouth &&
                  mouth.way === toward &&
                  mouth.side === side &&
                  mouth.inner === inner &&
                  piece.id === ids[inner ? 1 : 0] &&
                  piece.z === offer.lo + (inner ? 4 : 0) &&
                  rise === 4,
                where + ': the mouth at ' + tx + ',' + ty + ' is ' + hex(piece) + ', rise ' + rise,
              );
            });
          }
          for (let t = 2; t < count + 2; t++) {
            for (const [tx, ty] of offer.tile(t)) {
              must(!laid.set.has(ty * N + tx), where + ': something was laid over the tunnel');
            }
          }
          offer.tile(1).forEach(([tx, ty], side) => {
            const [fx, fy] = offer.tile(count + 2)[side];
            const both = editor.tunnelAt(tx, ty);
            must(
              both.length === 2 && both[1][0] === fx && both[1][1] === fy,
              where + ': the mouth at ' + tx + ',' + ty + ' does not lead to the far one',
            );
            if (sim) {
              // a trip goes on to all four tiles of the lane's mouths as highway, through the
              // hill from one inner tile to the other, and the lane's traffic runs one way
              sim.survey();
              const net = sim.network();
              const lane = [0, 1, count + 2, count + 3].map((t) => {
                const [mx, my] = offer.tile(t)[side];
                return my * N + mx;
              });
              const runs = (sideOut) => lane.every((k) => (net.outs[k] & 15) === 1 << sideOut);
              must(
                lane.every((k) => net.flags[k] & HIGHWAY_TILE) &&
                  net.tunnels.get(lane[1]) === lane[2] &&
                  net.tunnels.get(lane[2]) === lane[1] &&
                  !net.tunnels.has(lane[0]) &&
                  !net.tunnels.has(lane[3]) &&
                  (runs(way) || runs((way + 2) & 3)),
                where + ': a trip cannot take the tunnel in the lane of ' + tx + ',' + ty,
              );
            }
          });
          const whole = editor.highwayTunnelAt(...offer.tile(count + 3)[0]);
          must(whole.length === 8, where + ': the tunnel is ' + whole.length + ' tiles of mouth');
        };
        const lay = () => editor.layHighwayTunnel(line);
        // the bulldozer is put to one tile of the far mouth and to the line: the whole tunnel goes
        const stroke = [offer.tile(count + 3)[0], ...line.tiles, ...offer.tile(count + 4)];
        layAndUndo(editor, lay, plan, stroke, before, where, laidHere === 1, look);
        must(
          tiles.every(([tx, ty]) => !editor.highwayAt(tx, ty) || lineKeys.has(ty * N + tx)),
          where + ': the city is not as it was',
        );
        tally.tunnelLaid++;
      }
    }
  }
};

// ----- 4. connections to the neighbours -----
const linesFromTheEdges = (editor, name, before, tally) => {
  const { city, N } = editor;
  if (!city.neighbors) {
    return;
  }
  for (let side = 0; side < 4; side++) {
    let made = 0;
    for (let at = 6; at < N - 6 && made < 2; at += 4) {
      const [x0, y0, x1, y1] = [
        [0, at, 6, at],
        [at, 0, at, 6],
        [N - 2, at, N - 8, at],
        [at, N - 2, at, N - 8],
      ][side];
      const line = editor.highwayLine(x0, y0, x1, y1);
      // (clear of any highway the city has: a lane there may be connected already)
      const clear = line.tiles.every(([tx, ty]) =>
        [-2, -1, 0, 1, 2].every(
          (step) => !editor.highwayAt(tx + step, ty) && !editor.highwayAt(tx, ty + step),
        ),
      );
      tally.edgeLines++;
      if (!clear || !editor.planHighway(line).ok) {
        continue;
      }
      const where = name + ' from the edge at ' + x0 + ',' + y0;
      must(editor.layHighway(line).ok, where + ': planned but not laid');
      const offers = editor.linkOffers('highway', line.tiles);
      const onEdge = ([tx, ty]) => tx === 0 || ty === 0 || tx === N - 1 || ty === N - 1;
      must(
        offers.length === 1 &&
          offers[0].also.length === 1 &&
          onEdge([offers[0].x, offers[0].y]) &&
          onEdge(offers[0].also[0]) &&
          (city.funds === null || offers[0].cost === PRICE.link),
        where + ': the offers are ' + JSON.stringify(offers),
      );
      const funds = city.funds;
      const links = city.neighbors.links.highway.length;
      if (city.funds !== null && city.funds < PRICE.link) {
        must(editor.link('highway', offers[0].x, offers[0].y, offers[0].also) !== '', where);
        must(editor.undo(), where + ': nothing to undo');
      } else {
        must(
          editor.link('highway', offers[0].x, offers[0].y, offers[0].also) === '' &&
            city.neighbors.links.highway.length === links + 2 &&
            (funds === null || funds - city.funds === PRICE.link) &&
            !editor.linkOffers('highway', line.tiles).length,
          where + ': the connection was not made for the two lanes at the one price',
        );
        must(editor.undo() && editor.undo(), where + ': nothing to undo');
        tally.linked++;
      }
      must(same(city.serialize(), before), where + ': after undo the city is not what it was');
      made++;
    }
  }
};

// What one file gives: its tallies for parts 1 to 4.  The files are gone through on several cores
// at once (checks/spread.mjs) and their tallies added up in the files' order.
const perFile = (f) => {
  const name = path.relative(path.join(root, 'Cities'), f);
  const bad = [];
  let game = null;
  const tally = {
    lines: 0,
    ok: 0,
    refused: {},
    sorts: {},
    laid: 0,
    tunnelLines: 0,
    offered: 0,
    tunnelPlanned: 0,
    tunnelRefused: {},
    tunnelLaid: 0,
    longest: 0,
    edgeLines: 0,
    linked: 0,
  };
  try {
    const editor = new Editor(open(f), assets);
    game = ownHighways(editor, name, bad);
    const before = editor.city.serialize();
    const sim = /\.(sc3|snr)$/i.test(f)
      ? new Sim(editor.city, editor, { invented: true, seed: 7 })
      : null;
    linesAllOver(editor, name, before, tally);
    tunnelsAllOver(editor, name, before, tally, sim);
    linesFromTheEdges(editor, name, before, tally);
  } catch (e) {
    bad.push(name + ': ' + e.message);
  }
  return { game, tally: { ...tally, longest: [tally.longest] }, bad };
};
const { game, tally, bad } = sum(await overFiles(import.meta.url, files, perFile));

// ----- 5. on a level stretch of Farmsville -----
const scene = {};
{
  const fresh = () => {
    const editor = new Editor(open(path.join(root, 'Cities/Farmsville.sc3')), assets);
    const spot = levelSpot(editor, 30);
    must(spot, 'Farmsville has no level stretch of 30 tiles');
    return [editor, ...spot];
  };
  const good = (plan, what) => {
    must(plan && plan.ok, what + ': ' + (plan ? plan.why : 'nothing planned'));
    return plan;
  };
  const [editor, x, y] = fresh();
  const { city } = editor;
  const before = city.serialize();
  const pieces = (x0, y0, x1, y1) => {
    const out = [];
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        out.push(hex(editor.pieceAt(tx, ty)));
      }
    }
    return out.join(' ');
  };
  const draw = (kind, x0, y0, x1, y1) => {
    const line = editor.lineTiles(x0, y0, x1, y1);
    return editor.layNet(kind, line.tiles, line.alongX);
  };
  const joined = (kind, tx, ty) =>
    [0, 1, 2, 3].filter((d) => editor.joins(kind, tx, ty, d)).join('');
  // a highway along x, two lanes of 26 tiles
  let funds = city.funds;
  good(editor.layHighway(editor.highwayLine(x + 2, y + 10, x + 26, y + 10)), 'the highway');
  must(
    funds - city.funds === 52 * PRICE.tile,
    'a highway of 52 tiles cost ' + (funds - city.funds),
  );
  must(
    pieces(x + 4, y + 10, x + 25, y + 11) ===
      [...Array(22).fill('3acb.2'), ...Array(22).fill('3acb.0')].join(' '),
    'the lanes are ' + pieces(x + 4, y + 10, x + 25, y + 11),
  );
  // two roads, a railway and a power line drawn under it
  good(draw('road', x + 6, y + 4, x + 6, y + 18), 'a road under the highway');
  good(draw('road', x + 22, y + 4, x + 22, y + 18), 'a second road under the highway');
  good(draw('rail', x + 17, y + 4, x + 17, y + 18), 'a railway under the highway');
  good(draw('power', x + 15, y + 4, x + 15, y + 18), 'a power line under the highway');
  must(
    pieces(x + 6, y + 10, x + 6, y + 11) === '3afa.2 3afa.0' &&
      pieces(x + 17, y + 10, x + 17, y + 11) === '3e87.2 3e87.0' &&
      pieces(x + 15, y + 10, x + 15, y + 11) === '3abd.2 3abd.0',
    'the crossings are ' + pieces(x + 6, y + 10, x + 15, y + 11),
  );
  must(
    joined('road', x + 6, y + 10) === '13' && joined('rail', x + 17, y + 11) === '13',
    'a crossing joins toward ' + joined('road', x + 6, y + 10),
  );
  const along = editor.lineTiles(x + 8, y + 10, x + 11, y + 10);
  must(!editor.planNet('road', along.tiles, along.alongX).ok, 'a road was laid along a lane');
  // a highway along y drawn over a road
  good(draw('road', x + 3, y + 22, x + 26, y + 22), 'a road');
  good(
    editor.layHighway(editor.highwayLine(x + 12, y + 17, x + 12, y + 27)),
    'a highway over a road',
  );
  must(
    pieces(x + 12, y + 22, x + 13, y + 22) === '2bfa.2 2bfa.0' &&
      joined('road', x + 12, y + 22) === '02',
    'the highway over the road is ' + pieces(x + 12, y + 22, x + 13, y + 22),
  );
  // the eight on-ramps, each in its own corner of a crossing
  const built = [];
  funds = city.funds;
  for (const [rx, ry] of [
    [x + 7, y + 9],
    [x + 5, y + 9],
    [x + 7, y + 12],
    [x + 5, y + 12],
    [x + 23, y + 9],
    [x + 21, y + 9],
    [x + 23, y + 12],
    [x + 21, y + 12],
    [x + 11, y + 21],
    [x + 14, y + 21],
    [x + 11, y + 23],
    [x + 14, y + 23],
  ]) {
    const plan = good(editor.layRamp(rx, ry), 'the on-ramp at ' + (rx - x) + ',' + (ry - y));
    built.push(plan.ramp.id.toString(16) + '.' + plan.ramp.rot);
    must(
      plan.ramp.tiles.every(([tx, ty], i) => {
        const piece = editor.pieceAt(tx, ty);
        return piece && piece.id === plan.ramp.id - 4 * i && stands(editor, tx, ty);
      }) && editor.rampAt(rx, ry).tiles.length === 3,
      'the on-ramp at ' + (rx - x) + ',' + (ry - y) + ' is not three pieces in a row',
    );
  }
  scene.ramps = built.join(' ');
  must(funds - city.funds === 12 * 3 * PRICE.ramp, 'twelve on-ramps cost ' + (funds - city.funds));
  must(
    new Set(built).size === 8 &&
      HIGHWAY_RAMPS.every(([id, rot]) => built.includes(id.toString(16) + '.' + rot)),
    'the on-ramps built are ' + scene.ramps,
  );
  must(
    pieces(x + 6, y + 9, x + 6, y + 9) === '3ac7.0' &&
      pieces(x + 6, y + 12, x + 6, y + 12) === '3ac7.2',
    'the road between two ramps is ' + pieces(x + 6, y + 9, x + 6, y + 9),
  );
  must(!editor.planRamp(x + 18, y + 16).ok, 'an on-ramp was planned away from any crossing');
  // a trip from one road to a shop on the other, which only the highway joins
  const shop = editor
    .catalogue()
    .find((item) => kindOfFam(item.fam) === 'c' && !assets.isFiller(item.id) && item.w <= 2);
  must(shop && editor.build(shop, x + 23, y + 2) === null, 'no shop could be built');
  const sim = new Sim(city, editor, { invented: true, seed: 7 });
  sim.survey();
  const top = sim.trip({ x: x + 5, y: y + 17, w: 1, d: 1 }, 'r', 'c', {});
  const modes = [];
  for (let i = 1; i <= top; i++) {
    if (modes[modes.length - 1] !== sim.tripStack.mode[i]) {
      modes.push(sim.tripStack.mode[i]);
    }
  }
  scene.trip = modes.join(' ');
  must(
    top > 0 && scene.trip === [1, BY_RAMP, BY_HIGHWAY, BY_RAMP, 1].join(' '),
    'the trip went by ' + scene.trip + ' (' + top + ' steps)',
  );
  // What is seen where the road at x + 6 passes under the lanes, from all four sides.  A small
  // square stands for a car.  The highway's pieces stand up in the picture: under the roadway the
  // square is out of sight, and so it is just behind the highway; in front of the highway and on
  // the roadway all of it shows.  (A car counts as on the roadway from half its height up; one
  // drawn at the roadway's height that does not count so is hidden like the rest.)
  scene.seen = 0;
  for (let rot = 0; rot < 4; rot++) {
    const view = new Scene(city, assets, 3, rot, {});
    const [sx, sy] = view.tileToScreen(x + 6, y + 10);
    const W = 640;
    const surf = new Surface(W, W, Math.round(sx) - W / 2, Math.round(sy) - W / 2);
    surf.own = new Int32Array(W * W);
    const visible = view.render(surf);
    const lane = visible.find((v) => v.item.tile && same2(v.item.tile, [x + 10, y + 10]));
    const foot = visible.find((v) => v.item.tile && same2(v.item.tile, [x + 7, y + 9]));
    must(
      lane && lane.item.raised && lane.item.deck === DECK && !lane.item.flat,
      'a lane does not stand up in the picture',
    );
    must(
      foot && foot.item.flat && foot.item.deck > 0 && foot.item.deck < DECK / 2,
      "an on-ramp's first piece carries its roadway " + (foot ? foot.item.deck : 'nowhere'),
    );
    const shown = (mx, my, up, high) => {
      const ground = city.landAt(Math.floor(mx), Math.floor(my));
      const [px, py, u, v] = view.point(mx, my, ground + up);
      const mover = {
        sprite: SQUARE,
        x: Math.round(px - SQUARE.ox),
        y: Math.round(py - SQUARE.oy),
        gx: Math.round(px),
        gy: Math.round(py),
        u,
        v,
        a: 256,
        skip: null,
        high,
      };
      const picture = surf.px.slice();
      paintMovers(picture, W, W, surf.ox, surf.oy, surf.own, W, W, surf.ox, surf.oy, visible, [
        mover,
      ]);
      let changed = 0;
      for (let i = 0; i < picture.length; i++) {
        changed += picture[i] !== surf.px[i] ? 1 : 0;
      }
      return changed;
    };
    const all = SQUARE.w * SQUARE.h;
    const depth = (mx, my) => {
      const at = view.point(mx, my, 0);
      return at[2] + at[3];
    };
    // a quarter of a tile outside either edge of the highway: one is behind it, one in front
    const sides = [
      [x + 6.5, y + 9.75],
      [x + 6.5, y + 12.25],
    ].sort((a, b) => depth(...a) - depth(...b));
    const got = {
      under: shown(x + 6.5, y + 11, 0, false),
      riding: shown(x + 6.5, y + 11, DECK, true),
      low: shown(x + 6.5, y + 10.5, DECK, false),
      behind: shown(...sides[0], 0, false),
      front: shown(...sides[1], 0, false),
    };
    must(
      got.under === 0 &&
        got.riding === all &&
        got.low === 0 &&
        got.behind === 0 &&
        got.front === all,
      'turned ' + rot + ', of the ' + all + ' pixels of a car there show ' + JSON.stringify(got),
    );
    scene.seen++;
  }

  // A big park on either side of a highway, from all four sides: the park behind does not hide the
  // roadway beside it, and no ground is drawn over either park.  (A building of several tiles used
  // to be drawn with the row of its front corner, after the lanes beside its far half.)
  scene.parks = 0;
  {
    const [other, px, py] = fresh();
    const town = other.city;
    good(other.layHighway(other.highwayLine(px + 2, py + 10, px + 20, py + 10)), 'a highway');
    const park = other.parkMenu().find((item) => item.fam === BIG_PARK);
    must(park && other.footprint(park, px, py).length === 9, 'the big park is not 3 by 3');
    const corners = [
      [px + 8, py + 7],
      [px + 8, py + 12],
    ];
    for (const corner of corners) {
      must(other.build(park, ...corner) === null, 'a big park beside the highway was refused');
    }
    for (let rot = 0; rot < 4; rot++) {
      const view = new Scene(town, assets, 3, rot, {});
      const [sx, sy] = view.tileToScreen(px + 9, py + 10);
      const W = 640;
      const surf = new Surface(W, W, Math.round(sx) - W / 2, Math.round(sy) - W / 2);
      surf.own = new Int32Array(W * W);
      const visible = view.render(surf);
      // what the picture shows in the middle of a tile, at a height above its ground
      const owner = (tx, ty, up) => {
        const [qx, qy] = view.point(tx + 0.5, ty + 0.5, town.landAt(tx, ty) + up);
        const tag = surf.own[(Math.round(qy) - surf.oy) * W + Math.round(qx) - surf.ox];
        return tag > 0 ? visible[tag - 1].item : null;
      };
      for (let tx = px + 6; tx <= px + 12; tx++) {
        for (const ty of [py + 10, py + 11]) {
          const item = owner(tx, ty, DECK);
          must(
            item && item.tile && same2(item.tile, [tx, ty]),
            `turned ${rot}, the roadway at ${tx - px},${ty - py} shows ${item ? item.name : 'the ground'}`,
          );
        }
      }
      for (const corner of corners) {
        for (const [tx, ty] of other.footprint(park, ...corner)) {
          must(owner(tx, ty, 0), `turned ${rot}, the ground shows through a park`);
        }
      }
      scene.parks++;
    }
  }

  // the bulldozer: along what passes under, along the highway, on one tile of an on-ramp
  const stroke = (x0, y0, x1, y1) => editor.lineTiles(x0, y0, x1, y1).tiles;
  must(editor.bulldoze(stroke(x + 17, y + 8, x + 17, y + 13)) > 0, 'nothing bulldozed');
  must(
    pieces(x + 17, y + 9, x + 17, y + 12) === '- 3acb.2 3acb.0 -',
    'with the railway gone the lanes are ' + pieces(x + 17, y + 9, x + 17, y + 12),
  );
  must(
    editor.bulldoze([
      ...stroke(x + 14, y + 10, x + 16, y + 10),
      ...stroke(x + 14, y + 11, x + 16, y + 11),
    ]) > 0,
    'nothing bulldozed',
  );
  must(
    !editor.highwayAt(x + 15, y + 10) &&
      !editor.highwayAt(x + 14, y + 11) &&
      editor.passesUnder(editor.pieceAt(x + 15, y + 10)).kind === 'power' &&
      editor.joins('power', x + 15, y + 10, 1) &&
      editor.joins('power', x + 15, y + 11, 3),
    'with the highway gone the power line is ' + pieces(x + 15, y + 10, x + 15, y + 11),
  );
  must(
    editor.bulldozeCost([[x + 8, y + 9]]) === 3 * 5 && editor.bulldoze([[x + 8, y + 9]]) === 3,
    'the bulldozer did not take the on-ramp whole',
  );
  must(
    pieces(x + 7, y + 9, x + 9, y + 9) === '- - -' &&
      RAMP_ROADS.slice(0, 2).includes(editor.pieceAt(x + 6, y + 9).id),
    'with one ramp gone the road at its foot is ' + pieces(x + 6, y + 9, x + 9, y + 9),
  );
  // one tile of a plain lane: the bulldozer takes the highway across, both lanes, as the game's
  // Collapse groups have it, and nothing along
  must(
    editor.bulldozeCost([[x + 11, y + 10]]) === 2 * 5 && editor.bulldoze([[x + 11, y + 10]]) === 2,
    'the bulldozer did not take both lanes across',
  );
  must(
    pieces(x + 11, y + 10, x + 11, y + 11) === '- -' &&
      !!editor.highwayAt(x + 10, y + 10) &&
      !!editor.highwayAt(x + 10, y + 11) &&
      !!editor.highwayAt(x + 12, y + 10) &&
      !!editor.highwayAt(x + 12, y + 11),
    'a tile of lane took ' + pieces(x + 10, y + 10, x + 12, y + 11),
  );
  // the lane beside an on-ramp: the lanes go, the ramp stays, as the game's does
  const ramp = editor.rampAt(x + 23, y + 9);
  const side = ramp.tiles[1];
  must(editor.bulldoze([[side[0] + ramp.side[0], side[1] + ramp.side[1]]]) === 2, 'no lanes went');
  must(
    !editor.highwayAt(side[0] + ramp.side[0], side[1] + ramp.side[1]) &&
      ramp.tiles.every(([tx, ty], i) => {
        const piece = editor.pieceAt(tx, ty);
        return piece && piece.id === ramp.id - 4 * i;
      }),
    'with its lane gone the on-ramp is ' + pieces(x + 22, y + 9, x + 26, y + 11),
  );
  console.log(
    'the bulldozer on a lane takes both lanes across; an on-ramp stays when its lane goes',
  );
  let undone = 0;
  while (editor.undo()) {
    undone++;
  }
  must(same(city.serialize(), before), 'after ' + undone + ' undos Farmsville is not what it was');

  // where two highways cross, the on-ramp tool builds each corner of the interchange
  const [crossed, cx, cy] = fresh();
  good(crossed.layHighway(crossed.highwayLine(cx + 2, cy + 14, cx + 27, cy + 14)), 'a highway');
  good(
    crossed.layHighway(crossed.highwayLine(cx + 14, cy + 2, cx + 14, cy + 27)),
    'a highway across',
  );
  const corners = [
    [cx + 13, cy + 13, '3b17.2'],
    [cx + 16, cy + 13, '3b18.2'],
    [cx + 13, cy + 16, '3b18.0'],
    [cx + 16, cy + 16, '3b17.0'],
  ];
  must(
    corners.every(([tx, ty]) => !crossed.pieceAt(tx, ty)),
    'the corners of a bare crossing are not empty',
  );
  funds = crossed.city.funds;
  for (const [tx, ty, want] of corners) {
    good(crossed.layRamp(tx, ty), 'the corner of the interchange');
    must(hex(crossed.pieceAt(tx, ty)) === want, 'the corner is ' + hex(crossed.pieceAt(tx, ty)));
  }
  must(
    funds - crossed.city.funds === 4 * PRICE.ramp,
    'four corners cost ' + (funds - crossed.city.funds),
  );
  const made = crossed.city.nets[0].filter((piece) => HIGHWAY_CREATED.has(piece.id)).length;
  scene.interchange = made;
  must(
    made >= 8 &&
      crossed.city.nets[0].every((p) => !crossed.isHighway(p.id) || stands(crossed, p.x, p.y)),
    'the interchange has ' + made + ' pieces round its corners',
  );
}

console.log(
  "the game's highways: files",
  game.files,
  '| tiles',
  game.tiles,
  '| not as the rules give them',
  game.differ,
  '| crossings',
  game.over,
  'turned as the lane',
  game.overTurned,
  '| lanes on a slope',
  game.slopes,
  'the piece for it',
  game.slopeFit,
  '| on-ramps',
  game.ramps,
  'as the notes say',
  game.rampFit,
  '| roads at their feet',
  game.feet,
  'of them the pieces for a road beside a ramp',
  game.rampRoads,
  '| bridges',
  game.bridges,
  'lanes',
  game.bridgeLanes,
  'as the tables give them',
  game.laneFit,
  '| tunnel mouths',
  game.mouths,
  '| connection tiles',
  game.links,
  'in pairs',
  game.linkPairs,
);
console.log(
  'the tool drawn over a stretch that is there:',
  game.again,
  '| for nothing',
  game.againFree,
  '| changing nothing',
  game.againSame,
);
console.log(
  'lines drawn',
  tally.lines,
  '| can be laid',
  tally.ok,
  JSON.stringify(tally.sorts),
  '| laid, checked, bulldozed and undone',
  tally.laid,
  '| refused',
  JSON.stringify(tally.refused),
);
console.log(
  'tunnels: lines drawn',
  tally.tunnelLines,
  '| offered',
  tally.offered,
  '| planned',
  tally.tunnelPlanned,
  '(the longest hides ' + Math.max(...tally.longest) + ' tiles a lane)',
  '| refused',
  JSON.stringify(tally.tunnelRefused),
  '| laid, checked, bulldozed and undone',
  tally.tunnelLaid,
);
console.log('lines from the edges', tally.edgeLines, '| connected and undone', tally.linked);
console.log(
  'Farmsville: on-ramps',
  scene.ramps,
  '| a trip by',
  scene.trip,
  '| pieces the rules laid round an interchange',
  scene.interchange,
  '| sides the crossing was looked at from',
  scene.seen,
  '| sides two parks beside a highway were looked at from',
  scene.parks,
);
console.log('files', files.length, '| bad', JSON.stringify(bad));
must(game.files === 18 && game.tiles === 27740, "the game's highways: " + JSON.stringify(game));
must(game.differ <= 331, 'tiles the rules give differently: ' + game.differ);
must(
  game.over === 1894 &&
    game.overTurned === game.over &&
    game.slopes === 382 &&
    game.slopeFit === game.slopes &&
    game.ramps === 1158 &&
    game.rampFit === game.ramps &&
    game.bridges === 59 &&
    game.laneFit === 2 * game.bridges &&
    game.mouths === 0 &&
    game.links === 137 &&
    game.linkPairs === 136,
  "the game's highways: " + JSON.stringify(game),
);
must(
  game.again === 329 && game.againFree === game.again && game.againSame >= 283,
  'the tool drawn over a stretch that is there: ' + JSON.stringify(game),
);
// (fewer tunnels are planned since the ground round a highway is eased as the game eases it, which
// reaches what is built nearby more often: 2,150 of 2,257)
must(
  tally.ok > 120000 &&
    ['level', 'reshaped', 'slope', 'diagonal', 'bridge', 'over'].every(
      (sort) => tally.sorts[sort],
    ) &&
    tally.laid > 900 &&
    tally.tunnelPlanned > 2100 &&
    tally.tunnelLaid >= 75 &&
    tally.linked > 400,
  'lines laid: ' + JSON.stringify(tally),
);
if (bad.length) {
  process.exit(1);
}
