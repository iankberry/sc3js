// Build mode's highways: which tiles a drag covers, laying them over the ground and over the roads,
// railways and power lines they cross, and taking them away.  The pieces come from the game's own
// tables (./highway-rules.js); docs/systems/HIGHWAY-NOTES.md says what is the game's and what an estimate.
import { WHY_OVER } from './highway-rules.js';
import {
  HIGHWAY,
  HIGHWAY_BRIDGE_IDS,
  HIGHWAY_OVER,
  HIGHWAY_RAMP_IDS,
  HIGHWAY_TUNNEL_IDS,
  LANE_X,
  LANE_Y,
} from './highway-tables.js';
import { ALONG_X, ALONG_Y, AVENUE, NETS, POLE_X, POLE_Y } from './tables.js';

const HIGHWAY_UNEVEN = 'the ground is too uneven here for a highway';

// The groups of Collapse.txt (counted from 1) whose pieces the bulldozer takes across the highway:
// the lanes running along y and what goes with them, taken along x; those running along x, taken
// along y (SIMNTWRK.DLL 0x1001e11e).
const ACROSS_X = 16;
const ACROSS_Y = 17;

// Methods of Editor (see ./editor.js).
export const highwayEditing = {
  // ----- highways -----
  // The tiles a drag of the Highway tool covers from (x0, y0) to (x1, y1).  The pointer carries a
  // block of two tiles by two, the pointer's tile at its corner of lower x and y.  A drag along x
  // or y sweeps the block straight; one nearer 45 degrees steps it a tile along both at a time,
  // which gives the band three tiles across that the game's diagonal highway stands on.  Returns
  // { tiles, alongX, diagonal }: on a straight drag `tiles` lists one lane and then the other, each
  // from the start of the drag; alongX is null for a diagonal.
  highwayLine(x0, y0, x1, y1) {
    const pin = (v) => Math.max(0, Math.min(this.N - 2, v));
    [x0, y0, x1, y1] = [pin(x0), pin(y0), pin(x1), pin(y1)];
    const ax = Math.abs(x1 - x0);
    const ay = Math.abs(y1 - y0);
    const sx = Math.sign(x1 - x0) || 1;
    const sy = Math.sign(y1 - y0) || 1;
    const big = Math.max(ax, ay);
    const small = Math.min(ax, ay);
    if (small < 2 || small * 1000 < big * 414) {
      const alongX = ax >= ay;
      const tiles = [];
      for (const lane of [0, 1]) {
        // the block's far edge leads when the drag runs toward higher x or y
        for (let i = 0; i <= big + 1; i++) {
          const along = alongX ? (sx > 0 ? x0 + i : x0 + 1 - i) : sy > 0 ? y0 + i : y0 + 1 - i;
          tiles.push(alongX ? [along, y0 + lane] : [x0 + lane, along]);
        }
      }
      return { tiles, alongX, diagonal: false };
    }
    const steps = Math.round((ax + ay) / 2);
    const tiles = [];
    const seen = new Set();
    for (let i = 0; i <= steps; i++) {
      const bx = pin(x0 + i * sx);
      const by = pin(y0 + i * sy);
      for (const [dx, dy] of [
        [0, 0],
        [1, 0],
        [0, 1],
        [1, 1],
      ]) {
        const k = (by + dy) * this.N + bx + dx;
        if (!seen.has(k)) {
          seen.add(k);
          tiles.push([bx + dx, by + dy]);
        }
      }
    }
    return { tiles, alongX: null, diagonal: true };
  },

  // What a highway may pass over: a straight piece of road, railway or power line on level
  // ground.  Returns { kind, axis } for such a piece ('x' = it runs along x), or null.
  passesUnder(piece) {
    // An avenue is a road to a highway: the game's crossing table puts the highway's piece over a
    // road on it (SIMNTWRK.DLL 0x100167d4 reads 0x2bc4 as a road, table 0x100318ac), and its
    // highway predicates let the lanes over it (0x1001afc7, 0x1001b248).  It runs along x when
    // its turn is even (./curves.js).
    if (piece.id === AVENUE) {
      return { kind: 'road', axis: (piece.pos >>> 30) % 2 === 0 ? 'x' : 'y' };
    }
    const kinds = this.kindsOf(piece.id);
    if (kinds.length !== 1 || !HIGHWAY_OVER[kinds[0]] || this.isHighway(piece.id)) {
      return null;
    }
    const kind = kinds[0];
    const code = (piece.id << 8) | (piece.pos >>> 30);
    const final = this.assets.rules[NETS[kind].rules].final;
    return code === final.get(ALONG_X) || piece.id === POLE_X
      ? { kind, axis: 'x' }
      : code === final.get(ALONG_Y) || piece.id === POLE_Y
        ? { kind, axis: 'y' }
        : null;
  },

  // What a tile of highway costs for each tile of `tiles` that has none yet (null when nothing is
  // charged).
  highwayCost(tiles) {
    if (!this.priced) {
      return null;
    }
    const seen = new Set();
    for (const [x, y] of tiles) {
      if (this.inside(x, y) && !this.highwayAt(x, y)) {
        seen.add(y * this.N + x);
      }
    }
    return seen.size * this.placing(HIGHWAY.fam);
  },

  // Works out what laying a highway on a line from highwayLine() would do.  Returns what planNet
  // returns: { ok, bad, set, land, cost, why }.  The ground is reshaped as under a road: a straight
  // stretch may climb an even slope of 1 or 2 a tile, both lanes together; everything else (a
  // diagonal, a curve, an end, a crossing) stands on level ground.  A straight line that meets
  // water becomes a bridge (./highway-bridges.js).  `fixed` is for the bridge and the tunnel:
  // their pieces, already settled, as Map(tile index -> piece); `held` ([cx, cy]) are corners
  // behind a bridge's banks that stay as the bridge shaped them.
  planHighway(line, fixed = null, held = []) {
    const { N } = this;
    const fail = (bad) => ({
      ok: false,
      bad,
      set: new Map(),
      land: [],
      cost: null,
      why: bad[0][2],
    });
    if (!this.highwayData()) {
      return fail([[line.tiles[0][0], line.tiles[0][1], 'the highway tables were not found']]);
    }
    // the highway comes with its year (sim/advisers/inventions.js)
    const early = this.notYet('highway');
    if (early) {
      return fail(line.tiles.map(([x, y]) => [x, y, early]));
    }
    if (!fixed && line.alongX !== null && this.highwayWater(line).runs.length) {
      return this.planHighwayBridge(line);
    }
    const bad = [];
    const under = new Map();
    const settled = (x, y) => !!fixed && fixed.has(y * N + x);
    for (const [x, y] of line.tiles) {
      const old = this.pieceAt(x, y);
      if (!this.inside(x, y)) {
        bad.push([x, y, 'off the map']);
      } else if (settled(x, y)) {
        continue;
      } else if (this.buildingAt(x, y)) {
        bad.push([x, y, 'a building is in the way']);
      } else if (old && this.isHighway(old.id)) {
        if (HIGHWAY_RAMP_IDS.has(old.id)) {
          bad.push([x, y, 'an on-ramp is in the way']);
        }
      } else if (this.wet(x, y)) {
        bad.push([x, y, 'a highway bridge has to run straight, from dry land to dry land']);
      } else if (old) {
        const below = this.passesUnder(old);
        if (below) {
          under.set(y * N + x, below);
        } else {
          bad.push([x, y, WHY_OVER]);
        }
      }
    }
    if (bad.length) {
      return fail(bad);
    }
    const corners = new Set(held.map(([cx, cy]) => cy * (N + 1) + cx));
    for (const k of fixed ? fixed.keys() : []) {
      const x = k % N;
      const y = (k - x) / N;
      for (const [cx, cy] of [
        [x, y],
        [x + 1, y],
        [x + 1, y + 1],
        [x, y + 1],
      ]) {
        corners.add(cy * (N + 1) + cx);
      }
    }
    const skip = (x, y) =>
      settled(x, y) || !!this.pieceAt(x, y) || !!this.buildingAt(x, y) || this.wet(x, y);
    // Shape the ground, choose the pieces on it, and where a piece that needs level ground has
    // come out on a slope (an end, a curve, a tile the rules added beside the line) level that
    // tile too and choose again.
    const level = new Set();
    const beside = [];
    const lineKeys = new Set(line.tiles.map(([x, y]) => y * N + x));
    const half = line.alongX === null ? line.tiles.length : line.tiles.length / 2;
    let grade;
    let result;
    for (let attempt = 0; attempt < 4; attempt++) {
      const shaped = [...line.tiles.slice(0, half), ...beside, ...line.tiles.slice(half)];
      grade = shaped.length
        ? this.planGrade(shaped, line.alongX, skip, corners, (x, y) => level.has(y * N + x))
        : { land: new Map(), bad: [] };
      if (grade.bad.length) {
        return fail(grade.bad);
      }
      result = this.onGradedLand(grade.land, () =>
        this.settleHighway({
          add: line.tiles,
          fixed: fixed || undefined,
          under: new Set(under.keys()),
        }),
      );
      const more = result.flat.filter((k) => !level.has(k));
      if (!more.length) {
        break;
      }
      for (const k of more) {
        level.add(k);
        if (!lineKeys.has(k)) {
          beside.push([k % N, (k - (k % N)) / N]);
        }
      }
    }
    for (const k of result.flat) {
      bad.push([k % N, (k - (k % N)) / N, HIGHWAY_UNEVEN]);
    }
    bad.push(...result.bad);
    // the ground round what was reshaped is eased as the game eases it (CanPrepareForHighway runs
    // the same easing as the other lines, SIMDIRT.DLL 0x1000af40; ./grading.js easeCorners)
    let land = grade.land;
    if (!bad.length && land.size) {
      const eased = this.easeLand(land, [...line.tiles, ...beside]);
      land = eased.land;
      if (eased.why) {
        bad.push(...line.tiles.map(([x, y]) => [x, y, eased.why]));
      }
    }
    // what passes under has to run across the lane
    for (const [k, below] of under) {
      const piece = result.set.get(k);
      if (piece && HIGHWAY_OVER[below.kind][below.axis === 'x' ? 0 : 1] !== piece.id) {
        bad.push([k % N, (k - (k % N)) / N, WHY_OVER]);
      }
    }
    const cost = this.highwayCost(line.tiles);
    const broke = !bad.length && !this.afford(cost);
    return {
      ok: !bad.length && !broke,
      bad,
      set: result.set,
      land: bad.length ? [] : [...land],
      cost,
      why: bad.length ? bad[0][2] : broke ? this.short(cost) : '',
    };
  },

  // Lays a highway along a line from highwayLine().  Returns the plan; nothing changes unless
  // plan.ok.
  layHighway(line) {
    const plan = this.planHighway(line);
    if (plan.ok && plan.set.size) {
      this.begin();
      this.applyNet(plan);
      this.pay(plan.cost);
    }
    return plan;
  },

  // The plain lane a crossing piece stands for, and what passes under it: { kind, lane, axis }
  // ('x' = the highway runs along x there), or null for any other piece.
  highwayOver(piece) {
    const tables = this.highwayData();
    const over = piece && tables ? tables.over.get(piece.id) : null;
    return over ? { ...over, axis: over.lane === LANE_X ? 'x' : 'y' } : null;
  },

  // The piece for a plain lane with a line of `kind` drawn under it along `axis` ('x' or 'y'): the
  // line has to run straight across the lane.  Null where it cannot pass.
  laneOver(kind, x, y, axis) {
    const lane = this.plainLane(x, y);
    if (!lane || !axis || lane.axis === axis || !HIGHWAY_OVER[kind]) {
      return null;
    }
    const piece = this.pieceAt(x, y);
    return {
      id: HIGHWAY_OVER[kind][lane.axis === 'x' ? 1 : 0],
      rot: piece.pos >>> 30,
      z: piece.z,
    };
  },

  // Works out what bulldozing `tiles` does to the highways on them.  `all` holds the index of
  // every tile the bulldozer is clearing.  Where a road, a railway or a power line passes under a
  // lane, the bulldozer takes what its stroke follows: the highway when the stroke runs on along
  // the highway, what passes under when it runs on along that, both when it covers both, and what
  // passes under on a single tile (*a choice; the game's own is not known*).  The highway that is
  // left is pieced again by the rules, and an on-ramp that loses the lane beside it goes too.
  // Returns { set: Map(tile index -> piece or null) }.
  planHighwayGone(tiles, all) {
    const { N } = this;
    const set = new Map();
    const gone = [];
    for (const [x, y] of tiles) {
      const piece = this.highwayAt(x, y);
      if (!piece) {
        continue;
      }
      const over = this.highwayOver(piece);
      if (!over) {
        gone.push([x, y]);
        continue;
      }
      const [ux, uy] = over.axis === 'x' ? [1, 0] : [0, 1];
      const follows = (dx, dy, test) =>
        [-1, 1].some((s) => all.has((y + s * dy) * N + x + s * dx) && test(x + s * dx, y + s * dy));
      const alongHighway = follows(ux, uy, (tx, ty) => !!this.highwayAt(tx, ty));
      const alongUnder = follows(uy, ux, (tx, ty) => {
        const other = this.pieceAt(tx, ty);
        return !!other && !this.isHighway(other.id) && this.kindsOf(other.id).includes(over.kind);
      });
      const rot = piece.pos >>> 30;
      if (alongHighway) {
        gone.push([x, y]);
        if (!alongUnder) {
          // what passed under stays, as a plain straight piece
          const code = this.assets.rules[NETS[over.kind].rules].final.get(
            over.axis === 'x' ? ALONG_Y : ALONG_X,
          );
          set.set(y * N + x, { id: code >>> 8, rot: code & 3, z: piece.z });
        }
      } else {
        set.set(y * N + x, { id: over.lane, rot, z: piece.z });
      }
    }
    if (gone.length) {
      // The rules piece what is left.  An on-ramp goes only when the bulldozer takes it: one that
      // loses the lane beside it stays, as the game's does (its pieces are on the highway's
      // Protected list and in a Collapse group of their own).
      const ramps = new Map();
      for (const [x, y] of gone) {
        const ramp = this.rampAt(x, y);
        if (ramp) {
          ramps.set(ramp.tiles[0][1] * N + ramp.tiles[0][0], ramp);
        }
      }
      const result = this.settleHighway({ gone });
      for (const [k, piece] of result.set) {
        if (!set.has(k)) {
          set.set(k, piece);
        }
      }
      for (const [x, y] of [...gone, ...[...ramps.values()].flatMap((ramp) => ramp.tiles)]) {
        if (!set.has(y * N + x)) {
          set.set(y * N + x, null);
        }
      }
      // the road at the foot of each ramp that went is a plain road again
      for (const ramp of ramps.values()) {
        this.footRoad(set, ramp.tiles[0][0] - ramp.chain[0], ramp.tiles[0][1] - ramp.chain[1]);
      }
    }
    return { set };
  },

  // The tiles with every on-ramp, highway bridge and highway tunnel they touch made whole: each
  // comes down in one piece.  A lane is taken across the highway, both lanes at once, as the
  // game's bulldozer takes it (SIMNTWRK.DLL 0x1001da5f): the first group of Collapse.txt that
  // holds the piece says how, and for the lanes running along y (group 16) the bulldozer goes on
  // along x from the tile, both ways, for as long as the tiles hold pieces of that group, for the
  // lanes along x (group 17) along y.  A lane over a road, a railway or a power line is left to
  // planHighwayGone, which takes what the stroke follows (*the game's own is not known*).
  wholeHighways(tiles) {
    const N = this.N;
    const seen = new Set(tiles.map(([x, y]) => y * N + x));
    const out = tiles.slice();
    const groups = this.assets.collapse || [];
    const groupOf = (piece) => groups.findIndex((group) => group.has(piece.id)) + 1;
    const across = (x, y, piece) => {
      const group = piece && !this.highwayOver(piece) ? groupOf(piece) : 0;
      if (group !== ACROSS_X && group !== ACROSS_Y) {
        return null;
      }
      const [dx, dy] = group === ACROSS_X ? [1, 0] : [0, 1];
      const found = [];
      for (const s of [-1, 1]) {
        for (
          let tx = x + s * dx, ty = y + s * dy;
          this.inside(tx, ty);
          tx += s * dx, ty += s * dy
        ) {
          const other = this.highwayAt(tx, ty);
          if (!other || this.highwayOver(other) || groupOf(other) !== group) {
            break;
          }
          found.push([tx, ty]);
        }
      }
      return found;
    };
    for (const [x, y] of tiles) {
      const piece = this.highwayAt(x, y);
      const whole = !piece
        ? null
        : HIGHWAY_RAMP_IDS.has(piece.id)
          ? (this.rampAt(x, y) || {}).tiles
          : HIGHWAY_BRIDGE_IDS.has(piece.id)
            ? this.highwayBridgeAt(x, y)
            : HIGHWAY_TUNNEL_IDS.has(piece.id)
              ? this.highwayTunnelAt(x, y)
              : across(x, y, piece);
      for (const [wx, wy] of whole || []) {
        if (!seen.has(wy * N + wx)) {
          seen.add(wy * N + wx);
          out.push([wx, wy]);
        }
      }
    }
    return out;
  },

  // Whether the lane on a tile is a plain one a ramp, a bridge or a tunnel may start from: { axis,
  // low } ('x' = it runs along x; low = it is the lane on the side of lower y or x), or null.
  plainLane(x, y) {
    const piece = this.pieceAt(x, y);
    if (!piece || (piece.id !== LANE_X && piece.id !== LANE_Y)) {
      return null;
    }
    return { axis: piece.id === LANE_X ? 'x' : 'y', low: piece.pos >>> 30 === 2 };
  },
};
