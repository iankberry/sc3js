// Which piece stands on each tile of a highway.  The game's own tables say (Apps/Res/TilingRules/
// HWAY_GRND_final.txt, _SimpleRules.txt and _COMPLEXRULES.txt), applied in the order the game
// applies them: the final table by a tile's four sides, the simple rules by its eight neighbours
// until nothing moves, then the complex rules, which build the curves, the interchange where two
// highways cross and the pieces beside an on-ramp.  docs/systems/HIGHWAY-NOTES.md has how this was fitted
// to the highways of the bundled cities.
import {
  HIGHWAY_BRIDGE_IDS,
  HIGHWAY_CREATED,
  HIGHWAY_OVER,
  HIGHWAY_RAMP_IDS,
  HIGHWAY_SLOPE,
  HIGHWAY_SLOPE_IDS,
  HIGHWAY_TUNNEL_IDS,
  LANE_X,
  LANE_Y,
} from './highway-tables.js';
import { AROUND, FAR } from './tables.js';

// How far from a change the pieces are chosen afresh, and how much further the rules look so that
// what they choose there is chosen with everything round it in view.
const HIGHWAY_REACH = 6;
const HIGHWAY_MARGIN = 12;

// a tile of highway whose piece is still to be chosen, and what lies beyond the map's edge (the
// rules take it for more highway, so a highway runs off the map with plain lanes)
const HWAY_UNSET = -1;
const HWAY_OFF_MAP = -2;

// what a rule's condition may ask of a tile in place of a piece: no highway, any highway, or
// empty ground the rule may build on (the same number, as an output, clears the tile)
const NO_HIGHWAY = 0;
const ANY_HIGHWAY = 1;
const EMPTY_GROUND = 5;

// a tile the rules read and do not write, and a tile the complex rules do not write
const HWAY_HELD = 1;
const HWAY_UNDER = 2;

export const WHY_OVER = 'a highway can only pass over a straight stretch, at right angles';

// Methods of Editor (see ./editor.js).
export const highwayRules = {
  // ----- the highway's tables -----
  // The game's highway tables as the tools use them, or null where they were not loaded: the rules,
  // the pieces a tool places (`tool`), what passes under each crossing piece (`over`: id -> { kind,
  // lane }) and the complex rules by the piece they ask for on their own tile.
  highwayData() {
    if (this.highwayTables !== undefined) {
      return this.highwayTables;
    }
    const rules = (this.assets.rules || {}).HWAY;
    if (!rules || !rules.final || !rules.set || !rules.simple || !rules.complex) {
      return (this.highwayTables = null);
    }
    const over = new Map();
    for (const kind in HIGHWAY_OVER) {
      HIGHWAY_OVER[kind].forEach((id, alongX) => {
        over.set(id, { kind, lane: alongX ? LANE_X : LANE_Y });
      });
    }
    const tool = new Set([
      ...HIGHWAY_RAMP_IDS,
      ...HIGHWAY_BRIDGE_IDS,
      ...HIGHWAY_TUNNEL_IDS,
      ...HIGHWAY_SLOPE_IDS,
    ]);
    // each complex rule with the piece it wants on its own tile (0 = any)
    const complex = rules.complex.map((rule) => {
      const own = rule.cond.find(([d, c]) => d === 255 && c > EMPTY_GROUND);
      // the conditions as [dx, dy, what], those that ask for empty ground last: they look at the
      // ground and the buildings, the rest only at the pieces (all must hold, in any order)
      const tests = rule.cond
        .map(([d, c]) => [...(d === 255 ? [0, 0] : FAR[d]), c])
        .sort((a, b) => (a[2] === EMPTY_GROUND) - (b[2] === EMPTY_GROUND));
      return { cond: rule.cond, out: rule.out, own: own ? own[1] : 0, tests };
    });
    return (this.highwayTables = { rules, tool, over, complex });
  },

  // Whether a piece is part of a highway.
  isHighway(id) {
    const tables = this.highwayData();
    return !!tables && tables.rules.set.has(id);
  },

  // The highway piece on a tile, or null.
  highwayAt(x, y) {
    const piece = this.pieceAt(x, y);
    return piece && this.isHighway(piece.id) ? piece : null;
  },

  // The lane on a slope: the piece for the tile (x, y), whose ground is an even slope of 1 or 2,
  // as id << 8 | turn, or 0 where no piece fits.  The highway has to run straight up or down the
  // slope there, with its other lane beside this one: lane(x, y) says whether a tile is highway.
  highwaySlope(x, y, lane) {
    const h = this.corners(x, y);
    const lo = Math.min(...h);
    const hi = Math.max(...h);
    const up = h.map((v) => v === hi);
    const pieces = HIGHWAY_SLOPE[hi - lo];
    if (!pieces || !h.every((v) => v === hi || v === lo) || up.filter(Boolean).length !== 2) {
      return 0;
    }
    let axis;
    let rot;
    if (up[0] && up[1]) {
      [axis, rot] = ['y', 0];
    } else if (up[2] && up[3]) {
      [axis, rot] = ['y', 2];
    } else if (up[0] && up[3]) {
      [axis, rot] = ['x', 0];
    } else if (up[1] && up[2]) {
      [axis, rot] = ['x', 2];
    } else {
      return 0;
    }
    const [ux, uy] = axis === 'x' ? [1, 0] : [0, 1];
    // the highway goes on both ways, and exactly one of the tiles beside this one is its other lane
    if (!lane(x - ux, y - uy) || !lane(x + ux, y + uy)) {
      return 0;
    }
    const lower = lane(x - uy, y - ux);
    const higher = lane(x + uy, y + ux);
    if (lower === higher) {
      return 0;
    }
    const side = higher ? 0 : 1;
    return (pieces[axis][rot === 0 ? side : 1 - side] << 8) | rot;
  },

  // Chooses the pieces of the highway round a change.  `add` lists tiles that gain highway and
  // `gone` tiles that lose it; `fixed` holds pieces a tool has settled (an on-ramp, a bridge, a
  // tunnel's mouth) as Map(tile index -> { id, rot, z, hi }); `under` names the tiles of `add` that
  // hold another network, which the highway is to pass over.  Returns { set, bad, flat }: `set` is
  // Map(tile index -> piece or null) for every tile whose piece changes, `bad` lists [x, y, why]
  // where no piece fits, and `flat` the tiles that need level ground and are not on it.
  //
  // Only the tiles within HIGHWAY_REACH of the change take a new piece.  They, and the highway for
  // HIGHWAY_MARGIN beyond, are first put back to bare highway (the pieces the rules lay on empty
  // ground taken up), so that the rules build the same thing whatever stood there before.
  settleHighway({ add = [], gone = [], fixed = new Map(), under = new Set() }) {
    const tables = this.highwayData();
    const { N } = this;
    const empty = { set: new Map(), bad: [], flat: [] };
    const fixedTiles = [...fixed.keys()].map((k) => [k % N, (k - (k % N)) / N]);
    const touched = [...add, ...gone, ...fixedTiles].filter(([x, y]) => this.inside(x, y));
    if (!tables || !touched.length) {
      return empty;
    }
    const { rules, tool, over, complex } = tables;
    const reach = HIGHWAY_REACH + HIGHWAY_MARGIN;
    const x0 = Math.max(0, Math.min(...touched.map((t) => t[0])) - reach);
    const y0 = Math.max(0, Math.min(...touched.map((t) => t[1])) - reach);
    const x1 = Math.min(N - 1, Math.max(...touched.map((t) => t[0])) + reach);
    const y1 = Math.min(N - 1, Math.max(...touched.map((t) => t[1])) + reach);
    const across = x1 - x0 + 1;
    const down = y1 - y0 + 1;
    const state = new Int32Array(across * down);
    const hold = new Uint8Array(across * down);
    const near = new Uint8Array(across * down);
    // a piece some tool placed earlier, which stays as it is unless a rule clears it
    const kept = new Uint8Array(across * down);
    const addKeys = new Set(add.map(([x, y]) => y * N + x));
    const goneKeys = new Set(gone.map(([x, y]) => y * N + x));
    for (const [x, y] of touched) {
      for (let j = Math.max(y0, y - HIGHWAY_REACH); j <= Math.min(y1, y + HIGHWAY_REACH); j++) {
        for (let i = Math.max(x0, x - HIGHWAY_REACH); i <= Math.min(x1, x + HIGHWAY_REACH); i++) {
          near[(j - y0) * across + i - x0] = 1;
        }
      }
    }
    // the piece on a tile as the rules see it: one inside the window from `state`, one outside as
    // the city has it
    const code = (x, y) => {
      if (x < 0 || y < 0 || x >= N || y >= N) {
        return HWAY_OFF_MAP;
      }
      if (x >= x0 && y >= y0 && x <= x1 && y <= y1) {
        return state[(y - y0) * across + x - x0];
      }
      const piece = this.pieceAt(x, y);
      return piece && rules.set.has(piece.id) ? (piece.id << 8) | (piece.pos >>> 30) : 0;
    };
    const lane = (x, y) => code(x, y) !== 0;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const k = y * N + x;
        const w = (y - y0) * across + x - x0;
        const piece = this.pieceAt(x, y);
        if (fixed.has(k)) {
          state[w] = (fixed.get(k).id << 8) | fixed.get(k).rot;
          hold[w] = HWAY_HELD;
        } else if (goneKeys.has(k)) {
          state[w] = 0;
        } else if (piece && rules.set.has(piece.id)) {
          if (tool.has(piece.id)) {
            state[w] = (piece.id << 8) | (piece.pos >>> 30);
            hold[w] = HWAY_HELD;
            kept[w] = 1;
          } else if (!HIGHWAY_CREATED.has(piece.id) || addKeys.has(k)) {
            state[w] = HWAY_UNSET;
            hold[w] = over.has(piece.id) ? HWAY_UNDER : 0;
          }
        } else if (addKeys.has(k)) {
          state[w] = HWAY_UNSET;
          hold[w] = under.has(k) ? HWAY_UNDER : 0;
        }
      }
    }
    // a new tile on sloping ground takes the slope's piece where there is one
    const flat = new Set();
    const sloped = [];
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const w = (y - y0) * across + x - x0;
        const h = this.corners(x, y);
        if (state[w] !== HWAY_UNSET || (h[0] === h[1] && h[1] === h[2] && h[2] === h[3])) {
          continue;
        }
        const slope = hold[w] ? 0 : this.highwaySlope(x, y, lane);
        if (slope) {
          sloped.push([w, slope]);
        } else {
          flat.add(y * N + x);
        }
      }
    }
    for (const [w, slope] of sloped) {
      state[w] = slope;
      hold[w] = HWAY_HELD;
    }
    const convert = (c, map) => (map && map.has(c) ? map.get(c) : c);
    // the final table: a piece by the tile's four sides
    const sides = (x, y) => {
      let bits = 0;
      for (let d = 0; d < 4; d++) {
        if (code(x + AROUND[d][0], y + AROUND[d][1]) !== 0) {
          bits |= 1 << d;
        }
      }
      return bits;
    };
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const w = (y - y0) * across + x - x0;
        if (state[w] === HWAY_UNSET) {
          state[w] = rules.final.get(sides(x, y)) || HWAY_UNSET;
        }
      }
    }
    // the simple rules: the first whose conditions hold, else the final table again
    const simple = (x, y) => {
      let bits = 0;
      for (let d = 0; d < 8; d++) {
        if (code(x + AROUND[d][0], y + AROUND[d][1]) !== 0) {
          bits |= 1 << d;
        }
      }
      for (const rule of rules.simple.get(bits) || []) {
        const fits = rule.cond.every(([d, c]) => {
          const at = d === 255 ? code(x, y) : code(x + AROUND[d][0], y + AROUND[d][1]);
          return c === ANY_HIGHWAY ? at !== 0 : at !== 0 && convert(at, rules.convert) === c;
        });
        if (fits) {
          return rule.out;
        }
      }
      return rules.final.get(bits & 15);
    };
    for (let pass = 0, moved = true; moved && pass < 40; pass++) {
      moved = false;
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const w = (y - y0) * across + x - x0;
          if (state[w] === 0 || hold[w] === HWAY_HELD) {
            continue;
          }
          const out = simple(x, y);
          if (out !== undefined && out !== state[w]) {
            state[w] = out;
            moved = true;
          }
        }
      }
    }
    // ground a rule may build on: dry, on the map, with nothing on it (a piece the rules laid
    // themselves and this change took up counts as nothing; a tile the player just cleared does
    // not)
    const open = (x, y) => {
      if (!this.inside(x, y) || this.buildingAt(x, y) || this.wet(x, y)) {
        return false;
      }
      const k = y * N + x;
      const piece = this.pieceAt(x, y);
      return !goneKeys.has(k) && (!piece || HIGHWAY_CREATED.has(piece.id));
    };
    const offset = (d) => (d === 255 ? [0, 0] : FAR[d]);
    const holds = (rule, x, y) =>
      rule.tests.every(([dx, dy, c]) => {
        const at = code(x + dx, y + dy);
        return c === NO_HIGHWAY
          ? at === 0
          : c === ANY_HIGHWAY
            ? at !== 0
            : c === EMPTY_GROUND
              ? at === 0 && open(x + dx, y + dy)
              : at !== 0 && convert(at, rules.complexConvert) === c;
      });
    // a rule may write a tile inside the window that no tool has settled; it may clear an on-ramp
    // (the game takes a ramp away where the highway beside it ends) and build only on open ground
    const writes = (rule, x, y) =>
      rule.out.every(([d, c]) => {
        const [dx, dy] = offset(d);
        const tx = x + dx;
        const ty = y + dy;
        if (tx < x0 || ty < y0 || tx > x1 || ty > y1) {
          return false;
        }
        const w = (ty - y0) * across + tx - x0;
        if (hold[w]) {
          return c === EMPTY_GROUND && HIGHWAY_RAMP_IDS.has(state[w] >>> 8);
        }
        return c === EMPTY_GROUND || state[w] !== 0 || open(tx, ty);
      });
    // the complex rules a tile holding `mine` may take, in their order: those that want that piece
    // on their own tile and those that want none in particular (kept with the tables)
    const byOwn = tables.byOwn || (tables.byOwn = new Map());
    const rulesFor = (mine) => {
      let list = byOwn.get(mine);
      if (!list) {
        list = complex.filter((rule) => !rule.own || rule.own === mine);
        byOwn.set(mine, list);
      }
      return list;
    };
    for (let pass = 0, moved = true; moved && pass < 30; pass++) {
      moved = false;
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const own = state[(y - y0) * across + x - x0];
          if (own === 0) {
            continue;
          }
          const mine = convert(own, rules.complexConvert);
          for (const rule of rulesFor(mine)) {
            if (!holds(rule, x, y) || !writes(rule, x, y)) {
              continue;
            }
            for (const [d, c] of rule.out) {
              const [dx, dy] = offset(d);
              const w = (y + dy - y0) * across + x + dx - x0;
              const next = c === EMPTY_GROUND ? 0 : c;
              if (state[w] !== next) {
                state[w] = next;
                hold[w] = 0;
                moved = true;
              }
            }
            break;
          }
        }
      }
    }
    // what changes, near the change
    const set = new Map();
    const bad = [];
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const w = (y - y0) * across + x - x0;
        const k = y * N + x;
        if ((!near[w] && !fixed.has(k)) || (kept[w] && state[w] !== 0)) {
          continue;
        }
        const old = this.pieceAt(x, y);
        const was = old && rules.set.has(old.id);
        if (fixed.has(k) && state[w] !== 0) {
          set.set(k, fixed.get(k));
          continue;
        }
        if (state[w] === 0) {
          if (was && !goneKeys.has(k)) {
            set.set(k, null);
          }
          continue;
        }
        if (state[w] === HWAY_UNSET) {
          bad.push([x, y, 'no highway piece fits here']);
          continue;
        }
        let id = state[w] >>> 8;
        const rot = state[w] & 3;
        if (hold[w] === HWAY_UNDER) {
          const kind = was && over.has(old.id) ? over.get(old.id).kind : this.kindsOf(old.id)[0];
          if (id !== LANE_X && id !== LANE_Y) {
            bad.push([x, y, WHY_OVER]);
            continue;
          }
          id = HIGHWAY_OVER[kind][id === LANE_X ? 1 : 0];
        }
        const h = this.corners(x, y);
        if (hold[w] !== HWAY_HELD && !(h[0] === h[1] && h[1] === h[2] && h[2] === h[3])) {
          flat.add(k);
        }
        if (!was || old.id !== id || old.pos >>> 30 !== rot || old.z !== h[0]) {
          set.set(k, { id, rot, z: h[0], hi: was ? old.hi : undefined });
        }
      }
    }
    return { set, bad, flat: [...flat] };
  },
};
