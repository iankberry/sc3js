// Build mode on the shape of the land itself: the Landscape menu's Raise Terrain, Lower Terrain,
// Level Terrain and Place Water, by the game's own tools (SIMDIRT.DLL; the tool factory at
// 0x10017245 makes them).  docs/systems/TERRAIN-TOOLS-NOTES.md has what was read off the game and
// what is an estimate.
//
// Each tool works out the ground it would change (the game's DirtBag: CanRaiseTerrain,
// CanLowerTerrain, CanLevelTerrain, CanPlaceWater), then asks whether everything on the tiles that
// ground touches can be cleared away (the demolition layer's CanDemolish, on the surface only):
// anything built refuses the stroke, trees are cleared at the demolition price.  The city pays for
// the ground moved and for the trees, or the stroke is refused whole.

// How far apart, in tiles, a stroke must keep from a whirlpool: while one is out the game's
// disaster code refuses any change to the ground within this many tiles of it (SIMDSTR.DLL
// 0x1001cec9, a DirtBag filter), placing water excepted.
export const WHIRL_REACH = 5;

// The most corners the game's list of the ground a stroke sets can hold (SIMDIRT.DLL 0x100097a0
// stops at 0x400): Level Terrain refuses a stretch whose edge holds more.
const EDGE_MOST = 0x400;

// Why each tool may refuse.
export const TERRAIN_WHY = {
  built: 'something is built here: the ground cannot be moved under it',
  whirlpool: 'a whirlpool is too close: the ground cannot be moved near it',
  water: 'there is water here already',
  wide: 'too large an area to level at once',
  same: 'nothing to change here',
};

// The price of each tool in the budget's list of special costs (SC3BudgetLayer.ini
// [SpecialCosts]; SIMMISC.DLL reads them in this order, 8 to 11).
const PRICE = {
  raise: 'RaiseTerrain',
  lower: 'LowerTerrain',
  level: 'LevelTerrain',
  water: 'DecorativeWater',
};

// The four corners of tile (x, y), as [cx, cy].
const cornersOf = (x, y) => [
  [x, y],
  [x + 1, y],
  [x + 1, y + 1],
  [x, y + 1],
];

// Methods of Editor (see ./editor.js).
export const terrainEditing = {
  // What a stroke of one of the four tools would do: `kind` is 'raise', 'lower', 'level' or
  // 'water'; `from` and `to` are the tiles where the button went down and where it is now (Level
  // Terrain levels the stretch between them; the others work on `to` alone, the tile under the
  // pointer).  `whirlpools` are the whirlpools out ({ x, y } in tiles), which stop the ground
  // moving near them.  Returns { kind, ok, why, cost, land: Map(index into city.land -> height),
  // water: Map(index into city.water -> height), clear: [[x, y]] (trees that go), dezone: [[x, y]],
  // tiles: [[x, y]] (the tiles the stroke touches) }.
  planTerrain(kind, from, to, whirlpools = []) {
    if (kind === 'water') {
      return this.planWater(to[0], to[1]);
    }
    const { N, city } = this;
    const across = N + 1;
    const key = (cx, cy) => cy * across + cx;
    // the corners the tool sets (`moved`, key -> height) out of the corners of its rectangle
    // (`core`), and what the game charges for them
    const moved = new Map();
    const core = [];
    let units = 0;
    let x0 = to[0];
    let y0 = to[1];
    let x1 = to[0];
    let y1 = to[1];
    if (kind === 'level') {
      x0 = Math.min(from[0], to[0]);
      y0 = Math.min(from[1], to[1]);
      x1 = Math.max(from[0], to[0]);
      y1 = Math.max(from[1], to[1]);
    }
    const plan = this.terrainPlan(kind, [x0, y0, x1, y1]);
    if (kind === 'level') {
      // the height of the corner the game counts the first tile from (its corner (tx, tz), which
      // is this page's (x + 1, y)): every corner of the stretch is brought to it
      // (CanLevelTerrain, SIMDIRT.DLL 0x1000a750)
      const level = city.landAt(from[0] + 1, from[1]);
      if (2 * (x1 - x0 + 1) + 2 * (y1 - y0 + 1) > EDGE_MOST) {
        return { ...plan, why: TERRAIN_WHY.wide };
      }
      for (let cy = y0; cy <= y1 + 1; cy++) {
        for (let cx = x0; cx <= x1 + 1; cx++) {
          const k = key(cx, cy);
          const was = city.landAt(cx, cy);
          core.push(k);
          if (was !== level) {
            moved.set(k, level);
            units += Math.abs(level - was);
          }
        }
      }
    } else {
      // each corner of the tile one step up or down, as far as 255 or 0 (CanRaiseTerrain
      // 0x10009cd0, CanLowerTerrain 0x1000a210)
      const step = kind === 'raise' ? 1 : -1;
      for (const [cx, cy] of cornersOf(x0, y0)) {
        const k = key(cx, cy);
        const was = city.landAt(cx, cy);
        const h = Math.min(Math.max(was + step, 0), 255);
        core.push(k);
        if (h !== was) {
          moved.set(k, h);
          units++;
        }
      }
    }
    if (!moved.size) {
      return { ...plan, why: TERRAIN_WHY.same };
    }
    // the ground round it eased to within 4 of what was moved, ring by ring (0x100076e0), each ring
    // paid for by the units it went up and down
    const rings = [];
    this.easeCorners(moved, new Set(core), null, rings);
    const priced = this.priced;
    let cost = 0;
    if (priced) {
      const up = this.special('RaiseTerrain');
      const down = this.special('LowerTerrain');
      for (const [u, d] of rings) {
        cost += Math.floor((up * u + down * d) / 4);
      }
      cost += Math.floor((this.special(PRICE[kind]) * units) / 4);
    }
    // the corners that change and the rectangle round them: every tile it touches must be
    // cleared, and the water there is put back to the sea's level
    let lo = [Infinity, Infinity];
    let hi = [-Infinity, -Infinity];
    for (const k of [...core, ...moved.keys()]) {
      const cx = k % across;
      const cy = (k - cx) / across;
      lo = [Math.min(lo[0], cx), Math.min(lo[1], cy)];
      hi = [Math.max(hi[0], cx), Math.max(hi[1], cy)];
    }
    const tiles = this.rectTiles(lo[0] - 1, lo[1] - 1, hi[0], hi[1]);
    const land = new Map();
    for (const [k, h] of moved) {
      const cx = k % across;
      land.set(city.landIndex(cx, (k - cx) / across), h);
    }
    const water = new Map();
    const sea = city.seaLevel();
    for (let cy = lo[1]; cy <= hi[1]; cy++) {
      for (let cx = lo[0]; cx <= hi[0]; cx++) {
        if (city.waterAt(cx, cy) !== sea) {
          water.set(city.landIndex(cx, cy), sea);
        }
      }
    }
    const clear = this.clearing(tiles);
    if (clear.why) {
      return { ...plan, tiles, why: clear.why, cost: cost + clear.cost };
    }
    if (this.nearWhirlpool([x0, y0, x1, y1], whirlpools)) {
      return { ...plan, tiles, why: TERRAIN_WHY.whirlpool, cost: cost + clear.cost };
    }
    return this.terrainPriced({
      ...plan,
      tiles,
      land,
      water,
      clear: clear.trees,
      cost: priced ? cost + clear.cost : null,
    });
  },

  // An empty plan for a tool over a rectangle [x0, y0, x1, y1] of tiles.
  terrainPlan(kind, rect) {
    return {
      kind,
      ok: false,
      why: '',
      cost: 0,
      rect,
      land: new Map(),
      water: new Map(),
      clear: [],
      dezone: [],
      tiles: this.rectTiles(rect[0], rect[1], rect[2], rect[3]),
    };
  },

  // A plan with the funds tested: the game refuses a stroke it cannot pay for whole
  // (0x1001c1f6: more than the funds is no money).
  terrainPriced(plan) {
    const broke = !this.afford(plan.cost);
    return { ...plan, ok: !broke, why: broke ? this.short(plan.cost) : '' };
  },

  // Whether everything on `tiles` can go, as the demolition layer's check finds on the surface
  // (SIMGEOM.DLL 0x100131d7 in its surface mode): a building or a piece of road, rail, highway
  // or power line refuses, trees go at the demolition price, a zone stays and the pipes and the
  // subway under the ground are no matter.  Returns { why, cost, trees }.
  clearing(tiles) {
    const city = this.city;
    const trees = [];
    for (const [x, y] of tiles) {
      if (this.buildingAt(x, y) || this.pieceAt(x, y)) {
        return { why: TERRAIN_WHY.built, cost: 0, trees };
      }
      if (city.floraAt(x, y)) {
        trees.push([x, y]);
      }
    }
    return { why: '', cost: this.priced ? trees.length * this.special('Demolish') : 0, trees };
  },

  // Whether a whirlpool is out within WHIRL_REACH tiles of a rectangle of tiles.
  nearWhirlpool(rect, whirlpools) {
    return (whirlpools || []).some((whirl) => {
      const x = Math.floor(whirl.x);
      const y = Math.floor(whirl.y);
      return (
        x >= rect[0] - WHIRL_REACH &&
        x <= rect[2] + WHIRL_REACH &&
        y >= rect[1] - WHIRL_REACH &&
        y <= rect[3] + WHIRL_REACH
      );
    });
  },

  // Place Water on tile (x, y) (SIMDIRT.DLL 0x10003220): the water comes up to the land at each of
  // the tile's corners that is dry, the land staying where it is, which leaves a pool on the tile
  // whatever its slope.  A tile whose four corners are wet already is refused, and so is one with
  // anything built on it or on the eight round it: the trees there are cleared at the demolition
  // price and the zones taken away.  The water costs 150 for a whole tile, a quarter for each dry
  // corner (CanPlaceWater, 0x1000b0b0).
  planWater(x, y) {
    const city = this.city;
    const plan = this.terrainPlan('water', [x, y, x, y]);
    if (!this.inside(x, y)) {
      return { ...plan, why: TERRAIN_WHY.same };
    }
    const dry = cornersOf(x, y).filter(([cx, cy]) => city.landAt(cx, cy) > city.waterAt(cx, cy));
    if (!dry.length) {
      return { ...plan, why: TERRAIN_WHY.water };
    }
    const round = this.rectTiles(x - 1, y - 1, x + 1, y + 1);
    const clear = this.clearing(round);
    const cost = this.priced
      ? Math.floor((this.special(PRICE.water) * dry.length) / 4) + clear.cost
      : null;
    if (clear.why) {
      return { ...plan, tiles: round, why: clear.why, cost };
    }
    return this.terrainPriced({
      ...plan,
      tiles: round,
      water: new Map(dry.map(([cx, cy]) => [city.landIndex(cx, cy), city.landAt(cx, cy)])),
      clear: clear.trees,
      dezone: round.filter(([tx, ty]) => city.zoneAt(tx, ty)),
      cost,
    });
  },

  // Does what a plan from planTerrain() says: the trees go, the zones (Place Water's) go, the land
  // and the water are set and the city pays.  Returns whether anything changed.
  terraform(plan) {
    if (!plan || !plan.ok) {
      return false;
    }
    const city = this.city;
    this.begin();
    for (const [x, y] of plan.clear) {
      city.setFlora(x, y, 0);
    }
    for (const [x, y] of plan.dezone) {
      city.setZone(x, y, 0);
    }
    for (const [i, h] of plan.land) {
      city.land[i] = h;
    }
    for (const [i, h] of plan.water) {
      city.water[i] = h;
    }
    // The game asks only what stands on the surface before it moves the ground; the pipes and the
    // subway under it follow the ground (./underground.js settleUnder)
    this.settleUnder(plan.land);
    this.pay(plan.cost);
    return true;
  },
};
