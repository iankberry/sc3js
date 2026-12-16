// Build mode's highway tunnels: a highway drawn to a stop on ground that rises steeply ahead of it
// is offered a tunnel, as a road is (./tunnels.js).  This follows the game's routine for highways
// (SIMNTWRK.DLL 0x1001ca1a) step for step; docs/systems/HIGHWAY-NOTES.md has it.  No bundled city has a
// highway tunnel, so nothing here could be checked against a saved one.
import {
  HIGHWAY_MOUTH,
  HIGHWAY_TUNNEL_IDS,
  HIGHWAY_TUNNEL_LEAST,
  HIGHWAY_TUNNEL_RISE,
} from './highway-tables.js';
import { DIRS, NET_HI, TUNNEL_PRICE } from './tables.js';

// Why a tunnel the game would offer cannot be bored.
export const HIGHWAY_DAMAGE =
  'a tunnel cannot be bored here: shaping its mouth would disturb what is built there';
const HIGHWAY_DROWNED = 'a tunnel cannot be bored here: its mouth would lie under water';
const HIGHWAY_IN_WAY = 'a tunnel cannot be bored here: something stands where its mouth would be';

// Methods of Editor (see ./editor.js).
export const highwayTunnelEditing = {
  // ----- highway tunnels -----
  // The tunnel the game would offer for a highway line from highwayLine(), or null.  As the game
  // does it: the line runs straight; across its last tile and across the tile after it the ground
  // rises steeply (twice the rise at the outer corner of the lower lane plus the rise at the corner
  // between the lanes comes to more than 6, both times); and from five corner rows on, the first
  // row with a corner less than 8 above the lowest corner behind the last tile is where the tunnel
  // comes out.  Each mouth is two tiles deep, `count` tiles lie hidden between them in each lane,
  // and the price is the game's for a tile of tunnel for each of those in both lanes.
  // Returns { way, step, count, lo, cost, row, tile }: row(r) gives the three corners across both
  // lanes r rows on from the back of the line's last tiles, and tile(t) the two tiles t steps on
  // from them (0 and 1 the near mouth, count + 2 and count + 3 the far one, count + 4 beyond it).
  highwayTunnelOffer(line) {
    const { city, N } = this;
    const half = line.tiles.length / 2;
    if (line.alongX === null || half < 2) {
      return null;
    }
    const lanes = [line.tiles.slice(0, half), line.tiles.slice(half)];
    const cross = ([x, y]) => (line.alongX ? y : x);
    if (cross(lanes[0][0]) > cross(lanes[1][0])) {
      lanes.reverse();
    }
    const last = lanes.map((lane) => lane[half - 1]);
    const dx = last[0][0] - lanes[0][half - 2][0];
    const dy = last[0][1] - lanes[0][half - 2][1];
    const way = DIRS.findIndex((d) => d[0] === dx && d[1] === dy);
    if (way < 0) {
      return null;
    }
    const [x, y] = last[0];
    // the corner row at the back of the last tiles, and the step from row to row
    const bx = dx < 0 ? x + 1 : x;
    const by = dy < 0 ? y + 1 : y;
    const row = (r) =>
      [0, 1, 2].map((i) => [bx + r * dx + i * Math.abs(dy), by + r * dy + i * Math.abs(dx)]);
    const onMap = (r) => row(r).every(([cx, cy]) => cx >= 0 && cy >= 0 && cx <= N && cy <= N);
    const heights = (r) => row(r).map(([cx, cy]) => city.landAt(cx, cy));
    if (!onMap(-1) || !onMap(2)) {
      return null;
    }
    const steep = (r) => {
      const from = heights(r);
      const to = heights(r + 1);
      return 2 * (to[0] - from[0]) + (to[1] - from[1]) > 6;
    };
    if (!steep(0) || !steep(1)) {
      return null;
    }
    const lo = Math.min(...heights(0));
    let far = 2 + HIGHWAY_TUNNEL_LEAST;
    while (onMap(far) && Math.min(...heights(far)) >= lo + 2 * HIGHWAY_TUNNEL_RISE) {
      far++;
    }
    if (!onMap(far + 3)) {
      return null;
    }
    const count = far - 2;
    return {
      way,
      step: [dx, dy],
      count,
      lo,
      row,
      tile: (t) => last.map(([tx, ty]) => [tx + t * dx, ty + t * dy]),
      cost: this.priced ? 2 * count * this.placing(TUNNEL_PRICE) : null,
    };
  },

  // Works out a highway line with the tunnel the game would offer for it, or returns null where it
  // would offer none.  The ground is shaped as the game shapes it: level at the tunnel's height
  // behind the near mouth, 4 above it between the mouth's two tiles and 8 above it at the hill;
  // the same the other way round at the far mouth, with the tile beyond it level, where the highway
  // goes on for one tile.  Nothing over the tunnel is touched.  Returns what planHighway returns,
  // with `tunnel` (the offer).  It is refused where the ground to be shaped holds anything built
  // other than this highway's own lanes, and where a mouth would lie under water.
  planHighwayTunnel(line) {
    const offer = !this.notYet('highway') && this.highwayTunnelOffer(line);
    if (!offer) {
      return null;
    }
    const { N, city } = this;
    const { way, count, lo, row, tile } = offer;
    const back = (way + 2) & 3;
    const bad = [];
    const land = new Map();
    const fail = () => ({
      ok: false,
      bad,
      set: new Map(),
      land: [],
      tunnel: offer,
      cost: null,
      why: bad[0][2],
    });
    const mouths = [0, 1, count + 2, count + 3].map(tile);
    const beyond = tile(count + 4);
    const own = new Set([...line.tiles, ...mouths.flat(), ...beyond].map(([x, y]) => y * N + x));
    const tables = this.highwayData();
    const ownLane = (x, y) => {
      const piece = this.highwayAt(x, y);
      return !!piece && !tables.tool.has(piece.id) && !tables.over.has(piece.id);
    };
    for (const [x, y] of [...mouths.flat(), ...beyond]) {
      if (!this.inside(x, y) || this.buildingAt(x, y) || (this.pieceAt(x, y) && !ownLane(x, y))) {
        bad.push([x, y, this.buildingAt(x, y) ? 'a building is in the way' : HIGHWAY_IN_WAY]);
      }
    }
    if (bad.length) {
      return fail();
    }
    const rise = HIGHWAY_TUNNEL_RISE;
    const shape = [
      [-1, lo],
      [0, lo],
      [1, lo + rise],
      [2, lo + 2 * rise],
      [count + 2, lo + 2 * rise],
      [count + 3, lo + rise],
      [count + 4, lo],
      [count + 5, lo],
    ];
    for (const [r, h] of shape) {
      for (const [cx, cy] of row(r)) {
        if (h !== city.landAt(cx, cy)) {
          land.set(city.landIndex(cx, cy), h);
        }
      }
    }
    const movable = (x, y) =>
      !this.inside(x, y) ||
      (!this.buildingAt(x, y) &&
        !this.pipeAt(x, y) &&
        !this.subwayAt(x, y) &&
        (!this.pieceAt(x, y) || (own.has(y * N + x) && ownLane(x, y))));
    const across = N + 1;
    for (const [i, h] of land) {
      const cy = i % across;
      const cx = N - (i - cy) / across;
      const held = [
        [0, 0],
        [-1, 0],
        [0, -1],
        [-1, -1],
      ].find(([dx, dy]) => !movable(cx + dx, cy + dy));
      if (held) {
        bad.push([cx + held[0], cy + held[1], HIGHWAY_DAMAGE]);
      } else if (city.landAt(cx, cy) > city.waterAt(cx, cy) && h <= city.waterAt(cx, cy)) {
        bad.push([Math.min(cx, N - 1), Math.min(cy, N - 1), HIGHWAY_DROWNED]);
      }
    }
    if (bad.length) {
      return fail();
    }
    // the mouths as the game records them: the outer tile a plain record at the tunnel's height,
    // the inner one 4 higher with the way to the other mouth and its distance
    const fixed = new Map();
    const mouthHi = (toward) => NET_HI | ((count + 1) << 3) | (toward << 1) | 1;
    [
      [0, 1, way],
      [count + 3, count + 2, back],
    ].forEach(([outer, inner, toward]) => {
      const pieces = HIGHWAY_MOUTH[toward];
      const rot = toward >= 2 ? 2 : 0;
      [pieces.low, pieces.high].forEach((ids, side) => {
        const [ox, oy] = tile(outer)[side];
        const [ix, iy] = tile(inner)[side];
        fixed.set(oy * N + ox, { id: ids[0], rot, z: lo });
        fixed.set(iy * N + ix, { id: ids[1], rot, z: lo + rise, hi: mouthHi(toward) });
      });
    });
    const half = line.tiles.length / 2;
    const lanes = [line.tiles.slice(0, half), line.tiles.slice(half)];
    const rest = {
      tiles: lanes.flatMap((lane) => {
        const [lx, ly] = lane[half - 1];
        return [...lane.slice(0, -1), beyond.find(([qx, qy]) => qx === lx || qy === ly)];
      }),
      alongX: line.alongX,
      diagonal: false,
    };
    const inner = this.onGradedLand(land, () => this.planHighway(rest, fixed));
    for (const [i, h] of inner.land || []) {
      if (h !== city.land[i]) {
        land.set(i, h);
      } else {
        land.delete(i);
      }
    }
    const cost = this.priced ? (inner.cost || 0) + offer.cost : null;
    const broke = !inner.bad.length && !this.afford(cost);
    return {
      ok: !inner.bad.length && !broke,
      bad: inner.bad,
      set: inner.set,
      land: [...land],
      tunnel: offer,
      cost,
      why: inner.bad.length ? inner.bad[0][2] : broke ? this.short(cost) : '',
    };
  },

  // Lays a highway line with the tunnel the game would offer for it.  Returns the plan (null where
  // there is no tunnel to offer); nothing changes unless plan.ok.
  layHighwayTunnel(line) {
    const plan = this.planHighwayTunnel(line);
    if (plan && plan.ok) {
      this.begin();
      this.applyNet(plan);
      this.pay(plan.cost);
    }
    return plan;
  },

  // What a piece of a highway tunnel's mouth is: { way (into the hill), side (0 = the lane on the
  // side of lower y or x), inner }, or null for any other piece.
  highwayMouth(piece) {
    if (!piece || !HIGHWAY_TUNNEL_IDS.has(piece.id)) {
      return null;
    }
    const rot = piece.pos >>> 30;
    for (let way = 0; way < 4; way++) {
      if ((way >= 2 ? 2 : 0) !== rot) {
        continue;
      }
      for (const [side, ids] of [HIGHWAY_MOUTH[way].low, HIGHWAY_MOUTH[way].high].entries()) {
        if (ids.includes(piece.id)) {
          return { way, side, inner: ids[1] === piece.id };
        }
      }
    }
    return null;
  },

  // The inner tile of a highway tunnel's far mouth, in the same lane, from the inner tile of its
  // near one at (x, y): where the game's record says, or failing that the first inner piece
  // straight on under the hill that faces this one.  Null if there is none.
  highwayFarMouth(x, y) {
    const piece = this.pieceAt(x, y);
    const mouth = this.highwayMouth(piece);
    if (!mouth || !mouth.inner) {
      return null;
    }
    const [dx, dy] = DIRS[mouth.way];
    const faces = (steps) => {
      const other = this.highwayMouth(this.pieceAt(x + steps * dx, y + steps * dy));
      return !!other && other.inner && other.way === ((mouth.way + 2) & 3);
    };
    const told = piece.hi & 1 ? (piece.hi & 0xfff) >> 3 : 0;
    if (told && faces(told)) {
      return [x + told * dx, y + told * dy];
    }
    for (let steps = HIGHWAY_TUNNEL_LEAST + 1; steps < this.N; steps++) {
      if (faces(steps)) {
        return [x + steps * dx, y + steps * dy];
      }
    }
    return null;
  },

  // Every tile of the mouths of the highway tunnel a tile belongs to: both lanes, both ends, two
  // deep (null if it holds no piece of one).
  highwayTunnelAt(x, y) {
    const mouth = this.highwayMouth(this.pieceAt(x, y));
    if (!mouth) {
      return null;
    }
    const [dx, dy] = DIRS[mouth.way];
    // the inner tile of the lane on the lower side at this end
    const sideways = mouth.side ? -1 : 0;
    const ix = x + (mouth.inner ? 0 : dx) + sideways * Math.abs(dy);
    const iy = y + (mouth.inner ? 0 : dy) + sideways * Math.abs(dx);
    const out = [];
    const end = (ex, ey, sx, sy) => {
      for (const depth of [0, 1]) {
        if (this.highwayMouth(this.pieceAt(ex - depth * sx, ey - depth * sy))) {
          out.push([ex - depth * sx, ey - depth * sy]);
        }
      }
    };
    for (const lane of [0, 1]) {
      const lx = ix + lane * Math.abs(dy);
      const ly = iy + lane * Math.abs(dx);
      end(lx, ly, dx, dy);
      const far = this.highwayFarMouth(lx, ly);
      if (far) {
        end(far[0], far[1], -dx, -dy);
      }
    }
    return out.length ? out : [[x, y]];
  },
};
