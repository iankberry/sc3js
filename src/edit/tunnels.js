// Build mode's tunnels: a road or rail line drawn to a stop on ground that rises steeply ahead of
// it is offered a tunnel under the hill, as in the game.  docs/systems/TUNNEL-NOTES.md has the game's own
// routine (SIMNTWRK.DLL 0x1001c102), which this follows step for step, the 36 tunnel mouths of the
// bundled cities it was checked against, and what is an estimate.
import {
  BRIDGES,
  BRIDGE_LEAST_LINE,
  DIRS,
  NET_HI,
  TUNNELS,
  TUNNEL_LEAST,
  TUNNEL_PIECE,
  TUNNEL_PRICE,
  TUNNEL_RISE,
} from './tables.js';

// Why a tunnel the game would offer cannot be bored.
export const TUNNEL_DAMAGE =
  'a tunnel cannot be bored here: shaping its mouth would disturb what is built there';
const NO_ROOM = 'a tunnel cannot be bored here: there is no room beyond its far mouth';
const DROWNED = 'a tunnel cannot be bored here: its mouth would lie under water';
const CUTS = 'a tunnel cannot be bored here: its mouth would cut a line that runs on up the hill';

// The two corners of a tile's edge toward one of the four ways (0 = x-1, 1 = y-1, 2 = x+1,
// 3 = y+1).
const edgeCorners = (x, y, way) =>
  [
    [
      [x, y],
      [x, y + 1],
    ],
    [
      [x, y],
      [x + 1, y],
    ],
    [
      [x + 1, y],
      [x + 1, y + 1],
    ],
    [
      [x, y + 1],
      [x + 1, y + 1],
    ],
  ][way];

// What a mouth's record carries above its piece number: the game keeps there which way the tunnel
// runs from the mouth and how far off the other mouth is (bit 0 set, the way in bits 1 and 2, the
// distance from bit 3; all 36 mouths in the bundled cities).
const mouthHi = (way, count) => NET_HI | (count << 3) | (way << 1) | 1;

// Methods of Editor (see ./editor.js).
export const tunnelEditing = {
  // ----- tunnels -----
  // The tunnel the game would offer for a line of `kind` along `tiles`, or null.  As the game
  // does it (it is handed the line's first, last and second-last tiles, SIMNTWRK.DLL 0x10014fa3,
  // so a diagonal line is offered one as well): the line's last step runs straight along x or y,
  // as every step of a diagonal does; on its last tile the two corners
  // ahead stand at least 4 above the two behind, added together; and from two tiles further on the
  // first tile with a corner less than 4 above the last tile's lowest corner is where the tunnel
  // comes out, three tiles on at the nearest.  The far mouth is `count` tiles from the near one,
  // `under` tiles lie between them, and the price is the game's for each of those.
  // Returns { kind, way, step, mouth, far, beyond, count, under, lo, cost }: `way` is the step's
  // number in DIRS, `beyond` the tile after the far mouth, `lo` the height the tunnel runs at.
  tunnelOffer(kind, tiles) {
    const { city } = this;
    const n = tiles.length;
    if (!TUNNELS[kind] || n < 2) {
      return null;
    }
    const [x, y] = tiles[n - 1];
    const dx = x - tiles[n - 2][0];
    const dy = y - tiles[n - 2][1];
    const way = DIRS.findIndex((d) => d[0] === dx && d[1] === dy);
    if (way < 0 || !this.inside(x, y)) {
      return null;
    }
    const sum = (corners) => corners.reduce((total, [cx, cy]) => total + city.landAt(cx, cy), 0);
    const rise = sum(edgeCorners(x, y, way)) - sum(edgeCorners(x, y, (way + 2) & 3));
    if (rise < TUNNEL_RISE) {
      return null;
    }
    const lo = Math.min(...this.corners(x, y));
    let count = 1;
    let fx = x + dx;
    let fy = y + dy;
    do {
      fx += dx;
      fy += dy;
      if (!this.inside(fx, fy)) {
        return null;
      }
      count++;
    } while (Math.min(...this.corners(fx, fy)) >= lo + TUNNEL_RISE);
    if (count < TUNNEL_LEAST) {
      return null;
    }
    return {
      kind,
      way,
      step: [dx, dy],
      mouth: [x, y],
      far: [fx, fy],
      beyond: [fx + dx, fy + dy],
      count,
      under: count - 1,
      lo,
      cost: this.priced ? (count - 1) * this.placing(TUNNEL_PRICE) : null,
    };
  },

  // Works out the line with the tunnel the game would offer for it, or returns null where it
  // would offer none.  The ground is shaped as the game shapes it: the near mouth's tile rises
  // from the tunnel's level at the edge the line comes in by to 4 above it at the edge toward the
  // hill, the far mouth's tile the same the other way round, and the tile beyond the far mouth is
  // brought level, where the line goes on for one tile.  Nothing over the tunnel is touched.  The
  // rest of the line is planned as usual on that ground.
  // Returns what planNet returns, with `land` (the corners that change, as [index into city.land,
  // height]) and `tunnel` (the offer).  It is refused where the ground to be shaped holds
  // anything built other than this line's own plain pieces (the game: "Tunnel construction was
  // discontinued due to possible damage to above ground structures"), where a mouth would lie
  // under water or cut a line of its own kind that runs on up the hill, and where the far mouth
  // has no tile beyond it.
  planTunnel(kind, tiles, alongX) {
    const offer = this.tunnelOffer(kind, tiles);
    if (!offer) {
      return null;
    }
    const { N, city } = this;
    const { way, step, mouth, far, beyond, lo } = offer;
    const back = (way + 2) & 3;
    const bad = [];
    const land = new Map();
    const put = (cx, cy, h) => {
      if (h !== city.landAt(cx, cy)) {
        land.set(city.landIndex(cx, cy), h);
      }
    };
    // the tiles this plan lays on, whose own plain pieces may have the ground moved under them
    const own = new Set(tiles.map(([x, y]) => y * N + x));
    own.add(far[1] * N + far[0]);
    own.add(beyond[1] * N + beyond[0]);
    const plainOwn = (x, y) => {
      const piece = this.pieceAt(x, y);
      const kinds = piece ? this.kindsOf(piece.id) : [];
      return !!piece && this.simple.has(piece.id) && kinds.length === 1 && kinds[0] === kind;
    };
    const movable = (x, y) =>
      !this.inside(x, y) ||
      (!this.buildingAt(x, y) &&
        !this.pipeAt(x, y) &&
        (!this.pieceAt(x, y) || (own.has(y * N + x) && plainOwn(x, y))));
    if (!this.inside(beyond[0], beyond[1])) {
      bad.push([far[0], far[1], NO_ROOM]);
    }
    // the mouths: dry, and empty or the end of this network's own line, which must not run on up
    // the hill from there (the mouth would cut it in two)
    for (const [tile, hill] of [
      [mouth, way],
      [far, back],
    ]) {
      const [x, y] = tile;
      const sideways = [(way + 1) & 3, (way + 3) & 3].some((d) => this.joins(kind, x, y, d));
      const why = this.buildingAt(x, y)
        ? 'a building is in the way'
        : this.wet(x, y)
          ? DROWNED
          : this.pieceAt(x, y) && !plainOwn(x, y)
            ? 'cannot cross this piece'
            : sideways
              ? 'a tunnel cannot start at a junction'
              : this.joins(kind, x, y, hill)
                ? CUTS
                : null;
      if (why) {
        bad.push([x, y, why]);
      }
    }
    // the tile the line reaches the near mouth from: a piece there that is left as it is has to
    // join the mouth
    const [px, py] = tiles[tiles.length - 2];
    const reach = this.pieceAt(px, py);
    if (reach && !this.simple.has(reach.id) && !this.joins(kind, px, py, way)) {
      bad.push([px, py, 'cannot cross this piece']);
    }
    if (bad.length) {
      return {
        ok: false,
        bad,
        set: new Map(),
        land: [],
        tunnel: offer,
        cost: null,
        why: bad[0][2],
      };
    }
    // the ground: both mouths rise from the tunnel's level to 4 above it toward the hill, and the
    // tile beyond the far mouth is level
    for (const [cx, cy] of edgeCorners(mouth[0], mouth[1], back)) {
      put(cx, cy, lo);
    }
    for (const [cx, cy] of edgeCorners(mouth[0], mouth[1], way)) {
      put(cx, cy, lo + TUNNEL_RISE);
    }
    for (const [cx, cy] of edgeCorners(far[0], far[1], back)) {
      put(cx, cy, lo + TUNNEL_RISE);
    }
    for (const [cx, cy] of edgeCorners(far[0], far[1], way)) {
      put(cx, cy, lo);
    }
    for (const [cx, cy] of edgeCorners(beyond[0], beyond[1], way)) {
      put(cx, cy, lo);
    }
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
      const tile = [mouth, far, beyond].find(
        ([x, y]) => cx >= x && cx <= x + 1 && cy >= y && cy <= y + 1,
      );
      if (held) {
        bad.push([tile[0], tile[1], TUNNEL_DAMAGE]);
      } else if (city.landAt(cx, cy) > city.waterAt(cx, cy) && h <= city.waterAt(cx, cy)) {
        bad.push([tile[0], tile[1], DROWNED]);
      }
    }
    if (bad.length) {
      return {
        ok: false,
        bad,
        set: new Map(),
        land: [],
        tunnel: offer,
        cost: null,
        why: bad[0][2],
      };
    }
    // the mouths as the game records them, and the rest of the line on the new ground: the tiles
    // drawn before the near mouth, and the one beyond the far mouth
    const id = TUNNELS[kind].mouth[step[0] ? 0 : 1];
    const fixed = new Map([
      [
        mouth[1] * N + mouth[0],
        { id, rot: way >= 2 ? 2 : 0, z: lo, hi: mouthHi(way, offer.count) },
      ],
      [far[1] * N + far[0], { id, rot: way >= 2 ? 0 : 2, z: lo, hi: mouthHi(back, offer.count) }],
    ]);
    // A line that crosses water on the way to the hill: the game's drag routine asks about the
    // bridge first and builds it (0x10014d9e), then offers the tunnel (0x10014fa3), so here the
    // rest of the line is planned with its bridge, around the mouths.
    const rest = [...tiles.slice(0, -1), beyond];
    const inner = this.onGradedLand(land, () =>
      BRIDGES[kind] &&
      alongX !== null &&
      tiles.length > BRIDGE_LEAST_LINE &&
      this.waterRuns(kind, rest, alongX).runs.length
        ? this.planBridge(kind, rest, alongX, fixed)
        : this.planNet(kind, rest, alongX, false, [], fixed),
    );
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
      // the line's own network beside it, reshaped and fitted again (planNet, refitOwn)
      refit: inner.refit || [],
      tunnel: offer,
      // the bridges on the way, and what they alone cost (planBridge)
      bridges: inner.bridges,
      bridgeCost: inner.bridgeCost,
      cost,
      why: inner.bad.length ? inner.bad[0][2] : broke ? this.short(cost) : '',
    };
  },

  // Lays a line with the tunnel the game would offer for it.  Returns the plan (null where there
  // is no tunnel to offer); nothing changes unless plan.ok.
  layTunnel(kind, tiles, alongX) {
    const plan = this.planTunnel(kind, tiles, alongX);
    if (plan && plan.ok) {
      this.begin();
      this.applyNet(plan);
      this.pay(plan.cost);
    }
    return plan;
  },

  // Both mouths of the tunnel a tile is a mouth of, this tile's first (one mouth alone if the
  // other is gone); null if the tile holds no mouth this editor knows.  The other mouth is where
  // the game's record says, or failing that the first one straight on under the hill that faces
  // this one.
  tunnelAt(x, y) {
    const piece = this.pieceAt(x, y);
    // a highway's: the inner tile of its mouth leads to the inner tile of the far one
    const highway = this.highwayMouth(piece);
    if (highway && highway.inner) {
      const far = this.highwayFarMouth(x, y);
      return far ? [[x, y], far] : [[x, y]];
    }
    const mouth = piece && TUNNEL_PIECE.get(piece.id);
    if (!mouth) {
      return null;
    }
    const turn = piece.pos >>> 30;
    // the hill lies toward higher x or y from a mouth turned 2
    const sign = turn === 2 ? 1 : -1;
    const [dx, dy] = mouth.axis === 'x' ? [sign, 0] : [0, sign];
    const faces = (steps) => {
      const other = this.pieceAt(x + steps * dx, y + steps * dy);
      return !!other && other.id === piece.id && other.pos >>> 30 === (turn ^ 2);
    };
    const told = piece.hi & 1 ? (piece.hi & 0xfff) >> 3 : 0;
    if (told && faces(told)) {
      return [
        [x, y],
        [x + told * dx, y + told * dy],
      ];
    }
    for (let steps = TUNNEL_LEAST - 1; steps < this.N; steps++) {
      if (faces(steps)) {
        return [
          [x, y],
          [x + steps * dx, y + steps * dy],
        ];
      }
    }
    return [[x, y]];
  },

  // the tiles with every tunnel they touch made whole: both mouths go together
  wholeTunnels(tiles) {
    const N = this.N;
    const seen = new Set(tiles.map(([x, y]) => y * N + x));
    const out = tiles.slice();
    for (const [x, y] of tiles) {
      for (const [mx, my] of this.tunnelAt(x, y) || []) {
        if (!seen.has(my * N + mx)) {
          seen.add(my * N + mx);
          out.push([mx, my]);
        }
      }
    }
    return out;
  },
};
