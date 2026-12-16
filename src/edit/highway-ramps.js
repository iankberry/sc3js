// Build mode's on-ramps: the only way between a road and a highway.  A ramp is three tiles in a
// row beside a lane, in a corner where a road passes under the highway; the game's manual has it
// "placed on the tile at any corner of the crossing".  docs/systems/HIGHWAY-NOTES.md has the eight ramps as
// the bundled cities hold them.
import { HIGHWAY, HIGHWAY_RAMPS, HIGHWAY_RAMP_IDS, LANE_X, LANE_Y } from './highway-tables.js';
import { DIRS } from './tables.js';

const RAMP_NO_CORNER =
  'an on-ramp goes in a corner where a road passes under a highway, or where two highways cross';
const RAMP_NO_ROOM =
  'there is no room for an on-ramp here: it needs three clear tiles beside the lane';
const RAMP_ROUGH = 'the ground is too uneven here for an on-ramp';

// the piece in the corner where two highways cross, once the on-ramp tool has been there
const INTERCHANGE_CORNERS = [0x3b17, 0x3b18];

// the furthest a corner of the ground is moved to level a ramp's tiles
const RAMP_MOVE = 3;

// Methods of Editor (see ./editor.js).
export const rampEditing = {
  // ----- on-ramps -----
  // The on-ramp a tile is part of: { tiles (its three, the one beside the road first), id, rot,
  // chain (the step from one tile to the next), side (the step to the lane beside it) }, or null.
  rampAt(x, y) {
    const piece = this.pieceAt(x, y);
    if (!piece || !HIGHWAY_RAMP_IDS.has(piece.id)) {
      return null;
    }
    const index = piece.id >= 0x3b22 ? 0 : piece.id >= 0x3b1e ? 1 : 2;
    const rot = piece.pos >>> 30;
    const ramp = HIGHWAY_RAMPS.find(([id, turn]) => id === piece.id + 4 * index && turn === rot);
    if (!ramp) {
      return null;
    }
    const [id, , chain, side] = ramp;
    const tiles = [0, 1, 2].map((i) => [x + (i - index) * chain[0], y + (i - index) * chain[1]]);
    return { tiles, id, rot, chain, side };
  },

  // The on-ramps that could stand with their first tile on (x, y), as rampAt() gives one.  The
  // road lies one tile back along the row and passes under the lane beside it; the lane runs on,
  // plain and level, beside all three tiles.
  rampsFor(x, y) {
    const tables = this.highwayData();
    const out = [];
    if (!tables) {
      return out;
    }
    for (const [id, rot, chain, side] of HIGHWAY_RAMPS) {
      const road = this.pieceAt(x - chain[0], y - chain[1]);
      const crossing = this.highwayOver(
        this.pieceAt(x - chain[0] + side[0], y - chain[1] + side[1]),
      );
      if (
        !road ||
        !this.kindsOf(road.id).includes('road') ||
        this.isHighway(road.id) ||
        !crossing ||
        crossing.kind !== 'road' ||
        (crossing.axis === 'x') !== (chain[0] !== 0)
      ) {
        continue;
      }
      const tiles = [0, 1, 2].map((i) => [x + i * chain[0], y + i * chain[1]]);
      const lanes = tiles.every(([tx, ty]) => {
        const lane = this.pieceAt(tx + side[0], ty + side[1]);
        const code = lane ? (lane.id << 8) | (lane.pos >>> 30) : 0;
        const plain = tables.rules.complexConvert.get(code) || code;
        return !!lane && lane.z === road.z && plain >>> 8 === (chain[0] !== 0 ? LANE_X : LANE_Y);
      });
      if (lanes) {
        out.push({ tiles, id, rot, chain, side });
      }
    }
    return out;
  },

  // Works out an on-ramp with its first tile on (x, y).  Returns what planNet returns, with `ramp`
  // (as rampAt() gives it).  Its three tiles are brought level with the highway; the lane beside
  // it takes the game's interchange pieces and the road at its foot the game's piece for a road
  // beside a ramp.  Each tile costs the price list's entry for a piece of on-ramp.
  planRamp(x, y) {
    const { N, city } = this;
    const fail = (why, tiles = [[x, y]]) => ({
      ok: false,
      bad: tiles.map(([tx, ty]) => [tx, ty, why]),
      set: new Map(),
      land: [],
      cost: null,
      why,
    });
    // on-ramps come with the highway (sim/advisers/inventions.js)
    const early = this.notYet('highway');
    if (early) {
      return fail(early);
    }
    const fits = this.rampsFor(x, y);
    if (!fits.length) {
      return this.planInterchange(x, y) || fail(RAMP_NO_CORNER);
    }
    const clear = ([tx, ty]) =>
      this.inside(tx, ty) && !this.pieceAt(tx, ty) && !this.buildingAt(tx, ty) && !this.wet(tx, ty);
    const ramp = fits.find((fit) => fit.tiles.every(clear));
    if (!ramp) {
      return fail(RAMP_NO_ROOM, fits[0].tiles);
    }
    const [rx, ry] = [x - ramp.chain[0], y - ramp.chain[1]];
    const z = this.pieceAt(rx, ry).z;
    if (this.corners(rx, ry).some((h) => h !== z)) {
      return fail(RAMP_ROUGH, ramp.tiles);
    }
    // level the three tiles at the highway's height
    const land = new Map();
    for (const [tx, ty] of ramp.tiles) {
      for (const [cx, cy] of [
        [tx, ty],
        [tx + 1, ty],
        [tx + 1, ty + 1],
        [tx, ty + 1],
      ]) {
        const h = city.landAt(cx, cy);
        if (h === z) {
          continue;
        }
        // the ground stays where anything is built beside the ramp, and where a pipe or a subway
        // lies under the ramp's own tiles
        const own = ([ox, oy]) => ramp.tiles.some(([qx, qy]) => qx === ox && qy === oy);
        const held = [
          [cx, cy],
          [cx - 1, cy],
          [cx, cy - 1],
          [cx - 1, cy - 1],
        ].some(
          ([ox, oy]) =>
            this.pipeAt(ox, oy) ||
            this.subwayAt(ox, oy) ||
            (!own([ox, oy]) && (this.buildingAt(ox, oy) || this.pieceAt(ox, oy))),
        );
        if (held || Math.abs(h - z) > RAMP_MOVE || z <= city.waterAt(cx, cy)) {
          return fail(RAMP_ROUGH, ramp.tiles);
        }
        land.set(city.landIndex(cx, cy), z);
      }
    }
    const fixed = new Map(
      ramp.tiles.map(([tx, ty], i) => [ty * N + tx, { id: ramp.id - 4 * i, rot: ramp.rot, z }]),
    );
    const result = this.onGradedLand(land, () => this.settleHighway({ fixed }));
    const set = result.set;
    // the road at the ramp's foot
    this.footRoad(set, rx, ry);
    const cost = this.priced ? ramp.tiles.length * this.placing(HIGHWAY.ramp) : null;
    const bad = result.bad;
    const broke = !bad.length && !this.afford(cost);
    return {
      ok: !bad.length && !broke,
      bad,
      set,
      land: [...land],
      ramp,
      cost,
      why: bad.length ? bad[0][2] : broke ? this.short(cost) : '',
    };
  },

  // Where two highways cross, the on-ramp tool builds a quarter of the interchange: one tile in
  // the corner between them, which the game's rules turn into the loop that joins the two (and
  // build the rest of it round).  Returns the plan, or null where (x, y) is no such corner.
  planInterchange(x, y) {
    if (!this.inside(x, y) || this.pieceAt(x, y) || this.buildingAt(x, y) || this.wet(x, y)) {
      return null;
    }
    const plan = this.planHighway({ tiles: [[x, y]], alongX: null, diagonal: false });
    const piece = plan.set.get(y * this.N + x);
    if (!piece || !INTERCHANGE_CORNERS.includes(piece.id)) {
      return null;
    }
    const cost = this.priced ? this.placing(HIGHWAY.ramp) : null;
    const broke = !plan.bad.length && !this.afford(cost);
    return {
      ...plan,
      ok: !plan.bad.length && !broke,
      cost,
      why: plan.bad.length ? plan.bad[0][2] : broke ? this.short(cost) : '',
    };
  },

  // Builds an on-ramp with its first tile on (x, y).  Returns the plan; nothing changes unless
  // plan.ok.
  layRamp(x, y) {
    const plan = this.planRamp(x, y);
    if (plan.ok) {
      this.begin();
      this.applyNet(plan);
      this.pay(plan.cost);
    }
    return plan;
  },

  // Chooses again the piece of the road on (rx, ry), at the foot of an on-ramp that `set` (a plan's
  // pieces, as Map(tile index -> piece or null)) places or takes away, and adds it to `set`.  The
  // road's own simple rules have a piece for a road with a ramp on one side and on both.
  footRoad(set, rx, ry) {
    const { N } = this;
    const road = this.pieceAt(rx, ry);
    if (!road || set.has(ry * N + rx) || !this.loose.road || !this.loose.road.has(road.id)) {
      return;
    }
    const now = (qx, qy) => {
      const k = qy * N + qx;
      if (!this.inside(qx, qy)) {
        return null;
      }
      if (set.has(k)) {
        return set.get(k);
      }
      const piece = this.pieceAt(qx, qy);
      return piece && { id: piece.id, rot: piece.pos >>> 30, z: piece.z };
    };
    // whether the piece on a tile, as planned, joins a road toward direction d
    const has = (kind, qx, qy, d) => {
      const k = qy * N + qx;
      if (!set.has(k)) {
        return this.joins(kind, qx, qy, d);
      }
      const piece = set.get(k);
      const ramp =
        piece && HIGHWAY_RAMPS.find(([id, turn]) => id === piece.id && turn === piece.rot);
      if (!piece || HIGHWAY_RAMP_IDS.has(piece.id)) {
        return !!ramp && DIRS[d][0] === -ramp[2][0] && DIRS[d][1] === -ramp[2][1];
      }
      return this.joins(kind, qx, qy, d);
    };
    const out = this.ruleFor('road', rx, ry, has, now);
    if (out !== undefined && (out >>> 8 !== road.id || (out & 3) !== road.pos >>> 30)) {
      set.set(ry * N + rx, { id: out >>> 8, rot: out & 3, z: road.z });
    }
  },

  // The side an on-ramp's first tile joins the road by, as a direction number, or -1 for its
  // other tiles.
  rampFoot(x, y) {
    const ramp = this.rampAt(x, y);
    if (!ramp || ramp.tiles[0][0] !== x || ramp.tiles[0][1] !== y) {
      return -1;
    }
    return DIRS.findIndex(([dx, dy]) => dx === -ramp.chain[0] && dy === -ramp.chain[1]);
  },
};
