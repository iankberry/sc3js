// Airports and seaports: how the game grows its two port zones, read from its own code (the port
// developers in SIMRCI.DLL, the port map in SIMGEOM.DLL, the sea map in SIMDIRT.DLL).  The
// addresses, the checks against the saved cities and what is an estimate are in
// docs/systems/PORTS-NOTES.md.
//
// A port is not built lot by lot as homes and shops are.  Every tile zoned for a port is looked at
// once in each 30 days; where it is empty and has power, water and a road near, the game takes the
// largest rectangle of like tiles around it and hands it to the zone's rules, in a random order,
// until one of them builds something.  An airport's rules lay a runway along one edge of the
// rectangle, then a control tower, terminals along the landing strip, hangars and the odd shed and
// parked plane beside it; a seaport's rules build piers out into water a ship can reach from the
// map's edge, and cranes, loading bays and yards on the land the piers serve.  Every piece stands
// occupied at once: a port has no building site.  A coarse map of 4 by 4 tile squares keeps where
// a runway, a control tower and a pier reach, and each piece asks it before it is built.
import { BLD_CLS, BLD_FLAGS, BLD_TYP, ON_WATER } from '../../edit/tables.js';
import { WHY } from '../growth/developer.js';
import { ABANDONED, BUILDING, OCCUPIED } from '../rules.js';

// the zones and the two kinds of port building
export const AIR_ZONE = 14;
export const SEA_ZONE = 15;
export const AIRPORT = 12310;
export const SEAPORT = 12330;

// the building families the port rules build from (the game's building family list)
const RUNWAYS = 2;
const AIRPARK = 3;
const PIERS = 26;
const DOCKS = 27;

// a building's own figures: its size, its flags and its part in a port
const SIZE_PROP = 0x66;
const FLAGS_PROP = 0xca;
const PIECE_PROP = 0x1f4;
// the parts: 1 runway, 2 landing strip, 3 crossing, 4 control tower, 5 terminal, 6 hangar, 7 sea
// wall, 8 pier base, 9 pier
const RUNWAY = 1;
const STRIP = 2;
const CROSS = 3;
const TOWER = 4;
const TERMINAL = 5;
const HANGAR = 6;
const WALL = 7;
const BASE = 8;
const PIER = 9;
// the figure of a tile no ship can reach (0xffff in the game's map), and how far under the water
// the land is at every corner of deep water (0x1000e0a8)
const SEA_FAR = 0xffff;
const SEA_DEEP = 8;

// every port tile is looked at once in this many days (the zone layer goes over N * N / 30 tiles a
// day)
const PORT_DAYS = 30;
// a port tile needs a road within this many tiles (IsNearTransport(cell, 6), which looks one
// tile further than the number it is given)
const NEAR = 6 + 1;
// how many rules are tried at most on one tile
const MOST_RULES = 5;
// the port map's squares, and the bits it keeps in each
const SQUARE = 4;
const RUNWAY_BIT = 1;
const TOWER_BIT = 2;
const PIER_ONE = 4;
const PIER_BITS = 0x3c;
const PIER_FULL = 15;
// the runway rule: a runway is at most this long; a rectangle needs a side this long for one and
// this wide in both directions; a side it cannot use scores this
const RUNWAY_MOST = 10;
const RUNWAY_LEAST = 5;
const RUNWAY_WIDE = 3;
const NO_SIDE = -20;
// at most this many buildings are counted along a side
const SIDE_COUNT = 10;
// the airpark rule works on at most this square of the rectangle; a side gets at most this many
// terminals; the chance in 100 of terminals rather than a hangar
const AIRPARK_MOST = 10;
const TERMINALS_MOST = 6;
const TERMINAL_CHANCE = 55;
// the pier rule: piers reach this many tiles out from the shore (a base and four pieces), a run of
// shore must be this long, and only this much of it is used; the dock rule works on at most this
// square of the rectangle and picks its first list by this chance in 100
const PIER_REACH = 5;
const SHORE_LEAST = 5;
const SHORE_MOST = 12;
const PIER_GAP = 4;
const DOCK_MOST = 7;
const DOCK_CHANCE = 35;

// the pier rule's pieces and turns for each side of the rectangle, as the game's family 26 gives
// them: the pier base and the pier that runs along y are one drawing, those that run along x the
// other; the sea wall is one drawing turned to face the water
const SHORES = [
  // the side at y0, facing -y
  { dx: 0, dy: -1, base: 0, pier: 0, turn: 2, wallTurn: 2 },
  // at x1, facing +x
  { dx: 1, dy: 0, base: 1, pier: 1, turn: 0, wallTurn: 1 },
  // at y1, facing +y
  { dx: 0, dy: 1, base: 0, pier: 0, turn: 0, wallTurn: 0 },
  // at x0, facing -x
  { dx: -1, dy: 0, base: 1, pier: 1, turn: 2, wallTurn: 3 },
];
// the order the pier rule looks at the sides in
const SHORE_ORDER = [0, 2, 1, 3];
// the base and pier drawings, along y then along x (ids in the game's family 26)
const PIER_DRAWINGS = { base: [9276, 9277], pier: [223, 9278] };

// what the game's port families hold, sorted into the parts each rule asks for
export const portParts = (assets) => {
  const part = (id) => {
    const o = assets.occupant(BLD_TYP, id);
    return {
      type: ((o && o.get(PIECE_PROP)) || [0])[0],
      flags: ((o && o.get(FLAGS_PROP)) || [0])[0],
    };
  };
  const members = (fam) => {
    const f = assets.families && assets.families.get(fam);
    return f ? f.members.map((m) => m.id) : [];
  };
  const runways = members(RUNWAYS);
  const airpark = members(AIRPARK);
  const piers = members(PIERS);
  const docks = members(DOCKS);
  const of = (list, type, test = () => true) =>
    list.filter((id) => part(id).type === type && test(part(id).flags));
  const parts = {
    // a runway's first and last pieces and those between (by the flags the rule reads), the
    // landing strip beside it, the crossing at its ends and the tarmac between
    start: of(runways, RUNWAY, (f) => f & 0x10)[0],
    end: of(runways, RUNWAY, (f) => f & 0x80)[0],
    middle: of(runways, RUNWAY, (f) => !(f & 0x90))[0],
    strip: of(runways, STRIP)[0],
    cross: of(runways, CROSS)[0],
    tarmac: 0,
    tower: of(airpark, TOWER)[0],
    terminals: of(airpark, TERMINAL),
    hangar: of(airpark, HANGAR)[0],
    sheds: airpark.filter((id) => ![TOWER, TERMINAL, HANGAR].includes(part(id).type)),
    wall: of(piers, WALL)[0],
    base: PIER_DRAWINGS.base.filter((id) => piers.includes(id)),
    pier: PIER_DRAWINGS.pier.filter((id) => piers.includes(id)),
    docksA: docks.filter((id) => !(part(id).flags & 0x100)),
    docksB: docks.filter((id) => part(id).flags & 0x100),
    // what lies flat and hides no plane or ship: all of the runway's family (a pier stands up out
    // of the water and hides a ship or a boat behind it, as a building does)
    flat: new Set(runways),
    // all of the pier's family: sea walls, pier bases and piers
    piers: new Set(piers),
    // the part each piece plays, by id
    type: new Map(),
  };
  // the tarmac is the first of the runway family's fillers: the members with no part
  const fillers = runways.filter((id) => !part(id).type && part(id).flags === 0x100);
  parts.tarmac = fillers[0];
  for (const id of [...runways, ...airpark, ...piers, ...docks]) {
    parts.type.set(id, part(id).type);
  }
  parts.ok = !!(
    parts.start &&
    parts.end &&
    parts.middle &&
    parts.strip &&
    parts.cross &&
    parts.tower &&
    parts.terminals.length &&
    parts.wall &&
    parts.base.length === 2 &&
    parts.pier.length === 2 &&
    parts.docksA.length &&
    parts.docksB.length
  );
  return parts;
};

// Methods of Sim (see ./sim.js).
export const porting = {
  startPorts() {
    this.parts = portParts(this.editor.assets);
    this.portStamp = -1;
    this.portTiles = [];
    this.portGrid = null;
    this.seaGrid = null;
  },

  // ----- what stands -----
  // The zoned port tiles, in the order the zone layer goes over the map, and the day of the 30 on
  // which each is looked at.
  portList() {
    const { city, N } = this;
    if (this.portStamp === this.seen) {
      return this.portTiles;
    }
    this.portStamp = this.seen;
    this.portGrid = null;
    this.seaGrid = null;
    const list = (this.portTiles = []);
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const zone = city.zoneAt(x, y);
        if (zone === AIR_ZONE || zone === SEA_ZONE) {
          list.push(y * N + x);
        }
      }
    }
    return list;
  },

  // The port map: for each square of 4 by 4 tiles, bit 1 where a runway reaches, bit 2 where a
  // control tower does, and in bits 2 to 5 how many piers reach it.  The game keeps it as it
  // builds; a city read from a file has it made again from its runways, towers and piers, each
  // added as the game adds a new one.
  portMap() {
    if (this.portGrid && this.portStamp === this.seen) {
      return this.portGrid;
    }
    const { city, N, parts } = this;
    const S = Math.ceil(N / SQUARE);
    this.portGrid = { S, bits: new Uint8Array(S * S) };
    const runway = new Uint8Array(N * N);
    const pierAt = new Uint8Array(N * N);
    for (const b of city.buildings) {
      const type = parts.type.get(b.id);
      if (b.fam === AIRPORT && type === RUNWAY) {
        runway[b.y * N + b.x] = 1;
      } else if (b.fam === AIRPORT && type === TOWER) {
        this.addTower(b.x, b.y);
      } else if (b.fam === SEAPORT && type === PIER) {
        pierAt[b.y * N + b.x] = 1;
      }
    }
    // each runway: a line of runway pieces along x or along y
    const seen = new Uint8Array(N * N);
    for (let k = 0; k < N * N; k++) {
      if (!runway[k] || seen[k]) {
        continue;
      }
      const x = k % N;
      const y = (k - x) / N;
      const along = x + 1 < N && runway[k + 1] ? [1, 0] : [0, 1];
      let x1 = x;
      let y1 = y;
      while (
        x1 + along[0] < N &&
        y1 + along[1] < N &&
        runway[(y1 + along[1]) * N + x1 + along[0]]
      ) {
        x1 += along[0];
        y1 += along[1];
        seen[y1 * N + x1] = 1;
      }
      this.addRunway(x, y, x1, y1, true);
    }
    // each pier: a base with a pier beside it
    for (const b of city.buildings) {
      if (b.fam !== SEAPORT || parts.type.get(b.id) !== BASE) {
        continue;
      }
      if (
        SHORES.some(
          ({ dx, dy }) =>
            b.x + dx >= 0 &&
            b.y + dy >= 0 &&
            b.x + dx < N &&
            b.y + dy < N &&
            pierAt[(b.y + dy) * N + b.x + dx],
        )
      ) {
        this.addPier(b.x, b.y, true);
      }
    }
    return this.portGrid;
  },

  // the bits of the square a tile is in (0 off the map)
  portBits(x, y) {
    const { S, bits } = this.portGrid;
    const sx = Math.floor(x / SQUARE);
    const sy = Math.floor(y / SQUARE);
    return sx >= 0 && sy >= 0 && sx < S && sy < S ? bits[sy * S + sx] : 0;
  },

  // the squares the game samples: every 4th tile from (x0, y0) while within (x1, y1)
  portSamples(x0, y0, x1, y1, each) {
    const { S, bits } = this.portGrid;
    for (let y = y0; y <= y1; y += SQUARE) {
      for (let x = x0; x <= x1; x += SQUARE) {
        const sx = Math.floor(x / SQUARE);
        const sy = Math.floor(y / SQUARE);
        if (sx >= 0 && sy >= 0 && sx < S && sy < S && each(bits, sy * S + sx) === false) {
          return false;
        }
      }
    }
    return true;
  },

  // A runway from (x0, y0) to (x1, y1): refused where another runway already reaches a square
  // within 4 tiles of it; otherwise it reaches every square within 4 tiles (SIMGEOM AddRunway).
  // `force` adds it whatever is there (a runway the file already has).
  addRunway(x0, y0, x1, y1, force = false) {
    const a = [Math.min(x0, x1) - SQUARE, Math.min(y0, y1) - SQUARE];
    const b = [Math.max(x0, x1) + SQUARE, Math.max(y0, y1) + SQUARE];
    if (!force && !this.portSamples(a[0], a[1], b[0], b[1], (bits, i) => !(bits[i] & RUNWAY_BIT))) {
      return false;
    }
    this.portSamples(a[0], a[1], b[0], b[1], (bits, i) => {
      bits[i] |= RUNWAY_BIT;
    });
    return true;
  },

  // whether a control tower reaches any square within 4 tiles of (x, y)
  towerNear(x, y) {
    return !this.portSamples(
      x - SQUARE,
      y - SQUARE,
      x + SQUARE,
      y + SQUARE,
      (bits, i) => !(bits[i] & TOWER_BIT),
    );
  },

  // A control tower at (x, y): refused where one already reaches near it; otherwise it reaches the
  // squares within 4 tiles (SIMGEOM AddControlTower).
  addTower(x, y) {
    if (this.towerNear(x, y)) {
      return false;
    }
    this.portSamples(x - SQUARE, y - SQUARE, x + SQUARE, y + SQUARE, (bits, i) => {
      bits[i] |= TOWER_BIT;
    });
    return true;
  },

  // A pier at (x, y): refused where a square within 8 tiles is already reached by 15 piers;
  // otherwise one more pier reaches each of them (SIMGEOM AddPier).
  addPier(x, y, force = false) {
    const r = 2 * SQUARE;
    const room = (bits, i) => (bits[i] & PIER_BITS) !== PIER_FULL * PIER_ONE;
    if (!force && !this.portSamples(x - r, y - r, x + r, y + r, room)) {
      return false;
    }
    this.portSamples(x - r, y - r, x + r, y + r, (bits, i) => {
      if ((bits[i] & PIER_BITS) < PIER_FULL * PIER_ONE) {
        bits[i] += PIER_ONE;
      }
    });
    return true;
  },

  // whether a pier serves the tile
  pierServes(x, y) {
    return (this.portBits(x, y) & PIER_BITS) !== 0;
  },

  // The sea: water tiles a ship can reach from the map's edge (SIMDIRT's seaport map,
  // RecomputeSeaportMap 0x1000e010).  Water is a tile with the land under the water at every
  // corner, or level with it at the sea's level; deep water a tile with the land 8 or more under
  // the water at every corner.  The game makes both from the ground alone and then takes out the
  // tiles on its list of blocked ones (BlockCell 0x1000e470, kept in the city file: the pier bases
  // and the marinas' tiles, `City.setBlocked`).  A bridge, a power line over the water, a pier's
  // own pieces and a sea wall close nothing: ships pass them.  A pier base or marina a check or
  // an old build put down without its bits is closed too.
  seaMap() {
    if (this.seaGrid && this.portStamp === this.seen) {
      return this.seaGrid;
    }
    const dist = this.seaDistance();
    const reach = (this.seaGrid = new Uint8Array(dist.length));
    for (let k = 0; k < dist.length; k++) {
      reach[k] = dist[k] !== SEA_FAR ? 1 : 0;
    }
    return reach;
  },

  // The game's measure of the way to the map's edge from every tile of water (0x10001834), a
  // figure a tile, SEA_FAR where no way is found.  The water on the four edges is 1.  Then, in
  // rounds, the figure spreads one step at a time from every tile already reached: across (x) into
  // water, d; down (y) into water, d + 1; across into deep water, d + 2; down into deep water,
  // d + 3; d starts at 2 and goes up by 4 a round, until the first two steps reach nothing new.
  // So deep water is crossed at twice the pace, and a ship's way keeps to it.  `closed`, a byte a
  // tile, closes more water: the tiles a ship in the city view goes round (motion/craft.js
  // shipWay), which the game's measure does not; the measure the rules use is kept apart.
  seaDistance(closed = null) {
    if (closed) {
      if (this.craftDist && this.craftDistStamp === this.seen && this.craftClosed === closed) {
        return this.craftDist;
      }
    } else if (this.seaDist && this.seaDistStamp === this.seen && this.seaGrid) {
      return this.seaDist;
    }
    const { city, editor, N, parts } = this;
    const sea = city.seaLevel();
    const water = new Uint8Array(N * N);
    const deep = new Uint8Array(N * N);
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const k = y * N + x;
        const bi = editor.buildingIndex[k];
        const b = bi ? city.buildings[bi - 1] : null;
        if (
          city.blockedAt(x, y) ||
          (closed && closed[k]) ||
          (b && (b.fam === ON_WATER || (b.fam === SEAPORT && parts.type.get(b.id) === BASE)))
        ) {
          continue;
        }
        let wet = true;
        let low = true;
        for (const [dx, dy] of [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ]) {
          const land = city.landAt(x + dx, y + dy);
          const w = city.waterAt(x + dx, y + dy);
          if (land > w || (land === w && w !== sea)) {
            wet = false;
          }
          if (w < SEA_DEEP || land > w - SEA_DEEP) {
            low = false;
          }
        }
        water[k] = wet ? 1 : 0;
        deep[k] = wet && low ? 1 : 0;
      }
    }
    const dist = new Uint16Array(N * N).fill(SEA_FAR);
    // the tiles reached, in order, and how far along that list each of the four steps has spread
    const order = [];
    for (let i = 0; i < N; i++) {
      for (const k of [i * N, i * N + N - 1, i, (N - 1) * N + i]) {
        if (water[k] && dist[k] === SEA_FAR) {
          dist[k] = 1;
          order.push(k);
        }
      }
    }
    const done = [0, 0, 0, 0];
    const spread = (step, mask, across, figure) => {
      const end = order.length;
      const found = [];
      for (let i = done[step]; i < end; i++) {
        const k = order[i];
        const x = k % N;
        const y = (k - x) / N;
        for (const s of [-1, 1]) {
          const nx = across ? x + s : x;
          const ny = across ? y : y + s;
          if (nx < 0 || ny < 0 || nx >= N || ny >= N) {
            continue;
          }
          const q = ny * N + nx;
          if (mask[q] && dist[q] === SEA_FAR) {
            dist[q] = figure;
            found.push(q);
          }
        }
      }
      done[step] = end;
      order.push(...found);
      return found.length > 0;
    };
    for (let d = 2; d < SEA_FAR - 4; d += 4) {
      const a = spread(0, water, true, d);
      const b = spread(1, water, false, d + 1);
      if (!a && !b) {
        break;
      }
      spread(2, deep, true, d + 2);
      spread(3, deep, false, d + 3);
    }
    if (closed) {
      this.craftDist = dist;
      this.craftDistStamp = this.seen;
      this.craftClosed = closed;
    } else {
      this.seaDist = dist;
      this.seaDistStamp = this.seen;
    }
    return dist;
  },

  // A ship's way from (x, y) towards the map's edge (GetWaterPath, SIMDIRT.DLL 0x1000e350,
  // 0x10001730): from each tile to the one of its four neighbours with the least figure, asked in
  // the order x + 1, x - 1, y + 1, y - 1 and taken only when less than the best so far, until the
  // figure is 1; the first `most` tiles of it, as tile numbers (y * N + x), or null where the tile
  // has no way.  `closed` as for seaDistance.
  seaWay(x, y, most, closed = null) {
    const { N } = this;
    if (x < 0 || y < 0 || x >= N || y >= N) {
      return null;
    }
    const dist = this.seaDistance(closed);
    let best = dist[y * N + x];
    if (best === SEA_FAR) {
      return null;
    }
    const way = [y * N + x];
    while (best > 1 && way.length < most) {
      let next = -1;
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < N && ny < N && dist[ny * N + nx] < best) {
          best = dist[ny * N + nx];
          next = ny * N + nx;
        }
      }
      if (next < 0) {
        break;
      }
      x = next % N;
      y = (next - x) / N;
      way.push(next);
    }
    return way;
  },

  // whether a road is within 7 tiles (a diagonal step counts as one)
  portNear(x, y) {
    const { N, roadDist } = this;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < N && ny < N && roadDist[ny * N + nx] <= NEAR - 1) {
          return true;
        }
      }
    }
    return false;
  },

  // whether anything stands on a tile (off the map counts as taken)
  portTaken(x, y) {
    const { editor, N } = this;
    if (x < 0 || y < 0 || x >= N || y >= N) {
      return true;
    }
    const k = y * N + x;
    return !!(editor.buildingIndex[k] || editor.pieceIndex[k]);
  },

  // the building on a tile, or null
  portOn(x, y) {
    const { editor, N } = this;
    if (x < 0 || y < 0 || x >= N || y >= N) {
      return null;
    }
    const i = editor.buildingIndex[y * N + x];
    return i ? this.city.buildings[i - 1] : null;
  },

  // the part a tile's building plays in a port (0 none)
  portPart(x, y) {
    const b = this.portOn(x, y);
    return b ? this.parts.type.get(b.id) || 0 : 0;
  },

  // A piece of a port, occupied from the start.  Pieces on water stand at the water's level.
  portBuild(id, fam, x, y, turn = 0, onWater = false) {
    const { city, editor, N } = this;
    const o = this.editor.assets.occupant(BLD_TYP, id);
    const size = (o && o.get(SIZE_PROP)) || [1, 1, 1];
    const w = size[0] || 1;
    const d = size[2] || 1;
    if (x < 0 || y < 0 || x + w > N || y + d > N) {
      return null;
    }
    for (let j = 0; j < d; j++) {
      for (let i = 0; i < w; i++) {
        if (this.portTaken(x + i, y + j)) {
          return null;
        }
      }
    }
    const z = onWater ? city.waterAt(x, y) : city.landAt(x, y);
    const b = {
      pos: (x | (y << 11) | (z << 22) | (turn << 30)) >>> 0,
      flags: (BLD_FLAGS | w | (d << 6)) >>> 0,
      fam,
      cls: BLD_CLS,
      typ: BLD_TYP,
      id,
      st: OCCUPIED,
      x,
      y,
      z,
      w,
      d,
    };
    city.buildings.push(b);
    const index = city.buildings.length;
    for (let j = 0; j < d; j++) {
      for (let i = 0; i < w; i++) {
        editor.buildingIndex[(y + j) * N + x + i] = index;
        city.setFlora(x + i, y + j, 0);
      }
    }
    this.portMade++;
    return b;
  },

  // ----- a day -----
  // The port tiles whose turn it is today.  Returns how many pieces were built, abandoned, filled
  // again or taken down.
  portDay() {
    if (!this.parts || !this.parts.ok) {
      return 0;
    }
    const list = this.portList();
    if (!list.length) {
      return 0;
    }
    const { city, N } = this;
    this.portMap();
    this.portMade = 0;
    const today = this.day % PORT_DAYS;
    const all = N * N;
    for (const k of list) {
      if (Math.floor((k * PORT_DAYS) / all) !== today) {
        continue;
      }
      const x = k % N;
      const y = (k - x) / N;
      const why = this.portCell(x, y, city.zoneAt(x, y));
      if (why) {
        this.setWhy(k, why);
      }
    }
    return this.portMade;
  },

  // One port tile (the zone's UpdateCell: SIMRCI 0x10004784 for an airport, 0x1002ca1f for a
  // seaport).  Returns the reason an empty tile is left empty (the developers' WHY: 10 radiation,
  // 14 no power, 16 no road, 15 no water, then 9 for an airport and 17 for a seaport when no rule
  // takes it), or 0.
  portCell(x, y, zone) {
    const { N, editor } = this;
    const k = y * N + x;
    const near = this.portNear(x, y);
    const water = this.watered[k] === 1;
    const power = !!this.powered[k];
    const b = this.portOn(x, y);
    if (b) {
      // a building is looked at from the tile it stands on first
      if (b.x !== x || b.y !== y) {
        return 0;
      }
      const state = b.st & 255;
      // (and, for both kinds of port, no radiation)
      const served = water && power && near && !this.radioactive(x, y);
      if (zone === AIR_ZONE) {
        if ((state === ABANDONED || state === BUILDING) && served && this.setState(b, OCCUPIED)) {
          this.portMade++;
        }
      } else if (state === OCCUPIED) {
        if (!this.pierServes(x, y) && this.setState(b, ABANDONED)) {
          this.portMade++;
        }
      } else if (state === ABANDONED || state === BUILDING) {
        if (served && this.pierServes(x, y)) {
          if (this.setState(b, OCCUPIED)) {
            this.portMade++;
          }
        } else {
          this.city.buildings = this.city.buildings.filter((other) => other !== b);
          editor.reindex();
          this.portGrid = null;
          this.portMap();
          this.seaGrid = null;
          this.portMade++;
        }
      }
      return 0;
    }
    if (editor.pieceIndex[k]) {
      return 0;
    }
    // radiation is the first thing the game asks of an empty tile (radiation.js)
    if (this.radioactive(x, y)) {
      return WHY.emptyRadiation;
    }
    if (!power) {
      return WHY.emptyPower;
    }
    if (!near) {
      return WHY.emptyTransport;
    }
    if (!water) {
      return WHY.emptyWater;
    }
    // no rule took it (the port asks for flat dry land before trying one: taken here as the
    // rules failing, an estimate)
    const none = zone === AIR_ZONE ? WHY.small : WHY.noCoast;
    if (editor.wet(x, y) || new Set(editor.corners(x, y)).size !== 1) {
      return none;
    }
    const rect = this.portRect(x, y, zone);
    const rules =
      zone === AIR_ZONE
        ? [(r) => this.runwayRule(r), (r) => this.airparkRule(r)]
        : [(r) => this.pierRule(r), (r) => this.dockRule(r)];
    for (let tries = Math.min(rules.length, MOST_RULES); tries > 0; tries--) {
      const rule = rules.splice(Math.floor(this.rnd() * rules.length), 1)[0];
      if (rule(rect)) {
        return 0;
      }
    }
    return none;
  },

  // The rectangle of like tiles around (x, y): grown a column at a time (to the left first, else
  // to the right) and a row at a time (up first, else down) while every tile of the new column or
  // row is of the same zone, at the same height and flat, has power and a road near, and is empty
  // (SIMRCI 0x100332e4).  The game sets it no size.
  portRect(x, y, zone) {
    const { city, editor } = this;
    const z = city.landAt(x, y);
    const like = (tx, ty) =>
      !this.portTaken(tx, ty) &&
      city.zoneAt(tx, ty) === zone &&
      city.landAt(tx, ty) === z &&
      !editor.wet(tx, ty) &&
      new Set(editor.corners(tx, ty)).size === 1 &&
      this.powered[ty * this.N + tx] &&
      this.portNear(tx, ty);
    const r = { x0: x, y0: y, x1: x, y1: y };
    const column = (cx) => {
      for (let ty = r.y0; ty <= r.y1; ty++) {
        if (!like(cx, ty)) {
          return false;
        }
      }
      return true;
    };
    const row = (cy) => {
      for (let tx = r.x0; tx <= r.x1; tx++) {
        if (!like(tx, cy)) {
          return false;
        }
      }
      return true;
    };
    let alongX = true;
    let alongY = true;
    while (alongX || alongY) {
      if (alongX) {
        if (column(r.x0 - 1)) {
          r.x0--;
        } else if (column(r.x1 + 1)) {
          r.x1++;
        } else {
          alongX = false;
        }
      }
      if (alongY) {
        if (row(r.y0 - 1)) {
          r.y0--;
        } else if (row(r.y1 + 1)) {
          r.y1++;
        } else {
          alongY = false;
        }
      }
    }
    return r;
  },

  // ----- the airport -----
  // How much a strip of tiles beside the rectangle draws a runway (SIMRCI 0x1002b225): each of
  // the first ten buildings and pieces in it adds twice its size if it is part of an airport and
  // takes its size off otherwise, and each tile zoned for an airport adds one.
  stripScore(x0, y0, x1, y1) {
    const { city, editor, N } = this;
    let score = 0;
    const counted = new Set();
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        if (x < 0 || y < 0 || x >= N || y >= N) {
          continue;
        }
        const k = y * N + x;
        const bi = editor.buildingIndex[k];
        const pi = editor.pieceIndex[k];
        const thing = bi ? city.buildings[bi - 1] : pi ? city.nets[0][pi - 1] : null;
        if (thing && !counted.has(thing) && counted.size < SIDE_COUNT) {
          counted.add(thing);
          const size = bi ? thing.w || 1 : 1;
          score += bi && thing.fam === AIRPORT ? 2 * size : -size;
        }
        if (city.zoneAt(x, y) === AIR_ZONE) {
          score++;
        }
      }
    }
    return score;
  },

  // The runway rule (SIMRCI 0x1002b04c): a rectangle at least 3 tiles each way and 5 along one
  // side takes a runway along that side, on the edge away from the side whose strip draws it
  // most (a tie is settled by a coin).
  runwayRule(r) {
    const { N } = this;
    const w = r.x1 - r.x0 + 1;
    const d = r.y1 - r.y0 + 1;
    if (w < RUNWAY_WIDE || d < RUNWAY_WIDE) {
      return false;
    }
    const alongX = w >= RUNWAY_LEAST;
    const alongY = d >= RUNWAY_LEAST;
    if (!alongX && !alongY) {
      return false;
    }
    const scores = [0, 0, 0, 0];
    if (alongY) {
      if (r.x0 > 0) {
        scores[0] = this.stripScore(r.x0 - 1, r.y0, r.x0 - 1, r.y1);
      }
      if (r.x1 < N - 1) {
        scores[2] = this.stripScore(r.x1 + 1, r.y0, r.x1 + 1, r.y1);
      }
    } else {
      scores[0] = scores[2] = NO_SIDE;
    }
    if (alongX) {
      if (r.y1 < N - 1) {
        scores[1] = this.stripScore(r.x0, r.y1 + 1, r.x1, r.y1 + 1);
      }
      if (r.y0 > 0) {
        scores[3] = this.stripScore(r.x0, r.y0 - 1, r.x1, r.y0 - 1);
      }
    } else {
      scores[1] = scores[3] = NO_SIDE;
    }
    let side = 0;
    for (let i = 1; i < 4; i++) {
      if (scores[i] > scores[side] || (scores[i] === scores[side] && this.rnd() * 100 >= 50)) {
        side = i;
      }
    }
    if (scores[side] < 0 && w === 5 && d === 3) {
      return false;
    }
    return this.layRunway(side, r);
  },

  // The runway itself (SIMRCI 0x1002b2f0): up to ten tiles from the rectangle's first corner, in
  // three rows from the edge inwards: the runway, the crossings at its ends with tarmac between,
  // and the landing strip.
  layRunway(side, r) {
    const p = this.parts;
    const flat = side === 1 || side === 3;
    const length = Math.min(RUNWAY_MOST, flat ? r.x1 - r.x0 + 1 : r.y1 - r.y0 + 1);
    const across = flat ? r.y1 - r.y0 + 1 : r.x1 - r.x0 + 1;
    // the first row and the way the rows go
    const step = side === 0 || side === 3 ? -1 : 1;
    const first = side === 0 ? r.x1 : side === 2 ? r.x0 : side === 1 ? r.y0 : r.y1;
    const at = (i, row) => (flat ? [r.x0 + i, first + row * step] : [first + row * step, r.y0 + i]);
    const [sx, sy] = at(0, 0);
    const [ex, ey] = at(length - 1, 0);
    if (!this.addRunway(sx, sy, ex, ey)) {
      return false;
    }
    const lay = (id, i, row, turn) => {
      const [x, y] = at(i, row);
      this.portBuild(id, AIRPORT, x, y, turn);
    };
    // along x the pieces are drawn a quarter turn round
    for (let i = 0; i < length; i++) {
      const last = i === length - 1;
      const runway = i === 0 ? p.start : last ? (flat ? p.start : p.end) : p.middle;
      const turn = !flat ? 0 : i === 0 ? 3 : last ? 1 : 3;
      lay(runway, i, 0, turn);
      if (across > 2) {
        if (i === 0 || last) {
          lay(p.cross, i, 1, 0);
        } else if (p.tarmac) {
          lay(p.tarmac, i, 1, 0);
        }
      }
      if (across > 1) {
        lay(p.strip, i, across > 2 ? 2 : 1, flat ? 0 : 3);
      }
    }
    return true;
  },

  // The airpark rule (SIMRCI 0x100032d1), on the rectangle's first 10 by 10 tiles: a control
  // tower if one can stand; else terminals along a landing strip (55 in 100) or a hangar; else a
  // shed, walkway or parked plane on a tile a runway reaches.
  airparkRule(r) {
    const c = {
      x0: r.x0,
      y0: r.y0,
      x1: Math.min(r.x1, r.x0 + AIRPARK_MOST - 1),
      y1: Math.min(r.y1, r.y0 + AIRPARK_MOST - 1),
    };
    if (this.towerRule(c)) {
      return true;
    }
    if (this.rnd() * 100 < TERMINAL_CHANCE ? this.terminalRule(c) : this.hangarRule(c)) {
      return true;
    }
    const p = this.parts;
    const x = c.x0 + Math.floor(this.rnd() * (c.x1 - c.x0 + 1));
    const y = c.y0 + Math.floor(this.rnd() * (c.y1 - c.y0 + 1));
    if (!p.sheds.length || !(this.portBits(x, y) & RUNWAY_BIT)) {
      return false;
    }
    return !!this.portBuild(p.sheds[Math.floor(this.rnd() * p.sheds.length)], AIRPORT, x, y);
  },

  // the tile outside a rectangle's side: 0 left, 1 below, 2 right, 3 above
  outside(x, y, side) {
    return [
      [x - 1, y],
      [x, y + 1],
      [x + 1, y],
      [x, y - 1],
    ][side];
  },

  // the tiles along each side of a rectangle, in the order the airpark rules go round it
  rim(c) {
    const sides = [[], [], [], []];
    for (let y = c.y0; y <= c.y1; y++) {
      sides[0].push([c.x0, y]);
      sides[2].push([c.x1, y]);
    }
    for (let x = c.x0; x <= c.x1; x++) {
      sides[1].push([x, c.y1]);
      sides[3].push([x, c.y0]);
    }
    return sides;
  },

  // The control tower (SIMRCI 0x1000368a): the first tile round the rectangle that a runway
  // reaches and no tower does, with open ground or a landing strip outside it.
  towerRule(c) {
    const p = this.parts;
    const sides = this.rim(c);
    for (let side = 0; side < 4; side++) {
      for (const [x, y] of sides[side]) {
        if (!(this.portBits(x, y) & RUNWAY_BIT) || this.towerNear(x, y)) {
          continue;
        }
        const [ox, oy] = this.outside(x, y, side);
        const open = !this.portTaken(ox, oy) || this.portPart(ox, oy) === STRIP;
        if (open && this.addTower(x, y)) {
          return !!this.portBuild(p.tower, AIRPORT, x, y);
        }
      }
    }
    return false;
  },

  // Terminals (SIMRCI 0x100037ea): along the side of the rectangle with the most tiles that a
  // runway and a tower reach and a landing strip lies outside (at least 2), one terminal (the
  // same kind) on each such tile, at most six.
  terminalRule(c) {
    const p = this.parts;
    const sides = this.rim(c);
    const good = sides.map((tiles, side) =>
      tiles.map(([x, y]) => {
        const bits = this.portBits(x, y);
        const [ox, oy] = this.outside(x, y, side);
        return bits & RUNWAY_BIT && bits & TOWER_BIT && this.portPart(ox, oy) === STRIP ? 1 : 0;
      }),
    );
    const sums = good.map((g) => g.reduce((a, b) => a + b, 0));
    let best = 0;
    for (let side = 1; side < 4; side++) {
      if (sums[side] > sums[best]) {
        best = side;
      }
    }
    if (sums[best] < 2) {
      return false;
    }
    const id = p.terminals[Math.floor(this.rnd() * p.terminals.length)];
    let built = 0;
    sides[best].forEach(([x, y], i) => {
      if (built < TERMINALS_MOST && good[best][i] && this.portBuild(id, AIRPORT, x, y)) {
        built++;
      }
    });
    return true;
  },

  // A hangar (SIMRCI 0x10003407): on the first side of the rectangle with two tiles in a row that
  // have a runway or a landing strip outside them.
  hangarRule(c) {
    const p = this.parts;
    if (!p.hangar || c.x1 - c.x0 < 1 || c.y1 - c.y0 < 1) {
      return false;
    }
    const sides = this.rim(c);
    for (let side = 0; side < 4; side++) {
      const tiles = sides[side];
      for (let i = 0; i + 1 < tiles.length; i++) {
        const ok = (t) => {
          const [ox, oy] = this.outside(t[0], t[1], side);
          const part = this.portPart(ox, oy);
          return part === RUNWAY || part === STRIP;
        };
        if (!ok(tiles[i]) || !ok(tiles[i + 1])) {
          continue;
        }
        const [x, y] = tiles[i];
        const at = [
          [c.x0, y],
          [x, c.y1 - 1],
          [c.x1 - 1, y],
          [x, c.y0],
        ][side];
        return !!this.portBuild(p.hangar, AIRPORT, at[0], at[1]);
      }
    }
    return false;
  },

  // ----- the seaport -----
  // The pier rule (SIMRCI 0x1002d27f): along the longest run of the rectangle's edge with five
  // tiles of open water beyond it, the last of them one a ship can reach (at least 5 tiles of
  // edge, at most 12 used), a sea wall on the shore, now and then a pier base instead with a pier
  // four tiles out (none on two tiles in a row, and none where piers already crowd).  The game's
  // rule always reports that it built nothing, so the dock rule is tried after it.
  pierRule(r) {
    const p = this.parts;
    const { editor } = this;
    const sea = this.seaMap();
    const N = this.N;
    let best = null;
    for (const s of SHORE_ORDER) {
      const { dx, dy } = SHORES[s];
      const edge = [];
      if (dx === 0) {
        for (let x = r.x0; x <= r.x1; x++) {
          edge.push([x, dy < 0 ? r.y0 : r.y1]);
        }
      } else {
        for (let y = r.y0; y <= r.y1; y++) {
          edge.push([dx > 0 ? r.x1 : r.x0, y]);
        }
      }
      // each of the five tiles out from the edge is water by the game's test (IsWater: the
      // water at or above the land at any corner, so the half-drowned shore tile beside the
      // land counts, as the sea walls of the saved cities stand on it) with nothing on it
      // (0x1002d2f0, 0x1002d302)
      const fits = ([x, y]) => {
        for (let i = 1; i <= PIER_REACH; i++) {
          const tx = x + dx * i;
          const ty = y + dy * i;
          if (
            this.portTaken(tx, ty) ||
            !editor.touchesWater(tx, ty) ||
            editor.buildingAt(tx, ty) ||
            editor.pieceAt(tx, ty)
          ) {
            return false;
          }
        }
        const fx = x + dx * PIER_REACH;
        const fy = y + dy * PIER_REACH;
        return !!sea[fy * N + fx];
      };
      let run = 0;
      for (let i = 0; i <= edge.length; i++) {
        if (i < edge.length && fits(edge[i])) {
          run++;
          continue;
        }
        if (run && (!best || run > best.cells.length)) {
          best = { side: s, cells: edge.slice(i - run, i) };
        }
        run = 0;
      }
    }
    if (!best || best.cells.length < SHORE_LEAST) {
      return false;
    }
    const cells = best.cells.slice(0, SHORE_MOST);
    const shore = SHORES[best.side];
    const { dx, dy } = shore;
    const count = cells.length;
    let gap = PIER_REACH;
    let done = 0;
    let piers = 0;
    let last = false;
    for (const [ex, ey] of cells) {
      const x = ex + dx;
      const y = ey + dy;
      if (this.portTaken(x, y)) {
        continue;
      }
      const pier = gap > PIER_GAP && Math.floor(this.rnd() * count) >= count - done + piers - 1;
      const built = pier
        ? this.portBuild(p.base[shore.base], SEAPORT, x, y, shore.turn, true)
        : this.portBuild(p.wall, SEAPORT, x, y, shore.wallTurn, true);
      if (!built) {
        continue;
      }
      // a pier base closes its water to ships (AddPier's BlockCell, SIMGEOM.DLL 0x10011d9d)
      if (pier) {
        this.city.setBlocked(x, y);
        this.seaGrid = null;
      }
      if (pier && !last && this.addPier(x, y)) {
        for (let i = 1; i < PIER_REACH; i++) {
          this.portBuild(p.pier[shore.pier], SEAPORT, x + dx * i, y + dy * i, shore.turn, true);
        }
        gap = 0;
        piers++;
        last = true;
      } else {
        last = false;
        gap++;
      }
      done++;
    }
    this.seaGrid = null;
    return false;
  },

  // The dock rule (SIMRCI 0x1002c12a): on the rectangle's first 7 by 7 tiles, going down each
  // column in turn, each tile a pier serves and with a road near takes a crane, loading bay or
  // car park (35 in 100) or a cargo yard or a stack of crates, if it fits.  It has worked if any
  // tile was served.
  dockRule(r) {
    const p = this.parts;
    const c = {
      x0: r.x0,
      y0: r.y0,
      x1: Math.min(r.x1, r.x0 + DOCK_MOST - 1),
      y1: Math.min(r.y1, r.y0 + DOCK_MOST - 1),
    };
    const N = this.N;
    const used = new Uint8Array(N * N);
    let served = false;
    for (let x = c.x0; x <= c.x1; x++) {
      for (let y = c.y0; y <= c.y1; y++) {
        if (!this.pierServes(x, y)) {
          continue;
        }
        served = true;
        if (used[y * N + x] || !this.portNear(x, y)) {
          continue;
        }
        const list = this.rnd() * 100 < DOCK_CHANCE ? p.docksA : p.docksB;
        const id = list[Math.floor(this.rnd() * list.length)];
        const o = this.editor.assets.occupant(BLD_TYP, id);
        const size = (o && o.get(SIZE_PROP)) || [1, 1, 1];
        used[y * N + x] = 1;
        if (x + size[0] - 1 > c.x1 || y + size[2] - 1 > c.y1) {
          continue;
        }
        if (this.portBuild(id, SEAPORT, x, y)) {
          for (let j = 0; j < size[2]; j++) {
            for (let i = 0; i < size[0]; i++) {
              used[(y + j) * N + x + i] = 1;
            }
          }
        }
      }
    }
    return served;
  },
};
