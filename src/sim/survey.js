// The simulation's look at the city as it stands: what is built, what has power, what has water and
// how far each tile is from a road.
import { isBigMap } from '../city/map-sizes.js';
import { BUY_POWER, BUY_WATER, SELL_POWER, SELL_WATER } from '../city/neighbors.js';
import { WATER_NODE } from '../edit/tables.js';
import {
  ABANDONED,
  BUILDING,
  FREIGHT,
  FUN,
  OCCUPIED,
  POWER_REACH,
  TRADE,
  WORKERS,
  kindOfFam,
  kindOfZone,
} from './rules.js';
import { forKind } from './growth/aura.js';
import { DATED_KINDS } from './city-hall/building-figures.js';

// The rounds the game grows a pipe network for before it stops looking (SIMUTIL.DLL 0x1000e9b9
// passes 500 to 0x1000bbfc).
const NETWORK_ROUNDS = 500;

// The rounds for a map of `N` tiles a side.  A round takes the network one tile on, so 500 are
// more than any of the game's maps needs and too few for a larger one, where a long pipe would
// stop carrying water part of the way: there the rounds grow with the map, 500 for every 128
// tiles of its side, as the copies of the game changed to run such maps have them
// (docs/formats/BIG-MAPS-NOTES.md).
const networkRounds = (N) => (isBigMap(N) ? (NETWORK_ROUNDS * N) / 128 : NETWORK_ROUNDS);

// The game's way of growing a set of tiles over a bit map (SIMUTIL.DLL 0x1000bbfc for a pipe
// network, 0x1000f163 and 0x1000f345 for the water spreading over it): a round adds every tile
// `inside` beside one already in along x, going row by row, then every tile `inside` beside one
// in along y (counting those just added), going down strips of 32 columns, the 32 bits of one
// word of the game's map.  `grown` marks what is in; `visit`, if given, is shown each pass's new
// tiles in the game's order and stops the growing at the end of the round by returning false.
// Returns every tile grown, the seeds first.
function grow(N, grown, seeds, inside, rounds, visit = null) {
  const all = [];
  for (const k of seeds) {
    if (!grown[k]) {
      grown[k] = 1;
      all.push(k);
    }
  }
  let last = all.slice();
  let lastDown = last;
  for (let round = 0; round < rounds && last.length; round++) {
    const across = [];
    for (const k of last) {
      const x = k % N;
      if (x > 0 && !grown[k - 1] && inside[k - 1]) {
        grown[k - 1] = 1;
        across.push(k - 1);
      }
      if (x < N - 1 && !grown[k + 1] && inside[k + 1]) {
        grown[k + 1] = 1;
        across.push(k + 1);
      }
    }
    across.sort((a, b) => a - b);
    let more = visit ? visit(across) : true;
    const down = [];
    for (const list of [lastDown, across]) {
      for (const k of list) {
        if (k >= N && !grown[k - N] && inside[k - N]) {
          grown[k - N] = 1;
          down.push(k - N);
        }
        if (k < N * (N - 1) && !grown[k + N] && inside[k + N]) {
          grown[k + N] = 1;
          down.push(k + N);
        }
      }
    }
    const strip = (k) => {
      const x = k % N;
      return ((x >> 5) * N + (k - x) / N) * 32 + (x & 31);
    };
    down.sort((a, b) => strip(a) - strip(b));
    if (visit) {
      more = visit(down) && more;
    }
    for (const k of across) {
      all.push(k);
    }
    for (const k of down) {
      all.push(k);
    }
    if (!more) {
      break;
    }
    last = across.concat(down);
    lastDown = down;
  }
  return all;
}

// What a building offers and asks for beside workers (survey).
const OFFERS = [FUN, TRADE, FREIGHT];

// Methods of Sim (see ./sim.js).
export const surveying = {
  // ----- what the city is now -----
  // Goes over the whole map: which tiles have power, how far each is from a road, who lives and
  // works here, what is wanted.
  survey() {
    const { city, editor, N, tuning } = this;
    const tileCount = N * N;
    editor.reindex();
    this.seen = this.stamp();
    this.net = null;
    // roads: distance of every tile from the nearest road tile (a diagonal step counts as one), up
    // to 6
    const road = (this.roadDist = new Uint8Array(tileCount).fill(255));
    let queue = [];
    let roads = 0;
    let rails = 0;
    let lines = 0;
    const lineAt = new Uint8Array(tileCount);
    for (const n of city.nets[0]) {
      const kinds = editor.kindsOf(n.id);
      const k = n.y * N + n.x;
      if (kinds.includes('road')) {
        roads++;
        if (road[k]) {
          road[k] = 0;
          queue.push(k);
        }
      }
      if (kinds.includes('rail')) {
        rails++;
      }
      if (kinds.includes('power')) {
        lines++;
        lineAt[k] = 1;
      }
    }
    this.count = { roads, rails, lines };
    for (let i = 0; i < queue.length; i++) {
      const k = queue[i];
      const d = road[k];
      if (d >= 6) {
        continue;
      }
      const x = k % N;
      const y = (k - x) / N;
      // the eight tiles round it (taken in any order, the distances come out the same)
      for (let ny = Math.max(0, y - 1), y1 = Math.min(N - 1, y + 1); ny <= y1; ny++) {
        for (let nx = Math.max(0, x - 1), x1 = Math.min(N - 1, x + 1); nx <= x1; nx++) {
          const q = ny * N + nx;
          if (road[q] > d + 1) {
            road[q] = d + 1;
            queue.push(q);
          }
        }
      }
    }
    // power: starts at the plants; a powered plant, building, line or zoned tile powers every tile
    // within POWER_REACH, and what it reaches passes it on.  As in the game (SIMUTIL 0x10004c1f),
    // each plant not yet reached starts a grid of its own, then each tile that bought power comes
    // in at: `gridAt` keeps the grid of every tile that passes power on (sim/utilities/grids.js)
    const powered = (this.powered = new Uint8Array(tileCount));
    const live = new Uint8Array(tileCount);
    const gridAt = (this.gridAt = new Int32Array(tileCount).fill(-1));
    const buildingIndex = editor.buildingIndex;
    const zone = city.zone;
    let capacity = 0;
    const seeds = [];
    // what each power plant and each water building gives today
    const out = (this.output = new Map());
    for (const building of city.buildings) {
      if (
        building.year === undefined &&
        building.born === undefined &&
        (tuning.span.has(building.fam) || DATED_KINDS.has(building.fam))
      ) {
        this.dateNew(building);
      }
      let makes = tuning.power.get(building.fam);
      if (!makes || (building.st & 255) !== OCCUPIED) {
        continue;
      }
      makes = Math.round(makes * this.vigour(building));
      out.set(building, makes);
      capacity += makes;
      if (!makes) {
        continue;
      }
      const tiles = [];
      for (let j = 0; j < (building.d || 1); j++) {
        for (let i = 0; i < (building.w || 1); i++) {
          tiles.push((building.y + j) * N + building.x + i);
        }
      }
      seeds.push(tiles);
    }
    // power bought from a neighbour comes in at the tiles connected to it (neighbors.js)
    const buying = this.dealOf(BUY_POWER);
    const feeds = buying ? this.linkTiles('power', buying.neighbour) : [];
    for (const k of feeds) {
      seeds.push([k]);
    }
    // what passes power on: a building, a power line or zoned land
    const passes = new Uint8Array(tileCount);
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const k = y * N + x;
        passes[k] = buildingIndex[k] || lineAt[k] || zone[(N - 1 - x) * N + y] ? 1 : 0;
      }
    }
    // the tiles that pass power on and are not reached yet, row by row: `next` leads from a tile to
    // the first such tile at or after it in its row (each row ends with a stop at N), so that a
    // tile that passes power on looks only at those in its reach, not at every tile
    const R1 = N + 1;
    const next = new Int32Array(N * R1);
    for (let y = 0; y < N; y++) {
      for (let x = 0; x <= N; x++) {
        const i = y * R1 + x;
        next[i] = x === N || passes[y * N + x] ? i : i + 1;
      }
    }
    const find = (i) => {
      while (next[i] !== i) {
        next[i] = next[next[i]];
        i = next[i];
      }
      return i;
    };
    queue = [];
    let grids = 0;
    for (const tiles of seeds) {
      if (tiles.every((k) => live[k])) {
        continue;
      }
      const grid = grids++;
      const start = queue.length;
      for (const k of tiles) {
        if (!live[k]) {
          live[k] = 1;
          gridAt[k] = grid;
          queue.push(k);
          const x = k % N;
          const i = ((k - x) / N) * R1 + x;
          if (next[i] === i) {
            next[i] = i + 1;
          }
        }
      }
      for (let n = start; n < queue.length; n++) {
        const k = queue[n];
        const x = k % N;
        const y = (k - x) / N;
        const x0 = Math.max(0, x - POWER_REACH);
        const x1 = Math.min(N - 1, x + POWER_REACH);
        for (
          let ny = Math.max(0, y - POWER_REACH), y1 = Math.min(N - 1, y + POWER_REACH);
          ny <= y1;
          ny++
        ) {
          const row = ny * R1;
          for (let i = find(row + x0); i - row <= x1; i = find(i + 1)) {
            const q = ny * N + i - row;
            live[q] = 1;
            gridAt[q] = grid;
            queue.push(q);
            next[i] = i + 1;
          }
        }
      }
    }
    // each grid's figures, and the tiles a short grid leaves dark (sim/utilities/grids.js)
    this.gridCount = grids;
    this.shareGrids();
    const darkened = this.darkenShortGrids(live);
    // every tile within POWER_REACH of one that passes power on has it: the square round each,
    // laid row by row and then column by column
    const across = new Uint8Array(tileCount);
    for (let y = 0; y < N; y++) {
      let last = -1 - POWER_REACH;
      for (let x = 0; x < N + POWER_REACH; x++) {
        if (x < N && live[y * N + x]) {
          last = x;
        }
        const t = x - POWER_REACH;
        if (t >= 0 && x - last <= 2 * POWER_REACH) {
          across[y * N + t] = 1;
        }
      }
    }
    for (let x = 0; x < N; x++) {
      let last = -1 - POWER_REACH;
      for (let y = 0; y < N + POWER_REACH; y++) {
        if (y < N && across[y * N + x]) {
          last = y;
        }
        const t = y - POWER_REACH;
        if (t >= 0 && y - last <= 2 * POWER_REACH) {
          powered[t * N + x] = 1;
        }
      }
    }
    for (const k of darkened) {
      powered[k] = 0;
    }
    const water = this.flow(powered);
    // people, jobs, power used, and what is on order.  `capacity` is the power there is to use:
    // what the city's own plants make (power.own) and what is bought from a neighbour; `used`
    // counts what is sold to one.
    const stats = (this.stats = {
      pop: 0,
      jobs: 0,
      capacity,
      used: 0,
      power: { own: capacity, bought: 0, sold: 0 },
      plants: capacity > 0 || feeds.length > 0,
      water,
      // occupied buildings of every kind, and how many of each family (the ordinances count them)
      built: 0,
      fams: new Map(),
      have: { r: 0, c: 0, i: 0 },
      coming: { r: 0, c: 0, i: 0 },
      lots: { r: 0, c: 0, i: 0 },
      empty: { r: 0, c: 0, i: 0 },
      building: 0,
      ask: { [FUN]: 0, [TRADE]: 0, [FREIGHT]: 0 },
      give: {
        [FUN]: tuning.outside[FUN],
        [TRADE]: tuning.outside[TRADE],
        [FREIGHT]: tuning.outside[FREIGHT],
      },
    });
    let sources = 0;
    const gives = OFFERS.map(() => 0);
    const asks = OFFERS.map(() => 0);
    // what the loop asks of a building's family, worked out once a family
    const facts = this.famFacts || (this.famFacts = new Map());
    for (const building of city.buildings) {
      const state = building.st & 255;
      let fam = facts.get(building.fam);
      if (!fam) {
        const valves = tuning.valves.get(building.fam) || {};
        fam = {
          kind: kindOfFam(building.fam),
          workers: (valves[WORKERS] || [0, 0])[1],
          // [what it gives, what it asks] of each of OFFERS, or null where it has none
          offers: OFFERS.some((id) => valves[id]) ? OFFERS.map((id) => valves[id] || [0, 0]) : null,
          land: !!forKind(tuning.land.by, this.auraSettings.parents, building.fam),
        };
        facts.set(building.fam, fam);
      }
      const kind = fam.kind;
      const tiles = kind ? (building.w || 1) * (building.d || 1) : 1;
      const units = kind ? this.units(building, kind) : 0;
      // what land value counts round it (land-value.js): a building in use
      if (state === OCCUPIED && fam.land) {
        sources += 1 + building.x + building.y;
      }
      if (state === BUILDING) {
        stats.building++;
        if (kind) {
          stats.coming[kind] += units;
        }
        continue;
      }
      if (state === ABANDONED && kind) {
        stats.empty[kind]++;
      }
      if (state !== OCCUPIED) {
        continue;
      }
      stats.built++;
      stats.fams.set(building.fam, (stats.fams.get(building.fam) || 0) + 1);
      if (kind) {
        stats.have[kind] += units;
        stats.lots[kind]++;
      }
      if (kind === 'r') {
        stats.pop += units;
      }
      stats.jobs += fam.workers * tiles;
      stats.used += this.use.get(building.id) || 0;
      // the game counts what a building offers and asks for on every tile it covers (SIMRCI.DLL
      // 0x1002f5af): the fun of a park, a zoo or a stadium, and the trade and freight of an
      // airport, a seaport and the Spaceport, whose 30,000 a tile come to 750,000.  A saved city's
      // own figures are the sums taken that way (docs/systems/PARKS-NOTES.md,
      // TRADE-FREIGHT-NOTES.md)
      if (fam.offers) {
        const footprint = (building.w || 1) * (building.d || 1);
        for (let i = 0; i < OFFERS.length; i++) {
          gives[i] += fam.offers[i][0] * footprint;
          asks[i] += fam.offers[i][1] * footprint;
        }
      }
    }
    for (let i = 0; i < OFFERS.length; i++) {
      stats.give[OFFERS[i]] += gives[i];
      stats.ask[OFFERS[i]] += asks[i];
    }
    // the game's two power ordinances each save a share of what is used
    stats.used = Math.round(
      stats.used * Math.max(0, 1 - this.lawTotal(this.ordSettings.power) / 100),
    );
    // deals with neighbours: a sale is a fixed amount on top of what the city uses; a purchase
    // covers whatever the city's own plants are short of
    const selling = this.dealOf(SELL_POWER);
    stats.power.sold = selling ? selling.size : 0;
    stats.used += stats.power.sold;
    stats.power.bought = feeds.length ? Math.max(0, stats.used - capacity) : 0;
    stats.capacity += stats.power.bought;
    // every tile connected to a neighbour adds to the trade and freight on offer
    const linked = this.linkSupply();
    stats.give[TRADE] += linked[TRADE];
    stats.give[FREIGHT] += linked[FREIGHT];
    if (sources !== this.sourceMark) {
      this.sourceMark = sources;
      if (this.lv) {
        this.lv.seen = null;
      }
    }
    // zoned land that could be built on today
    const free = (this.free = { r: [], c: [], i: [] });
    const open = (this.open = new Uint8Array(tileCount));
    let zoned = 0;
    let dark = 0;
    let far = 0;
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const kind = kindOfZone(city.zoneAt(x, y));
        if (!kind) {
          continue;
        }
        const k = y * N + x;
        if (buildingIndex[k] || editor.pieceIndex[k]) {
          continue;
        }
        zoned++;
        if (!powered[k]) {
          dark++;
          continue;
        }
        if (road[k] > this.developerReach(kind)) {
          far++;
          continue;
        }
        if (editor.wet(x, y) || new Set(editor.corners(x, y)).size !== 1) {
          continue;
        }
        free[kind].push(k);
        open[k] = 1;
      }
    }
    this.land = { zoned, dark, far };
    this.demand = this.wanted();
    this.svc = null;
    this.folk = null;
    this.grimy = null;
  },

  // A number that changes whenever the city does, to tell when the survey is out of date.
  stamp() {
    const city = this.city;
    return (
      this.editor.changes * 7 +
      city.buildings.length * 131 +
      city.nets[0].length * 17 +
      city.nets[1].length * 29
    );
  },

  // Water, shared out as the game's water layer does it each month (SIMUTIL.DLL 0x1000e8c4).
  //   - A source is a pump, tower or desalination plant that is occupied and gives something today
  //     (power, and for all but a tower water close by: fresh water for a pump, salt water for a
  //     desalination plant; less where the water is polluted or it is old, water-pollution.js).
  //   - Each source not yet counted starts a network: the pipes and water buildings joined to it,
  //     found by growing from its tile one step along x and then one along y a round, for at most
  //     500 rounds (0x1000bbfc).  The network's supply is what its own sources give: **water does
  //     not pass between pipes that are not joined**.
  //   - The network waters the square within the game's WaterFromPipe (7) of each of its tiles
  //     (0x1000b85c), the shape of the blue in the game's underground view; in the bundled cities
  //     20 dense buildings stand 7 tiles from a pipe and one stands 8.
  //   - Then the water spreads out from the sources' tiles over that square, a step along x and a
  //     step along y a round (0x1000f163 row by row, 0x1000f345 in strips of 32 columns), and each
  //     tile it comes to that wants water takes its share (0x1000f0be) while the supply lasts.  The
  //     first tile it cannot serve leaves the network with nothing, and the spread stops at the
  //     end of that round: the tiles furthest from the network's pumps go dry.  A tile the water
  //     reached has water, served or not.  A building served by one network is not served again
  //     by another.
  //   - What a building wants (the game's rule, below): its size times its kind's figure, on its
  //     middle tile, whatever its state.  The game's two water ordinances divide the supply.
  //   - Each source's usage is its share of what its network used (0x1000ede0).
  // Deals with neighbours (neighbors.js): a network joined to the pipes at the edge of a neighbour
  // the city buys water from has no limit (0x1000fd94), and what it uses beyond its own sources is
  // bought; the edge tiles are sources of their own, so the water spreads from there too
  // (0x1000fb7b).  Water sold is taken from what a network joined to that neighbour has left
  // (0x1000ff16).
  // Sets this.watered, for each tile: 1 has water, 2 is in reach of a pipe but the water ran out
  // before it, 0 is out of reach; and this.waterUse, what each source gave.
  // Returns { made, own, bought, sold, used, wanted, short, sources, idle, networks }: `made` is
  // the water there is to use (the sources' own and what is bought), `wanted` counts a sale, and
  // `short` is the number of tiles that want water and went without.
  flow(powered) {
    const { city, editor, N, tuning } = this;
    const tileCount = N * N;
    const water = tuning.water;
    const reach = water.reach;
    const pipeIndex = editor.pipeIndex;
    const out = (this.watered = new Uint8Array(tileCount));
    const use = (this.waterUse = new Map());
    const result = {
      made: 0,
      own: 0,
      bought: 0,
      sold: 0,
      used: 0,
      wanted: 0,
      short: 0,
      sources: 0,
      idle: 0,
      networks: 0,
    };
    // the pipe network's tiles: pipes and every water building
    const pipe = new Uint8Array(tileCount);
    for (let k = 0; k < tileCount; k++) {
      pipe[k] = pipeIndex[k] ? 1 : 0;
    }
    const sources = [];
    for (const building of city.buildings) {
      if (!WATER_NODE[building.fam]) {
        continue;
      }
      const width = building.w || 1;
      const depth = building.d || 1;
      const makes = water.make.get(building.fam);
      for (let j = 0; j < depth; j++) {
        for (let i = 0; i < width; i++) {
          pipe[(building.y + j) * N + building.x + i] = 1;
        }
      }
      if (!makes || (building.st & 255) !== OCCUPIED) {
        continue;
      }
      let lit = false;
      for (let j = 0; j < depth && !lit; j++) {
        for (let i = 0; i < width && !lit; i++) {
          lit = !!powered[(building.y + j) * N + building.x + i];
        }
      }
      const now = lit ? this.waterGiven(building) : 0;
      this.output.set(building, now);
      use.set(building, 0);
      if (!now) {
        result.idle++;
        continue;
      }
      result.made += now;
      result.sources++;
      sources.push({ k: building.y * N + building.x, gives: now, building });
    }
    result.own = result.made;
    // the edge tiles of the neighbours water is bought from and sold to
    const buying = this.dealOf(BUY_WATER);
    const selling = this.dealOf(SELL_WATER);
    const bought = new Set(
      buying ? this.linkTiles('pipes', buying.neighbour).filter((k) => pipe[k]) : [],
    );
    const sold = new Set(selling ? this.linkTiles('pipes', selling.neighbour) : []);
    for (const k of bought) {
      sources.push({ k, gives: 0, building: null });
    }
    // what each building wants (SIMUTIL 0x1000dff3, 0x1000fa58): one tile of it, the middle one
    // ((first + last) / 2 each way), wants its width x depth x the figure SC3WaterLayer.ini gives
    // its own kind, looked up as it stands (no parent kind: a police station, 13130, wants none),
    // whatever state the building is in; fillers count, sources do not.  The water ordinances
    // divide the supply instead (0x1000ec9a): `factor`.
    const factor = Math.max(1e-6, 1 - this.lawTotal(this.ordSettings.water) / 100);
    const wants = new Float64Array(tileCount);
    const asks = new Uint8Array(tileCount);
    for (const building of city.buildings) {
      if (water.make.has(building.fam)) {
        continue;
      }
      const width = building.w || 1;
      const depth = building.d || 1;
      const x = building.x + ((width - 1) >> 1);
      const y = building.y + ((depth - 1) >> 1);
      if (x < N && y < N) {
        asks[y * N + x] = 1;
        wants[y * N + x] = width * depth * (water.use.get(building.fam) || 0);
      }
    }
    const counted = new Uint8Array(tileCount);
    const network = new Uint8Array(tileCount);
    const area = new Uint8Array(tileCount);
    const across = new Uint8Array(tileCount);
    // the rows and columns of the last network's square (each network clears only that)
    let box = null;
    const spread = new Uint8Array(tileCount);
    const reached = new Uint8Array(tileCount);
    const inReach = new Uint8Array(tileCount);
    const served = new Uint8Array(tileCount);
    let saleLeft = selling ? selling.size : 0;
    for (const start of sources) {
      if (counted[start.k]) {
        continue;
      }
      // the network: pipes joined to this source
      const tiles = grow(N, network, [start.k], pipe, networkRounds(N));
      result.networks++;
      const members = sources.filter((s) => network[s.k]);
      for (const k of tiles) {
        network[k] = 0;
      }
      let supply = 0;
      for (const s of members) {
        counted[s.k] = 1;
        supply += s.gives;
      }
      const buys = tiles.some((k) => bought.has(k));
      const sells = saleLeft > 0 && tiles.some((k) => sold.has(k));
      // the square it waters: every tile within `reach` of one of its tiles, either way, laid
      // row by row and then column by column over the box round them
      if (box) {
        for (let y = box[2]; y <= box[3]; y++) {
          area.fill(0, y * N + box[0], y * N + box[1] + 1);
          across.fill(0, y * N + box[0], y * N + box[1] + 1);
        }
      }
      let [x0, x1, y0, y1] = [N, -1, N, -1];
      for (const k of tiles) {
        const x = k % N;
        const y = (k - x) / N;
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
        across[k] = 1;
      }
      box = [
        Math.max(0, x0 - reach),
        Math.min(N - 1, x1 + reach),
        Math.max(0, y0 - reach),
        Math.min(N - 1, y1 + reach),
      ];
      for (let y = y0; y <= y1; y++) {
        let last = -1 - reach;
        for (let x = box[0]; x <= box[1] + reach; x++) {
          if (x <= x1 && across[y * N + x] === 1) {
            last = x;
          }
          const t = x - reach;
          if (t >= box[0] && x - last <= 2 * reach) {
            across[y * N + t] |= 2;
          }
        }
      }
      for (let x = box[0]; x <= box[1]; x++) {
        let last = -1 - reach;
        for (let y = box[2]; y <= box[3] + reach; y++) {
          if (y <= y1 && across[y * N + x] & 2) {
            last = y;
          }
          const t = y - reach;
          if (t >= box[2] && y - last <= 2 * reach) {
            area[t * N + x] = 1;
          }
        }
      }
      for (let y = box[2]; y <= box[3]; y++) {
        for (let k = y * N + box[0], k1 = y * N + box[1]; k <= k1; k++) {
          if (area[k] && !inReach[k]) {
            inReach[k] = 1;
            result.wanted += wants[k] * factor;
          }
        }
      }
      // the water spreads from the sources until it runs out
      let left = buys ? Infinity : Math.trunc(supply / factor);
      let used = 0;
      const take = (list) => {
        for (const k of list) {
          reached[k] = 1;
          if (asks[k] && !served[k] && left > 0) {
            if (left > wants[k]) {
              left -= wants[k];
              used += wants[k];
              served[k] = 1;
            } else {
              used += left;
              left = 0;
            }
          }
        }
        return left > 0;
      };
      const seeds = members.map((s) => s.k);
      for (const k of seeds) {
        reached[k] = 1;
      }
      if (left > 0) {
        for (const k of grow(N, spread, seeds, area, Infinity, take)) {
          spread[k] = 0;
        }
      }
      if (factor !== 1) {
        if (left !== Infinity) {
          left = Math.trunc(left * factor);
          used = supply - left;
        } else {
          used = Math.trunc(used * factor);
        }
      }
      if (buys) {
        result.bought += Math.max(0, used - supply);
      }
      if (sells && left > 0) {
        const sale = Math.min(saleLeft, left);
        saleLeft -= sale;
        left -= sale;
        used += sale;
        result.sold += sale;
      }
      result.used += used;
      // each source's share of what its network used
      const share = buys ? Math.min(supply, used) : supply - left;
      for (const s of members) {
        if (s.building) {
          use.set(s.building, supply > 0 ? Math.trunc((s.gives * share) / supply) : 0);
        }
      }
    }
    if (selling) {
      result.wanted += selling.size;
    }
    result.made = result.own + result.bought;
    for (let k = 0; k < tileCount; k++) {
      if (inReach[k]) {
        // a tile the water reached has it, served or not (the reached map is the watered map,
        // 0x1000b830)
        out[k] = reached[k] ? 1 : 2;
        if (asks[k] && !served[k]) {
          result.short++;
        }
      }
    }
    return result;
  },
};
