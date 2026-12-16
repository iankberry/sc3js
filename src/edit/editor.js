// Build mode: changes a City in place.  Roads, rail, power lines, water pipes, zones, trees,
// buildings, bulldozing, undo.  Shared by the browser viewer and the Node checks.  Building costs
// what the game charges and comes out of the city's funds; there is no simulation beyond that:
// nothing grows, earns or decays.
//
// This module has the Editor itself: its index of what is where, what things cost, and undo.  The
// tools are in networks.js (roads, rail, power lines), power-lines.js (poles and slopes), curves.js,
// bridges.js, tunnels.js (a tunnel under a hill), pipes.js and subway.js (over underground.js, which
// lays both), grading.js (reshaping rough ground under a line), land.js (zones, trees, buildings,
// the bulldozer), terrain.js (the Landscape menu's raise, lower, level and water), links.js
// (connections to the neighbours) and, for the highway, highways.js with
// highway-rules.js (its pieces), highway-ramps.js, highway-bridges.js and highway-tunnels.js.
import { bridgeEditing } from './bridges.js';
import { curveEditing } from './curves.js';
import { gradeEditing } from './grading.js';
import { highwayBridgeEditing } from './highway-bridges.js';
import { rampEditing } from './highway-ramps.js';
import { highwayRules } from './highway-rules.js';
import { HIGHWAY_RAMP_IDS, RAMP_ROADS } from './highway-tables.js';
import { highwayTunnelEditing } from './highway-tunnels.js';
import { highwayEditing } from './highways.js';
import { landEditing } from './land.js';
import { linkEditing } from './links.js';
import { networkEditing } from './networks.js';
import { pipeEditing } from './pipes.js';
import { powerEditing } from './power-lines.js';
import { subwayEditing } from './subway.js';
import { terrainEditing } from './terrain.js';
import { underLine, undergroundEditing } from './underground.js';
import { tunnelEditing } from './tunnels.js';
import {
  ALONG_X,
  ALONG_Y,
  AVENUE,
  BRIDGE_PIECE,
  CROSSING,
  CURVES,
  FLORA_FAM,
  HEAP,
  KINDS,
  NETS,
  NET_TYP,
  PIPE,
  POLE_X,
  POLE_Y,
  SLOPE_WIRE,
  SUBWAY,
  SUBWAY_NODE,
  SUBWAY_STRAIGHT,
  SUBWAY_WIDE,
  TUNNEL_PIECE,
  WATER_NODE,
  ZONE_PRICE,
  money,
} from './tables.js';
import { isHistorical } from '../sim/rules.js';
import { extend } from '../util/extend.js';

// Changes a City the way the game's build tools do, with the price of each change and undo.
export class Editor {
  // Indexes the city (which building, piece and pipe is on each tile) and reads the game's tiling
  // rules and prices.
  constructor(city, assets) {
    this.city = city;
    this.assets = assets;
    this.N = city.N;
    // the sea's level, counted before any tool moves the water (City.seaLevel)
    city.seaLevel();
    this.undoStack = [];
    this.redoStack = [];
    this.changes = 0;
    this.free = false; // true = nothing costs anything
    // why a reward, a business deal or a landmark is not on offer (set by the simulation), or null
    this.offered = null;
    // why a kind of building or a tool ('subway', 'highway', 'zone:14') is not invented yet (set
    // by the simulation: sim/advisers/inventions.js, whyNotInvented), or null
    this.invented = null;
    // whether the "I am weak" cheat is on, set by the simulation (sim/city-hall/cheats.js), or null
    this.weak = null;
    // the percent an ordinance in force takes off a family's price (set by the simulation), or null
    this.discount = null;
    const rules = assets.rules || {};
    // false if the game's tiling tables were not loaded
    this.ready = KINDS.every(
      (k) => rules[NETS[k].rules] && rules[NETS[k].rules].final && rules[NETS[k].rules].set,
    );
    // pieces this editor may replace: everything the final tables can produce, the slope pieces and
    // the crossings
    this.simple = new Set(Object.values(CROSSING));
    if (this.ready) {
      for (const k of KINDS) {
        for (const code of rules[NETS[k].rules].final.values()) {
          this.simple.add(code >>> 8);
        }
        for (const s of [1, 2]) {
          for (const id of NETS[k].slope[s]) {
            this.simple.add(id);
          }
        }
      }
    }
    this.simple.add(POLE_X);
    this.simple.add(POLE_Y);
    this.slopeIds = new Set();
    for (const k of KINDS) {
      for (const s of [1, 2]) {
        for (const id of NETS[k].slope[s]) {
          this.slopeIds.add(id);
        }
      }
    }
    // bare power wire on a slope, which runs either way by its turn
    this.slopeWireIds = new Set(Object.values(SLOPE_WIRE));
    for (const id of this.slopeWireIds) {
      this.simple.add(id);
      this.slopeIds.add(id);
    }
    this.plain = new Set();
    // pieces the final tables hand out
    if (this.ready) {
      for (const k of KINDS) {
        for (const code of rules[NETS[k].rules].final.values()) {
          this.plain.add(code >>> 8);
        }
      }
    }
    this.plain.add(POLE_X);
    this.plain.add(POLE_Y);
    // pieces the simple rules may hand out and take back: the final table's own and the diagonal
    // ones (avenues and the road beside an on-ramp are added below).  Ramps and the like are left
    // alone.
    this.loose = {};
    for (const k of KINDS) {
      const netRules = rules[NETS[k].rules];
      if (!this.ready || !netRules.simple || !NETS[k].diag.length) {
        continue;
      }
      this.loose[k] = new Set(NETS[k].diag);
      for (const code of netRules.final.values()) {
        this.loose[k].add(code >>> 8);
      }
      for (const id of NETS[k].diag) {
        this.simple.add(id);
        this.plain.add(id);
      }
    }
    // the road beside an on-ramp, which the road's simple rules give (./highway-ramps.js)
    if (this.loose.road) {
      for (const id of RAMP_ROADS) {
        this.loose.road.add(id);
        this.simple.add(id);
        this.plain.add(id);
      }
    }
    // An avenue is two roads side by side: the road's simple rules make each of the two a half of
    // one (AVENUE, its median on side (turn + 1) & 3) and give it back when the other goes.
    if (this.loose.road) {
      this.loose.road.add(AVENUE);
      this.simple.add(AVENUE);
    }
    // the complex rules build mode applies: those that write nothing but wide-curve pieces, and
    // those about avenues (their ends, their corners, a road meeting one) that write nothing build
    // mode does not handle
    const cx = this.ready && this.loose.road ? rules.ROAD.complex : null;
    const avenueRule = (rule) =>
      [...rule.cond, ...rule.out].some(([, c]) => c >>> 8 === AVENUE) &&
      rule.out.every(([, c]) => this.loose.road.has(c >>> 8));
    this.curveRules = cx
      ? cx.filter(
          (rule) =>
            rule.out.length && (rule.out.every(([, c]) => CURVES.has(c >>> 8)) || avenueRule(rule)),
        )
      : [];
    this.sideCache = new Map();
    // The two networks under the ground (./underground.js).  Each is ready when the game's tables
    // for it were loaded: PIPE for the pipes, SUBW for the subway.
    this.lines = {
      pipe: underLine('pipe', 1, PIPE, WATER_NODE, rules.PIPE, 0x15c, 'pipe'),
      subway: underLine('subway', 2, SUBWAY, SUBWAY_NODE, rules.SUBW, 0x14d, 'subway', {
        straight: SUBWAY_STRAIGHT,
        narrow: SUBWAY_WIDE,
      }),
    };
    this.pipeReady = this.lines.pipe.ready;
    this.subwayReady = this.lines.subway.ready;
    this.reindex();
    // a city saved with pipes left at the height of ground since moved (./underground.js)
    this.settleStale();
  }

  // ----- lookups -----
  reindex() {
    const { city, N } = this;
    const buildingIndex = (this.buildingIndex = new Int32Array(N * N));
    // index + 1 of the building / surface piece on each tile
    const pieceIndex = (this.pieceIndex = new Int32Array(N * N));
    city.buildings.forEach((building, i) => {
      for (let j = 0; j < (building.d || 1); j++) {
        for (let k = 0; k < (building.w || 1); k++) {
          if (building.x + k < N && building.y + j < N) {
            buildingIndex[(building.y + j) * N + building.x + k] = i + 1;
          }
        }
      }
    });
    city.nets[0].forEach((n, i) => {
      pieceIndex[n.y * N + n.x] = i + 1;
    });
    // and of the water pipe and the piece of subway under it
    for (const line of Object.values(this.lines)) {
      const index = (line.index = new Int32Array(N * N));
      (city.nets[line.list] || []).forEach((n, i) => {
        index[n.y * N + n.x] = i + 1;
      });
    }
    this.pipeIndex = this.lines.pipe.index;
  }
  // Whether a tile is on the map.
  inside(x, y) {
    return x >= 0 && y >= 0 && x < this.N && y < this.N;
  }
  // The heights of a tile's four corners, from (x, y) round by (x + 1, y), (x + 1, y + 1) and (x, y
  // + 1).
  corners(x, y) {
    const city = this.city;
    return [
      city.landAt(x, y),
      city.landAt(x + 1, y),
      city.landAt(x + 1, y + 1),
      city.landAt(x, y + 1),
    ];
  }
  // Any corner at the water's level or under it: the shore tiles a bridge passes over.  This is
  // the game's own IsWater (SIMDIRT.DLL 0x100065f0: the water at or above the land at any of the
  // four corners), which the zone tool (CanZone, PlaceZone) and the seaport's pier rule ask; of
  // the 237,098 zoned tiles in the bundled cities 90 touch the water.
  touchesWater(x, y) {
    const city = this.city;
    return [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ].some(([dx, dy]) => city.landAt(x + dx, y + dy) <= city.waterAt(x + dx, y + dy));
  }
  // Whether water stands on a tile: any corner under water, or three or four corners level with
  // it (too wet to build on).  In the bundled cities trees, buildings and roads stand on 30,000
  // tiles with one or two corners at water level and on none with three or four.
  wet(x, y) {
    const city = this.city;
    let level = 0;
    for (const [dx, dy] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]) {
      const land = city.landAt(x + dx, y + dy);
      const w = city.waterAt(x + dx, y + dy);
      if (land < w) {
        return true;
      }
      if (land === w) {
        level++;
      }
    }
    return level >= 3;
  }
  // The building on a tile, or null.
  buildingAt(x, y) {
    const i = this.inside(x, y) ? this.buildingIndex[y * this.N + x] : 0;
    return i ? this.city.buildings[i - 1] : null;
  }
  // The road, rail or power-line piece on a tile, or null.
  pieceAt(x, y) {
    const i = this.inside(x, y) ? this.pieceIndex[y * this.N + x] : 0;
    return i ? this.city.nets[0][i - 1] : null;
  }
  // tiles from a w x d footprint at (x, y) to the nearest water, counting diagonal steps as one (1
  // = beside it), or 0 if none within `reach`
  waterNear(x, y, w, within, reach) {
    let best = 0;
    for (let ty = y - reach; ty < y + within + reach; ty++) {
      for (let tx = x - reach; tx < x + w + reach; tx++) {
        if (!this.inside(tx, ty) || !this.wet(tx, ty)) {
          continue;
        }
        const dist = Math.max(
          tx < x ? x - tx : tx >= x + w ? tx - x - w + 1 : 0,
          ty < y ? y - ty : ty >= y + within ? ty - y - within + 1 : 0,
        );
        if (dist && (!best || dist < best)) {
          best = dist;
        }
      }
    }
    return best;
  }
  // Which sides of its tile a piece's artwork runs off, as neighbour bits (0 = x-1, 1 = y-1, 2 =
  // x+1, 3 = y+1).
  artSides(id, rot) {
    const key = id * 4 + rot;
    let sides = this.sideCache.get(key);
    if (sides !== undefined) {
      return sides;
    }
    sides = 0;
    const assets = this.assets;
    const occupant = assets.occupant(NET_TYP, id);
    const spr0 = occupant && occupant.get(0x67);
    const table = spr0 && assets.spriteTable(spr0[0]);
    const entry = table && table.entries[8 + rot];
    const sprite = entry && assets.sprite(entry.sprite);
    if (sprite) {
      const tileWidth = 32;
      const tileHeight = 16;
      const at = (X, Y) => {
        const x = Math.round(X + tileWidth / 2 + sprite.ox);
        const y = Math.round(Y + sprite.oy);
        return (
          x >= 0 && y >= 0 && x < sprite.w && y < sprite.h && sprite.px[y * sprite.w + x] >>> 24 > 0
        );
      };
      const corners = [
        [0, -tileHeight / 2],
        [tileWidth / 2, 0],
        [0, tileHeight / 2],
        [-tileWidth / 2, 0],
      ];
      // tile corners top, right, bottom, left; the side top-right faces x-1, then y+1, x+1, y-1
      const BIT = [1, 8, 4, 2];
      for (let edge = 0; edge < 4; edge++) {
        const [ax, ay] = corners[edge];
        const [bx, by] = corners[(edge + 1) & 3];
        let hit = 0;
        let tried = 0;
        for (let t = 0.3; t <= 0.701; t += 0.05) {
          tried++;
          if (at((ax + (bx - ax) * t) * 0.9, (ay + (by - ay) * t) * 0.9)) {
            hit++;
          }
        }
        if (hit >= tried * 0.6) {
          sides |= BIT[edge];
        }
      }
    }
    this.sideCache.set(key, sides);
    return sides;
  }
  // Whether a piece's artwork covers a point of its tile: fx and fy run from 0 to 1 across the tile
  // along x and y.  Read off the closest zoom there is a drawing for.
  artAt(id, rot, fx, fy) {
    const assets = this.assets;
    const occupant = assets.occupant(NET_TYP, id);
    const spr0 = occupant && occupant.get(0x67);
    const table = spr0 && assets.spriteTable(spr0[0]);
    if (!table) {
      return false;
    }
    let tileWidth = 128;
    let entry = table.entries[16 + rot];
    if (!entry) {
      tileWidth = 32;
      entry = table.entries[8 + rot];
    }
    const sprite = entry && assets.sprite(entry.sprite);
    if (!sprite) {
      return false;
    }
    const sc = entry.flag === 2 ? 2 : 1;
    const x = Math.round((((fy - fx) * tileWidth) / 2 + tileWidth / 2) / sc + sprite.ox);
    const y = Math.round(((fx + fy - 1) * tileWidth) / 4 / sc + sprite.oy);
    return (
      x >= 0 && y >= 0 && x < sprite.w && y < sprite.h && sprite.px[y * sprite.w + x] >>> 24 > 0
    );
  }
  // The side of a tile (0 = x-1, 1 = y-1, 2 = x+1, 3 = y+1) on which the median of the avenue half
  // there lies, or -1 if the tile holds no avenue.
  medianSide(x, y) {
    const piece = this.pieceAt(x, y);
    return piece && piece.id === AVENUE ? ((piece.pos >>> 30) + 1) & 3 : -1;
  }
  // Does the piece on (x, y) offer network k a join toward neighbour direction d (0 = x-1, 1 = y-1,
  // 2 = x+1, 3 = y+1)?
  // Plain pieces join whatever is next to them (true of 99.7% of the 122,170 plain road pieces in
  // the bundled cities).
  // A crossing or a slope piece only joins along its own line, a tunnel's mouth only on its open
  // side; any other road or rail piece joins where its artwork runs off the tile.  (A highway is
  // none of the networks asked about here: only what passes under it, and the foot of an on-ramp.)
  joins(k, x, y, direction) {
    const piece = this.pieceAt(x, y);
    if (!piece) {
      return false;
    }
    const kinds = this.kindsOf(piece.id);
    if (!kinds.includes(k)) {
      return false;
    }
    const rot = piece.pos >>> 30;
    const bit = 1 << direction;
    // what passes under a highway joins along its own line only, and an on-ramp joins nothing but
    // the road at its foot
    const over = this.highwayOver(piece);
    if (over) {
      return !!((over.axis === 'x' ? ALONG_Y : ALONG_X) & bit);
    }
    if (HIGHWAY_RAMP_IDS.has(piece.id)) {
      return this.rampFoot(x, y) === direction;
    }
    const br = this.bridgePiece(piece.id, rot);
    // a bridge and its ramps join along their own line only
    if (br) {
      return !!((br.axis === 'x' ? ALONG_X : ALONG_Y) & bit);
    }
    // a tunnel's mouth joins on its open side only, away from the hill (turned 2, the hill lies
    // toward higher x or y)
    const mouth = TUNNEL_PIECE.get(piece.id);
    if (mouth) {
      return direction === (mouth.axis === 'x' ? 0 : 1) + (rot === 2 ? 0 : 2);
    }
    if (kinds.length === 2 && CROSSING[kinds.join(',')] === piece.id) {
      return !!(((k === kinds[0]) === (rot === 0) ? ALONG_X : ALONG_Y) & bit);
    }
    if (this.slopeWireIds.has(piece.id)) {
      return !!((rot & 1 ? ALONG_Y : ALONG_X) & bit);
    }
    if (this.slopeIds.has(piece.id)) {
      return !!(
        (NETS[k].slope[1][0] === piece.id || NETS[k].slope[2][0] === piece.id ? ALONG_Y : ALONG_X) &
        bit
      );
    }
    // half of a doubled road: joins every way but across its median (4,133 of 4,358 such sides in
    // the bundled cities)
    if (piece.id === AVENUE) {
      return bit !== 1 << ((rot + 1) & 3);
    }
    // power-line art hangs above the ground, so its sides cannot be read off the artwork
    if (this.plain.has(piece.id) || k === 'power') {
      return true;
    }
    return !!(this.artSides(piece.id, rot) & bit);
  }
  // { kind, axis, ramp } for a piece of a bridge or of a power line's water crossing, given its id
  // and its turn; null for any other piece
  bridgePiece(id, rot = 0) {
    const bridge = BRIDGE_PIECE.get(id);
    return !bridge
      ? null
      : bridge.axis === 'turn'
        ? { ...bridge, axis: rot & 1 ? 'y' : 'x' }
        : bridge;
  }
  // which networks a piece id belongs to
  kindsOf(id) {
    // kept by piece while the tables are the same ones (the lists are shared: never change one)
    const rules = this.assets.rules;
    let kept = this.kindsKept;
    for (let i = 0; kept && i < KINDS.length; i++) {
      if (rules[NETS[KINDS[i]].rules].set !== kept.sets[i]) {
        kept = null;
      }
    }
    if (!kept) {
      kept = this.kindsKept = { sets: KINDS.map((k) => rules[NETS[k].rules].set), by: new Map() };
    }
    let out = kept.by.get(id);
    if (!out) {
      out = [];
      for (const k of KINDS) {
        if (rules[NETS[k].rules].set.has(id)) {
          out.push(k);
        }
      }
      kept.by.set(id, Object.freeze(out));
    }
    return out;
  }

  // ----- money -----
  // Prices are the game's own (SC3BudgetLayer.ini, read by Assets).  Every cost below is null when
  // nothing is being charged: the price list or the city's funds were not found, or `free` is set.
  get priced() {
    return !this.free && !!this.assets.costs && this.city.funds !== null;
  }
  // A price from the game's list of special costs, by name (nought with the "I am weak" cheat).
  special(name) {
    if (this.weak && this.weak()) {
      return 0;
    }
    return this.assets.costs.special[name] || 0;
  }
  // What the game charges to place one of a family of things: its price in the list, less what an
  // ordinance in force takes off it (the tire recycling ordinance's tenth off the roads, highways,
  // ramps and bridges; set by the simulation through this.discount), rounded down as the game's
  // price lookup does it (SIMMISC.DLL 0x10008fbe).
  placing(fam) {
    // the "I am weak" cheat: everything is free (sim/city-hall/cheats.js)
    if (this.weak && this.weak()) {
      return 0;
    }
    const price = this.assets.costs.place.get(fam) || 0;
    const off = this.discount ? this.discount(fam) : 0;
    return off > 0 ? price - Math.floor((price * off) / 100) : price;
  }
  // Why a kind of building or a tool may not be used yet (not invented, or off the game's menu),
  // as words for the player, or null when it may (sim/advisers/inventions.js through
  // this.invented).
  notYet(what) {
    return this.invented ? this.invented(what) : null;
  }
  // Whether the city can pay a cost (always, where the file keeps no funds or the cost is nothing).
  afford(cost) {
    return cost === null || cost <= 0 || cost <= this.city.funds;
  }
  // The message for something the city cannot pay for.
  short(cost) {
    return (
      'not enough money: this costs ' + money(cost) + ' and the city has ' + money(this.city.funds)
    );
  }
  // Takes a cost off the city's funds.
  pay(cost) {
    if (cost) {
      this.city.funds -= cost;
    }
  }
  // a network costs its price for each tile that gains it; tiles that already carry it are free
  netCost(kind, tiles) {
    if (!this.priced) {
      return null;
    }
    const seen = new Set();
    let count = 0;
    for (const [x, y] of tiles) {
      const key = y * this.N + x;
      if (!this.inside(x, y) || seen.has(key)) {
        continue;
      }
      seen.add(key);
      const p = this.pieceAt(x, y);
      if (!p || !this.kindsOf(p.id).includes(kind)) {
        count++;
      }
    }
    return count * this.placing(NETS[kind].fam);
  }
  // a zone costs its price for each tile that changes, and the demolition price for each power
  // line it takes away (SIMRCI.DLL 0x1003559f); taking a zone away costs the dezoning price
  // (`counted`: the tiles are already the ones that change)
  zoneCost(tiles, code, counted = false, tag = null) {
    if (!this.priced) {
      return null;
    }
    const todo = counted ? tiles : this.zoneTiles(tiles, code, tag);
    const lines = todo.filter(([x, y]) => this.pieceAt(x, y)).length;
    return todo.length * this.special(ZONE_PRICE[code]) + lines * this.special('Demolish');
  }
  // What planting trees on these tiles would cost, or null without the game's prices.
  plantCost(tiles) {
    return this.priced
      ? tiles.filter(([x, y]) => this.canPlant(x, y)).length * this.placing(FLORA_FAM)
      : null;
  }
  // a building costs the price of its kind; kinds with no price (homes, shops, factories,
  // landmarks, rewards) are free.  With the corner it would stand on, the trees in its way are
  // cleared at the demolition price a tile, as the price tags of a recorded play-through show (a
  // school at $505, a ballpark at $2,525: docs/systems/PARKS-NOTES.md).
  buildCost(item, x, y) {
    if (!this.priced) {
      return null;
    }
    const trees =
      x === undefined
        ? 0
        : this.footprint(item, x, y).filter(
            ([tx, ty]) => this.inside(tx, ty) && this.city.floraAt(tx, ty),
          ).length;
    return this.placing(item.fam) + trees * this.special('Demolish');
  }
  // What the bulldozer would take from a stretch of tiles, for showing it: the buildings (the
  // city's own records), the tiles of trees (y * N + x), and every tile to mark, which is the
  // stretch with the whole of each building it touches.  A heap on a landfill and a historical
  // building stay (stays).
  goingUnder(tiles) {
    const city = this.city;
    const N = this.N;
    const buildings = new Set();
    const trees = new Set();
    const marked = new Map();
    for (const [x, y] of tiles) {
      if (!this.inside(x, y)) {
        continue;
      }
      marked.set(y * N + x, [x, y]);
      const index = this.buildingIndex[y * N + x];
      const building = index ? city.buildings[index - 1] : null;
      if (building && !this.stays(building) && !buildings.has(building)) {
        buildings.add(building);
        for (const [bx, by] of this.footprint(
          { w: building.w || 1, d: building.d || 1 },
          building.x,
          building.y,
        )) {
          if (this.inside(bx, by)) {
            marked.set(by * N + bx, [bx, by]);
          }
        }
      } else if (!building && city.floraAt(x, y)) {
        trees.add(y * N + x);
      }
    }
    return { buildings, trees, tiles: [...marked.values()] };
  }
  // Whether the bulldozer leaves a building: a heap on a landfill, and a historical building
  // (SIMGEOM.DLL 0x10013ddf refuses to take away one with Make Historical ticked; it must be
  // unticked first).
  stays(building) {
    return building.fam === HEAP || isHistorical(building);
  }
  // clearing costs the demolition price for each tile cleared: every tile of a building, each
  // network piece, each tile of trees.  `keep`: tiles (y * N + x) left as they are, the connections
  // the player chose to keep (see linksGoing).
  bulldozeCost(tiles, keep = null) {
    if (!this.priced) {
      return null;
    }
    const city = this.city;
    const N = this.N;
    const seen = new Set();
    let count = 0;
    tiles = this.keeping(this.wholeHighways(this.wholeTunnels(this.wholeBridges(tiles))), keep);
    for (const [x, y] of tiles) {
      if (!this.inside(x, y)) {
        continue;
      }
      const index = this.buildingIndex[y * N + x];
      if (index) {
        const b = city.buildings[index - 1];
        if (!seen.has(index) && !this.stays(b)) {
          seen.add(index);
          count += (b.w || 1) * (b.d || 1);
        }
      } else if (this.pieceIndex[y * N + x] || city.floraAt(x, y)) {
        count++;
      }
    }
    return count * this.special('Demolish');
  }

  // ----- undo -----
  snapshot() {
    const city = this.city;
    return {
      zone: city.zone.slice(),
      zoneTags: city.zoneTags.slice(),
      flora: city.flora.slice(),
      land: city.land.slice(),
      water: city.water.slice(),
      blocked: city.blocked && city.blocked.slice(),
      buildings: city.buildings.slice(),
      nets: city.nets.map((l) => l.slice()),
      funds: city.funds,
      // the tiles connected to a neighbour, and each neighbour's counts of them
      links: city.neighbors && {
        tiles: Object.entries(city.neighbors.links).map(([kind, tiles]) => [kind, [...tiles]]),
        counts: city.neighbors.list.map((neighbour) => ({ ...neighbour.counts })),
      },
    };
  }
  // Puts the city back as a snapshot() recorded it.
  restore(saved) {
    const city = this.city;
    city.zone.set(saved.zone);
    city.zoneTags.set(saved.zoneTags);
    city.flora.set(saved.flora);
    city.land.set(saved.land);
    city.water.set(saved.water);
    if (saved.blocked) {
      city.blocked.set(saved.blocked);
    }
    city.buildings = saved.buildings.slice();
    city.nets = saved.nets.map((l) => l.slice());
    if (saved.funds !== null) {
      city.funds = saved.funds;
    }
    if (saved.links) {
      for (const [kind, tiles] of saved.links.tiles) {
        city.neighbors.links[kind] = [...tiles];
      }
      saved.links.counts.forEach((counts, n) => {
        city.neighbors.list[n].counts = { ...counts };
      });
    }
    this.reindex();
  }
  // Called before a change: keeps the city as it is for undo (the last 60 changes) and forgets what
  // could be redone.
  begin() {
    this.undoStack.push(this.snapshot());
    if (this.undoStack.length > 60) {
      this.undoStack.shift();
    }
    this.redoStack.length = 0;
    this.changes++;
  }
  // Takes the last change back. Returns false when there is none.
  undo() {
    if (!this.undoStack.length) {
      return false;
    }
    this.redoStack.push(this.snapshot());
    this.restore(this.undoStack.pop());
    this.changes--;
    return true;
  }
  // Makes the change undo() took back again.
  redo() {
    if (!this.redoStack.length) {
      return false;
    }
    this.undoStack.push(this.snapshot());
    this.restore(this.redoStack.pop());
    this.changes++;
    return true;
  }
}
extend(
  Editor,
  networkEditing,
  powerEditing,
  curveEditing,
  bridgeEditing,
  tunnelEditing,
  pipeEditing,
  subwayEditing,
  undergroundEditing,
  gradeEditing,
  highwayRules,
  highwayEditing,
  rampEditing,
  highwayBridgeEditing,
  highwayTunnelEditing,
  landEditing,
  terrainEditing,
  linkEditing,
);
